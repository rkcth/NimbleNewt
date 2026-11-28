import type { IntegrationPolicyService, Landing } from "../policy/integration-policy.js";

/**
 * Main promotion gate (card P10c):
 *
 * - A project set to `main-automatic` reaches `main` with no human step once its required checks pass.
 * - An installation lock (`forbidMainAutomatic`, surfaced as `heldFrom: "main-automatic"`) blocks
 *   automatic promotion even when the project setting is `main-automatic`.
 * - Waiting for a human in `human-promotes` never stops integration-branch landing (`landingBlocked: false`).
 * - An upstream pull request (`targetKind: "upstream-pr"`) is never treated as a main promotion.
 */
export type PromotionTargetKind = "local-main" | "upstream-pr";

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
