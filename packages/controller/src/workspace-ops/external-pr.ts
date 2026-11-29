import { DomainError } from "../domain/errors.js";
import { derivedId } from "../domain/ids.js";
import { onlyKnown, revision as checkRevision, type View } from "../domain/model.js";
import { CommandRunner, view, type RunnerOptions } from "../domain/runner.js";
import { scopedCommandId } from "../security/credentials.js";
import { allows, type NoActor, type Principal } from "../security/index.js";
import { clean, invalid, plain } from "../standups/shared.js";
import type { ControllerStorage, JsonObject } from "../storage/types.js";

/**
 * External contribution & pull-request workflow (card P05, controller slice):
 *
 * - **Separate external grants:** A local edit grant (`workspace.manage` / `workspace.edit`) never
 *   permits `external.push`, `external.pr`, or `external.merge`. Each requires its own grant (or owner).
 * - **Branch protection & CI are never bypassed:** Owner approval cannot override failing or missing
 *   CI checks or branch protection rules on merge.
 * - **Landing on `main` never pushes upstream (P05 + P10c):** Operations originating from a local
 *   main landing (`sourceOperation: "main-landing"`) are always refused here.
 * - **Accurate attribution & sign-off:** Author name/email, co-authors, and optional `Signed-off-by`
 *   (mandatory when `signOffRequired` is set) are validated and recorded on every PR.
 * - **Effect-ledger recording & revision rounds:** Every push, PR open, review-driven revision, and
 *   merge records an immutable effect-ledger entry (`eff-...`) and preserves all revision rounds.
 */
export const EXTERNAL_PR_STATUSES = ["open", "revised", "merged", "closed"] as const;
export type ExternalPrStatus = (typeof EXTERNAL_PR_STATUSES)[number];

export interface ExternalAttribution {
  readonly authorName: string;
  readonly authorEmail: string;
  readonly coAuthors?: readonly string[];
  readonly signedOffBy?: string;
}

export interface ExternalEffectEntry {
  readonly effectId: string;
  readonly operation: "push" | "pr.open" | "pr.revise" | "pr.merge";
  readonly remote: string;
  readonly branch: string;
  readonly commitRef: string;
  readonly at: string;
  readonly by: string;
  readonly externalRef?: string;
}

export interface ExternalPrRevision {
  readonly round: number;
  readonly commitRef: string;
  readonly at: string;
  readonly by: string;
  readonly addressedComments?: readonly string[];
  readonly note?: string;
}

export interface ExternalPrBody {
  readonly projectId: string;
  readonly taskId: string;
  readonly remote: string;
  readonly targetBranch: string;
  readonly sourceBranch: string;
  readonly title: string;
  readonly attribution: ExternalAttribution;
  readonly signOffRequired: boolean;
  readonly status: ExternalPrStatus;
  readonly currentCommitRef: string;
  readonly revisions: readonly ExternalPrRevision[];
  readonly effects: readonly ExternalEffectEntry[];
  readonly externalUrl?: string;
  readonly mergedBy?: string;
  readonly mergedAt?: string;
}

const KIND = "external-pr";
const PR_ID = /^epr-[a-z2-7]{20}$/;
const PROJ_ID = /^proj-[a-z2-7]{20}$/;
const TASK_ID = /^task-[a-z2-7]{20}$/;
const COMMIT_REF = /^[0-9a-f]{40}$/;
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function checkAttribution(raw: unknown, signOffRequired: boolean): ExternalAttribution {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) invalid("attribution", "must be an object");
  const r = raw as Record<string, unknown>;
  onlyKnown(r, ["authorName", "authorEmail", "coAuthors", "signedOffBy"]);
  const authorName = plain(r["authorName"], "attribution.authorName", 160);
  const authorEmail = plain(r["authorEmail"], "attribution.authorEmail", 254);
  if (!EMAIL.test(authorEmail)) invalid("attribution.authorEmail", "must be a valid email address");
  let coAuthors: string[] | undefined;
  if (r["coAuthors"] !== undefined) {
    const list = r["coAuthors"];
    if (!Array.isArray(list) || list.length > 20) invalid("attribution.coAuthors", "must be an array of at most 20 entries");
    coAuthors = (list as unknown[]).map((c, i) => plain(c, `attribution.coAuthors[${i}]`, 200));
  }
  const signedOffBy = r["signedOffBy"] === undefined ? undefined : plain(r["signedOffBy"], "attribution.signedOffBy", 200);
  if (signOffRequired && signedOffBy === undefined) {
    invalid("attribution.signedOffBy", "is required when the repository requires a sign-off");
  }
  return {
    authorName,
    authorEmail,
    ...(coAuthors === undefined ? {} : { coAuthors }),
    ...(signedOffBy === undefined ? {} : { signedOffBy }),
  };
}

