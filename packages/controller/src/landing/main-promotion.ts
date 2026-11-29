import { DomainError } from "../domain/errors.js";
import { derivedId } from "../domain/ids.js";
import { onlyKnown, revision as checkRevision, type View } from "../domain/model.js";
import { CommandRunner, view, type RunnerOptions } from "../domain/runner.js";
import type { IntegrationPolicyService, Landing } from "../policy/integration-policy.js";
import { scopedCommandId } from "../security/credentials.js";
import { allows, type NoActor, type Principal } from "../security/index.js";
import { clean, invalid, plain } from "../standups/shared.js";
import type { ControllerStorage, JsonObject } from "../storage/types.js";

/**
 * Main promotion gate & service (card P10c):
 *
 * - A project set to `main-automatic` reaches `main` with no human step once its required checks pass,
 *   using a branch-scoped grant (`integration.promote` on resource `{ kind: "branch", id: "main" }`).
 * - An installation lock (`forbidMainAutomatic`, surfaced as `heldFrom: "main-automatic"`) blocks
 *   automatic promotion even when the project setting is `main-automatic`.
 * - Waiting for a human in `human-promotes` creates a durable snapshot promotion request without
 *   holding the integrator lease (`holdsIntegratorLease: false`), so integration landing never stops.
 * - An upstream pull request (`targetKind: "upstream-pr"`) is never treated as a main promotion.
 */
export type PromotionTargetKind = "local-main" | "upstream-pr";
export const PROMOTION_STATUSES = ["awaiting_human", "promoted", "cancelled"] as const;
export type PromotionStatus = (typeof PROMOTION_STATUSES)[number];

export interface MainPromotionInput {
  readonly landing: Landing;
  readonly heldFrom?: Landing;
  readonly requiredChecks: readonly string[];
  readonly passedChecks: readonly string[];
  readonly targetKind: PromotionTargetKind;
  readonly humanApprovedBy?: string;
}

export type MainPromotionDecision =
  | { readonly action: "promote"; readonly mode: "automatic"; readonly requiresHuman: false; readonly landingBlocked: false }
  | { readonly action: "promote"; readonly mode: "human"; readonly approvedBy: string; readonly requiresHuman: true; readonly landingBlocked: false }
  | { readonly action: "wait_human"; readonly requiresHuman: true; readonly landingBlocked: false; readonly reason: string }
  | { readonly action: "wait_checks"; readonly missingChecks: readonly string[]; readonly landingBlocked: false; readonly reason: string }
  | { readonly action: "blocked_by_lock"; readonly landingBlocked: false; readonly reason: string }
  | { readonly action: "stay_on_integration"; readonly landingBlocked: false; readonly reason: string }
  | { readonly action: "refuse"; readonly landingBlocked: false; readonly reason: string };

export interface MainPromotionBody {
  readonly projectId: string;
  readonly integrationBranch: string;
  readonly targetBranch: "main";
  readonly snapshotRef: string;
  readonly passedChecks: readonly string[];
  readonly mode: "automatic" | "human";
  readonly status: PromotionStatus;
  readonly holdsIntegratorLease: false;
  readonly requestedBy: string;
  readonly requestedAt: string;
  readonly approvedBy?: string;
  readonly promotedAt?: string;
  readonly promotedRef?: string;
}

export interface MainPromotionOptions extends RunnerOptions {
  /** Optional port that advances the local `main` branch to `snapshotRef`. */
  readonly advanceMain?: (req: { readonly projectId: string; readonly snapshotRef: string; readonly targetBranch: "main" }) => Promise<{ readonly promotedRef: string }>;
  /** Optional notification hook when a `human-promotes` snapshot waits for owner approval. */
  readonly notify?: (notice: { readonly commandId: string; readonly promotionId: string; readonly projectId: string; readonly detail: string }) => Promise<void>;
}

