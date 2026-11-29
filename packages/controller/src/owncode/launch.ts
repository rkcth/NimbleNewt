import { createHash } from "node:crypto";
import { DomainError } from "../domain/errors.js";
import { derivedId } from "../domain/ids.js";
import { keptWindow } from "../domain/kept-window.js";
import { onlyKnown, revision as checkRevision, type View } from "../domain/model.js";
import { CommandRunner, view, type RunnerOptions } from "../domain/runner.js";
import { scopedCommandId } from "../security/credentials.js";
import type { NoActor, Principal } from "../security/principals.js";
import { clean, invalid, plain, whole } from "../standups/shared.js";
import type { AggregateRef, Change, ControllerStorage, JsonObject } from "../storage/types.js";
import { OWNCODE_OFF, type OwnCodeRequestBody, type OwnCodeSettings } from "./owncode.js";

/**
 * Launch proposals for NimbleNewt's own code (card B06, launch-proposal slice):
 *
 * - **Detailed plain-English explanation, immutable once submitted.** A launch proposal names an approved
 *   own-code request, the exact 40-hex code revision (`revisionRef`), and all six explanation fields
 *   (`problem`, `changes`, `evidence`, `risks`, `rollback`, `decision`). There is no edit operation: any
 *   change requires submitting a new proposal.
 * - **Independent review before owner approval.** An agent cannot satisfy the independent review of its
 *   own proposal, of a proposal for a request it asked for, or of a proposal by an agent it supervises
 *   (directly or transitively via `supervisorId`).
 * - **Owner-only approval bound to the exact revision.** Only the owner may approve a launch proposal,
 *   and only after independent review and with `expectedRevisionRef === proposal.revisionRef`. Any change
 *   to the code (`currentRevisionRef !== approvedRevisionRef`) invalidates the approval in `verifyApproval`.
 * - **Reopening a rejected proposal.** A rejected proposal may be reopened via `replacesProposalId` only
 *   with a changed explanation (`explanationDigest !== previous.explanationDigest`).
 */
export const LAUNCH_STATUSES = ["submitted", "reviewed", "approved", "installed", "rolled_back", "rejected", "withdrawn"] as const;
export type LaunchStatus = (typeof LAUNCH_STATUSES)[number];
export const LAUNCH_LIMITS = { field: 2000, note: 600, listed: 500, page: 100, history: 10, retries: 8, maxSupervisionDepth: 32 } as const;

export interface LaunchInstallation {
  readonly installedBy: string;
  readonly installedAt: string;
  readonly installedRevisionRef: string;
  readonly previousRevisionRef: string;
  readonly note?: string;
  readonly rolledBackBy?: string;
  readonly rolledBackAt?: string;
  readonly rollbackNote?: string;
}

export interface LaunchExplanation {
  readonly problem: string;
  readonly changes: string;
  readonly evidence: string;
  readonly risks: string;
  readonly rollback: string;
  readonly decision: string;
}
const EXPLANATION_FIELDS = ["problem", "changes", "evidence", "risks", "rollback", "decision"] as const;

export interface LaunchReview {
  readonly by: string;
  readonly at: string;
  readonly verdict: "approved" | "changes_requested";
  readonly note: string;
}

export interface LaunchQuestion {
  readonly id: string;
  readonly askedBy: string;
  readonly askedAt: string;
  readonly question: string;
  readonly answeredBy?: string;
  readonly answeredAt?: string;
  readonly answer?: string;
}

export interface LaunchEnvironmentRef {
  readonly agentId: string;
  readonly revision: number;
  readonly disposable: true;
}

export interface OwnCodeLaunchOptions extends RunnerOptions {
  /** Card B06 + A08: verifies that a candidate ran in a disposable environment revision before launch approval. */
  readonly verifyDisposableEnvironment?: (by: Principal, env: LaunchEnvironmentRef) => Promise<void>;
  /** Card B06 + C09: best-effort activity hook recording launch proposal transitions on the task's activity record. */
  readonly onActivity?: (event: { readonly commandId: string; readonly taskId: string; readonly proposalId: string; readonly stage: string; readonly summary: string }) => Promise<void>;
}

export interface LaunchProposalBody {
  readonly requestId: string;
  readonly projectId: string;
  readonly taskId: string;
  readonly revisionRef: string;
  readonly proposedBy: string;
  readonly explanation: LaunchExplanation;
  readonly explanationDigest: string;
  readonly environment?: LaunchEnvironmentRef;
  readonly replacesProposalId?: string;
  readonly status: LaunchStatus;
  readonly review?: LaunchReview;
  readonly approvedBy?: string;
  readonly approvedAt?: string;
  readonly approvedRevisionRef?: string;
  readonly decisionNote?: string;
  readonly installation?: LaunchInstallation;
  readonly questions?: readonly LaunchQuestion[];
  readonly history: readonly { readonly at: string; readonly by: string; readonly to: LaunchStatus; readonly note?: string }[];
}

