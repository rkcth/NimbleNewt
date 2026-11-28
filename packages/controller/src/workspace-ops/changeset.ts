import { DomainError } from "../domain/errors.js";
import { derivedId } from "../domain/ids.js";
import { onlyKnown, revision as checkRevision, type View } from "../domain/model.js";
import { CommandRunner, view, type RunnerOptions } from "../domain/runner.js";
import { scopedCommandId } from "../security/credentials.js";
import type { NoActor, Principal } from "../security/principals.js";
import { clean, invalid, plain, whole } from "../standups/shared.js";
import type { ControllerStorage, JsonObject } from "../storage/types.js";

/**
 * Multi-repository change set coordinator (card P05):
 *
 * - Records explicit `reviewOrder` across multiple repositories.
 * - Shows partial completion (`completedCount`, `failedCount`, `pendingCount`, `state: "partial"`)
 *   and is **never treated as atomic** (a failure in one repository never erases or rolls back
 *   completed PRs in earlier repositories).
 * - Resumable: `nextResumableStep` identifies the next pending or failed repository in review order.
 */
export const CHANGESET_STEP_STATUSES = ["pending", "in_progress", "completed", "failed"] as const;
export type ChangeSetStepStatus = (typeof CHANGESET_STEP_STATUSES)[number];
export const CHANGESET_STATES = ["pending", "in_progress", "partial", "completed"] as const;
export type ChangeSetState = (typeof CHANGESET_STATES)[number];

export interface ChangeSetStep {
  readonly repoId: string;
  readonly remote: string;
  readonly targetBranch: string;
  readonly order: number;
  readonly status: ChangeSetStepStatus;
  readonly prId?: string;
  readonly commitRef?: string;
  readonly error?: string;
  readonly updatedAt?: string;
}

export interface ChangeSetBody {
  readonly projectId: string;
  readonly taskId: string;
  readonly title: string;
  readonly atomic: false;
  readonly reviewOrder: readonly string[];
  readonly steps: readonly ChangeSetStep[];
  readonly state: ChangeSetState;
  readonly completedCount: number;
  readonly failedCount: number;
  readonly pendingCount: number;
  readonly createdBy: string;
  readonly createdAt: string;
}

const KIND = "external-changeset";
const CS_ID = /^xcs-[a-z2-7]{20}$/;
const PROJ_ID = /^proj-[a-z2-7]{20}$/;
const TASK_ID = /^task-[a-z2-7]{20}$/;
const PR_ID = /^epr-[a-z2-7]{20}$/;
const COMMIT_REF = /^[0-9a-f]{40}$/;

function summarize(steps: readonly ChangeSetStep[]): { state: ChangeSetState; completedCount: number; failedCount: number; pendingCount: number } {
  let completedCount = 0;
  let failedCount = 0;
  let pendingCount = 0;
  let inProgressCount = 0;
  for (const s of steps) {
    if (s.status === "completed") completedCount++;
    else if (s.status === "failed") failedCount++;
    else if (s.status === "in_progress") inProgressCount++;
    else pendingCount++;
  }
  const state: ChangeSetState =
    completedCount === steps.length ? "completed"
      : completedCount > 0 ? "partial"
        : (inProgressCount > 0 || failedCount > 0) ? "in_progress"
          : "pending";
  return { state, completedCount, failedCount, pendingCount };
}

/** Returns the next repository step to execute or retry, in recorded review order. */
export function nextResumableStep(changeset: Pick<ChangeSetBody, "steps">): ChangeSetStep | undefined {
  return [...changeset.steps]
    .sort((a, b) => a.order - b.order)
    .find((s) => s.status === "failed" || s.status === "pending");
}

export class MultiRepoChangeSetService {
  readonly #runner: CommandRunner;