const KIND = "main-promotion";
const PRM_ID = /^prm-[a-z2-7]{20}$/;
const PROJ_ID = /^proj-[a-z2-7]{20}$/;
const SHA = /^[0-9a-f]{40}$/;

export function evaluateMainPromotion(input: MainPromotionInput): MainPromotionDecision {
  if (input.targetKind === "upstream-pr") {
    return {
      action: "refuse",
      landingBlocked: false,
      reason: "an upstream pull request is never treated as a main promotion",
    };
  }
  if (input.heldFrom === "main-automatic") {
    return {
      action: "blocked_by_lock",
      landingBlocked: false,
      reason: "the installation lock forbids automatic promotion to main",
    };
  }
  if (input.landing === "integration-branch") {
    return {
      action: "stay_on_integration",
      landingBlocked: false,
      reason: "project lands on its integration branch only",
    };
  }
  const passed = new Set(input.passedChecks);
  const missingChecks = input.requiredChecks.filter((c) => !passed.has(c));
  if (input.landing === "main-automatic" && input.requiredChecks.length === 0) {
    return {
      action: "refuse",
      landingBlocked: false,
      reason: "main-automatic requires at least one required check before promoting to main",
    };
  }
  if (missingChecks.length > 0) {
    return {
      action: "wait_checks",
      missingChecks,
      landingBlocked: false,
      reason: `waiting for required checks before promoting to main: ${missingChecks.join(", ")}`,
    };
  }
  if (input.landing === "main-automatic") {
    return {
      action: "promote",
      mode: "automatic",
      requiresHuman: false,
      landingBlocked: false,
    };
  }
  const approver = input.humanApprovedBy?.trim();
  if (approver !== undefined && approver !== "") {
    return {
      action: "promote",
      mode: "human",
      approvedBy: approver,
      requiresHuman: true,
      landingBlocked: false,
    };
  }
  return {
    action: "wait_human",
    requiresHuman: true,
    landingBlocked: false,
    reason: "waiting for a human to promote to main; integration landing continues unblocked",
  };
}

/**
 * Evaluates P10c main-promotion decisions against a live `IntegrationPolicyService`
 * (including installation lock enforcement).
 */
export class MainPromotionGate {
  readonly #policy: IntegrationPolicyService;

  constructor(policy: IntegrationPolicyService) {
    this.#policy = policy;
  }

  async evaluate(params: {
    readonly projectId: string;
    readonly passedChecks: readonly string[];
    readonly targetKind?: PromotionTargetKind;
    readonly humanApprovedBy?: string;
  }): Promise<MainPromotionDecision> {
    const eff = await this.#policy.effectiveWithLock(params.projectId);
    return evaluateMainPromotion({
      landing: eff.landing,
      ...(eff.heldFrom === undefined ? {} : { heldFrom: eff.heldFrom }),
      requiredChecks: eff.requiredChecks,
      passedChecks: params.passedChecks,
      targetKind: params.targetKind ?? "local-main",
      ...(params.humanApprovedBy === undefined ? {} : { humanApprovedBy: params.humanApprovedBy }),
    });
  }
}

/**
 * Durable P10c main-promotion service:
 * - Enforces branch-scoped grant (`integration.promote` on `{ kind: "branch", id: "main" }`) for automatic promotion.
 * - Creates non-blocking `human-promotes` snapshot requests (`holdsIntegratorLease: false`) so waiting for a human
 *   never blocks subsequent integration landings.
 * - Refuses upstream PRs and respects the installation's `forbidMainAutomatic` lock.
 */
export class MainPromotionService {
  readonly #runner: CommandRunner;
  readonly #gate: MainPromotionGate;
  readonly #options: MainPromotionOptions;

  private constructor(runner: CommandRunner, policy: IntegrationPolicyService, options: MainPromotionOptions) {
    this.#runner = runner;
    this.#gate = new MainPromotionGate(policy);
    this.#options = options;
  }

