import { DomainError } from "../domain/errors.js";
import { onlyKnown, type View } from "../domain/model.js";
import { CommandRunner, view, type RunnerOptions } from "../domain/runner.js";
import { scopedCommandId } from "../security/credentials.js";
import type { NoActor, Principal } from "../security/principals.js";
import { clean, invalid, plain, whole } from "../standups/shared.js";
import type { ControllerStorage, JsonObject } from "../storage/types.js";
import type { Activity } from "./budgets.js";

/**
 * Production (P) vs Production-Capability (PC) spend accounting, PC spend ceiling, and external
 * campaign spend limits (card B01):
 *
 * - Reflection, experiments, and monitoring are explicitly chargeable PC activities; production
 *   review remains P.
 * - Each task's `workClass` is pinned on first charge: relabeling or delegating a task never moves
 *   its spend between P and PC.
 * - A PC spend ceiling (`pcSpendCeilingMicros`) caps PC spend without blocking P spend.
 * - External campaigns have explicit spend limits (`campaignLimit`) that survive restart and refuse
 *   overspend.
 * - Unused PC capacity never creates catch-up debt and never wakes paused or suspended work.
 */
export type SpendWorkClass = "P" | "PC";

export interface WorkClassSpendBody {
  readonly pcSpendCeilingMicros: number | null;
  readonly pSpentMicros: number;
  readonly pcSpentMicros: number;
  readonly byActivity: Readonly<Record<string, number>>;
  readonly taskPins: Readonly<Record<string, SpendWorkClass>>;
  readonly updatedAt: string;
}

export interface CampaignLimitBody {
  readonly campaignId: string;
  readonly maxCostMicros: number;
  readonly spentMicros: number;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

const SPEND_REF = { kind: "workclass-spend", id: "installation" } as const;
const CAMPAIGN_KIND = "campaign-spend";
const CAMPAIGN_ID = /^[a-z0-9][a-z0-9._-]{1,79}$/;
const MAX_MICROS = 1e15;

/**
 * Unused PC quota never wakes paused or suspended work and never accumulates catch-up debt (B01).
 */
export function allowsQuotaWake(state: { readonly paused: boolean; readonly suspended: boolean; readonly unmetPcSlots: number }): boolean {
  if (state.paused || state.suspended) return false;
  return false;
}

/**
 * Computes next-period PC reservation without catch-up debt: unused PC slots from prior periods
 * never carry over into extra quota (B01).
 */
export function pcAllowanceWithoutCarryover(configuredPcSlots: number, _unusedPriorSlots: number): number {
  return Math.max(0, configuredPcSlots);
}

export class WorkClassSpendService {
  readonly #runner: CommandRunner;