interface LaunchIndexBody {
  readonly ids: readonly string[];
  readonly archived?: number;
}

const LAUNCH_KIND = "owncode-launch";
const LAUNCH_INDEX: AggregateRef = { kind: "owncode-launch-index", id: "installation" };
const SETTINGS_REF: AggregateRef = { kind: "owncode-settings", id: "installation" };
const REQUEST_ID = /^ocr-[a-z2-7]{20}$/;
const LAUNCH_ID = /^ocl-[a-z2-7]{20}$/;
const REVISION_REF = /^[0-9a-f]{40}$/;

function explanationDigestOf(e: LaunchExplanation): string {
  return createHash("sha256")
    .update(JSON.stringify([e.problem, e.changes, e.evidence, e.risks, e.rollback, e.decision]))
    .digest("hex");
}

function checkExplanation(raw: unknown): LaunchExplanation {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return invalid("explanation", "must be an object with problem, changes, evidence, risks, rollback and decision");
  onlyKnown(raw, [...EXPLANATION_FIELDS]);
  const r = raw as Record<string, unknown>;
  return {
    problem: plain(r["problem"], "explanation.problem", LAUNCH_LIMITS.field),
    changes: plain(r["changes"], "explanation.changes", LAUNCH_LIMITS.field),
    evidence: plain(r["evidence"], "explanation.evidence", LAUNCH_LIMITS.field),
    risks: plain(r["risks"], "explanation.risks", LAUNCH_LIMITS.field),
    rollback: plain(r["rollback"], "explanation.rollback", LAUNCH_LIMITS.field),
    decision: plain(r["decision"], "explanation.decision", LAUNCH_LIMITS.field),
  };
}

function agentIdFromPrincipal(principalId: string): string | undefined {
  return principalId.startsWith("agent:") ? principalId.slice("agent:".length) : undefined;
}

export class OwnCodeLaunchService {
  readonly #runner: CommandRunner;
  readonly #options: OwnCodeLaunchOptions;

  private constructor(runner: CommandRunner, options: OwnCodeLaunchOptions) {
    this.#runner = runner;
    this.#options = options;
  }

  static withEpoch(storage: ControllerStorage, epoch: number, options: OwnCodeLaunchOptions = {}): OwnCodeLaunchService {
    return new OwnCodeLaunchService(new CommandRunner(storage, epoch, options), options);
  }