  static withEpoch(storage: ControllerStorage, epoch: number, policy: IntegrationPolicyService, options: MainPromotionOptions = {}): MainPromotionService {
    return new MainPromotionService(new CommandRunner(storage, epoch, options), policy, options);
  }

  async promote(
    by: Principal,
    command: NoActor & {
      projectId: string;
      snapshotRef: string;
      integrationBranch: string;
      passedChecks: readonly string[];
      targetKind?: PromotionTargetKind;
    },
  ): Promise<{ id: string; status: PromotionStatus; mode: "automatic" | "human"; holdsIntegratorLease: false; promotedRef?: string; revision: number }> {
    onlyKnown(command, ["commandId", "projectId", "snapshotRef", "integrationBranch", "passedChecks", "targetKind"]);
    const projectId = typeof command.projectId === "string" && PROJ_ID.test(command.projectId) ? command.projectId : invalid("projectId", "is not a project ID");
    const snapshotRef = typeof command.snapshotRef === "string" && SHA.test(command.snapshotRef) ? command.snapshotRef : invalid("snapshotRef", "must be a 40-character lower-case hex commit SHA");
    const integrationBranch = plain(command.integrationBranch, "integrationBranch", 200);
    if (!Array.isArray(command.passedChecks) || command.passedChecks.length > 50) invalid("passedChecks", "must be a list of passed check names");
    const passedChecks = command.passedChecks.map((c, i) => plain(c, `passedChecks[${i}]`, 80));
    const targetKind = command.targetKind ?? "local-main";
    if (targetKind !== "local-main" && targetKind !== "upstream-pr") invalid("targetKind", "must be local-main or upstream-pr");

    const decision = await this.#gate.evaluate({ projectId, passedChecks, targetKind });
    if (decision.action === "refuse" || decision.action === "blocked_by_lock" || decision.action === "wait_checks" || decision.action === "stay_on_integration") {
      throw new DomainError("invalid_command", decision.reason, { field: "projectId" });
    }
    if (decision.action === "promote") {
      // Branch-scoped grant enforcement for main-automatic promotion (card P10c).
      const allowed = by.kind === "owner" || allows(by, "integration.promote.main", projectId, { resource: { kind: "branch", id: "main" } });
      if (!allowed) {
        throw new DomainError("forbidden", `${by.id} lacks the branch-scoped integration.promote.main grant for ${projectId}`);
      }
    } else if (by.kind !== "owner" && by.kind !== "agent" && by.kind !== "service") {
      throw new DomainError("forbidden", `${by.id} may not request a main promotion snapshot`);
    }

    const scoped = scopedCommandId(by.id, command.commandId);
    const id = derivedId("prm", scoped);
    const isAuto = decision.action === "promote";
    let promotedRef: string | undefined;
    if (isAuto) {
      promotedRef = this.#options.advanceMain !== undefined
        ? (await this.#options.advanceMain({ projectId, snapshotRef, targetBranch: "main" })).promotedRef
        : snapshotRef;
    }

    const res = await this.#runner.command("landing.promote", { commandId: scoped, actor: by.id }, async () => ({
      payload: clean({ projectId, snapshotRef, integrationBranch, passedChecks, mode: isAuto ? "automatic" : "human" }),
      build: async () => {
        const now = this.#runner.now();
        const body: MainPromotionBody = {
          projectId,
          integrationBranch,
          targetBranch: "main",
          snapshotRef,
          passedChecks,
          mode: isAuto ? "automatic" : "human",
          status: isAuto ? "promoted" : "awaiting_human",
          holdsIntegratorLease: false,
          requestedBy: by.id,
          requestedAt: now,
          ...(isAuto ? { promotedAt: now, ...(promotedRef === undefined ? {} : { promotedRef }) } : {}),
        };
        return {
          ref: { kind: KIND, id },
          creates: true,
          changes: [{ type: "create", ref: { kind: KIND, id }, body: clean(body) as JsonObject }],
          detail: { projectId, snapshotRef, mode: body.mode, status: body.status },
        };
      },
    }));

    if (!isAuto && !res.replayed && this.#options.notify !== undefined) {
      try {
        await this.#options.notify({
          commandId: `prm-ntf:${id}`,
          promotionId: id,
          projectId,
          detail: `Snapshot ${snapshotRef.slice(0, 12)} on ${integrationBranch} is ready for your approval to promote to main (integration landing continues).`,
        });
      } catch { /* notification failure never blocks the request */ }
    }
    return { id, status: isAuto ? "promoted" : "awaiting_human", mode: isAuto ? "automatic" : "human", holdsIntegratorLease: false, ...(promotedRef === undefined ? {} : { promotedRef }), revision: res.revision };
  }

  /** Owner approves a pending `human-promotes` snapshot request, advancing `main` to the exact snapshotRef. */
  async approveHumanPromotion(
    owner: Principal,
    command: NoActor & { promotionId: string; expectedRevision: number; expectedSnapshotRef: string },
  ): Promise<{ id: string; promotedRef: string; revision: number }> {
    onlyKnown(command, ["commandId", "promotionId", "expectedRevision", "expectedSnapshotRef"]);
    if (owner.kind !== "owner") throw new DomainError("forbidden", "only the owner may approve a human main promotion");
    const id = typeof command.promotionId === "string" && PRM_ID.test(command.promotionId) ? command.promotionId : invalid("promotionId", "is not a promotion ID");
    const expected = checkRevision(command.expectedRevision);
    const expectedSnapshotRef = typeof command.expectedSnapshotRef === "string" && SHA.test(command.expectedSnapshotRef) ? command.expectedSnapshotRef : invalid("expectedSnapshotRef", "must be a 40-character lower-case hex commit SHA");

    let promotedRef = expectedSnapshotRef;
    const res = await this.#runner.command("landing.promote.approve", { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { promotionId: id, expectedRevision: expected, expectedSnapshotRef },
      build: async () => {
        const found = await this.#runner.get(KIND, id);
        if (found === undefined) throw new DomainError("not_found", `promotion request ${id} was not found`);
        if (found.revision !== expected) throw new DomainError("stale_revision", `promotion request ${id} is at revision ${found.revision}, not ${expected}`, { currentRevision: found.revision });
        const b = found.body as unknown as MainPromotionBody;
        if (b.status !== "awaiting_human") throw new DomainError("invalid_command", `promotion request ${id} is ${b.status}, not awaiting_human`, { field: "promotionId" });
        if (b.snapshotRef !== expectedSnapshotRef) throw new DomainError("stale_revision", `promotion request ${id} is for snapshot ${b.snapshotRef}, not ${expectedSnapshotRef}`);
        if (this.#options.advanceMain !== undefined) {
          promotedRef = (await this.#options.advanceMain({ projectId: b.projectId, snapshotRef: b.snapshotRef, targetBranch: "main" })).promotedRef;
        }
        const now = this.#runner.now();
        const next: MainPromotionBody = { ...b, status: "promoted", approvedBy: owner.id, promotedAt: now, promotedRef };
        return {
          ref: { kind: KIND, id },
          creates: false,
          changes: [{ type: "update", ref: { kind: KIND, id }, expectedRevision: found.revision, body: clean(next) as JsonObject }],
          detail: { projectId: b.projectId, promotedRef },
        };
      },
    }));
    return { id, promotedRef, revision: res.revision };
  }

  async get(promotionId: string): Promise<View<MainPromotionBody> | undefined> {
    if (typeof promotionId !== "string" || !PRM_ID.test(promotionId)) return undefined;
    const found = await this.#runner.get(KIND, promotionId);
    return found === undefined ? undefined : view<MainPromotionBody>(found);
  }
}