function assertExternalGrant(by: Principal, action: "external.push" | "external.pr" | "external.merge", projectId: string): void {
  if (by.kind === "owner") return;
  if (by.kind !== "agent" || !allows(by, action, projectId)) {
    throw new DomainError("forbidden", `${by.id} does not hold ${action} for ${projectId}; a local edit grant does not permit push, PR or merge`);
  }
}

export interface ContributionAdapter {
  readonly pushBranch: (req: { readonly remote: string; readonly sourceBranch: string; readonly commitRef: string }) => Promise<{ readonly pushedRef: string }>;
  readonly openPr: (req: { readonly remote: string; readonly targetBranch: string; readonly sourceBranch: string; readonly commitRef: string; readonly title: string; readonly attribution: ExternalAttribution }) => Promise<{ readonly externalUrl: string }>;
  readonly revisePr: (req: { readonly externalUrl: string; readonly sourceBranch: string; readonly commitRef: string; readonly addressedComments: readonly string[] }) => Promise<void>;
  readonly readStatus?: (req: { readonly externalUrl: string }) => Promise<{ readonly branchProtectionPassed: boolean; readonly ciPassed: boolean; readonly missingChecks: readonly string[] }>;
  readonly mergePr: (req: { readonly externalUrl: string; readonly expectedCommitRef: string }) => Promise<void>;
}

export interface ExternalPrOptions extends RunnerOptions {
  /** Pluggable contribution adapter (push, open/revise/merge PR, read review & CI status). */
  readonly adapter?: ContributionAdapter;
  /** Pre-submission automated diff check (blocks unrelated files, NimbleNewt state, ignore-rule edits, secrets). */
  readonly verifyDiff?: (req: { readonly projectId: string; readonly taskId: string; readonly commitRef: string }) => Promise<{ readonly ok: boolean; readonly reason?: string }>;
  /** Effect-ledger / activity recorder for every external push, PR open/revise, and merge. */
  readonly onEffect?: (entry: { readonly commandId: string; readonly taskId: string; readonly prId: string; readonly effect: ExternalEffectEntry }) => Promise<void>;
}

export class ExternalPrService {
  readonly #runner: CommandRunner;
  readonly #options: ExternalPrOptions;

  private constructor(runner: CommandRunner, options: ExternalPrOptions) {
    this.#runner = runner;
    this.#options = options;
  }

  static withEpoch(storage: ControllerStorage, epoch: number, options: ExternalPrOptions = {}): ExternalPrService {
    return new ExternalPrService(new CommandRunner(storage, epoch, options), options);
  }