  async #tell(commandId: string, taskId: string, proposalId: string, stage: string, summary: string): Promise<void> {
    if (this.#options.onActivity === undefined) return;
    try { await this.#options.onActivity({ commandId, taskId, proposalId, stage, summary }); } catch { /* activity hook never undoes a transition */ }
  }

  /** Submits an immutable launch proposal for an approved own-code request and exact code revision. */
  async propose(by: Principal, command: NoActor & { requestId: string; revisionRef: string; explanation: LaunchExplanation; environment?: { agentId: string; revision: number; disposable: boolean }; replacesProposalId?: string }): Promise<{ id: string; replayed: boolean }> {
    onlyKnown(command, ["commandId", "requestId", "revisionRef", "explanation", "environment", "replacesProposalId"]);
    if (by.kind !== "agent" && by.kind !== "owner") throw new DomainError("forbidden", `${by.id} may not submit a launch proposal`);
    const requestId = typeof command.requestId === "string" && REQUEST_ID.test(command.requestId) ? command.requestId : invalid("requestId", "is not an own-code request ID");
    const revisionRef = typeof command.revisionRef === "string" && REVISION_REF.test(command.revisionRef) ? command.revisionRef : invalid("revisionRef", "must be a 40-character lower-case hex commit revision");
    const explanation = checkExplanation(command.explanation);
    let environment: LaunchEnvironmentRef | undefined;
    if (command.environment !== undefined) {
      const raw = command.environment as unknown;
      if (raw === null || typeof raw !== "object" || Array.isArray(raw)) invalid("environment", "must be an object");
      const r = raw as Record<string, unknown>;
      onlyKnown(r, ["agentId", "revision", "disposable"]);
      if (r["disposable"] !== true) throw new DomainError("invalid_command", "environment.disposable: candidates must run only in a disposable environment (A08) until approved", { field: "environment.disposable" });
      environment = {
        agentId: plain(r["agentId"], "environment.agentId", 120),
        revision: whole(r["revision"], "environment.revision", 1, 1_000_000),
        disposable: true,
      };
      if (this.#options.verifyDisposableEnvironment !== undefined) {
        await this.#options.verifyDisposableEnvironment(by, environment);
      }
    }
    const replacesProposalId = command.replacesProposalId === undefined ? undefined : (typeof command.replacesProposalId === "string" && LAUNCH_ID.test(command.replacesProposalId) ? command.replacesProposalId : invalid("replacesProposalId", "is not a launch proposal ID"));
    const explanationDigest = explanationDigestOf(explanation);
    const scoped = scopedCommandId(by.id, command.commandId);
    const id = derivedId("ocl", scoped);
    let taskIdForActivity = "";
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.propose", { commandId: scoped, actor: by.id }, async () => ({
      payload: clean({ requestId, revisionRef, explanationDigest, environment, replacesProposalId }),
      build: async () => {
        const settings = await this.#settings();
        if (!settings.enabled || settings.projectId === undefined) throw new DomainError("invalid_command", OWNCODE_OFF);
        const reqFound = await this.#runner.get("owncode-request", requestId);
        const req = reqFound?.body as unknown as OwnCodeRequestBody | undefined;
        if (req === undefined || req.status !== "approved" || req.projectId !== settings.projectId || typeof req.taskId !== "string" || req.taskId === "") {
          throw new DomainError("invalid_command", `own-code request ${requestId} is not an approved request in the development project`, { field: "requestId" });
        }
        taskIdForActivity = req.taskId;
        if (replacesProposalId !== undefined) {
          const prev = (await this.#runner.get(LAUNCH_KIND, replacesProposalId))?.body as unknown as LaunchProposalBody | undefined;
          if (prev === undefined || prev.requestId !== requestId) throw new DomainError("not_found", `launch proposal ${replacesProposalId} was not found for request ${requestId}`);
          if (prev.status !== "rejected") throw new DomainError("invalid_command", `launch proposal ${replacesProposalId} is ${prev.status}; only a rejected proposal can be reopened`, { field: "replacesProposalId" });
          if (prev.explanationDigest === explanationDigest) throw new DomainError("invalid_command", "reopening a rejected launch proposal requires a changed explanation", { field: "explanation" });
        }
        const index = await this.#index();
        const kept = await this.#window(index.ids, id);
        if (kept === undefined) throw new DomainError("unavailable", `${LAUNCH_LIMITS.listed} launch proposals are listed and all are open; decide or withdraw one first`);
        const now = this.#runner.now();
        const body: LaunchProposalBody = {
          requestId, projectId: req.projectId, taskId: req.taskId, revisionRef, proposedBy: by.id,
          explanation, explanationDigest,
          ...(environment === undefined ? {} : { environment }),
          ...(replacesProposalId === undefined ? {} : { replacesProposalId }),
          status: "submitted", history: [{ at: now, by: by.id, to: "submitted" }],
        };
        const ref: AggregateRef = { kind: LAUNCH_KIND, id };
        return {
          ref, creates: true,
          changes: [{ type: "create", ref, body: clean(body) }, this.#indexChange(index, kept.ids, index.archived + kept.archived.length)],
          detail: { requestId, revisionRef },
        };
      },
    })));
    if (!result.replayed && taskIdForActivity !== "") {
      await this.#tell(`ocl-act:${id}:propose`, taskIdForActivity, id, "submitted", `${by.id} submitted launch proposal ${id} for revision ${revisionRef.slice(0, 12)}.`);
    }
    return { id: result.id, replayed: result.replayed };
  }

  /** Records an independent review of a submitted launch proposal. An agent cannot review its own proposal or one by an agent it supervises. */
  async review(by: Principal, command: NoActor & { proposalId: string; expectedRevision: number; verdict: "approved" | "changes_requested"; note: string }): Promise<{ revision: number; status: LaunchStatus }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "verdict", "note"]);
    if (by.kind !== "agent" && by.kind !== "owner") throw new DomainError("forbidden", `${by.id} may not review a launch proposal`);
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    if (command.verdict !== "approved" && command.verdict !== "changes_requested") invalid("verdict", "must be approved or changes_requested");
    const note = plain(command.note, "note", LAUNCH_LIMITS.note);
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.review", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { proposalId: id, expectedRevision: expected, verdict: command.verdict, note },
      build: async () => {
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        const b = got.body;
        if (b.status !== "submitted") throw new DomainError("invalid_command", `launch proposal ${id} is ${b.status}; only a submitted proposal is reviewed`, { field: "proposalId" });
        const req = (await this.#runner.get("owncode-request", b.requestId))?.body as unknown as OwnCodeRequestBody | undefined;
        await this.#assertIndependent(by, b.proposedBy, req?.requestedBy);
        const now = this.#runner.now();
        const to: LaunchStatus = command.verdict === "approved" ? "reviewed" : "rejected";
        const next: LaunchProposalBody = {
          ...b, status: to, review: { by: by.id, at: now, verdict: command.verdict, note },
          history: this.#history(b, now, by.id, to, note),
        };
        return { ref: { kind: LAUNCH_KIND, id }, creates: false, changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(next) }], detail: { verdict: command.verdict } };
      },
    })));
    return { revision: result.revision, status: command.verdict === "approved" ? "reviewed" : "rejected" };
  }

  /** Owner-only approval of a reviewed launch proposal, bound to its exact revisionRef. */
  async approve(by: Principal, command: NoActor & { proposalId: string; expectedRevision: number; expectedRevisionRef: string; note?: string }): Promise<{ revision: number }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "expectedRevisionRef", "note"]);
    if (by.kind !== "owner") throw new DomainError("forbidden", "only the owner may approve launching a NimbleNewt code change");
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    const expectedRevisionRef = typeof command.expectedRevisionRef === "string" && REVISION_REF.test(command.expectedRevisionRef) ? command.expectedRevisionRef : invalid("expectedRevisionRef", "must be a 40-character lower-case hex commit revision");
    const note = command.note === undefined ? undefined : plain(command.note, "note", LAUNCH_LIMITS.note);
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.approve", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: clean({ proposalId: id, expectedRevision: expected, expectedRevisionRef, note }),
      build: async () => {
        const settings = await this.#settings();
        if (!settings.enabled || settings.projectId === undefined) throw new DomainError("invalid_command", OWNCODE_OFF);
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        const b = got.body;
        if (b.status !== "reviewed") throw new DomainError("invalid_command", `launch proposal ${id} is ${b.status}; it must pass independent review before owner approval`, { field: "proposalId" });
        if (b.revisionRef !== expectedRevisionRef) throw new DomainError("stale_revision", `launch proposal ${id} is for revision ${b.revisionRef}, not ${expectedRevisionRef}`);
        const req = (await this.#runner.get("owncode-request", b.requestId))?.body as unknown as OwnCodeRequestBody | undefined;
        if (req === undefined || req.status !== "approved" || req.projectId !== settings.projectId) throw new DomainError("invalid_command", `own-code request ${b.requestId} is no longer approved`);
        const now = this.#runner.now();
        const next: LaunchProposalBody = {
          ...b, status: "approved", approvedBy: by.id, approvedAt: now, approvedRevisionRef: b.revisionRef,
          ...(note === undefined ? {} : { decisionNote: note }),
          history: this.#history(b, now, by.id, "approved", note),
        };
        return { ref: { kind: LAUNCH_KIND, id }, creates: false, changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(next) }], detail: { revisionRef: b.revisionRef } };
      },
    })));
    return { revision: result.revision };
  }

  /** Owner-only rejection of a submitted or reviewed launch proposal (may be reopened with a changed explanation). */
  async reject(by: Principal, command: NoActor & { proposalId: string; expectedRevision: number; reason: string }): Promise<{ revision: number }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "reason"]);
    if (by.kind !== "owner") throw new DomainError("forbidden", "only the owner may reject a launch proposal");
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    const reason = plain(command.reason, "reason", LAUNCH_LIMITS.note);
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.reject", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { proposalId: id, expectedRevision: expected, reason },
      build: async () => {
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        const b = got.body;
        if (b.status !== "submitted" && b.status !== "reviewed") throw new DomainError("invalid_command", `launch proposal ${id} is ${b.status}; only a submitted or reviewed proposal is rejected`, { field: "proposalId" });
        const now = this.#runner.now();
        const next: LaunchProposalBody = { ...b, status: "rejected", decisionNote: reason, history: this.#history(b, now, by.id, "rejected", reason) };
        return { ref: { kind: LAUNCH_KIND, id }, creates: false, changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(next) }], detail: {} };
      },
    })));
    return { revision: result.revision };
  }

  /** Withdraws an open launch proposal (owner may withdraw any open proposal, including an approved one; proposer may withdraw before approval). */
  async withdraw(by: Principal, command: NoActor & { proposalId: string; expectedRevision: number; reason: string }): Promise<{ revision: number }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "reason"]);
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    const reason = plain(command.reason, "reason", LAUNCH_LIMITS.note);
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.withdraw", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { proposalId: id, expectedRevision: expected, reason },
      build: async () => {
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        const b = got.body;
        const may = by.kind === "owner" || (b.proposedBy === by.id && (b.status === "submitted" || b.status === "reviewed"));
        if (!may) throw new DomainError("forbidden", `${by.id} may not withdraw launch proposal ${id}`);
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        if (b.status === "rejected" || b.status === "withdrawn") throw new DomainError("invalid_command", `launch proposal ${id} is already ${b.status}`, { field: "proposalId" });
        const now = this.#runner.now();
        const next: LaunchProposalBody = { ...b, status: "withdrawn", decisionNote: reason, history: this.#history(b, now, by.id, "withdrawn", reason) };
        return { ref: { kind: LAUNCH_KIND, id }, creates: false, changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(next) }], detail: {} };
      },
    })));
    return { revision: result.revision };
  }

  /**
   * Verifies that a launch proposal's owner approval is still valid for `currentRevisionRef` right before installation.
   * Any change to the code (`currentRevisionRef !== approvedRevisionRef`), withdrawal, feature-off, or request withdrawal invalidates it.
   */
  async verifyApproval(proposalId: string, currentRevisionRef: string): Promise<{ readonly valid: true; readonly proposalId: string; readonly revisionRef: string; readonly approvedBy: string } | { readonly valid: false; readonly reason: string }> {
    if (typeof proposalId !== "string" || !LAUNCH_ID.test(proposalId)) return { valid: false, reason: "proposalId is not a launch proposal ID" };
    if (typeof currentRevisionRef !== "string" || !REVISION_REF.test(currentRevisionRef)) return { valid: false, reason: "currentRevisionRef is not a 40-character hex commit revision" };
    const settings = await this.#settings();
    if (!settings.enabled || settings.projectId === undefined) return { valid: false, reason: "work on NimbleNewt's own code is off" };
    const got = await this.#get(proposalId);
    if (got === undefined) return { valid: false, reason: `launch proposal ${proposalId} was not found` };
    const b = got.body;
    if (b.status !== "approved" || b.approvedBy === undefined || b.approvedRevisionRef === undefined) return { valid: false, reason: `launch proposal ${proposalId} is ${b.status}, not approved` };
    if (b.approvedRevisionRef !== currentRevisionRef || b.revisionRef !== currentRevisionRef) return { valid: false, reason: `code changed: approval is bound to revision ${b.approvedRevisionRef}, not ${currentRevisionRef}` };
    const req = (await this.#runner.get("owncode-request", b.requestId))?.body as unknown as OwnCodeRequestBody | undefined;
    if (req === undefined || req.status !== "approved" || req.projectId !== settings.projectId) return { valid: false, reason: `own-code request ${b.requestId} is no longer approved` };
    return { valid: true, proposalId, revisionRef: b.approvedRevisionRef, approvedBy: b.approvedBy };
  }

  /**
   * Records an owner-authorized installation of an approved launch proposal (card B06 + K02 + X02).
   * Agents hold no authority over installation or launch; the previous revision is recorded so the
   * installation step is reversible.
   */
  async recordInstall(
    by: Principal,
    command: NoActor & { proposalId: string; expectedRevision: number; currentRevisionRef: string; previousRevisionRef: string; note?: string },
  ): Promise<{ revision: number; previousRevisionRef: string }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "currentRevisionRef", "previousRevisionRef", "note"]);
    if (by.kind !== "owner") throw new DomainError("forbidden", "only the owner may install a launch proposal; agents hold no authority over installation or launch");
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    const currentRevisionRef = typeof command.currentRevisionRef === "string" && REVISION_REF.test(command.currentRevisionRef)
      ? command.currentRevisionRef
      : invalid("currentRevisionRef", "must be a 40-character lower-case hex commit revision");
    const previousRevisionRef = typeof command.previousRevisionRef === "string" && REVISION_REF.test(command.previousRevisionRef)
      ? command.previousRevisionRef
      : invalid("previousRevisionRef", "must be a 40-character lower-case hex commit revision");
    if (previousRevisionRef === currentRevisionRef) {
      throw new DomainError("invalid_command", "previousRevisionRef must differ from currentRevisionRef so the installation is reversible", { field: "previousRevisionRef" });
    }
    const note = command.note === undefined ? undefined : plain(command.note, "note", LAUNCH_LIMITS.note);
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.install", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: clean({ proposalId: id, expectedRevision: expected, currentRevisionRef, previousRevisionRef, note }),
      build: async () => {
        const verified = await this.verifyApproval(id, currentRevisionRef);
        if (!verified.valid) throw new DomainError("invalid_command", verified.reason, { field: "proposalId" });
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        const b = got.body;
        const now = this.#runner.now();
        const installation: LaunchInstallation = {
          installedBy: by.id,
          installedAt: now,
          installedRevisionRef: currentRevisionRef,
          previousRevisionRef,
          ...(note === undefined ? {} : { note }),
        };
        const updated: LaunchProposalBody = {
          ...b,
          status: "installed",
          installation,
          history: this.#history(b, now, by.id, "installed", note),
        };
        return {
          ref: { kind: LAUNCH_KIND, id },
          creates: false,
          changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(updated) }],
          detail: { revisionRef: currentRevisionRef, previousRevisionRef },
        };
      },
    })));
    return { revision: result.revision, previousRevisionRef };
  }

  /**
   * Records an owner-authorized rollback of an installed launch proposal back to its recorded
   * previous revision (card B06 + K02).
   */
  async recordRollback(
    by: Principal,
    command: NoActor & { proposalId: string; expectedRevision: number; expectedPreviousRevisionRef: string; note?: string },
  ): Promise<{ revision: number; restoredRevisionRef: string }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "expectedPreviousRevisionRef", "note"]);
    if (by.kind !== "owner") throw new DomainError("forbidden", "only the owner may roll back an installed launch proposal");
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    const expectedPrev = typeof command.expectedPreviousRevisionRef === "string" && REVISION_REF.test(command.expectedPreviousRevisionRef)
      ? command.expectedPreviousRevisionRef
      : invalid("expectedPreviousRevisionRef", "must be a 40-character lower-case hex commit revision");
    const note = command.note === undefined ? undefined : plain(command.note, "note", LAUNCH_LIMITS.note);
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.rollback", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: clean({ proposalId: id, expectedRevision: expected, expectedPreviousRevisionRef: expectedPrev, note }),
      build: async () => {
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        const b = got.body;
        if (b.status !== "installed" || b.installation === undefined) {
          throw new DomainError("invalid_command", `launch proposal ${id} is ${b.status}, not installed`, { field: "proposalId" });
        }
        if (b.installation.previousRevisionRef !== expectedPrev) {
          throw new DomainError("stale_revision", `recorded previous revision is ${b.installation.previousRevisionRef}, not ${expectedPrev}`);
        }
        const now = this.#runner.now();
        const installation: LaunchInstallation = {
          ...b.installation,
          rolledBackBy: by.id,
          rolledBackAt: now,
          ...(note === undefined ? {} : { rollbackNote: note }),
        };
        const updated: LaunchProposalBody = {
          ...b,
          status: "rolled_back",
          installation,
          history: this.#history(b, now, by.id, "rolled_back", note),
        };
        return {
          ref: { kind: LAUNCH_KIND, id },
          creates: false,
          changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(updated) }],
          detail: { restoredRevisionRef: expectedPrev, fromRevisionRef: b.installation.installedRevisionRef },
        };
      },
    })));
    return { revision: result.revision, restoredRevisionRef: expectedPrev };
  }

  /** Owner asks a clarifying question about a launch proposal (card B06 + C09). */
  async askQuestion(
    owner: Principal,
    command: NoActor & { proposalId: string; expectedRevision: number; question: string },
  ): Promise<{ questionId: string; revision: number }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "question"]);
    if (owner.kind !== "owner") throw new DomainError("forbidden", "only the owner may ask questions on a launch proposal");
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    const question = plain(command.question, "question", LAUNCH_LIMITS.note);
    const scoped = scopedCommandId(owner.id, command.commandId);
    const questionId = derivedId("inq", scoped);
    let taskIdForActivity = "";
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.ask", { commandId: scoped, actor: owner.id }, async () => ({
      payload: { proposalId: id, expectedRevision: expected, questionId, question },
      build: async () => {
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        const b = got.body;
        taskIdForActivity = b.taskId;
        const existing = b.questions ?? [];
        if (existing.length >= 25) throw new DomainError("invalid_command", "at most 25 questions per launch proposal");
        const now = this.#runner.now();
        const next: LaunchProposalBody = {
          ...b,
          questions: [...existing, { id: questionId, askedBy: owner.id, askedAt: now, question }],
        };
        return {
          ref: { kind: LAUNCH_KIND, id },
          creates: false,
          changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(next) }],
          detail: { questionId },
        };
      },
    })));
    if (!result.replayed && taskIdForActivity !== "") {
      await this.#tell(`ocl-act:${id}:ask:${questionId}`, taskIdForActivity, id, "question", `${owner.id} asked a question on launch proposal ${id}.`);
    }
    return { questionId, revision: result.revision };
  }

  /** Proposer, reviewer, or owner answers a question asked on a launch proposal (card B06 + C09). */
  async answerQuestion(
    by: Principal,
    command: NoActor & { proposalId: string; expectedRevision: number; questionId: string; answer: string },
  ): Promise<{ revision: number }> {
    onlyKnown(command, ["commandId", "proposalId", "expectedRevision", "questionId", "answer"]);
    const id = this.#id(command.proposalId);
    const expected = checkRevision(command.expectedRevision);
    const questionId = plain(command.questionId, "questionId", 60);
    const answer = plain(command.answer, "answer", LAUNCH_LIMITS.field);
    let taskIdForActivity = "";
    const result = await this.#retrying(() => this.#runner.command("owncode.launch.answer", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { proposalId: id, expectedRevision: expected, questionId, answer },
      build: async () => {
        const got = await this.#get(id);
        if (got === undefined) throw new DomainError("not_found", `launch proposal ${id} was not found`);
        const b = got.body;
        if (by.kind !== "owner" && by.id !== b.proposedBy && by.id !== b.review?.by) {
          throw new DomainError("forbidden", `${by.id} may not answer questions on launch proposal ${id}`);
        }
        if (got.found.revision !== expected) throw new DomainError("stale_revision", `launch proposal ${id} is at revision ${got.found.revision}, not ${expected}`, { currentRevision: got.found.revision });
        taskIdForActivity = b.taskId;
        const existing = b.questions ?? [];
        const idx = existing.findIndex((q) => q.id === questionId);
        if (idx === -1) throw new DomainError("not_found", `question ${questionId} was not found on launch proposal ${id}`);
        const now = this.#runner.now();
        const questions = existing.map((q, i) => (i === idx ? { ...q, answeredBy: by.id, answeredAt: now, answer } : q));
        const next: LaunchProposalBody = { ...b, questions };
        return {
          ref: { kind: LAUNCH_KIND, id },
          creates: false,
          changes: [{ type: "update", ref: { kind: LAUNCH_KIND, id }, expectedRevision: got.found.revision, body: clean(next) }],
          detail: { questionId },
        };
      },
    })));
    if (!result.replayed && taskIdForActivity !== "") {
      await this.#tell(`ocl-act:${id}:answer:${questionId}`, taskIdForActivity, id, "answer", `${by.id} answered question ${questionId} on launch proposal ${id}.`);
    }
    return { revision: result.revision };
  }

  /** Reads one launch proposal (owner, proposer, reviewer, or requester of the underlying own-code request). */
  async get(viewer: Principal, proposalId: string): Promise<View<LaunchProposalBody> | undefined> {
    if (typeof proposalId !== "string" || !LAUNCH_ID.test(proposalId)) return undefined;
    const found = await this.#runner.get(LAUNCH_KIND, proposalId);
    if (found === undefined) return undefined;
    const b = found.body as unknown as LaunchProposalBody;
    if (viewer.kind === "owner" || b.proposedBy === viewer.id || b.review?.by === viewer.id) return view<LaunchProposalBody>(found);
    const req = (await this.#runner.get("owncode-request", b.requestId))?.body as unknown as OwnCodeRequestBody | undefined;
    return req?.requestedBy === viewer.id ? view<LaunchProposalBody>(found) : undefined;
  }

  /** Lists launch proposals, oldest first, paged (owner sees all; an agent sees its own proposals). */
  async list(viewer: Principal, page: { afterId?: string; limit?: number; status?: string } = {}): Promise<{ items: View<LaunchProposalBody>[]; next?: string; archived?: number }> {
    const limit = page.limit === undefined ? 20 : whole(page.limit, "limit", 1, LAUNCH_LIMITS.page);
    const status = page.status === undefined ? undefined : ((LAUNCH_STATUSES as readonly string[]).includes(page.status) ? page.status : invalid("status", `must be one of ${LAUNCH_STATUSES.join(", ")}`));
    const index = await this.#index();
    const start = page.afterId === undefined ? 0 : index.ids.indexOf(page.afterId) + 1;
    if (page.afterId !== undefined && start === 0) invalid("afterId", "is not in the list");
    const items: View<LaunchProposalBody>[] = [];
    let pos = start;
    for (; pos < index.ids.length && items.length < limit; pos++) {
      const got = await this.get(viewer, index.ids[pos]!);
      if (got !== undefined && (status === undefined || got.status === status)) items.push(got);
    }
    return { items, ...(pos < index.ids.length ? { next: index.ids[pos - 1]! } : {}), ...(index.archived > 0 ? { archived: index.archived } : {}) };
  }

  /** Enforces B06 independent review: an agent cannot review its own proposal, the requester's proposal, or any proposal by an agent it supervises (directly or transitively). */
  async #assertIndependent(reviewer: Principal, proposedBy: string, requestedBy?: string): Promise<void> {
    if (reviewer.kind === "owner") return;
    if (reviewer.id === proposedBy || (requestedBy !== undefined && reviewer.id === requestedBy)) {
      throw new DomainError("forbidden", `${reviewer.id} cannot independently review its own launch proposal`);
    }
    const reviewerAgent = agentIdFromPrincipal(reviewer.id);
    if (reviewerAgent === undefined) return;
    const subjects = [agentIdFromPrincipal(proposedBy), requestedBy === undefined ? undefined : agentIdFromPrincipal(requestedBy)].filter((x): x is string => x !== undefined);
    for (const subject of subjects) {
      if (await this.#supervises(reviewerAgent, subject)) {
        throw new DomainError("forbidden", `${reviewer.id} supervises agent:${subject} and cannot satisfy independent review of its launch proposal`);
      }
    }
  }

  async #supervises(candidateSupervisor: string, subjectAgent: string): Promise<boolean> {
    const visited = new Set<string>([subjectAgent]);
    let current: string | undefined = subjectAgent;
    for (let depth = 0; depth < LAUNCH_LIMITS.maxSupervisionDepth && current !== undefined; depth++) {
      const rec = (await this.#runner.get("agent", current))?.body as { supervisorId?: unknown } | undefined;
      const sup = typeof rec?.supervisorId === "string" && rec.supervisorId !== "" ? rec.supervisorId : undefined;
      if (sup === undefined) return false;
      if (sup === candidateSupervisor) return true;
      if (visited.has(sup)) return false;
      visited.add(sup);
      current = sup;
    }
    return false;
  }

  async #settings(): Promise<OwnCodeSettings> {
    const found = await this.#runner.get(SETTINGS_REF.kind, SETTINGS_REF.id);
    const b = found?.body as unknown as OwnCodeSettings | undefined;
    return b ?? { enabled: false, history: [] };
  }

  async #get(id: string): Promise<{ found: { revision: number }; body: LaunchProposalBody } | undefined> {
    const found = await this.#runner.get(LAUNCH_KIND, id);
    return found === undefined ? undefined : { found, body: found.body as unknown as LaunchProposalBody };
  }

  #id(value: unknown): string { return typeof value === "string" && LAUNCH_ID.test(value) ? value : invalid("proposalId", "is not a launch proposal ID"); }
  #history(b: LaunchProposalBody, at: string, by: string, to: LaunchStatus, note?: string): LaunchProposalBody["history"] {
    return [...b.history, { at, by, to, ...(note === undefined ? {} : { note }) }].slice(-LAUNCH_LIMITS.history);
  }

  async #index(): Promise<{ ids: readonly string[]; archived: number; revision: number }> {
    const found = await this.#runner.get(LAUNCH_INDEX.kind, LAUNCH_INDEX.id);
    const b = found?.body as unknown as LaunchIndexBody | undefined;
    if (found === undefined || b === undefined) return { ids: [], archived: 0, revision: 0 };
    const archived = typeof b.archived === "number" && Number.isSafeInteger(b.archived) && b.archived >= 0 ? b.archived : 0;
    return { ids: b.ids, archived, revision: found.revision };
  }

  async #window(ids: readonly string[], add: string): Promise<{ ids: string[]; archived: string[] } | undefined> {
    if (!Array.isArray(ids) || !ids.every((x) => typeof x === "string")) throw new DomainError("integrity", "the launch proposal index cannot be read");
    const need = ids.length - LAUNCH_LIMITS.listed + 1;
    const ended = new Set<string>();
    for (const x of ids.slice(Math.max(0, ids.length - LAUNCH_LIMITS.listed))) {
      if (ended.size >= need) break;
      const found = LAUNCH_ID.test(x) ? await this.#runner.get(LAUNCH_KIND, x) : undefined;
      const status = (found?.body as { status?: unknown } | undefined)?.status;
      if (found === undefined || status === "rejected" || status === "withdrawn" || status === "installed" || status === "rolled_back") ended.add(x);
    }
    return keptWindow(ids, (x) => !ended.has(x), LAUNCH_LIMITS.listed, add);
  }

  #indexChange(index: { revision: number }, ids: readonly string[], archived: number): Change {
    const body = { ids: [...ids], ...(archived > 0 ? { archived } : {}) } as unknown as JsonObject;
    return index.revision === 0 ? { type: "create", ref: LAUNCH_INDEX, body } : { type: "update", ref: LAUNCH_INDEX, expectedRevision: index.revision, body };
  }

  async #retrying<T>(run: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try { return await run(); } catch (error) {
        if (!(error instanceof DomainError) || (error.code !== "stale_revision" && error.code !== "command_conflict") || attempt >= LAUNCH_LIMITS.retries) throw error;
      }
    }
  }
}