  private constructor(runner: CommandRunner) { this.#runner = runner; }

  static withEpoch(storage: ControllerStorage, epoch: number, options: RunnerOptions = {}): MultiRepoChangeSetService {
    return new MultiRepoChangeSetService(new CommandRunner(storage, epoch, options));
  }

  /** Creates a non-atomic multi-repository change set with an explicit review order. */
  async create(
    by: Principal,
    command: NoActor & {
      projectId: string;
      taskId: string;
      title: string;
      steps: readonly { repoId: string; remote: string; targetBranch: string; order: number }[];
    },
  ): Promise<{ id: string; reviewOrder: readonly string[]; revision: number }> {
    onlyKnown(command, ["commandId", "projectId", "taskId", "title", "steps"]);
    if (by.kind !== "owner" && by.kind !== "agent") throw new DomainError("forbidden", `${by.id} may not create a change set`);
    const projectId = typeof command.projectId === "string" && PROJ_ID.test(command.projectId) ? command.projectId : invalid("projectId", "is not a project ID");
    const taskId = typeof command.taskId === "string" && TASK_ID.test(command.taskId) ? command.taskId : invalid("taskId", "is not a task ID");
    const title = plain(command.title, "title", 240);
    if (!Array.isArray(command.steps) || command.steps.length < 2 || command.steps.length > 20) {
      invalid("steps", "must list 2 to 20 repositories");
    }
    const seenRepos = new Set<string>();
    const seenOrders = new Set<number>();
    const steps: ChangeSetStep[] = command.steps.map((raw, i) => {
      if (raw === null || typeof raw !== "object" || Array.isArray(raw)) invalid(`steps[${i}]`, "must be an object");
      onlyKnown(raw as Record<string, unknown>, ["repoId", "remote", "targetBranch", "order"]);
      const repoId = plain(raw.repoId, `steps[${i}].repoId`, 120);
      if (seenRepos.has(repoId)) invalid(`steps[${i}].repoId`, `duplicate repository ${repoId}`);
      seenRepos.add(repoId);
      const order = whole(raw.order, `steps[${i}].order`, 1, 100);
      if (seenOrders.has(order)) invalid(`steps[${i}].order`, `duplicate review order ${order}`);
      seenOrders.add(order);
      return {
        repoId,
        remote: plain(raw.remote, `steps[${i}].remote`, 200),
        targetBranch: plain(raw.targetBranch, `steps[${i}].targetBranch`, 200),
        order,
        status: "pending" as const,
      };
    }).sort((a, b) => a.order - b.order);

    const reviewOrder = steps.map((s) => s.repoId);
    const scoped = scopedCommandId(by.id, command.commandId);
    const id = derivedId("xcs", scoped);
    const result = await this.#runner.command("external.changeset.create", { commandId: scoped, actor: by.id }, async () => ({
      payload: clean({ projectId, taskId, title, reviewOrder }),
      build: async () => {
        const now = this.#runner.now();
        const body: ChangeSetBody = {
          projectId,
          taskId,
          title,
          atomic: false,
          reviewOrder,
          steps,
          ...summarize(steps),
          createdBy: by.id,
          createdAt: now,
        };
        return {
          ref: { kind: KIND, id },
          creates: true,
          changes: [{ type: "create", ref: { kind: KIND, id }, body: clean(body) }],
          detail: { projectId, taskId, repos: reviewOrder.length },
        };
      },
    }));
    return { id, reviewOrder, revision: result.revision };
  }

  /** Updates one repository's progress in the change set, preserving partial completion honestly for resumption. */
  async recordStep(
    by: Principal,
    command: NoActor & {
      changesetId: string;
      expectedRevision: number;
      repoId: string;
      status: ChangeSetStepStatus;
      prId?: string;
      commitRef?: string;
      error?: string;
    },
  ): Promise<{ state: ChangeSetState; revision: number }> {
    onlyKnown(command, ["commandId", "changesetId", "expectedRevision", "repoId", "status", "prId", "commitRef", "error"]);
    if (by.kind !== "owner" && by.kind !== "agent") throw new DomainError("forbidden", `${by.id} may not update a change set`);
    const id = typeof command.changesetId === "string" && CS_ID.test(command.changesetId) ? command.changesetId : invalid("changesetId", "is not a change set ID");
    const expected = checkRevision(command.expectedRevision);
    const repoId = plain(command.repoId, "repoId", 120);
    if (!(CHANGESET_STEP_STATUSES as readonly string[]).includes(command.status)) {
      invalid("status", `must be one of ${CHANGESET_STEP_STATUSES.join(", ")}`);
    }
    const prId = command.prId === undefined ? undefined : (typeof command.prId === "string" && PR_ID.test(command.prId) ? command.prId : invalid("prId", "is not an external PR ID"));
    const commitRef = command.commitRef === undefined ? undefined : (typeof command.commitRef === "string" && COMMIT_REF.test(command.commitRef) ? command.commitRef : invalid("commitRef", "must be a 40-character lower-case hex commit SHA"));
    const errorText = command.error === undefined ? undefined : plain(command.error, "error", 500);

    let nextState: ChangeSetState = "pending";
    const result = await this.#runner.command("external.changeset.step", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: clean({ changesetId: id, expectedRevision: expected, repoId, status: command.status, prId, commitRef }),
      build: async () => {
        const found = await this.#runner.get(KIND, id);
        if (found === undefined) throw new DomainError("not_found", `change set ${id} was not found`);
        if (found.revision !== expected) throw new DomainError("stale_revision", `change set ${id} is at revision ${found.revision}, not ${expected}`, { currentRevision: found.revision });
        const b = found.body as unknown as ChangeSetBody;
        const idx = b.steps.findIndex((s) => s.repoId === repoId);
        if (idx === -1) throw new DomainError("invalid_command", `repository ${repoId} is not part of change set ${id}`, { field: "repoId" });
        const now = this.#runner.now();
        const prev = b.steps[idx]!;
        const updatedStep: ChangeSetStep = {
          repoId: prev.repoId,
          remote: prev.remote,
          targetBranch: prev.targetBranch,
          order: prev.order,
          status: command.status,
          ...((prId ?? prev.prId) === undefined ? {} : { prId: prId ?? prev.prId }),
          ...((commitRef ?? prev.commitRef) === undefined ? {} : { commitRef: commitRef ?? prev.commitRef }),
          ...(command.status === "failed" && errorText !== undefined ? { error: errorText } : {}),
          updatedAt: now,
        };
        const steps = b.steps.map((s, i) => (i === idx ? updatedStep : s));
        const counts = summarize(steps);
        nextState = counts.state;
        const next: ChangeSetBody = { ...b, steps, ...counts };
        return {
          ref: { kind: KIND, id },
          creates: false,
          changes: [{ type: "update", ref: { kind: KIND, id }, expectedRevision: found.revision, body: clean(next) as JsonObject }],
          detail: { repoId, status: command.status, state: nextState },
        };
      },
    }));
    return { state: nextState, revision: result.revision };
  }

  async get(changesetId: string): Promise<View<ChangeSetBody> | undefined> {
    if (typeof changesetId !== "string" || !CS_ID.test(changesetId)) return undefined;
    const found = await this.#runner.get(KIND, changesetId);
    return found === undefined ? undefined : view<ChangeSetBody>(found);
  }
}