  private constructor(runner: CommandRunner) { this.#runner = runner; }

  static withEpoch(storage: ControllerStorage, epoch: number, options: RunnerOptions = {}): WorkClassSpendService {
    return new WorkClassSpendService(new CommandRunner(storage, epoch, options));
  }

  /** Owner sets or clears the installation PC spend ceiling (in millionths of currency). */
  async setPcCeiling(owner: Principal, command: NoActor & { pcSpendCeilingMicros: number | null }): Promise<{ revision: number }> {
    onlyKnown(command, ["commandId", "pcSpendCeilingMicros"]);
    if (owner.kind !== "owner") throw new DomainError("forbidden", "only the owner may set the PC spend ceiling");
    const cap = command.pcSpendCeilingMicros === null ? null : whole(command.pcSpendCeilingMicros, "pcSpendCeilingMicros", 0, MAX_MICROS);
    const res = await this.#runner.command("budget.pc-ceiling.set", { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { pcSpendCeilingMicros: cap },
      build: async () => {
        const cur = await this.#runner.get(SPEND_REF.kind, SPEND_REF.id);
        const prev = cur?.body as unknown as WorkClassSpendBody | undefined;
        const now = this.#runner.now();
        const next: WorkClassSpendBody = {
          pcSpendCeilingMicros: cap,
          pSpentMicros: prev?.pSpentMicros ?? 0,
          pcSpentMicros: prev?.pcSpentMicros ?? 0,
          byActivity: prev?.byActivity ?? {},
          taskPins: prev?.taskPins ?? {},
          updatedAt: now,
        };
        return {
          ref: SPEND_REF,
          creates: cur === undefined,
          changes: [cur === undefined
            ? { type: "create", ref: SPEND_REF, body: clean(next) }
            : { type: "update", ref: SPEND_REF, expectedRevision: cur.revision, body: clean(next) }],
          detail: { pcSpendCeilingMicros: cap },
        };
      },
    }));
    return { revision: res.revision };
  }

  /**
   * Charges spend to P or PC. A task's work class is pinned on first charge so relabeling or
   * delegating it cannot move spend between P and PC; production `review` always charges P;
   * `reflection`, `experiment`, and `monitoring` charge PC. Refuses PC spend past the ceiling.
   */
  async charge(
    by: Principal,
    command: NoActor & {
      taskId: string;
      workClass: SpendWorkClass;
      activity: Activity;
      costMicros: number;
    },
  ): Promise<{ billedClass: SpendWorkClass; pSpentMicros: number; pcSpentMicros: number }> {
    onlyKnown(command, ["commandId", "taskId", "workClass", "activity", "costMicros"]);
    const taskId = plain(command.taskId, "taskId", 120);
    if (command.workClass !== "P" && command.workClass !== "PC") invalid("workClass", "must be P or PC");
    const costMicros = whole(command.costMicros, "costMicros", 0, MAX_MICROS);
    let billedClass: SpendWorkClass = command.workClass;
    let pSpentMicros = 0;
    let pcSpentMicros = 0;

    await this.#runner.command("budget.workclass.charge", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { taskId, workClass: command.workClass, activity: command.activity, costMicros },
      build: async () => {
        const cur = await this.#runner.get(SPEND_REF.kind, SPEND_REF.id);
        const prev: WorkClassSpendBody = (cur?.body as unknown as WorkClassSpendBody | undefined) ?? {
          pcSpendCeilingMicros: null,
          pSpentMicros: 0,
          pcSpentMicros: 0,
          byActivity: {},
          taskPins: {},
          updatedAt: this.#runner.now(),
        };
        // Production review always remains P; reflection/experiment/monitoring are PC; otherwise a task's pinned class sticks so relabeling/delegation cannot move spend.
        const pinned = prev.taskPins[taskId];
        if (command.activity === "review" && command.workClass === "P") {
          billedClass = "P";
        } else if (command.activity === "reflection" || command.activity === "experiment" || command.activity === "monitoring") {
          billedClass = "PC";
        } else {
          billedClass = pinned ?? command.workClass;
        }
        const nextPc = prev.pcSpentMicros + (billedClass === "PC" ? costMicros : 0);
        const nextP = prev.pSpentMicros + (billedClass === "P" ? costMicros : 0);
        if (billedClass === "PC" && prev.pcSpendCeilingMicros !== null && nextPc > prev.pcSpendCeilingMicros) {
          throw new DomainError("invalid_command", `PC spend ceiling (${prev.pcSpendCeilingMicros}) would be exceeded by ${costMicros} (already spent ${prev.pcSpentMicros})`);
        }
        pSpentMicros = nextP;
        pcSpentMicros = nextPc;
        const nextByActivity = { ...prev.byActivity, [command.activity]: (prev.byActivity[command.activity] ?? 0) + costMicros };
        const nextPins = pinned === undefined ? { ...prev.taskPins, [taskId]: billedClass } : prev.taskPins;
        const next: WorkClassSpendBody = {
          pcSpendCeilingMicros: prev.pcSpendCeilingMicros,
          pSpentMicros: nextP,
          pcSpentMicros: nextPc,
          byActivity: nextByActivity,
          taskPins: nextPins,
          updatedAt: this.#runner.now(),
        };
        return {
          ref: SPEND_REF,
          creates: cur === undefined,
          changes: [cur === undefined
            ? { type: "create", ref: SPEND_REF, body: clean(next) }
            : { type: "update", ref: SPEND_REF, expectedRevision: cur.revision, body: clean(next) }],
          detail: { taskId, billedClass, activity: command.activity, costMicros },
        };
      },
    }));
    return { billedClass, pSpentMicros, pcSpentMicros };
  }

  async summary(): Promise<View<WorkClassSpendBody> | undefined> {
    const found = await this.#runner.get(SPEND_REF.kind, SPEND_REF.id);
    return found === undefined ? undefined : view<WorkClassSpendBody>(found);
  }

  /** Owner sets a spend cap for an external campaign (survives restart). */
  async setCampaignLimit(owner: Principal, command: NoActor & { campaignId: string; maxCostMicros: number }): Promise<{ revision: number }> {
    onlyKnown(command, ["commandId", "campaignId", "maxCostMicros"]);
    if (owner.kind !== "owner") throw new DomainError("forbidden", "only the owner may set an external campaign spend limit");
    const campaignId = typeof command.campaignId === "string" && CAMPAIGN_ID.test(command.campaignId) ? command.campaignId : invalid("campaignId", "must be a lower-case campaign identifier");
    const maxCostMicros = whole(command.maxCostMicros, "maxCostMicros", 0, MAX_MICROS);
    const ref = { kind: CAMPAIGN_KIND, id: campaignId };
    const res = await this.#runner.command("budget.campaign.limit", { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { campaignId, maxCostMicros },
      build: async () => {
        const cur = await this.#runner.get(ref.kind, ref.id);
        const prev = cur?.body as unknown as CampaignLimitBody | undefined;
        const next: CampaignLimitBody = {
          campaignId,
          maxCostMicros,
          spentMicros: prev?.spentMicros ?? 0,
          updatedBy: owner.id,
          updatedAt: this.#runner.now(),
        };
        return {
          ref,
          creates: cur === undefined,
          changes: [cur === undefined
            ? { type: "create", ref, body: clean(next) as JsonObject }
            : { type: "update", ref, expectedRevision: cur.revision, body: clean(next) as JsonObject }],
          detail: { campaignId, maxCostMicros },
        };
      },
    }));
    return { revision: res.revision };
  }

  /** Charges spend against an external campaign; refuses when the campaign limit would be exceeded. */
  async chargeCampaign(by: Principal, command: NoActor & { campaignId: string; costMicros: number }): Promise<{ spentMicros: number; remainingMicros: number }> {
    onlyKnown(command, ["commandId", "campaignId", "costMicros"]);
    const campaignId = typeof command.campaignId === "string" && CAMPAIGN_ID.test(command.campaignId) ? command.campaignId : invalid("campaignId", "must be a lower-case campaign identifier");
    const costMicros = whole(command.costMicros, "costMicros", 0, MAX_MICROS);
    const ref = { kind: CAMPAIGN_KIND, id: campaignId };
    let spentMicros = 0;
    let remainingMicros = 0;

    await this.#runner.command("budget.campaign.charge", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { campaignId, costMicros },
      build: async () => {
        const cur = await this.#runner.get(ref.kind, ref.id);
        const prev = cur?.body as unknown as CampaignLimitBody | undefined;
        if (cur === undefined || prev === undefined) throw new DomainError("not_found", `external campaign ${campaignId} has no spend limit configured`);
        const nextSpent = prev.spentMicros + costMicros;
        if (nextSpent > prev.maxCostMicros) {
          throw new DomainError("invalid_command", `external campaign ${campaignId} limit (${prev.maxCostMicros}) would be exceeded by ${costMicros} (already spent ${prev.spentMicros})`);
        }
        spentMicros = nextSpent;
        remainingMicros = prev.maxCostMicros - nextSpent;
        const next: CampaignLimitBody = { ...prev, spentMicros: nextSpent, updatedAt: this.#runner.now() };
        return {
          ref,
          creates: false,
          changes: [{ type: "update", ref, expectedRevision: cur.revision, body: clean(next) as JsonObject }],
          detail: { campaignId, costMicros, spentMicros: nextSpent },
        };
      },
    }));
    return { spentMicros, remainingMicros };
  }
}
