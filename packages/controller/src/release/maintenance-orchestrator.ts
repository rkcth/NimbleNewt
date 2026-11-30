/**
 * K07: maintenance-window update orchestration helpers —
 * 1. Isolated-copy migration test with fake services during Prepare.
 * 2. Independent, schema-versioned DowntimeInbox for input acknowledged during downtime
 *    (or explicit unavailability reporting when full/incompatible/unwritable).
 * 3. Quarantined Activate (dispatch & effects disabled, single writer) -> Verify
 *    (startup, registration, local admin, fake task + checkpoint + restore cycle) ->
 *    Commit or full Revert (terminate candidate process tree, restore state, verify old
 *    release, quarantine failed artifact without update/rollback loop) -> Bounded recovery
 *    mode when both candidate and old release fail.
 */
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

// ---- 1. Isolated-copy migration test (Prepare) --------------------------------------------------------

export interface IsolatedMigrationTestOptions {
  /** Path to the live SQLite database file (never modified). */
  readonly liveDatabasePath: string;
  /** Candidate release identifier. */
  readonly candidateId: string;
  /** Optional migration plan label. */
  readonly migrationPlan?: string;
  /** Runs the candidate's migration against the isolated copy with fake services. */
  readonly runMigration: (isolatedDatabasePath: string, fakeServices: { readonly dispatchEnabled: false; readonly effectsEnabled: false; readonly networkEnabled: false }) => Promise<{ readonly ok: boolean; readonly problems?: readonly string[] }>;
}