  async #recordEffect(taskId: string, prId: string, effect: ExternalEffectEntry): Promise<void> {
    if (this.#options.onEffect === undefined) return;
    try { await this.#options.onEffect({ commandId: `epr-eff:${effect.effectId}`, taskId, prId, effect }); } catch { /* best-effort observer */ }
  }

  /** Opens an external pull request after an explicit push + PR grant check, recording both as effect-ledger entries. */
  async openPr(
    by: Principal,
    command: NoActor & {
      projectId: string;
      taskId: string;
      remote: string;
      targetBranch: string;
      sourceBranch: string;
      commitRef: string;
      title: string;
      attribution: ExternalAttribution;
      signOffRequired?: boolean;
      externalUrl?: string;
      sourceOperation?: "explicit-pr" | "main-landing";
    },
  ): Promise<{ id: string; effectIds: readonly string[]; revision: number }> {
    onlyKnown(command, ["commandId", "projectId", "taskId", "remote", "targetBranch", "sourceBranch", "commitRef", "title", "attribution", "signOffRequired", "externalUrl", "sourceOperation"]);
    if (command.sourceOperation === "main-landing") {
      throw new DomainError("invalid_command", "landing on main never pushes upstream; an explicit external push or PR operation is required", { field: "sourceOperation" });
    }
    const projectId = typeof command.projectId === "string" && PROJ_ID.test(command.projectId) ? command.projectId : invalid("projectId", "is not a project ID");
    const taskId = typeof command.taskId === "string" && TASK_ID.test(command.taskId) ? command.taskId : invalid("taskId", "is not a task ID");
    assertExternalGrant(by, "external.push", projectId);
    assertExternalGrant(by, "external.pr", projectId);
    const remote = plain(command.remote, "remote", 200);
    const targetBranch = plain(command.targetBranch, "targetBranch", 200);
    const sourceBranch = plain(command.sourceBranch, "sourceBranch", 200);
    const commitRef = typeof command.commitRef === "string" && COMMIT_REF.test(command.commitRef) ? command.commitRef : invalid("commitRef", "must be a 40-character lower-case hex commit SHA");
    const title = plain(command.title, "title", 240);
    const signOffRequired = command.signOffRequired === true;
    const attribution = checkAttribution(command.attribution, signOffRequired);
    let externalUrl = command.externalUrl === undefined ? undefined : plain(command.externalUrl, "externalUrl", 400);
    if (this.#options.verifyDiff !== undefined) {
      const checked = await this.#options.verifyDiff({ projectId, taskId, commitRef });
      if (!checked.ok) {
        throw new DomainError("invalid_command", checked.reason ?? "automated diff check blocked external push/PR", { field: "commitRef" });
      }
    }
    if (this.#options.adapter !== undefined) {
      await this.#options.adapter.pushBranch({ remote, sourceBranch, commitRef });
      const opened = await this.#options.adapter.openPr({ remote, targetBranch, sourceBranch, commitRef, title, attribution });
      externalUrl = opened.externalUrl;
    }
    const scoped = scopedCommandId(by.id, command.commandId);
    const id = derivedId("epr", scoped);
    const pushEffectId = derivedId("eff", `${scoped}\0push`);
    const prEffectId = derivedId("eff", `${scoped}\0pr.open`);
    let createdEffects: ExternalEffectEntry[] = [];

    const result = await this.#runner.command("external.pr.open", { commandId: scoped, actor: by.id }, async () => ({
      payload: clean({ projectId, taskId, remote, targetBranch, sourceBranch, commitRef, title, signOffRequired }),
      build: async () => {
        const now = this.#runner.now();
        createdEffects = [
          { effectId: pushEffectId, operation: "push", remote, branch: sourceBranch, commitRef, at: now, by: by.id },
          { effectId: prEffectId, operation: "pr.open", remote, branch: targetBranch, commitRef, at: now, by: by.id, ...(externalUrl === undefined ? {} : { externalRef: externalUrl }) },
        ];
        const body: ExternalPrBody = {
          projectId,
          taskId,
          remote,
          targetBranch,
          sourceBranch,
          title,
          attribution,
          signOffRequired,
          status: "open",
          currentCommitRef: commitRef,
          revisions: [{ round: 1, commitRef, at: now, by: by.id }],
          effects: createdEffects,
          ...(externalUrl === undefined ? {} : { externalUrl }),
        };
        return {
          ref: { kind: KIND, id },
          creates: true,
          changes: [{ type: "create", ref: { kind: KIND, id }, body: clean(body) }],
          detail: { projectId, taskId, remote, pushEffectId, prEffectId },
        };
      },
    }));
    if (!result.replayed) {
      for (const eff of createdEffects) await this.#recordEffect(taskId, id, eff);
    }
    return { id, effectIds: [pushEffectId, prEffectId], revision: result.revision };
  }

  /** Records a revision pushed in response to review comments on an open PR, preserving full revision and effect history. */
  async revisePr(
    by: Principal,
    command: NoActor & {
      prId: string;
      expectedRevision: number;
      commitRef: string;
      addressedComments: readonly string[];
      note?: string;
    },
  ): Promise<{ round: number; effectId: string; revision: number }> {
    onlyKnown(command, ["commandId", "prId", "expectedRevision", "commitRef", "addressedComments", "note"]);
    const prId = typeof command.prId === "string" && PR_ID.test(command.prId) ? command.prId : invalid("prId", "is not an external PR ID");
    const expected = checkRevision(command.expectedRevision);
    const commitRef = typeof command.commitRef === "string" && COMMIT_REF.test(command.commitRef) ? command.commitRef : invalid("commitRef", "must be a 40-character lower-case hex commit SHA");
    if (!Array.isArray(command.addressedComments) || command.addressedComments.length === 0 || command.addressedComments.length > 50) {
      invalid("addressedComments", "must list 1 to 50 review comment references");
    }
    const addressedComments = command.addressedComments.map((c, i) => plain(c, `addressedComments[${i}]`, 200));
    const note = command.note === undefined ? undefined : plain(command.note, "note", 500);
    const scoped = scopedCommandId(by.id, command.commandId);
    const effectId = derivedId("eff", `${scoped}\0pr.revise`);

    let round = 0;
    const result = await this.#runner.command("external.pr.revise", { commandId: scoped, actor: by.id }, async () => ({
      payload: clean({ prId, expectedRevision: expected, commitRef, addressedComments, note }),
      build: async () => {
        const found = await this.#runner.get(KIND, prId);
        if (found === undefined) throw new DomainError("not_found", `external PR ${prId} was not found`);
        const b = found.body as unknown as ExternalPrBody;
        assertExternalGrant(by, "external.push", b.projectId);
        if (found.revision !== expected) throw new DomainError("stale_revision", `external PR ${prId} is at revision ${found.revision}, not ${expected}`, { currentRevision: found.revision });
        if (b.status !== "open" && b.status !== "revised") throw new DomainError("invalid_command", `external PR ${prId} is ${b.status} and cannot be revised`, { field: "prId" });
        if (b.currentCommitRef === commitRef) throw new DomainError("invalid_command", "commitRef must advance to a new revision", { field: "commitRef" });
        const now = this.#runner.now();
        round = b.revisions.length + 1;
        const next: ExternalPrBody = {
          ...b,
          status: "revised",
          currentCommitRef: commitRef,
          revisions: [...b.revisions, { round, commitRef, at: now, by: by.id, addressedComments, ...(note === undefined ? {} : { note }) }],
          effects: [...b.effects, { effectId, operation: "pr.revise", remote: b.remote, branch: b.sourceBranch, commitRef, at: now, by: by.id }],
        };
        return {
          ref: { kind: KIND, id: prId },
          creates: false,
          changes: [{ type: "update", ref: { kind: KIND, id: prId }, expectedRevision: found.revision, body: clean(next) }],
          detail: { round, effectId, commitRef },
        };
      },
    }));
    return { round, effectId, revision: result.revision };
  }

  /** Records a merge of an external PR. Requires explicit `external.merge` grant AND passing branch protection & CI (even for owner). */
  async recordMerge(
    by: Principal,
    command: NoActor & {
      prId: string;
      expectedRevision: number;
      expectedCommitRef: string;
      branchProtectionPassed: boolean;
      ciPassed: boolean;
      missingChecks?: readonly string[];
    },
  ): Promise<{ effectId: string; revision: number }> {
    onlyKnown(command, ["commandId", "prId", "expectedRevision", "expectedCommitRef", "branchProtectionPassed", "ciPassed", "missingChecks"]);
    const prId = typeof command.prId === "string" && PR_ID.test(command.prId) ? command.prId : invalid("prId", "is not an external PR ID");
    const expected = checkRevision(command.expectedRevision);
    const expectedCommitRef = typeof command.expectedCommitRef === "string" && COMMIT_REF.test(command.expectedCommitRef) ? command.expectedCommitRef : invalid("expectedCommitRef", "must be a 40-character lower-case hex commit SHA");
    if (command.branchProtectionPassed !== true || command.ciPassed !== true || (command.missingChecks !== undefined && command.missingChecks.length > 0)) {
      throw new DomainError("invalid_command", "owner approval does not bypass branch protection or required CI checks", { field: "ciPassed" });
    }
    const scoped = scopedCommandId(by.id, command.commandId);
    const effectId = derivedId("eff", `${scoped}\0pr.merge`);

    const result = await this.#runner.command("external.pr.merge", { commandId: scoped, actor: by.id }, async () => ({
      payload: clean({ prId, expectedRevision: expected, expectedCommitRef }),
      build: async () => {
        const found = await this.#runner.get(KIND, prId);
        if (found === undefined) throw new DomainError("not_found", `external PR ${prId} was not found`);
        const b = found.body as unknown as ExternalPrBody;
        assertExternalGrant(by, "external.merge", b.projectId);
        if (found.revision !== expected) throw new DomainError("stale_revision", `external PR ${prId} is at revision ${found.revision}, not ${expected}`, { currentRevision: found.revision });
        if (b.status !== "open" && b.status !== "revised") throw new DomainError("invalid_command", `external PR ${prId} is ${b.status}, not open`, { field: "prId" });
        if (b.currentCommitRef !== expectedCommitRef) throw new DomainError("stale_revision", `external PR ${prId} is at commit ${b.currentCommitRef}, not ${expectedCommitRef}`);
        const now = this.#runner.now();
        const next: ExternalPrBody = {
          ...b,
          status: "merged",
          mergedBy: by.id,
          mergedAt: now,
          effects: [...b.effects, { effectId, operation: "pr.merge", remote: b.remote, branch: b.targetBranch, commitRef: b.currentCommitRef, at: now, by: by.id }],
        };
        return {
          ref: { kind: KIND, id: prId },
          creates: false,
          changes: [{ type: "update", ref: { kind: KIND, id: prId }, expectedRevision: found.revision, body: clean(next) as JsonObject }],
          detail: { effectId, commitRef: b.currentCommitRef },
        };
      },
    }));
    return { effectId, revision: result.revision };
  }

  async get(prId: string): Promise<View<ExternalPrBody> | undefined> {
    if (typeof prId !== "string" || !PR_ID.test(prId)) return undefined;
    const found = await this.#runner.get(KIND, prId);
    return found === undefined ? undefined : view<ExternalPrBody>(found);
  }
}