export async function testMigrationOnIsolatedCopy(options: IsolatedMigrationTestOptions): Promise<{ readonly ok: boolean; readonly problems: readonly string[] }> {
  if (!existsSync(options.liveDatabasePath)) {
    return { ok: false, problems: ["live database file does not exist"] };
  }
  const dir = mkdtempSync(join(tmpdir(), "nn-k07-mig-"));
  try {
    const copyPath = join(dir, basename(options.liveDatabasePath));
    cpSync(options.liveDatabasePath, copyPath);
    for (const suffix of ["-wal", "-shm"]) {
      const sidecar = `${options.liveDatabasePath}${suffix}`;
      if (existsSync(sidecar)) cpSync(sidecar, `${copyPath}${suffix}`);
    }
    const res = await options.runMigration(copyPath, { dispatchEnabled: false, effectsEnabled: false, networkEnabled: false });
    return { ok: res.ok, problems: res.problems ?? [] };
  } catch (error) {
    return { ok: false, problems: [error instanceof Error ? error.message : String(error)] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---- 2. Independent compatible downtime inbox ---------------------------------------------------------

export const DOWNTIME_INBOX_SCHEMA_VERSION = 1;

export interface DowntimeInboxEntry {
  readonly id: string;
  readonly schemaVersion: number;
  readonly receivedAt: string;
  readonly actor: string;
  readonly channel: string;
  readonly text: string;
}

export interface DowntimeInboxOptions {
  readonly directory: string;
  /** Maximum number of buffered items during downtime (default 500). */
  readonly maxEntries?: number;
  /** Clock override for tests. */
  readonly now?: () => string;
}

export type DowntimeInboxAck =
  | { readonly accepted: true; readonly entry: DowntimeInboxEntry }
  | { readonly accepted: false; readonly unavailable: true; readonly reason: string };

interface InboxFile {
  readonly schemaVersion: number;
  readonly entries: DowntimeInboxEntry[];
}

/**
 * Independent file-backed inbox that persists acknowledged user/owner input while the
 * controller is down for maintenance, or explicitly reports unavailability if the inbox
 * is incompatible, unwritable, or at capacity.
 */
export class DowntimeInbox {
  readonly #filePath: string;
  readonly #maxEntries: number;
  readonly #now: () => string;

  constructor(options: DowntimeInboxOptions) {
    mkdirSync(options.directory, { recursive: true });
    this.#filePath = join(options.directory, "downtime-inbox.json");
    this.#maxEntries = options.maxEntries ?? 500;
    this.#now = options.now ?? (() => new Date().toISOString());
  }

  #read(): { ok: true; data: InboxFile } | { ok: false; reason: string } {
    if (!existsSync(this.#filePath)) {
      return { ok: true, data: { schemaVersion: DOWNTIME_INBOX_SCHEMA_VERSION, entries: [] } };
    }
    try {
      const parsed = JSON.parse(readFileSync(this.#filePath, "utf8")) as Partial<InboxFile>;
      if (parsed.schemaVersion !== DOWNTIME_INBOX_SCHEMA_VERSION || !Array.isArray(parsed.entries)) {
        return { ok: false, reason: `incompatible downtime inbox schema version (${String(parsed.schemaVersion)})` };
      }
      return { ok: true, data: { schemaVersion: parsed.schemaVersion, entries: parsed.entries } };
    } catch (error) {
      return { ok: false, reason: `downtime inbox unreadable: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  #write(data: InboxFile): { ok: true } | { ok: false; reason: string } {
    try {
      const tmp = `${this.#filePath}.tmp-${process.pid}-${Date.now()}`;
      writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
      renameSync(tmp, this.#filePath);
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: `downtime inbox unwritable: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  acknowledge(input: { readonly actor: string; readonly channel: string; readonly text: string }): DowntimeInboxAck {
    const state = this.#read();
    if (!state.ok) return { accepted: false, unavailable: true, reason: state.reason };
    if (state.data.entries.length >= this.#maxEntries) {
      return { accepted: false, unavailable: true, reason: `downtime inbox is full (${this.#maxEntries} entries); controller is unavailable during maintenance` };
    }
    const receivedAt = this.#now();
    const id = `dti-${createHash("sha256").update(`${receivedAt}:${input.actor}:${input.channel}:${input.text}:${state.data.entries.length}`).digest("hex").slice(0, 16)}`;
    const entry: DowntimeInboxEntry = {
      id,
      schemaVersion: DOWNTIME_INBOX_SCHEMA_VERSION,
      receivedAt,
      actor: input.actor,
      channel: input.channel,
      text: input.text,
    };
    const next: InboxFile = { schemaVersion: DOWNTIME_INBOX_SCHEMA_VERSION, entries: [...state.data.entries, entry] };
    const written = this.#write(next);
    if (!written.ok) return { accepted: false, unavailable: true, reason: written.reason };
    return { accepted: true, entry };
  }

  peek(): readonly DowntimeInboxEntry[] {
    const state = this.#read();
    return state.ok ? state.data.entries : [];
  }

  drain(): readonly DowntimeInboxEntry[] {
    const state = this.#read();
    if (!state.ok) return [];
    const items = state.data.entries;
    if (items.length > 0) {
      this.#write({ schemaVersion: DOWNTIME_INBOX_SCHEMA_VERSION, entries: [] });
    }
    return items;
  }
}

// ---- 3. Quarantined Activate -> Verify -> Commit / Full Revert / Bounded Recovery ---------------------

export type VerificationStage = "startup" | "registration" | "localAdmin" | "fakeTaskCycle";

export interface QuarantineRuntimeMode {
  readonly dispatchEnabled: boolean;
  readonly effectsEnabled: boolean;
  readonly singleWriterHolder: string;
}

export interface MaintenanceOrchestrationPorts {
  readonly windowId: string;
  readonly candidateId: string;
  readonly previousReleaseId: string;
  readonly checkpointDigest: string;
  readonly healthDeadlineMs: number;
  /** Acquires the single-writer lock for quarantined activation. Returns false if another writer holds it. */
  acquireSingleWriter(holder: string): Promise<boolean>;
  releaseSingleWriter(holder: string): Promise<void>;
  /** Sets runtime quarantine mode (dispatch & effects disabled during activation/verify; enabled only on commit). */
  setRuntimeMode(mode: QuarantineRuntimeMode): Promise<void>;
  /** Verification stage 1: candidate starts and reports healthy. */
  verifyStartup(candidateId: string, deadlineMs: number): Promise<{ readonly ok: boolean; readonly detail?: string }>;
  /** Verification stage 2: worker/service registers with the candidate controller. */
  verifyRegistration(candidateId: string, deadlineMs: number): Promise<{ readonly ok: boolean; readonly detail?: string }>;
  /** Verification stage 3: local admin request succeeds against the candidate. */
  verifyLocalAdmin(candidateId: string, deadlineMs: number): Promise<{ readonly ok: boolean; readonly detail?: string }>;
  /** Verification stage 4: fake task -> checkpoint -> restore cycle succeeds on the candidate. */
  verifyFakeTaskCycle(candidateId: string, deadlineMs: number): Promise<{ readonly ok: boolean; readonly detail?: string }>;
  /** Commit the verified candidate release. */
  commitRelease(candidateId: string): Promise<void>;
  /** Full revert step 1: terminate the candidate process tree (parent + all children). */
  terminateCandidateTree(candidateId: string): Promise<{ readonly terminatedPids: readonly number[] }>;
  /** Full revert step 2: restore state from the verified pre-update checkpoint. */
  restoreCheckpoint(checkpointDigest: string): Promise<void>;
  /** Full revert step 3: start and verify the old release. */
  verifyOldRelease(previousReleaseId: string): Promise<{ readonly ok: boolean; readonly detail?: string }>;
  /** Quarantine the failed candidate so no update/rollback loop can recur. */
  quarantineCandidate(candidateId: string, reason: string): Promise<void>;
  /** Notify the owner of the outcome (commit, revert, or bounded recovery). */
  notifyOwner(notice: { readonly level: "notice" | "needs-you"; readonly summary: string; readonly detail: string }): Promise<void>;
  /** Optional downtime inbox to drain once normal operation resumes. */
  readonly inbox?: DowntimeInbox;
}

export interface MaintenanceOrchestrationResult {
  readonly outcome: "committed" | "reverted" | "bounded-recovery";
  readonly activeReleaseId: string | null;
  readonly quarantinedCandidateId?: string;
  readonly failedStage?: VerificationStage | "single-writer";
  readonly reason?: string;
  readonly terminatedPids?: readonly number[];
  readonly checkpointRestored?: boolean;
  readonly drainedInboxCount: number;
  readonly dispatchEnabled: boolean;
  readonly effectsEnabled: boolean;
  readonly boundedRecoveryDiagnostics?: {
    readonly candidateFailure: string;
    readonly oldReleaseFailure: string;
    readonly autoRetryHalted: true;
  };
}

/**
 * Executes the K07 quarantined Activate -> Verify -> Commit-or-Revert sequence.
 * Enforces single-writer + dispatch/effects disabled during verification, full revert
 * (terminate candidate tree + restore state + verify old release + quarantine candidate),
 * and bounded recovery mode if both releases fail.
 */
export async function runMaintenanceOrchestration(ports: MaintenanceOrchestrationPorts): Promise<MaintenanceOrchestrationResult> {
  const holder = `maintenance:${ports.windowId}`;
  const locked = await ports.acquireSingleWriter(holder);
  if (!locked) {
    await ports.notifyOwner({
      level: "needs-you",
      summary: "Maintenance activation blocked: single-writer lock unavailable",
      detail: `Window ${ports.windowId} could not acquire single-writer lock for ${ports.candidateId}; no switch occurred.`,
    });
    return {
      outcome: "reverted",
      activeReleaseId: ports.previousReleaseId,
      failedStage: "single-writer",
      reason: "single-writer lock is held by another writer",
      drainedInboxCount: 0,
      dispatchEnabled: false,
      effectsEnabled: false,
    };
  }

  try {
    // Quarantined activation: dispatch and effects MUST be disabled with a single writer.
    await ports.setRuntimeMode({ dispatchEnabled: false, effectsEnabled: false, singleWriterHolder: holder });

    const stages: readonly [VerificationStage, () => Promise<{ readonly ok: boolean; readonly detail?: string }>][] = [
      ["startup", () => ports.verifyStartup(ports.candidateId, ports.healthDeadlineMs)],
      ["registration", () => ports.verifyRegistration(ports.candidateId, ports.healthDeadlineMs)],
      ["localAdmin", () => ports.verifyLocalAdmin(ports.candidateId, ports.healthDeadlineMs)],
      ["fakeTaskCycle", () => ports.verifyFakeTaskCycle(ports.candidateId, ports.healthDeadlineMs)],
    ];

    let failedStage: VerificationStage | undefined;
    let candidateFailure = "";
    for (const [stage, run] of stages) {
      try {
        const res = await run();
        if (!res.ok) {
          failedStage = stage;
          candidateFailure = res.detail ?? `${stage} verification returned not ok`;
          break;
        }
      } catch (error) {
        failedStage = stage;
        candidateFailure = error instanceof Error ? error.message : String(error);
        break;
      }
    }

    if (failedStage === undefined) {
      await ports.commitRelease(ports.candidateId);
      await ports.setRuntimeMode({ dispatchEnabled: true, effectsEnabled: true, singleWriterHolder: holder });
      const drained = ports.inbox ? ports.inbox.drain() : [];
      await ports.notifyOwner({
        level: "notice",
        summary: `Maintenance update committed: ${ports.candidateId}`,
        detail: `Window ${ports.windowId} verified and committed ${ports.candidateId}; drained ${drained.length} downtime inbox item(s).`,
      });
      return {
        outcome: "committed",
        activeReleaseId: ports.candidateId,
        drainedInboxCount: drained.length,
        dispatchEnabled: true,
        effectsEnabled: true,
      };
    }

    // Full revert: 1) terminate candidate process tree, 2) restore checkpoint, 3) verify old release, 4) quarantine candidate.
    const { terminatedPids } = await ports.terminateCandidateTree(ports.candidateId);
    await ports.restoreCheckpoint(ports.checkpointDigest);
    await ports.quarantineCandidate(ports.candidateId, `verification failed at ${failedStage}: ${candidateFailure}`);

    let oldCheck: { readonly ok: boolean; readonly detail?: string };
    try {
      oldCheck = await ports.verifyOldRelease(ports.previousReleaseId);
    } catch (error) {
      oldCheck = { ok: false, detail: error instanceof Error ? error.message : String(error) };
    }

    if (oldCheck.ok) {
      await ports.setRuntimeMode({ dispatchEnabled: true, effectsEnabled: true, singleWriterHolder: holder });
      const drained = ports.inbox ? ports.inbox.drain() : [];
      await ports.notifyOwner({
        level: "needs-you",
        summary: `Maintenance update reverted to ${ports.previousReleaseId}; ${ports.candidateId} quarantined`,
        detail: `Candidate ${ports.candidateId} failed at ${failedStage} (${candidateFailure}). Terminated ${terminatedPids.length} process(es), restored checkpoint ${ports.checkpointDigest.slice(0, 12)}, verified ${ports.previousReleaseId}, and quarantined ${ports.candidateId}.`,
      });
      return {
        outcome: "reverted",
        activeReleaseId: ports.previousReleaseId,
        quarantinedCandidateId: ports.candidateId,
        failedStage,
        reason: candidateFailure,
        terminatedPids,
        checkpointRestored: true,
        drainedInboxCount: drained.length,
        dispatchEnabled: true,
        effectsEnabled: true,
      };
    }

    // Both releases failed -> enter bounded recovery mode (dispatch & effects stay disabled, no retry loop).
    const oldReleaseFailure = oldCheck.detail ?? "old release verification failed";
    await ports.setRuntimeMode({ dispatchEnabled: false, effectsEnabled: false, singleWriterHolder: holder });
    await ports.notifyOwner({
      level: "needs-you",
      summary: "Entered bounded recovery mode: both candidate and previous release failed",
      detail: `Window ${ports.windowId}: candidate ${ports.candidateId} failed at ${failedStage} (${candidateFailure}); previous release ${ports.previousReleaseId} failed (${oldReleaseFailure}). Automatic retries halted; dispatch and effects remain disabled.`,
    });
    return {
      outcome: "bounded-recovery",
      activeReleaseId: null,
      quarantinedCandidateId: ports.candidateId,
      failedStage,
      reason: `candidate failed (${candidateFailure}) and old release failed (${oldReleaseFailure})`,
      terminatedPids,
      checkpointRestored: true,
      drainedInboxCount: 0,
      dispatchEnabled: false,
      effectsEnabled: false,
      boundedRecoveryDiagnostics: {
        candidateFailure,
        oldReleaseFailure,
        autoRetryHalted: true,
      },
    };
  } finally {
    await ports.releaseSingleWriter(holder);
  }
}
