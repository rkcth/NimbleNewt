import { DomainError } from "../domain/errors.js";
import type { AgreedLimitsReader } from "../api/agreed-limits-settings.js";
import { derivedId } from "../domain/ids.js";
import { onlyKnown, taskId as checkTaskId, text, type TaskBody } from "../domain/model.js";
import { CommandRunner, type RunnerOptions } from "../domain/runner.js";
import { allows, inTaskScope } from "../security/access.js";
import { scopedCommandId } from "../security/credentials.js";
import type { NoActor, Principal } from "../security/principals.js";
import { redactText } from "../security/redact.js";
import { AGGREGATE_SCOPES, DEFAULT_AGGREGATE_CURRENCY, capReadable, capState, checkAggregateFields, windowStart, type AggregateBody, type AggregateScope } from "./aggregate.js";
import type { AggregateRef, Change, ControllerStorage, JsonObject } from "../storage/types.js";
import { cacheNoticeFor } from "../inference-cache/profile.js";

/** A command refused because the budget it names was closed by the owner (a reader that must tell this from other refusals, such as the dispatcher, checks for this class). */
export class BudgetClosedError extends DomainError {
  constructor(rootTaskId: string) { super("invalid_command", `budget: the budget of task ${rootTaskId} is closed; open a new one on another task`, { field: "taskId" }); }
}

/** Provider money in millionths of the tree's currency, and local compute as occupied worker-slot milliseconds. The two are never converted into each other. */
export interface Amounts { readonly costMicros: number; readonly computeMs: number }
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

interface Node {
  readonly taskId: string;
  readonly projectId: string;
  readonly parentId?: string;
  /** The principal who answers for this node and may delegate from it and decide requests made by its children. */
  readonly holder?: string;
  limit: Mutable<Amounts>;
  /** Allowance handed to children (the sum of their limits): moved out of this node, never copied. */
  delegated: Mutable<Amounts>;
  /** Held for calls sent and not yet reported. */
  reserved: Mutable<Amounts>;
  /** Held for calls whose outcome is not known; counted at the full reserved amount until someone reconciles them. */
  uncertain: Mutable<Amounts>;
  spent: Mutable<Amounts>;
  /** What was charged above what had been reserved or was available. Money already spent; it blocks further reservations. */
  overrun: Mutable<Amounts>;
  children: string[];
  openRequests: string[];
}
interface Reservation { readonly id: string; readonly taskId: string; readonly agentId?: string; readonly amounts: Amounts; readonly purpose: string; readonly activity: Activity; readonly by: string; readonly at: string; state: "open" | "uncertain"; uncertainReason?: string }
interface TreeBody { /** Set by the owner closing the budget: no further reservation, delegation, request or new money. */ closed?: boolean; readonly rootTaskId: string; readonly projectId: string; readonly currency: string; nodes: Record<string, Node>; reservations: Record<string, Reservation> }

/** What the endpoint's cache did for one call, as read from its response (cached_tokens, cache_n and prompt_n, cache_read_input_tokens). For Claude, `writtenTokens` is a subset of `computedTokens` (computed, then written to the cache), not an addition. */
export interface CacheUsage { readonly backend: string; readonly route: string; readonly cachedTokens: number; readonly computedTokens: number; readonly writtenTokens: number }
export interface CacheTotals { readonly cachedTokens: number; readonly computedTokens: number; readonly writtenTokens: number; readonly calls: number }

export type Activity = "model-call" | "background-job" | "meeting" | "supervision" | "review" | "stop-cleanup" | "reflection" | "experiment" | "monitoring";
export interface UsageEntry {
  readonly taskId?: string;
  readonly projectId?: string;
  readonly agentId?: string;
  readonly activity: Activity;
  /** `work`: attributed to the task named. `shared-overhead`: attributed to no task, under an explicit rule that is shown with every figure. */
  readonly category: "work" | "shared-overhead";
  readonly rule?: string;
  readonly costMicros: number;
  readonly computeMs: number;
  readonly currency?: string;
  /** Recorded after the owner closed the budget it was charged to: the money was spent, so it is kept, but it is shown as such. */
  readonly closed?: boolean;
  readonly reservationId?: string;
  readonly reservedCostMicros?: number;
  readonly reservedComputeMs?: number;
  /** Cache figures of the call (card C06), when the response carried them. Tokens, not money: they are never added to the cost or compute figures. */
  readonly cache?: CacheUsage;
  readonly by: string;
  readonly at: string;
}
export interface BudgetRequestBody { readonly taskId: string; readonly treeId: string; readonly requestedBy: string; readonly costMicros: number; readonly computeMs: number; readonly reason: string; readonly to: string; state: "open" | "approved" | "denied"; decidedBy?: string; decidedAt?: string; grantedCostMicros?: number; grantedComputeMs?: number; note?: string; readonly at: string }

/** What the addressee of a request for more budget is told: who asked, for which task, how much, and where it was addressed (`to` is `owner` or the delegated holder's principal). */
export interface RequestNotice { readonly requestId: string; readonly taskId: string; readonly parentTaskId?: string; readonly to: string; readonly requestedBy: string; readonly costMicros: number; readonly computeMs: number }
/** What a delegated holder is told of a request addressed to it (card R05e). The notice is filed on the parent task, the one the holder holds, else on the requesting task. */
export function holderNotice(n: RequestNotice): { purpose: string; text: string } {
  return { purpose: `budget request ${n.requestId}`, text: `${n.requestedBy} asked for more budget for task ${n.taskId} (${n.costMicros} millionths, ${n.computeMs} ms of compute). It is addressed to you: find it with budget.pending and decide it with budget.decide.` };
}
export type NotifyRequest = (notice: RequestNotice) => Promise<void>;
/** Told once per scope, window and setting revision when the owner's aggregate cap refuses a reservation. */
export interface AggregateNotice { readonly noticeId: string; readonly taskId: string; readonly scope: string; readonly scopeKey: string; readonly period: string; readonly amountMicros: number; readonly usedMicros: number; readonly wantMicros: number; readonly text: string }
interface Spent { readonly projectId?: string; readonly agentId?: string; readonly taskId?: string; readonly currency?: string; readonly costMicros: number }
/** A running-total record that cannot be read as numbers (not an object, non-numeric or negative values). It is never coerced or reset: the cap fails closed and the owner is told. */
class TotalsDamaged extends Error { constructor(readonly totalId: string, readonly revision: number) { super(`budget: running total ${totalId} is damaged`); } }
const validTotal = (body: unknown): Record<string, number> | undefined => {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return undefined;
  const by = (body as { byCurrency?: unknown }).byCurrency;
  if (by === null || typeof by !== "object" || Array.isArray(by)) return undefined;
  for (const v of Object.values(by as object)) if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return undefined;
  return by as Record<string, number>;
};
interface AggregateRefusal { readonly error: DomainError; readonly key: string; readonly notice: Omit<AggregateNotice, "noticeId" | "text"> }
export type NotifyAggregate = (notice: AggregateNotice) => Promise<void>;

export interface BudgetReport {
  readonly taskId: string;
  readonly currency: string;
  readonly holder?: string;
  readonly parentId?: string;
  readonly limit: Amounts;
  readonly delegatedToChildren: Amounts;
  readonly reservedInFlight: Amounts;
  readonly uncertain: Amounts;
  readonly spent: Amounts;
  readonly overrun: Amounts;
  /** What a new reservation or delegation could still take: the limit less everything above (never below 0). */
  readonly available: Amounts;
  /** Everything that could still turn into spending: in flight plus uncertain. Shown, not hidden, because it is not yet reconciled. */
  readonly outstanding: Amounts;
  readonly reservations: readonly { id: string; agentId?: string; costMicros: number; computeMs: number; state: "open" | "uncertain"; purpose: string; at: string; uncertainReason?: string }[];
  readonly children: readonly string[];
  readonly pendingRequests: readonly { id: string; costMicros: number; computeMs: number; to: string; reason: string }[];
  /** This task and everything delegated below it: reserved, uncertain and spent in total. */
  readonly subtree: { readonly reserved: Amounts; readonly uncertain: Amounts; readonly spent: Amounts; readonly nodes: number };
  readonly enforcement: typeof BUDGET_ENFORCEMENT;
}
export interface UsageSummary {
  readonly totals: Amounts;
  readonly byCategory: Record<string, Amounts>;
  readonly byActivity: Record<string, Amounts>;
  readonly byAgent: Record<string, Amounts>;
  readonly byTask: Record<string, Amounts>;
  readonly byProject: Record<string, Amounts>;
  /** Cache figures of the entries that reported them: all together and by backend. Entries without cache figures are not counted (unknown is not zero). */
  readonly cache: CacheTotals;
  readonly cacheByBackend: Record<string, CacheTotals>;
  /** For a backend in `cacheByBackend` whose cache support is experimental (Claude: built from documentation and simulators, never measured against the real service; Strata: read from source, never run here), the sentence that says so. Absent when none applies. */
  readonly cacheNotes?: Record<string, string>;
  readonly entries: number;
  /** True when more entries matched than the scan limit; the figures are then a lower bound. */
  readonly truncated: boolean;
  /** The rules under which shared overhead was charged, as stated by whoever charged it. */
  readonly overheadRules: readonly string[];
}

/** What the controller can and cannot promise about a spending ceiling. Shown with every report so nobody reads the figures as a provider-side guarantee. */
export const BUDGET_ENFORCEMENT = {
  controllerGate: "The controller refuses to reserve more than a task's allowance before it dispatches a call; that gate is exact for everything dispatched through it.",
  estimates: "A reservation is an estimate. A provider can charge more than was reserved, and a call already sent cannot be recalled: the excess is recorded as overrun and stops further reservations, but it has been spent.",
  providerCeiling: "A hard spending ceiling at the provider (account cap, key limit, prepaid balance) is not set, checked or enforced by the controller. How tightly the total is bounded depends on what the provider supports; without one, the bound is the sum of reservations in flight plus any overrun.",
  childOverrun: "A child's own overrun is passed up: each ancestor's handed-on figure grows by the excess, so a parent's available figure shows what its children really consumed; overrun already incurred cannot be undone by any of this.",
  other: "Work that does not go through a reservation (background jobs, meetings, supervision) is recorded when reported and cannot be refused beforehand.",
} as const;

export const BUDGET_LIMITS = { nodes: 200, depth: 8, reservations: 500, openRequestsPerTask: 5, purpose: 200, reason: 1000, rule: 300, scan: 5000, page: 200, max: 1e15 } as const;
const TREE = "budget-tree";
const LINK = "budget-link";
const ENTRY = "budget-entry";
const REQUEST = "budget-request";
const AGGREGATE = "budget-aggregate";
const AGG_NOTICE = "budget-aggregate-notice";
/** Running totals of money, kept in the same transaction as every settle, charge, reserve and release: one record per scope, scope key and window (day, month, all) for what was spent, and one per scope and key for what is held. */
const AGG_TOTAL = "budget-aggregate-total";
/** The running totals one command read for its check, by record id (undefined: absent), so the change that moves them is guarded at the revisions the check saw. */
type TotalsSeen = Map<string, Awaited<ReturnType<CommandRunner["get"]>>>;
const AGG_REASON = "budget: the owner's aggregate cap";
const PRINCIPAL = /^(?:owner|agent|host):[a-z0-9][a-z0-9-]{0,39}$/;
const ACTIVITIES: readonly Activity[] = ["model-call", "background-job", "meeting", "supervision", "review", "stop-cleanup"];
const CURRENCY = /^[A-Z]{3,8}$/;
const BACKEND_NAME = /^[a-z][a-z0-9-]{0,39}$/;
const cacheUsage = (value: unknown): CacheUsage | undefined => {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object" || Array.isArray(value)) return invalid("cache", "must be an object");
  const v = value as Record<string, unknown>;
  for (const k of Object.keys(v)) if (!["backend", "route", "cachedTokens", "computedTokens", "writtenTokens"].includes(k)) invalid(`cache.${k}`, "is not a field here");
  if (typeof v["backend"] !== "string" || !BACKEND_NAME.test(v["backend"])) invalid("cache.backend", "must be a backend kind such as llama-cpp");
  if (typeof v["route"] !== "string" || !/^[A-Za-z][A-Za-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,127}$/.test(v["route"])) invalid("cache.route", "must be provider/model");
  return { backend: v["backend"] as string, route: v["route"] as string, cachedTokens: whole(v["cachedTokens"], "cache.cachedTokens"), computedTokens: whole(v["computedTokens"], "cache.computedTokens"), writtenTokens: whole(v["writtenTokens"], "cache.writtenTokens") };
};
const zero = (): Mutable<Amounts> => ({ costMicros: 0, computeMs: 0 });
const invalid = (field: string, message: string): never => { throw new DomainError("invalid_command", `${field}: ${message}`, { field }); };
const whole = (v: unknown, field: string): number => (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= BUDGET_LIMITS.max ? (v as number) : invalid(field, "must be a whole number from 0"));
const amounts = (c: { costMicros?: unknown; computeMs?: unknown }, positive: boolean): Amounts => {
  const a = { costMicros: c.costMicros === undefined ? 0 : whole(c.costMicros, "costMicros"), computeMs: c.computeMs === undefined ? 0 : whole(c.computeMs, "computeMs") };
  if (positive && a.costMicros === 0 && a.computeMs === 0) invalid("costMicros", "give a cost, a compute time or both (more than 0)");
  return a;
};
const plain = (value: unknown, field: string, max: number): string => {
  const out = text(value, field, { min: 1, max, multiline: true });
  if (redactText(out) !== out) invalid(field, "looks like a credential or key; those are not recorded");
  return out;
};
const principalId = (v: unknown, field: string): string => (typeof v === "string" && PRINCIPAL.test(v) ? v : invalid(field, "is not a principal ID"));
const clone = <T>(v: T): T => structuredClone(v);
const sum = (...parts: Amounts[]): Amounts => parts.reduce((t, p) => ({ costMicros: t.costMicros + p.costMicros, computeMs: t.computeMs + p.computeMs }), { costMicros: 0, computeMs: 0 });
const free = (n: Node): Amounts => ({ costMicros: Math.max(0, n.limit.costMicros - n.delegated.costMicros - n.reserved.costMicros - n.uncertain.costMicros - n.spent.costMicros), computeMs: Math.max(0, n.limit.computeMs - n.delegated.computeMs - n.reserved.computeMs - n.uncertain.computeMs - n.spent.computeMs) });
/** How far a node's spending plus what it handed on is above its limit, per dimension. Holds (in flight, uncertain) are left out: they are not spending, and a hold that is later released must not leave overrun behind. `free()` still counts them, so further reservations stay blocked. */
const over = (n: Node): Amounts => ({ costMicros: Math.max(0, n.spent.costMicros + n.delegated.costMicros - n.limit.costMicros), computeMs: Math.max(0, n.spent.computeMs + n.delegated.computeMs - n.limit.computeMs) });
const increase = (after: Amounts, before: Amounts): Amounts => ({ costMicros: Math.max(0, after.costMicros - before.costMicros), computeMs: Math.max(0, after.computeMs - before.computeMs) });
const fits = (want: Amounts, have: Amounts): boolean => want.costMicros <= have.costMicros && want.computeMs <= have.computeMs;
const addTo = (target: Mutable<Amounts>, a: Amounts): void => { target.costMicros += a.costMicros; target.computeMs += a.computeMs; if (target.costMicros > BUDGET_LIMITS.max || target.computeMs > BUDGET_LIMITS.max) invalid("costMicros", "the total would be too large"); };
const subFrom = (target: Mutable<Amounts>, a: Amounts): void => { target.costMicros -= a.costMicros; target.computeMs -= a.computeMs; };
const short = (a: Amounts, have: Amounts): string => `needs ${a.costMicros} micros and ${a.computeMs} ms; ${have.costMicros} micros and ${have.computeMs} ms are available`;

/** The ID of the hold `reserve` makes for this principal and command ID (a repeat of the command finds the same hold): the dispatcher uses it to let go of a hold it may have taken for an attempt that ended meanwhile, without asking again. */
export const reservationIdFor = (principalId: string, commandId: string): string => derivedId("bgr", scopedCommandId(principalId, commandId));

/**
 * Cost and resource attribution and delegated budgets (card R05). Money (provider spend, in millionths of one currency per tree) and local compute (occupied worker-slot milliseconds)
 * are tracked as two separate figures, never converted.
 *
 * **One record per task tree.** The root's allowance and every delegated sub-allowance live in a single `budget-tree` record, so a reservation, a delegation or a decision is one guarded
 * step on the whole tree: two children asking at once for the same allowance meet a revision check, the loser reads again and finds it gone (tested). Delegating moves allowance from the parent
 * to the child (the parent's available figure falls by what the child gets), so handing work down never multiplies what may be spent.
 *
 * **Reserve, then reconcile.** The dispatcher `reserve`s before it sends a call; the reservation counts against the task's own allowance. `settle` reports the actual use, which replaces the
 * estimate (a lower actual returns the difference; a higher one is recorded as overrun and blocks further reservations). A reservation whose outcome is unknown is marked `uncertain` and is
 * held at its full amount until reconciled by `settle`. Both in-flight and uncertain amounts are shown by `report`. Each settled reservation becomes one entry in the usage ledger, which also
 * takes direct `charge`s for work that is not reserved (background jobs, meetings, supervision).
 *
 * **Attribution.** An entry names its task, agent and project. A meeting, supervision or background cost either names the work it served (then it counts against that task) or is charged as
 * shared overhead under a written rule; there is no silent default.
 *
 * **More budget.** A task that needs more asks (`requestMore`); the request goes to the holder of its parent node, or to the owner when there is none. The owner's approval adds new money to the task
 * and to every ancestor on the path; a delegated holder's approval moves allowance from its own available (it cannot create any).
 *
 * The honest limit on ceilings is in `BUDGET_ENFORCEMENT` and appears in every report.
 */
export class BudgetService {
  readonly #runner: CommandRunner;
  readonly #pause: (attempt: number) => Promise<void>;

  readonly #notify: NotifyRequest | undefined;
  readonly #notifyAggregate: NotifyAggregate | undefined;

  readonly #limits: AgreedLimitsReader | undefined;
  private constructor(runner: CommandRunner, pause: (attempt: number) => Promise<void>, notify: NotifyRequest | undefined, notifyAggregate: NotifyAggregate | undefined, limits?: AgreedLimitsReader) { this.#runner = runner; this.#pause = pause; this.#notify = notify; this.#notifyAggregate = notifyAggregate; this.#limits = limits; }

  /** `notify` tells the addressee of a new request for more budget (the owner, or the delegated holder); a failing notice never fails the request, which is stored and shown by `pending` whatever happens. */
  static withEpoch(storage: ControllerStorage, epoch: number, options: RunnerOptions & { notify?: NotifyRequest; notifyAggregate?: NotifyAggregate; agreedLimits?: AgreedLimitsReader } = {}): BudgetService {
    return new BudgetService(new CommandRunner(storage, epoch, options), options.pause ?? ((attempt) => new Promise((resolve) => setTimeout(resolve, Math.random() * Math.min(25, attempt * 2)))), options.notify, options.notifyAggregate, options.agreedLimits);
  }

  /** The owner gives a task a root allowance of its own (new money). The task must exist and not already be in a budget tree. */
  async open(owner: Principal, command: NoActor & { taskId: string; currency: string; costMicros?: number; computeMs?: number; holder?: string }): Promise<{ id: string; replayed: boolean }> {
    this.#owner(owner, "opens a budget");
    onlyKnown(command, ["commandId", "taskId", "currency", "costMicros", "computeMs", "holder"]);
    const taskId = checkTaskId(command.taskId);
    const currency = typeof command.currency === "string" && CURRENCY.test(command.currency) ? command.currency : invalid("currency", "is a currency code such as USD");
    const limit = amounts(command, false);
    const holder = command.holder === undefined ? undefined : principalId(command.holder, "holder");
    const projectId = await this.#projectOf(taskId);
    const treeRef: AggregateRef = { kind: TREE, id: taskId };
    const linkRef: AggregateRef = { kind: LINK, id: taskId };
    const result = await this.#retrying(() => this.#runner.command("budget.open", { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { taskId, currency, limit: limit as unknown as JsonObject, holder: holder ?? null },
      build: async () => {
        if ((await this.#runner.get(LINK, taskId)) !== undefined) throw new DomainError("invalid_command", "that task already has a budget", { field: "taskId" });
        const node: Node = { taskId, projectId, ...(holder === undefined ? {} : { holder }), limit: { ...limit }, delegated: zero(), reserved: zero(), uncertain: zero(), spent: zero(), overrun: zero(), children: [], openRequests: [] };
        const tree: TreeBody = { rootTaskId: taskId, projectId, currency, nodes: { [taskId]: node }, reservations: {} };
        return { ref: treeRef, creates: true, changes: [{ type: "create", ref: treeRef, body: tree as unknown as JsonObject }, { type: "create", ref: linkRef, body: { treeId: taskId } }], detail: { taskId }, contention: async () => new DomainError("stale_revision", "the budget changed meanwhile") };
      },
    })));
    return { id: result.id, replayed: result.replayed };
  }

  /**
   * Hands part of a task's allowance to another task of the same project as that task's own budget. The caller is the owner, or the holder of the parent node with `budget.manage`.
   * What the child gets leaves the parent's available figure in the same step.
   */
  async delegate(by: Principal, command: NoActor & { parentTaskId: string; childTaskId: string; costMicros?: number; computeMs?: number; holder?: string }): Promise<{ id: string; replayed: boolean }> {
    onlyKnown(command, ["commandId", "parentTaskId", "childTaskId", "costMicros", "computeMs", "holder"]);
    const parentId = checkTaskId(command.parentTaskId);
    const childId = checkTaskId(command.childTaskId);
    if (parentId === childId) invalid("childTaskId", "cannot be the parent itself");
    const give = amounts(command, true);
    const holder = command.holder === undefined ? undefined : principalId(command.holder, "holder");
    const parentLink = await this.#runner.get(LINK, parentId);
    const treeId = (parentLink?.body as unknown as { treeId: string } | undefined)?.treeId;
    const refused = (): DomainError => new DomainError("forbidden", `${by.id} may not delegate from that task's budget`);
    if (treeId === undefined) throw refused();
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    const result = await this.#retrying(() => this.#runner.command("budget.delegate", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { parentId, childId, give: give as unknown as JsonObject, holder: holder ?? null },
      build: async () => {
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        const parent = tree.nodes[parentId];
        if (parent === undefined || !this.#manages(by, parent)) throw refused();
        this.#mustBeOpen(tree);
        // Looked up only after the caller is known to hold the parent, so a caller without rights cannot tell a missing task from an existing one.
        const childTask = await this.#runner.get("task", childId);
        const childBody = childTask?.body as unknown as TaskBody | undefined;
        if (childTask === undefined || childBody === undefined) throw new DomainError("not_found", "no such task");
        if (childBody.projectId !== tree.projectId) invalid("childTaskId", "must be a task of the same project");
        // A finished task is given nothing (card H10 review): an allowance handed to a task already cancelled would stay there with no one to spend or take it back. The task's revision is
        // checked in the same step, so a cancel that lands meanwhile makes this delegation look again and be refused, and an allowance is never handed to a cancelled task.
        if (childBody.state === "done" || childBody.state === "cancelled") invalid("childTaskId", `a ${childBody.state} task is given no allowance`);
        // Nor does a finished task hand any on: what a cancelled parent was given is not spent by a child made after it ended (checked on its revision in the same step too).
        const parentTask = await this.#runner.get("task", parentId);
        const parentState = (parentTask?.body as unknown as TaskBody | undefined)?.state;
        if (parentState === "done" || parentState === "cancelled") invalid("parentTaskId", `a ${parentState} task hands on no allowance`);
        if ((await this.#runner.get(LINK, childId)) !== undefined) invalid("childTaskId", "already has a budget");
        if (Object.keys(tree.nodes).length >= BUDGET_LIMITS.nodes) invalid("childTaskId", `a budget tree has at most ${BUDGET_LIMITS.nodes} tasks`);
        if (this.#depth(tree, parentId) + 1 > BUDGET_LIMITS.depth) invalid("childTaskId", `a budget tree is at most ${BUDGET_LIMITS.depth} levels deep`);
        const have = free(parent);
        if (!fits(give, have)) throw new DomainError("invalid_command", `budget: the parent cannot give that (${short(give, have)})`, { field: "costMicros" });
        // A limit of 0 states none, so a child given nothing of a dimension its parent is limited in would spend it without any limit (card H10): it must be given some of each.
        for (const k of ["costMicros", "computeMs"] as const) if (parent.limit[k] > 0 && give[k] === 0) invalid(k, `the parent's ${k === "costMicros" ? "cost" : "compute time"} is limited, so the child must be given some of it (a child given none would have no limit)`);
        addTo(parent.delegated, give);
        parent.children.push(childId);
        tree.nodes[childId] = { taskId: childId, projectId: tree.projectId, parentId, ...(holder === undefined ? {} : { holder }), limit: { ...give }, delegated: zero(), reserved: zero(), uncertain: zero(), spent: zero(), overrun: zero(), children: [], openRequests: [] };
        const link: AggregateRef = { kind: LINK, id: childId };
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }, { type: "create", ref: link, body: { treeId } }, { type: "check", ref: { kind: "task", id: childId }, expectedRevision: childTask.revision }, ...(parentTask === undefined ? [] : [{ type: "check" as const, ref: { kind: "task", id: parentId }, expectedRevision: parentTask.revision }])], detail: { parentId, childId, ...give }, contention: async () => new DomainError("stale_revision", "the budget or the child task changed meanwhile") };
      },
    })));
    return { id: result.id, replayed: result.replayed };
  }

  /** The owner adds new money to a task and, so that nobody's available figure falls, to each ancestor above it. */
  async raise(owner: Principal, command: NoActor & { taskId: string; costMicros?: number; computeMs?: number }): Promise<void> {
    this.#owner(owner, "adds budget");
    onlyKnown(command, ["commandId", "taskId", "costMicros", "computeMs"]);
    await this.#raise(owner, command, undefined);
  }

  /**
   * Carries out a budget raise that was agreed elsewhere (a meeting decision, card M02e), as the controller's own service identity: the owner agreed to it, or the approval policy let its class through (the profile, with a
   * specific setting overriding it; owner decision 2026-10-30). It adds exactly the amounts the decision named to the task it named, nothing else, and records who agreed and how in the command's detail.
   */
  async raiseAgreed(by: Principal, command: NoActor & { taskId: string; costMicros?: number; computeMs?: number; decisionId: string; agreedBy: string }): Promise<void> {
    if (by.kind !== "service" && by.kind !== "owner") throw new DomainError("forbidden", `${by.id} is not the controller; an agreed raise is carried out by the controller`);
    onlyKnown(command, ["commandId", "taskId", "costMicros", "computeMs", "decisionId", "agreedBy"]);
    if (typeof command.decisionId !== "string" || command.decisionId.length < 1 || command.decisionId.length > 120) throw new DomainError("invalid_command", "decisionId: must name the decision", { field: "decisionId" });
    if (typeof command.agreedBy !== "string" || !/^(owner:[a-z0-9-]{1,60}|policy:[a-z0-9.-]{1,60}|steward:[a-z0-9.-]{1,60})$/.test(command.agreedBy)) throw new DomainError("invalid_command", "agreedBy: must be the owner, the policy or the steward agent that let it through", { field: "agreedBy" });
    // Checked inside the command, after the runner has looked for a record of this very command: a raise that was already made is answered as made even if the owner has since lowered the ceiling (a replay after a crash must not be refused).
    const ceiling = async (): Promise<void> => {
      if (!command.agreedBy.startsWith("policy:") && !command.agreedBy.startsWith("steward:")) return;
      // No ceiling unless the owner set one (owner decision 2026-10-30). A setting that cannot be read refuses the raise.
      const limits = this.#limits === undefined ? {} : await this.#limits();
      if (limits.raiseMaxCostMicros !== undefined && (command.costMicros ?? 0) > limits.raiseMaxCostMicros) throw new DomainError("invalid_command", `costMicros: a raise carried out by policy is at most ${limits.raiseMaxCostMicros}, the ceiling the owner set; a larger one needs the owner's agreement`, { field: "costMicros" });
      if (limits.raiseMaxComputeMs !== undefined && (command.computeMs ?? 0) > limits.raiseMaxComputeMs) throw new DomainError("invalid_command", `computeMs: a raise carried out by policy is at most ${limits.raiseMaxComputeMs}, the ceiling the owner set; a larger one needs the owner's agreement`, { field: "computeMs" });
    };
    await this.#raise(by, command, { decisionId: command.decisionId, agreedBy: command.agreedBy }, ceiling);
  }

  async #raise(owner: Principal, command: NoActor & { taskId: string; costMicros?: number; computeMs?: number }, agreement: { decisionId: string; agreedBy: string } | undefined, precheck?: () => Promise<void>): Promise<void> {
    const taskId = checkTaskId(command.taskId);
    const add = amounts(command, true);
    const treeId = await this.#treeIdOf(taskId, () => new DomainError("not_found", "that task has no budget"));
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    await this.#retrying(() => this.#runner.command("budget.raise", { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { taskId, add: add as unknown as JsonObject },
      build: async () => {
        if (precheck !== undefined) await precheck();
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        this.#grow(tree, taskId, add);
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }], detail: { taskId, ...add, ...(agreement === undefined ? {} : { agreed: agreement as unknown as JsonObject }) } };
      },
    })));
  }

  /**
   * The owner closes a task's budget (its root): nothing more may be reserved, delegated, requested or added to it, and it no longer counts as an open tree. Spending already recorded stays in the ledger and in reports.
   * Refused while a reservation is open or uncertain (settle or release those first) so no call is left without its allowance. Closing twice is the same as closing once. Owner only; it cannot be undone (open a budget on another task).
   */
  async close(owner: Principal, command: NoActor & { taskId: string }): Promise<void> {
    this.#owner(owner, "closes a budget");
    onlyKnown(command, ["commandId", "taskId"]);
    const taskId = checkTaskId(command.taskId);
    const treeId = await this.#treeIdOf(taskId, () => new DomainError("not_found", "that task has no budget"));
    if (treeId !== taskId) invalid("taskId", "only the task a budget was opened on can close it; this task's allowance belongs to a larger budget");
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    if ((await this.#tree(treeId)).body.closed === true) return;
    await this.#retrying(() => this.#runner.command("budget.close", { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { taskId },
      build: async () => {
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        if (Object.keys(tree.reservations).length > 0) invalid("taskId", "budget: calls are still holding allowance in this budget; settle or release them first");
        for (const n of Object.values(tree.nodes)) if (n.openRequests.length > 0) invalid("taskId", "budget: requests for more budget are still open; decide them first");
        tree.closed = true;
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }], detail: { taskId } };
      },
    })));
  }

  /** Takes back what a finished child has not used: its limit falls to what it has spent, holds and handed on, and the parent's available figure rises by the difference. */
  async reclaim(by: Principal, command: NoActor & { taskId: string }): Promise<Amounts> {
    onlyKnown(command, ["commandId", "taskId"]);
    const taskId = checkTaskId(command.taskId);
    const treeId = await this.#treeIdOf(taskId, () => new DomainError("forbidden", `${by.id} may not reclaim from that task's budget`));
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    let returned: Amounts = { costMicros: 0, computeMs: 0 };
    await this.#retrying(() => this.#runner.command("budget.reclaim", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { taskId },
      build: async () => {
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        const node = tree.nodes[taskId];
        const parent = node?.parentId === undefined ? undefined : tree.nodes[node.parentId];
        if (node === undefined || parent === undefined || !this.#manages(by, parent)) throw new DomainError("forbidden", `${by.id} may not reclaim from that task's budget`);
        returned = free(node);
        subFrom(node.limit, returned);
        subFrom(parent.delegated, returned);
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }], detail: { taskId, ...returned } };
      },
    })));
    return returned;
  }

  /**
   * Reserves an estimate against a task's own allowance before a call is dispatched. Refused (`invalid_command`, field `costMicros`, message beginning "budget:") when the task cannot cover it
   * or when earlier overrun has used it up; the dispatcher then waits or calls `requestMore`. A task with no budget is `not_found`: whether to dispatch it anyway is the dispatcher's policy.
   */
  async reserve(by: Principal, command: NoActor & { taskId: string; costMicros?: number; computeMs?: number; agentId?: string; purpose: string; activity?: Activity }): Promise<{ id: string; replayed: boolean }> {
    this.#dispatcher(by);
    onlyKnown(command, ["commandId", "taskId", "costMicros", "computeMs", "agentId", "purpose", "activity"]);
    const activity: Activity = command.activity === undefined ? "model-call" : ACTIVITIES.includes(command.activity) ? command.activity : invalid("activity", `must be one of ${ACTIVITIES.join(", ")}`);
    const taskId = checkTaskId(command.taskId);
    const want = amounts(command, true);
    const agentId = command.agentId === undefined ? undefined : principalId(command.agentId, "agentId");
    const purpose = plain(command.purpose, "purpose", BUDGET_LIMITS.purpose);
    const treeId = await this.#treeIdOf(taskId, () => new DomainError("not_found", "that task has no budget"));
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    const id = reservationIdFor(by.id, command.commandId);
    let refused: AggregateRefusal | undefined;
    let result: Awaited<ReturnType<CommandRunner["command"]>>;
    try { result = await this.#retrying(() => this.#runner.command("budget.reserve", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { taskId, want: want as unknown as JsonObject, agentId: agentId ?? null, purpose, activity },
      build: async () => {
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        const node = tree.nodes[taskId];
        if (node === undefined) throw new DomainError("not_found", "that task has no budget");
        if (Object.keys(tree.reservations).length >= BUDGET_LIMITS.reservations) throw new DomainError("invalid_command", `budget: ${BUDGET_LIMITS.reservations} reservations are already open in this tree; settle some`, { field: "costMicros" });
        this.#mustBeOpen(tree);
        const have = free(node);
        if (!fits(want, have)) throw new DomainError("invalid_command", `budget: task ${taskId} cannot reserve that (${short(want, have)}); ask for more with requestMore`, { field: "costMicros" });
        const seen: TotalsSeen = new Map();
        const aggregate = await this.#aggregateRefusal(tree, want, agentId, taskId, seen);
        if (aggregate !== undefined) { refused = aggregate; throw aggregate.error; }
        addTo(node.reserved, want);
        tree.reservations[id] = { id, taskId, ...(agentId === undefined ? {} : { agentId }), amounts: want, purpose, activity, by: by.id, at: this.#runner.now(), state: "open" };
        const totals = await this.#bump(tree.projectId, agentId, tree.currency, this.#runner.now(), 0, want.costMicros, seen);
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }, { type: "create", ref: { kind: "budget-reservation", id }, body: { treeId } }, ...totals], detail: { taskId, reservationId: id, ...want }, contention: async () => new DomainError("stale_revision", "the budget changed meanwhile") };
      },
    }))); } catch (error) { if (refused !== undefined && error === refused.error) await this.#tellAggregate(by, refused); throw error; }
    return { id, replayed: result.replayed };
  }

  // ---- the owner's optional aggregate cap -------------------------------------------------------------------------------------

  /** The aggregate cap as set: `body` is absent until the owner sets one, and a cap that is off (`enabled: false`) keeps its figures for turning on again. Owner only. */
  async aggregate(by: Principal): Promise<{ revision: number; enabled: boolean; state: "off" | "on" | "damaged"; scope?: string; period?: string; amountMicros?: number; currency?: string; approximate?: boolean }> {
    this.#owner(by, "reads the aggregate cap");
    const found = await this.#runner.get(AGGREGATE, "main");
    const b = found?.body as unknown as AggregateBody | undefined;
    // A record whose `enabled` is neither true nor false is DAMAGED (the cap refuses everything paid), never "off".
    const state = capState(b) === "damaged" || (capState(b) === "on" && !capReadable(b!)) ? "damaged" : capState(b);
    return { revision: found?.revision ?? 0, enabled: b?.enabled === true, state, ...(b?.scope === undefined ? {} : { scope: b.scope }), ...(b?.period === undefined ? {} : { period: b.period }), ...(b?.amountMicros === undefined ? {} : { amountMicros: b.amountMicros }), ...(b?.currency === undefined ? {} : { currency: b.currency }), ...(b?.approximate === true ? { approximate: true } : {}) };
  }

  /**
   * The owner sets, changes, turns on or turns off the aggregate money cap; only the fields named change (merge), the others keep their value. Turning it on needs a scope, a period and an amount (named now or kept from before).
   * With no cap set, or with `enabled: false`, reservations are not affected at all. `expectedRevision` is optional.
   */
  async setAggregate(owner: Principal, command: NoActor & { enabled?: boolean; scope?: string; period?: string; amountMicros?: number; currency?: string; expectedRevision?: number }): Promise<{ revision: number; approximate?: true }> {
    this.#owner(owner, "sets the aggregate cap");
    onlyKnown(command, ["commandId", "enabled", "scope", "period", "amountMicros", "currency", "expectedRevision"]);
    const named = checkAggregateFields(command);
    if (Object.keys(named).length === 0) invalid("enabled", "name what to change: enabled, scope, period, amountMicros or currency");
    if (command.expectedRevision !== undefined && (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0)) invalid("expectedRevision", "must be a whole number");
    const ref: AggregateRef = { kind: AGGREGATE, id: "main" };
    let approximate = false;
    const result = await this.#retrying(() => this.#runner.command("budget.aggregate.set", { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { ...named, expectedRevision: command.expectedRevision ?? null } as unknown as JsonObject,
      build: async () => {
        const current = await this.#runner.get(AGGREGATE, "main");
        if (command.expectedRevision !== undefined && (current?.revision ?? 0) !== command.expectedRevision) throw new DomainError("stale_revision", `the aggregate cap is at revision ${current?.revision ?? 0}, not ${command.expectedRevision}`, { currentRevision: current?.revision ?? 0 });
        const before = current?.body as unknown as AggregateBody | undefined;
        const base: AggregateBody = { enabled: named.enabled ?? before?.enabled ?? false, ...(named.scope ?? before?.scope ? { scope: (named.scope ?? before?.scope)! } : {}), ...(named.period ?? before?.period ? { period: (named.period ?? before?.period)! } : {}), ...((named.amountMicros ?? before?.amountMicros) !== undefined ? { amountMicros: (named.amountMicros ?? before?.amountMicros)! } : {}), ...(((named.currency ?? before?.currency) !== undefined || (named.enabled ?? before?.enabled) === true) ? { currency: named.currency ?? before?.currency ?? DEFAULT_AGGREGATE_CURRENCY } : {}), updatedBy: owner.id, updatedAt: this.#runner.now() };
        // The running totals start with the first configuration (and are rebuilt whenever the cap is turned on from off, which also mends damaged ones): from a bounded scan of the ledger for the current windows. A scan that hits the bound is marked approximate.
        const rebuild = current === undefined || before?.enabled !== true && base.enabled;
        const filled = rebuild ? await this.#backfill() : undefined;
        const next: AggregateBody = { ...base, ...(rebuild ? { totalsFrom: this.#runner.now(), ...(filled!.truncated ? { approximate: true } : {}) } : { ...(before?.totalsFrom === undefined ? {} : { totalsFrom: before.totalsFrom }), ...(before?.approximate === true ? { approximate: true } : {}) }) };
        approximate = next.approximate === true;
        if (next.enabled && (next.scope === undefined || next.period === undefined || next.amountMicros === undefined)) invalid("enabled", "a cap needs a scope (installation, project or agent), a period (day, month or none) and an amount in millionths");
        const change = current === undefined ? { type: "create" as const, ref, body: next as unknown as JsonObject } : { type: "update" as const, ref, expectedRevision: current.revision, body: next as unknown as JsonObject };
        return { ref, creates: current === undefined, changes: [change, ...(filled?.changes ?? [])], detail: { enabled: next.enabled, approximate } };
      },
    })));
    return { revision: result.revision, ...(approximate ? { approximate: true as const } : {}) };
  }

  // ---- running totals ---------------------------------------------------------------------------------------------------------

  /** The three scopes' keys for money spent in a project by an agent (`none` and `unattributed` when unnamed). */
  #scopeKeys(projectId: string | undefined, agentId: string | undefined): Record<AggregateScope, string> {
    return { installation: "installation", project: projectId ?? "none", agent: agentId ?? "unattributed" };
  }
  #totalId(scope: AggregateScope, key: string, window: string): string { return derivedId("bgt", `${scope}|${key}|${window}`); }
  /** The windows a time falls in; a cap reads the one its period names. */
  #windows(at: string): string[] { return [`day:${at.slice(0, 10)}`, `month:${at.slice(0, 7)}`, "all"]; }

  /**
   * The changes that add `spent` (to the day, month and all-time totals of `at`) and `held` (to the held total) to the running totals of every scope, in the currency of the money. They are guarded by the revisions read now and
   * committed in the same transaction as the settle, charge, reserve or release that moves the money, so a total never differs from the ledger and two commands that touch the same scope take turns (the loser reads again).
   * Only money moves a total: zero changes none. An unknown currency is kept under "" and counts toward every cap.
   */
  async #bump(projectId: string | undefined, agentId: string | undefined, currency: string | undefined, at: string, spent: number, held: number, seen?: TotalsSeen): Promise<Change[]> {
    const changes: Change[] = [];
    if (spent === 0 && held === 0) return changes;
    // Totals exist only for an installation whose owner has configured an aggregate cap at least once (on, or off with its figures kept). Until then no shared record is written, so spending is not serialized on them.
    if ((await this.#runner.get(AGGREGATE, "main")) === undefined) return changes;
    const keys = this.#scopeKeys(projectId, agentId);
    const cur = currency ?? "";
    for (const scope of AGGREGATE_SCOPES) {
      const targets: [string, number][] = [...(spent === 0 ? [] : this.#windows(at).map((w): [string, number] => [w, spent])), ...(held === 0 ? [] : [["held", held] as [string, number]])];
      for (const [window, delta] of targets) {
        const id = this.#totalId(scope, keys[scope], window);
        // A total the cap check already read is guarded at THAT revision (or created, when it was absent): a fresh read here would let a reservation that committed in between slip past the check.
        const found = seen !== undefined && seen.has(id) ? seen.get(id) : await this.#runner.get(AGG_TOTAL, id);
        // A damaged total is left as it is (not coerced or reset): the cap reads it, fails closed and tells the owner.
        if (found !== undefined && validTotal(found.body) === undefined) continue;
        const by = { ...(found === undefined ? {} : validTotal(found.body)!) };
        by[cur] = Math.max(0, (by[cur] ?? 0) + delta);
        const body = { scope, scopeKey: keys[scope], window, byCurrency: by } as unknown as JsonObject;
        const ref: AggregateRef = { kind: AGG_TOTAL, id };
        changes.push(found === undefined ? { type: "create", ref, body } : { type: "update", ref, expectedRevision: found.revision, body });
      }
    }
    return changes;
  }

  /**
   * The running totals as the ledger and the open reservations say they are now, for the current day, month and all-time windows and the held total, as changes that replace the records (or add to a valid one when the scan was cut short,
   * so a partial scan never lowers a total that was kept exactly). At most `BUDGET_LIMITS.scan` ledger entries and trees are read; past that `truncated` is true and the totals are approximate. An entry written while the scan runs can be missed.
   */
  async #backfill(): Promise<{ changes: Change[]; truncated: boolean }> {
    const now = this.#runner.now();
    const windows = this.#windows(now);
    const sums = new Map<string, { scope: AggregateScope; scopeKey: string; window: string; by: Record<string, number> }>();
    const add = (projectId: string | undefined, agentId: string | undefined, cur: string | undefined, window: string, amount: number): void => {
      if (amount <= 0) return;
      const keys = this.#scopeKeys(projectId, agentId);
      for (const scope of AGGREGATE_SCOPES) {
        const id = this.#totalId(scope, keys[scope], window);
        const t = sums.get(id) ?? { scope, scopeKey: keys[scope], window, by: {} };
        t.by[cur ?? ""] = (t.by[cur ?? ""] ?? 0) + amount;
        sums.set(id, t);
      }
    };
    let scanned = 0, truncated = false;
    for (let after: string | undefined; !truncated;) {
      const page = await this.#runner.list(ENTRY, { ...(after === undefined ? {} : { afterId: after }), limit: BUDGET_LIMITS.page });
      for (const a of page) {
        after = a.id;
        if (++scanned > BUDGET_LIMITS.scan) { truncated = true; break; }
        const e = a.body as unknown as UsageEntry;
        if (typeof e.at !== "string" || !Number.isSafeInteger(e.costMicros) || e.costMicros <= 0) continue;
        for (const w of windows) if (w === "all" || w === `day:${e.at.slice(0, 10)}` || w === `month:${e.at.slice(0, 7)}`) add(e.projectId, e.agentId, e.currency, w, e.costMicros);
      }
      if (page.length < BUDGET_LIMITS.page) break;
    }
    for (let after: string | undefined; !truncated;) {
      const page = await this.#runner.list(TREE, { ...(after === undefined ? {} : { afterId: after }), limit: BUDGET_LIMITS.page });
      for (const a of page) {
        after = a.id;
        if (++scanned > BUDGET_LIMITS.scan) { truncated = true; break; }
        const t = a.body as unknown as TreeBody;
        for (const r of Object.values(t.reservations ?? {})) add(t.projectId, r.agentId, t.currency, "held", r.amounts.costMicros);
      }
      if (page.length < BUDGET_LIMITS.page) break;
    }
    const changes: Change[] = [];
    for (const [id, t] of sums) {
      const found = await this.#runner.get(AGG_TOTAL, id);
      const kept = found === undefined ? undefined : validTotal(found.body);
      const by = { ...t.by };
      if (truncated && kept !== undefined) for (const [c, v] of Object.entries(kept)) by[c] = Math.max(by[c] ?? 0, v);
      const body = { scope: t.scope, scopeKey: t.scopeKey, window: t.window, byCurrency: by } as unknown as JsonObject;
      const ref: AggregateRef = { kind: AGG_TOTAL, id };
      changes.push(found === undefined ? { type: "create", ref, body } : { type: "update", ref, expectedRevision: found.revision, body });
    }
    return { changes, truncated };
  }

  /** What the cap counts as used for this scope: money spent in the cap's window plus (for a reservation, not for the paid-call gate) money held now, in the cap's currency (and money of unknown currency). Read from the running totals, never by scanning the ledger. */
  async #usedFor(cap: AggregateBody & { scope: AggregateScope; period: "day" | "month" | "none"; amountMicros: number }, projectId: string | undefined, agentId: string | undefined, now: string, withHeld = true, seen?: TotalsSeen): Promise<{ used: number; scopeKey: string; window: string }> {
    const scopeKey = this.#scopeKeys(projectId, agentId)[cap.scope];
    const window = cap.period === "day" ? `day:${now.slice(0, 10)}` : cap.period === "month" ? `month:${now.slice(0, 7)}` : "all";
    const currency = cap.currency ?? DEFAULT_AGGREGATE_CURRENCY;
    let used = 0;
    for (const w of withHeld ? [window, "held"] : [window]) {
      const id = this.#totalId(cap.scope, scopeKey, w);
      const found = await this.#runner.get(AGG_TOTAL, id);
      seen?.set(id, found);
      if (found === undefined) continue;
      const by = validTotal(found.body);
      if (by === undefined) throw new TotalsDamaged(id, found.revision);
      used += (by[currency] ?? 0) + (by[""] ?? 0);
    }
    return { used, scopeKey, window };
  }

  /** The cap as it is now: off, damaged (a refusal for everything), or on with its readable figures. */
  async #cap(): Promise<{ state: "off" } | { state: "damaged"; revision: number } | { state: "on"; revision: number; cap: AggregateBody & { scope: AggregateScope; period: "day" | "month" | "none"; amountMicros: number } }> {
    const found = await this.#runner.get(AGGREGATE, "main");
    const b = found?.body as unknown as AggregateBody | undefined;
    const state = capState(b);
    if (state === "off") return { state: "off" };
    if (state === "damaged" || !capReadable(b!)) return { state: "damaged", revision: found!.revision };
    return { state: "on", revision: found!.revision, cap: b as never };
  }

  /** The refusal for a cap whose running totals are damaged: a cap that is on and cannot be checked refuses, and the owner is told once per damaged record and revision. */
  #totalsRefusal(error: TotalsDamaged, taskId: string, wantMicros: number): AggregateRefusal {
    return { error: new DomainError("invalid_command", `${AGG_REASON} is switched on but its running total ${error.totalId.slice(0, 12)} is unreadable; the owner must set the cap again (budget.aggregate.set with enabled true rebuilds the totals) or turn it off`, { field: "costMicros" }), key: `damaged-total:${error.totalId}:${error.revision}`, notice: { taskId, scope: "unknown", scopeKey: "unknown", period: "unknown", amountMicros: 0, usedMicros: 0, wantMicros } };
  }

  /**
   * Whether this reservation would take the money used in its scope and period above the owner's cap. Used = what the running totals say was spent in the window plus what is held now (by every open and uncertain
   * reservation of every tree), in the cap's currency. The totals are read inside the reservation's own transaction and the reservation writes the held total it read, so two reservations at the same moment (in different
   * trees too) take turns and the second sees the first. A cap that is switched on but cannot be read refuses, and so does a cap whose `enabled` is not true or false.
   * Returns the refusal (with the key that makes its notice once-only), or undefined when there is no cap, the cap is off, or the reservation fits.
   */
  async #aggregateRefusal(tree: TreeBody, want: Amounts, agentId: string | undefined, taskId: string, seen?: TotalsSeen): Promise<AggregateRefusal | undefined> {
    const state = await this.#cap();
    if (state.state === "off" || want.costMicros === 0) return undefined;
    if (state.state === "damaged") return { error: new DomainError("invalid_command", `${AGG_REASON} is switched on but its setting is unreadable; the owner must set it again or turn it off`, { field: "costMicros" }), key: `damaged:${state.revision}`, notice: { taskId, scope: "unknown", scopeKey: "unknown", period: "unknown", amountMicros: 0, usedMicros: 0, wantMicros: want.costMicros } };
    const b = state.cap;
    if (tree.currency !== (b.currency ?? DEFAULT_AGGREGATE_CURRENCY)) return undefined;
    let usage: { used: number; scopeKey: string; window: string };
    try { usage = await this.#usedFor(b, tree.projectId, agentId, this.#runner.now(), true, seen); } catch (error) { if (error instanceof TotalsDamaged) return this.#totalsRefusal(error, taskId, want.costMicros); throw error; }
    const { used, scopeKey, window } = usage;
    const base = { taskId, scope: b.scope, scopeKey, period: b.period, amountMicros: b.amountMicros, usedMicros: used, wantMicros: want.costMicros };
    if (used + want.costMicros <= b.amountMicros) return undefined;
    return { error: new DomainError("invalid_command", `${AGG_REASON} is reached: ${b.scope === "installation" ? "everything" : `${b.scope} ${scopeKey}`} has used ${used} of ${b.amountMicros} millionths${b.period === "none" ? "" : ` this ${b.period}`}, and this call needs ${want.costMicros}; the owner can raise or turn off the cap (budget.aggregate.set)`, { field: "costMicros" }), key: `${state.revision}:${b.scope}:${scopeKey}:${window}`, notice: base };
  }

  /**
   * Whether a paid call for this task and agent may go ahead: undefined while the cap is off or has room, otherwise the plain reason (the cap is reached, or is on and cannot be read). Real spending is only known after a call, so
   * this is the gate in front of the next paid call (the model relay asks it): once the money SPENT (settled and charged, not holds) has reached the cap no further paid call is made, and the owner is told once per window. For the dispatcher.
   */
  async capReached(by: Principal, who: { taskId: string; agentId?: string }): Promise<string | undefined> {
    this.#dispatcher(by);
    const state = await this.#cap();
    if (state.state === "off") return undefined;
    const taskId = checkTaskId(who.taskId);
    const refusal = await (async (): Promise<AggregateRefusal | undefined> => {
      if (state.state === "damaged") return { error: new DomainError("invalid_command", `${AGG_REASON} is switched on but its setting is unreadable; the owner must set it again or turn it off`), key: `damaged:${state.revision}`, notice: { taskId, scope: "unknown", scopeKey: "unknown", period: "unknown", amountMicros: 0, usedMicros: 0, wantMicros: 0 } };
      const linked = (await this.#runner.get(LINK, taskId))?.body as unknown as { treeId: string } | undefined;
      const tree = linked === undefined ? undefined : (await this.#tree(linked.treeId)).body;
      const projectId = tree?.projectId ?? await this.#projectOf(taskId);
      if (tree !== undefined && tree.currency !== (state.cap.currency ?? DEFAULT_AGGREGATE_CURRENCY)) return undefined;
      // The gate counts money SPENT in the window (settled and charged), not holds: a hold is not spending, and one call's own reservation must not close the gate in front of it (the reserve check keeps counting holds).
      let usage: { used: number; scopeKey: string; window: string };
      try { usage = await this.#usedFor(state.cap, projectId, who.agentId, this.#runner.now(), false); } catch (error) { if (error instanceof TotalsDamaged) return this.#totalsRefusal(error, taskId, 0); throw error; }
      const { used, scopeKey, window } = usage;
      if (used < state.cap.amountMicros) return undefined;
      return { error: new DomainError("invalid_command", `${AGG_REASON} is reached: ${state.cap.scope === "installation" ? "everything" : `${state.cap.scope} ${scopeKey}`} has used ${used} of ${state.cap.amountMicros} millionths${state.cap.period === "none" ? "" : ` this ${state.cap.period}`}, so no further paid call is made; the owner can raise or turn off the cap (budget.aggregate.set)`), key: `reached:${state.revision}:${state.cap.scope}:${scopeKey}:${window}`, notice: { taskId, scope: state.cap.scope, scopeKey, period: state.cap.period, amountMicros: state.cap.amountMicros, usedMicros: used, wantMicros: 0 } };
    })();
    if (refusal === undefined) return undefined;
    await this.#tellAggregate(by, refusal);
    return refusal.error.message;
  }

  /** Tells the owner once per key (scope, window and setting revision): the first call writes the notice record and sends; repeats find the record and say nothing. A failing send never fails the reservation's refusal. */
  async #tellAggregate(by: Principal, refusal: AggregateRefusal): Promise<void> {
    if (this.#notifyAggregate === undefined) return;
    const noticeId = derivedId("bgl", refusal.key);
    const ref: AggregateRef = { kind: AGG_NOTICE, id: noticeId };
    try {
      const first = await this.#runner.command("budget.aggregate.notice", { commandId: `bgn-${noticeId}`, actor: by.id }, async () => ({
        payload: { key: refusal.key },
        build: async () => ({ ref, creates: true, changes: [{ type: "create", ref, body: { key: refusal.key, at: this.#runner.now() } }], detail: { key: refusal.key } }),
      }));
      if (first.replayed) return;
      await this.#notifyAggregate({ ...refusal.notice, noticeId, text: refusal.error.message });
    } catch { /* the refusal stands; the owner also sees the cap in the attempt's skipped reason */ }
  }

  /** The outcome of the call is not known (the dispatcher lost it). The reservation is held at its full amount and shown as uncertain until `settle`. */
  async markUncertain(by: Principal, command: NoActor & { reservationId: string; reason: string }): Promise<void> {
    this.#dispatcher(by);
    onlyKnown(command, ["commandId", "reservationId", "reason"]);
    const id = this.#resId(command.reservationId);
    const reason = plain(command.reason, "reason", BUDGET_LIMITS.purpose);
    const found0 = await this.#reservationTree(id);
    const treeRef: AggregateRef = { kind: TREE, id: found0 };
    await this.#retrying(() => this.#runner.command("budget.uncertain", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { id, reason },
      build: async () => {
        const found = await this.#tree(found0);
        const tree = clone(found.body);
        const res = tree.reservations[id];
        if (res === undefined) throw new DomainError("invalid_transition", "that reservation is already settled or released");
        if (res.state === "uncertain") throw new DomainError("invalid_transition", "that reservation is already uncertain");
        const node = tree.nodes[res.taskId]!;
        subFrom(node.reserved, res.amounts);
        addTo(node.uncertain, res.amounts);
        res.state = "uncertain";
        res.uncertainReason = reason;
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }], detail: { reservationId: id } };
      },
    })));
  }

  /**
   * Reconciles a reservation to actual use (open or uncertain): the hold is released, the actual amounts become spending of the task and one ledger entry is written. Use above the reservation is
   * recorded as overrun. Settling nothing (0 and 0) is how a call that provably never happened gives its hold back.
   */
  async settle(by: Principal, command: NoActor & { reservationId: string; costMicros?: number; computeMs?: number; cache?: CacheUsage }): Promise<void> {
    this.#dispatcher(by);
    onlyKnown(command, ["commandId", "reservationId", "costMicros", "computeMs", "cache"]);
    const id = this.#resId(command.reservationId);
    const actual = amounts(command, false);
    const cache = cacheUsage(command.cache);
    const treeId = await this.#reservationTree(id);
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    let settled: Spent | undefined;
    await this.#retrying(() => this.#runner.command("budget.settle", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { id, actual: actual as unknown as JsonObject, cache: (cache ?? null) as unknown as JsonObject },
      build: async () => {
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        const res = tree.reservations[id];
        if (res === undefined) throw new DomainError("invalid_transition", "that reservation is already settled");
        const node = tree.nodes[res.taskId]!;
        // Overrun is the increase in how far the node's commitments are above its limit across this step, so a use above the reservation counts once however many other holds are open.
        this.#step(tree, node.taskId, () => { subFrom(res.state === "open" ? node.reserved : node.uncertain, res.amounts); addTo(node.spent, actual); });
        delete tree.reservations[id];
        const entry: UsageEntry = { taskId: res.taskId, projectId: tree.projectId, ...(res.agentId === undefined ? {} : { agentId: res.agentId }), activity: res.activity ?? "model-call", category: "work", ...actual, currency: tree.currency, reservationId: id, reservedCostMicros: res.amounts.costMicros, reservedComputeMs: res.amounts.computeMs, ...(cache === undefined ? {} : { cache }), by: by.id, at: this.#runner.now() };
        const ref: AggregateRef = { kind: ENTRY, id };
        const totals = await this.#bump(tree.projectId, res.agentId, tree.currency, entry.at, actual.costMicros, -res.amounts.costMicros);
        settled = { projectId: tree.projectId, ...(res.agentId === undefined ? {} : { agentId: res.agentId }), taskId: res.taskId, currency: tree.currency, costMicros: actual.costMicros };
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }, { type: "create", ref, body: entry as unknown as JsonObject }, ...totals], detail: { reservationId: id, taskId: res.taskId, ...actual } };
      },
    })));
    if (settled !== undefined) await this.#tellReached(by, settled);
  }

  /** Gives back a reservation that was never dispatched (open only; an uncertain one must be settled with what actually happened). */
  async release(by: Principal, command: NoActor & { reservationId: string }): Promise<void> {
    this.#dispatcher(by);
    onlyKnown(command, ["commandId", "reservationId"]);
    const id = this.#resId(command.reservationId);
    const treeId = await this.#reservationTree(id);
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    await this.#retrying(() => this.#runner.command("budget.release", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { id },
      build: async () => {
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        const res = tree.reservations[id];
        if (res === undefined) throw new DomainError("invalid_transition", "that reservation is already settled or released");
        if (res.state === "uncertain") throw new DomainError("invalid_transition", "an uncertain reservation is settled with what actually happened, not released");
        subFrom(tree.nodes[res.taskId]!.reserved, res.amounts);
        delete tree.reservations[id];
        const totals = await this.#bump(tree.projectId, res.agentId, tree.currency, this.#runner.now(), 0, -res.amounts.costMicros);
        return { ref: treeRef, creates: false, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }, ...totals], detail: { reservationId: id } };
      },
    })));
  }

  /**
   * Records use that was not reserved (a background job, a meeting, supervision, a review, or a call made without a reservation). Name the work it served with `taskId`, or give the `rule`
   * under which it is shared overhead; exactly one of the two. Work charged to a task that has a budget counts as its spending (and as overrun where it exceeds what was free).
   */
  async charge(by: Principal, command: NoActor & { activity: Activity; taskId?: string; sharedOverheadRule?: string; projectId?: string; agentId?: string; costMicros?: number; computeMs?: number; cache?: CacheUsage }): Promise<{ id: string; replayed: boolean }> {
    this.#dispatcher(by);
    onlyKnown(command, ["commandId", "activity", "taskId", "sharedOverheadRule", "projectId", "agentId", "costMicros", "computeMs", "cache"]);
    const cache = cacheUsage(command.cache);
    if (!ACTIVITIES.includes(command.activity)) invalid("activity", `must be one of ${ACTIVITIES.join(", ")}`);
    if ((command.taskId === undefined) === (command.sharedOverheadRule === undefined)) invalid("taskId", "name the work this served (taskId) or the rule it is shared overhead under (sharedOverheadRule), not both and not neither");
    const used = amounts(command, false);
    const agentId = command.agentId === undefined ? undefined : principalId(command.agentId, "agentId");
    const rule = command.sharedOverheadRule === undefined ? undefined : plain(command.sharedOverheadRule, "sharedOverheadRule", BUDGET_LIMITS.rule);
    let taskId: string | undefined;
    let projectId: string | undefined;
    if (command.taskId !== undefined) { taskId = checkTaskId(command.taskId); projectId = await this.#projectOf(taskId); if (command.projectId !== undefined && command.projectId !== projectId) invalid("projectId", "is not the task's project"); }
    else if (command.projectId !== undefined) { projectId = command.projectId; if (!/^proj-[a-z2-7]{20}$/.test(projectId) || (await this.#runner.get("project", projectId)) === undefined) invalid("projectId", "is not a project"); }
    const id = derivedId("bgl", scopedCommandId(by.id, command.commandId));
    const entryRef: AggregateRef = { kind: ENTRY, id };
    let guarded = false;
    let charged: Spent | undefined;
    const result = await this.#retrying(() => this.#runner.command("budget.charge", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { activity: command.activity, taskId: taskId ?? null, rule: rule ?? null, projectId: projectId ?? null, agentId: agentId ?? null, used: used as unknown as JsonObject, cache: (cache ?? null) as unknown as JsonObject },
      build: async () => {
        const changes: Change[] = [];
        let currency: string | undefined;
        let closedTree = false;
        const link = taskId === undefined ? undefined : (await this.#runner.get(LINK, taskId))?.body as unknown as { treeId: string } | undefined;
        guarded = link !== undefined;
        if (link !== undefined && taskId !== undefined) {
          const found = await this.#tree(link.treeId);
          const tree = clone(found.body);
          // Money that was spent is recorded even on a closed budget (refusing would drop real spend from the ledger and the totals): the entry is flagged closed, and it counts as spending of the task, over its limit as overrun.
          closedTree = tree.closed === true;
          const node = tree.nodes[taskId]!;
          this.#step(tree, taskId, () => addTo(node.spent, used));
          currency = tree.currency;
          changes.push({ type: "update", ref: { kind: TREE, id: link.treeId }, expectedRevision: found.revision, body: tree as unknown as JsonObject });
        }
        const entry: UsageEntry = { ...(taskId === undefined ? {} : { taskId }), ...(projectId === undefined ? {} : { projectId }), ...(agentId === undefined ? {} : { agentId }), activity: command.activity, category: taskId === undefined ? "shared-overhead" : "work", ...(rule === undefined ? {} : { rule }), ...used, ...(currency === undefined ? {} : { currency }), ...(cache === undefined ? {} : { cache }), ...(closedTree ? { closed: true } : {}), by: by.id, at: this.#runner.now() };
        changes.push({ type: "create", ref: entryRef, body: entry as unknown as JsonObject });
        const totals = await this.#bump(projectId, agentId, currency, entry.at, used.costMicros, 0);
        changes.push(...totals);
        if (totals.length > 0) { guarded = true; charged = { ...(projectId === undefined ? {} : { projectId }), ...(agentId === undefined ? {} : { agentId }), ...(taskId === undefined ? {} : { taskId }), ...(currency === undefined ? {} : { currency }), costMicros: used.costMicros }; }
        return { ref: entryRef, creates: true, changes, detail: { activity: command.activity, taskId: taskId ?? null, category: entry.category }, contention: async () => (!guarded ? new DomainError("command_conflict", "this command ID was used by something else") : new DomainError("stale_revision", "the budget changed meanwhile")) };
      },
    })));
    if (charged !== undefined && !result.replayed) await this.#tellReached(by, charged);
    return { id, replayed: result.replayed };
  }

  /** Once money has been recorded, the owner is told (once per window) if the cap is now reached: the spending stands, and the next paid call is the one that is stopped. */
  async #tellReached(by: Principal, spent: Spent): Promise<void> {
    if (spent.costMicros <= 0) return;
    try {
      const state = await this.#cap();
      if (state.state !== "on" || (spent.currency !== undefined && spent.currency !== (state.cap.currency ?? DEFAULT_AGGREGATE_CURRENCY))) return;
      const { used, scopeKey, window } = await this.#usedFor(state.cap, spent.projectId, spent.agentId, this.#runner.now());
      if (used < state.cap.amountMicros) return;
      await this.#tellAggregate(by, { error: new DomainError("invalid_command", `${AGG_REASON} is reached: ${state.cap.scope === "installation" ? "everything" : `${state.cap.scope} ${scopeKey}`} has used ${used} of ${state.cap.amountMicros} millionths${state.cap.period === "none" ? "" : ` this ${state.cap.period}`}; no further paid call is made until the cap is raised or turned off (budget.aggregate.set)`), key: `reached:${state.revision}:${state.cap.scope}:${scopeKey}:${window}`, notice: { taskId: spent.taskId ?? "none", scope: state.cap.scope, scopeKey, period: state.cap.period, amountMicros: state.cap.amountMicros, usedMicros: used, wantMicros: 0 } });
    } catch { /* the spending is recorded; the cap is checked again by the next reservation and call */ }
  }

  /** A task asks for more budget. It goes to the holder of the parent node, or to the owner (a root, or a parent with no holder). */
  async requestMore(by: Principal, command: NoActor & { taskId: string; costMicros?: number; computeMs?: number; reason: string }): Promise<{ id: string; to: string; replayed: boolean }> {
    onlyKnown(command, ["commandId", "taskId", "costMicros", "computeMs", "reason"]);
    const taskId = checkTaskId(command.taskId);
    const want = amounts(command, true);
    const reason = plain(command.reason, "reason", BUDGET_LIMITS.reason);
    const refused = (): DomainError => new DomainError("forbidden", `${by.id} may not ask for budget for that task`);
    // A missing task, a task with no budget and a task the caller may not act on are all the same refusal.
    const treeId = await this.#treeIdOf(taskId, refused);
    const treeRef: AggregateRef = { kind: TREE, id: treeId };
    const id = derivedId("bgq", scopedCommandId(by.id, command.commandId));
    const ref: AggregateRef = { kind: REQUEST, id };
    let to = "owner";
    const result = await this.#retrying(() => this.#runner.command("budget.request", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { taskId, want: want as unknown as JsonObject, reason },
      build: async () => {
        const found = await this.#tree(treeId);
        const tree = clone(found.body);
        const node = tree.nodes[taskId];
        if (node === undefined || !inTaskScope(by, node.projectId) || !(allows(by, "attempt.work", node.projectId, { resource: { kind: "task", id: taskId } }) || allows(by, "budget.manage", node.projectId, { resource: { kind: "task", id: taskId } }))) throw refused();
        // Only a caller who may ask is told the budget is closed.
        this.#mustBeOpen(tree);
        if (node.openRequests.length >= BUDGET_LIMITS.openRequestsPerTask) throw new DomainError("invalid_command", `that task already has ${BUDGET_LIMITS.openRequestsPerTask} open requests for more budget`, { field: "taskId" });
        const parent = node.parentId === undefined ? undefined : tree.nodes[node.parentId];
        to = parent?.holder ?? "owner";
        node.openRequests.push(id);
        const body: BudgetRequestBody = { taskId, treeId, requestedBy: by.id, ...want, reason, to, state: "open", at: this.#runner.now() };
        return { ref, creates: true, changes: [{ type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }, { type: "create", ref, body: body as unknown as JsonObject }], detail: { taskId, to, ...want }, contention: async () => new DomainError("stale_revision", "the budget changed meanwhile") };
      },
    })));
    let stillOpen = true;
    if (result.replayed) { const stored = (await this.#runner.get(REQUEST, id))?.body as unknown as BudgetRequestBody; to = stored.to; stillOpen = stored.state === "open"; }
    // A repeat of the command tells again (the notice has its own command ID, so it is filed once): a call that crashed between the commit and the notice is mended by the caller's retry.
    if (this.#notify !== undefined && stillOpen) {
      const tree = (await this.#tree(treeId)).body;
      try { await this.#notify({ requestId: id, taskId, ...(tree.nodes[taskId]?.parentId === undefined ? {} : { parentTaskId: tree.nodes[taskId]!.parentId! }), to, requestedBy: by.id, costMicros: want.costMicros, computeMs: want.computeMs }); } catch { /* the request is stored; `pending` shows it */ }
    }
    return { id, to, replayed: result.replayed };
  }

  /**
   * Decides a request. The owner may approve (new money added along the path to the root) or deny any request. The holder the request was addressed to, with `budget.manage`, may approve
   * only by moving allowance from its own node, so it cannot grant what it does not have. `granted` may be less than asked.
   */
  async decide(by: Principal, command: NoActor & { requestId: string; approve: boolean; costMicros?: number; computeMs?: number; note?: string }): Promise<void> {
    onlyKnown(command, ["commandId", "requestId", "approve", "costMicros", "computeMs", "note"]);
    if (typeof command.requestId !== "string" || !/^bgq-[a-z2-7]{20}$/.test(command.requestId)) invalid("requestId", "is not a budget request ID");
    if (typeof command.approve !== "boolean") invalid("approve", "must be true or false");
    const note = command.note === undefined ? undefined : plain(command.note, "note", BUDGET_LIMITS.reason);
    const requestId = command.requestId;
    const first = (await this.#runner.get(REQUEST, requestId))?.body as unknown as BudgetRequestBody | undefined;
    const refused = (): DomainError => new DomainError("forbidden", `${by.id} may not decide that request`);
    if (first === undefined) throw refused();
    const treeRef: AggregateRef = { kind: TREE, id: first.treeId };
    const reqRef: AggregateRef = { kind: REQUEST, id: requestId };
    const grant0 = command.approve ? amounts({ costMicros: command.costMicros ?? first.costMicros, computeMs: command.computeMs ?? first.computeMs }, true) : undefined;
    await this.#retrying(() => this.#runner.command("budget.decide", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { requestId, approve: command.approve, grant: (grant0 ?? null) as unknown as JsonObject, note: note ?? null },
      build: async () => {
        const reqFound = await this.#runner.get(REQUEST, requestId);
        const req = reqFound?.body as unknown as BudgetRequestBody | undefined;
        if (reqFound === undefined || req === undefined) throw refused();
        const found = await this.#tree(req.treeId);
        const tree = clone(found.body);
        const node = tree.nodes[req.taskId];
        const parent = node?.parentId === undefined ? undefined : tree.nodes[node.parentId];
        const owner = by.kind === "owner";
        const delegated = !owner && req.to === by.id && parent !== undefined && this.#manages(by, parent);
        if (node === undefined || !(owner || delegated)) throw refused();
        if (req.state !== "open") throw new DomainError("invalid_transition", `that request is already ${req.state}`);
        if (grant0 !== undefined && (grant0.costMicros > req.costMicros || grant0.computeMs > req.computeMs)) invalid("costMicros", "cannot grant more than was asked for");
        node.openRequests = node.openRequests.filter((r) => r !== requestId);
        const next: BudgetRequestBody = { ...req, state: grant0 === undefined ? "denied" : "approved", decidedBy: by.id, decidedAt: this.#runner.now(), ...(grant0 === undefined ? {} : { grantedCostMicros: grant0.costMicros, grantedComputeMs: grant0.computeMs }), ...(note === undefined ? {} : { note }) };
        if (grant0 !== undefined) {
          if (owner) this.#grow(tree, req.taskId, grant0);
          else {
            const have = free(parent!);
            if (!fits(grant0, have)) throw new DomainError("invalid_command", `budget: the parent cannot give that (${short(grant0, have)}); it must ask for more itself`, { field: "costMicros" });
            addTo(parent!.delegated, grant0);
            addTo(node.limit, grant0);
          }
        }
        return { ref: reqRef, creates: false, changes: [{ type: "update", ref: reqRef, expectedRevision: reqFound.revision, body: next as unknown as JsonObject }, { type: "update", ref: treeRef, expectedRevision: found.revision, body: tree as unknown as JsonObject }], detail: { requestId, decision: next.state }, contention: async () => new DomainError("stale_revision", "the budget changed meanwhile") };
      },
    })));
  }

  /**
   * The open requests addressed to the caller (the owner: all that went to the owner), found without knowing their tasks. Scans at most 5000 request records in storage order (which is by
   * ID hash, not by age), so when `truncated` is true the list is a partial sample and older open requests may be missing; a caller that must not miss any also reads each task's `report`.
   */
  async pending(by: Principal): Promise<{ requests: (BudgetRequestBody & { id: string })[]; truncated: boolean }> {
    const to = by.kind === "owner" ? "owner" : by.id;
    const requests: (BudgetRequestBody & { id: string })[] = [];
    let scanned = 0, truncated = false;
    for (let after: string | undefined; !truncated;) {
      const page = await this.#runner.list(REQUEST, { ...(after === undefined ? {} : { afterId: after }), limit: BUDGET_LIMITS.page });
      for (const a of page) {
        after = a.id;
        if (++scanned > BUDGET_LIMITS.scan) { truncated = true; break; }
        const r = a.body as unknown as BudgetRequestBody;
        if (r.state === "open" && r.to === to) requests.push({ ...r, id: a.id });
      }
      if (page.length < BUDGET_LIMITS.page) break;
    }
    return { requests, truncated };
  }

  /**
   * The open requests addressed to a delegated holder rather than the owner, as the notices owed (card R05e). For the controller's own loop, which tells each holder again until the notice is filed (filing is idempotent);
   * it is not an API operation. Scans like `pending`, at most `BUDGET_LIMITS.scan` records a call.
   */
  async openForHolders(): Promise<RequestNotice[]> {
    const out: RequestNotice[] = [];
    let scanned = 0;
    for (let after: string | undefined;;) {
      const page = await this.#runner.list(REQUEST, { ...(after === undefined ? {} : { afterId: after }), limit: BUDGET_LIMITS.page });
      for (const a of page) {
        after = a.id;
        if (++scanned > BUDGET_LIMITS.scan) return out;
        const r = a.body as unknown as BudgetRequestBody;
        if (r.state !== "open" || !/^agent:/.test(r.to)) continue;
        const tree = (await this.#tree(r.treeId)).body;
        const parentId = tree.nodes[r.taskId]?.parentId;
        out.push({ requestId: a.id, taskId: r.taskId, ...(parentId === undefined ? {} : { parentTaskId: parentId }), to: r.to, requestedBy: r.requestedBy, costMicros: r.costMicros, computeMs: r.computeMs });
      }
      if (page.length < BUDGET_LIMITS.page) return out;
    }
  }

  /** One request. Readable by its requester, the addressee and the owner; anyone else sees nothing. */
  async request(by: Principal, requestId: string): Promise<(BudgetRequestBody & { id: string }) | undefined> {
    const found = (await this.#runner.get(REQUEST, typeof requestId === "string" ? requestId : ""))?.body as unknown as BudgetRequestBody | undefined;
    if (found === undefined) return undefined;
    return by.kind === "owner" || by.id === found.requestedBy || by.id === found.to ? { ...found, id: requestId } : undefined;
  }

  /** A task's budget: limit, delegated, in flight, uncertain, spent, overrun and available, separately for money and compute, with the reservations and requests behind them. Unreadable reads like missing. */
  async report(by: Principal, taskId: string): Promise<BudgetReport | undefined> {
    const id = checkTaskId(taskId);
    const task = (await this.#runner.get("task", id))?.body as unknown as TaskBody | undefined;
    if (task === undefined || !this.#mayRead(by, task.projectId, id)) return undefined;
    return this.#reportOf(id);
  }

  /**
   * The same report for the controller's own dispatcher (card H12), which holds the owner's authority for the controller's routine steps: owner, host or service only, never an agent or a task credential.
   * It is how the policy gets the spend so far and how a tool call is refused when the budget is used up: from accounting, not from what the agent says.
   */
  async accounting(by: Principal, taskId: string): Promise<BudgetReport | undefined> {
    if (!(by.kind === "owner" || by.kind === "host" || by.kind === "service") || by.taskScope !== undefined) throw new DomainError("forbidden", `${by.id} may not read budget accounting for the dispatcher`);
    return this.#reportOf(checkTaskId(taskId));
  }

  async #reportOf(id: string): Promise<BudgetReport | undefined> {
    const link = (await this.#runner.get(LINK, id))?.body as unknown as { treeId: string } | undefined;
    if (link === undefined) return undefined;
    const tree = (await this.#tree(link.treeId)).body;
    const node = tree.nodes[id];
    if (node === undefined) return undefined;
    const subtree = { reserved: zero(), uncertain: zero(), spent: zero(), nodes: 0 };
    const stack = [node];
    for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
      subtree.nodes++;
      addTo(subtree.reserved, n.reserved); addTo(subtree.uncertain, n.uncertain); addTo(subtree.spent, n.spent);
      for (const c of n.children) { const child = tree.nodes[c]; if (child !== undefined) stack.push(child); }
    }
    const pendingRequests: BudgetReport["pendingRequests"][number][] = [];
    for (const rid of node.openRequests) { const r = (await this.#runner.get(REQUEST, rid))?.body as unknown as BudgetRequestBody | undefined; if (r !== undefined) pendingRequests.push({ id: rid, costMicros: r.costMicros, computeMs: r.computeMs, to: r.to, reason: r.reason }); }
    return {
      taskId: id, currency: tree.currency, ...(node.holder === undefined ? {} : { holder: node.holder }), ...(node.parentId === undefined ? {} : { parentId: node.parentId }),
      limit: { ...node.limit }, delegatedToChildren: { ...node.delegated }, reservedInFlight: { ...node.reserved }, uncertain: { ...node.uncertain }, spent: { ...node.spent }, overrun: { ...node.overrun }, available: free(node), outstanding: sum(node.reserved, node.uncertain),
      reservations: Object.values(tree.reservations).filter((r) => r.taskId === id).map((r) => ({ id: r.id, ...(r.agentId === undefined ? {} : { agentId: r.agentId }), ...r.amounts, state: r.state, purpose: r.purpose, at: r.at, ...(r.uncertainReason === undefined ? {} : { uncertainReason: r.uncertainReason }) })),
      children: [...node.children], pendingRequests, subtree, enforcement: BUDGET_ENFORCEMENT,
    };
  }

  /**
   * Totals from the usage ledger, by category, activity, agent, task and project, with money and compute side by side but never added together. With `projectId` the caller needs `budget.read` for
   * it; without any filter on project, `budget.read` for every project (a grant for `*`) is needed, because shared overhead belongs to no project. Scans at most 5000 entries.
   */
  async usage(by: Principal, filter: { projectId?: string; taskId?: string; agentId?: string; category?: "work" | "shared-overhead" } = {}): Promise<UsageSummary> {
    onlyKnown(filter, ["projectId", "taskId", "agentId", "category"]);
    if (filter.projectId !== undefined && !(typeof filter.projectId === "string" && /^proj-[a-z2-7]{20}$/.test(filter.projectId))) invalid("projectId", "is not a project ID");
    if (filter.taskId !== undefined) checkTaskId(filter.taskId);
    if (filter.agentId !== undefined) principalId(filter.agentId, "agentId");
    if (filter.category !== undefined && filter.category !== "work" && filter.category !== "shared-overhead") invalid("category", "is work or shared-overhead");
    if (!allows(by, "budget.read", filter.projectId) || (filter.projectId === undefined && by.taskScope !== undefined)) throw new DomainError("forbidden", `${by.id} may not read usage${filter.projectId === undefined ? " across projects" : " of that project"}`);
    const totals = zero();
    const group = (): Record<string, Mutable<Amounts>> => ({});
    const byCategory = group(), byActivity = group(), byAgent = group(), byTask = group(), byProject = group();
    const bump = (m: Record<string, Mutable<Amounts>>, key: string, e: UsageEntry): void => { const t = (m[key] ??= zero()); t.costMicros += e.costMicros; t.computeMs += e.computeMs; };
    const rules = new Set<string>();
    const cache = { cachedTokens: 0, computedTokens: 0, writtenTokens: 0, calls: 0 };
    const cacheByBackend: Record<string, typeof cache> = {};
    let entries = 0, scanned = 0, truncated = false;
    for (let after: string | undefined; !truncated;) {
      const page = await this.#runner.list(ENTRY, { ...(after === undefined ? {} : { afterId: after }), limit: BUDGET_LIMITS.page });
      for (const a of page) {
        after = a.id;
        if (++scanned > BUDGET_LIMITS.scan) { truncated = true; break; }
        const e = a.body as unknown as UsageEntry;
        if ((filter.projectId !== undefined && e.projectId !== filter.projectId) || (filter.taskId !== undefined && e.taskId !== filter.taskId) || (filter.agentId !== undefined && e.agentId !== filter.agentId) || (filter.category !== undefined && e.category !== filter.category)) continue;
        entries++;
        totals.costMicros += e.costMicros; totals.computeMs += e.computeMs;
        bump(byCategory, e.category, e); bump(byActivity, e.activity, e); bump(byAgent, e.agentId ?? "unattributed", e); bump(byTask, e.taskId ?? "none", e); bump(byProject, e.projectId ?? "none", e);
        if (e.rule !== undefined) rules.add(e.rule);
        if (e.cache !== undefined) {
          const b = (cacheByBackend[e.cache.backend] ??= { cachedTokens: 0, computedTokens: 0, writtenTokens: 0, calls: 0 });
          for (const t of [cache, b]) { t.cachedTokens += e.cache.cachedTokens; t.computedTokens += e.cache.computedTokens; t.writtenTokens += e.cache.writtenTokens; t.calls++; }
        }
      }
      if (page.length < BUDGET_LIMITS.page) break;
    }
    const cacheNotes: Record<string, string> = {};
    for (const b of Object.keys(cacheByBackend)) { const n = cacheNoticeFor(b); if (n !== undefined) cacheNotes[b] = n; }
    return { totals, byCategory, byActivity, byAgent, byTask, byProject, cache, cacheByBackend, ...(Object.keys(cacheNotes).length === 0 ? {} : { cacheNotes }), entries, truncated, overheadRules: [...rules].sort() };
  }

  // ---- internals ------------------------------------------------------------------------------------------------------------

  #owner(by: Principal, what: string): void { if (by.kind !== "owner") throw new DomainError("forbidden", `${by.id} is not the owner; only the owner ${what}`); }
  #dispatcher(by: Principal): void { if (!(by.kind === "owner" || by.kind === "host" || by.kind === "service")) throw new DomainError("forbidden", `${by.id} is not the dispatcher; reservations and charges are the controller's and its hosts'`); }
  #resId(v: unknown): string { return typeof v === "string" && /^bgr-[a-z2-7]{20}$/.test(v) ? v : invalid("reservationId", "is not a reservation ID"); }
  /** Whether `by` could delegate from (or reclaim under) the task's budget: the owner, or its holder with `budget.manage`. A pure read; a task with no budget answers false, like one the caller may not manage. */
  async canManage(by: Principal, taskId: string): Promise<boolean> {
    const link = await this.#runner.get(LINK, checkTaskId(taskId));
    const treeId = (link?.body as unknown as { treeId: string } | undefined)?.treeId;
    if (treeId === undefined) return false;
    const node = (await this.#tree(treeId)).body.nodes[taskId];
    return node !== undefined && this.#manages(by, node);
  }

  #manages(by: Principal, node: Node): boolean { return by.kind === "owner" || (node.holder === by.id && allows(by, "budget.manage", node.projectId, { resource: { kind: "task", id: node.taskId } }) && inTaskScope(by, node.projectId)); }
  #mayRead(by: Principal, projectId: string, taskId: string): boolean { return inTaskScope(by, projectId) && (allows(by, "budget.read", projectId, { resource: { kind: "task", id: taskId } }) || allows(by, "budget.manage", projectId, { resource: { kind: "task", id: taskId } })); }

  async #projectOf(taskId: string): Promise<string> {
    const task = (await this.#runner.get("task", taskId))?.body as unknown as TaskBody | undefined;
    if (task === undefined) throw new DomainError("not_found", "no such task");
    return task.projectId;
  }
  async #treeIdOf(taskId: string, otherwise: () => DomainError): Promise<string> {
    const link = (await this.#runner.get(LINK, taskId))?.body as unknown as { treeId: string } | undefined;
    if (link === undefined) throw otherwise();
    return link.treeId;
  }
  async #tree(treeId: string): Promise<{ body: TreeBody; revision: number }> {
    const found = await this.#runner.get(TREE, treeId);
    if (found === undefined) throw new DomainError("not_found", "no such budget");
    return { body: found.body as unknown as TreeBody, revision: found.revision };
  }
  /** The tree holding a reservation, from the small link record `reserve` leaves (it stays after settlement, so a repeated settle is recognised as a repeat or refused as already settled). */
  async #reservationTree(id: string): Promise<string> {
    const found = (await this.#runner.get("budget-reservation", id))?.body as unknown as { treeId: string } | undefined;
    if (found === undefined) throw new DomainError("not_found", "no such reservation");
    return found.treeId;
  }
  /** Applies a change to a node and records any increase in its overrun; the excess is passed up (each ancestor's handed-on figure grows by it) so a parent sees what its children really consumed. */
  #step(tree: TreeBody, taskId: string, mutate: () => void): void {
    const node = tree.nodes[taskId]!;
    const before = over(node);
    mutate();
    let excess = increase(over(node), before);
    addTo(node.overrun, excess);
    for (let n = node; (excess.costMicros > 0 || excess.computeMs > 0) && n.parentId !== undefined;) {
      const parent = tree.nodes[n.parentId]!;
      const was = over(parent);
      addTo(parent.delegated, excess);
      excess = increase(over(parent), was);
      addTo(parent.overrun, excess);
      n = parent;
    }
  }
  #mustBeOpen(tree: TreeBody): void { if (tree.closed === true) throw new BudgetClosedError(tree.rootTaskId); }
  #depth(tree: TreeBody, taskId: string): number { let d = 1; for (let n = tree.nodes[taskId]; n?.parentId !== undefined; n = tree.nodes[n.parentId]) d++; return d; }
  /** New money for a task: its limit and every ancestor's limit and delegated rise together, so no available figure above it falls. */
  #grow(tree: TreeBody, taskId: string, add: Amounts): void {
    this.#mustBeOpen(tree);
    const node = tree.nodes[taskId]!;
    addTo(node.limit, add);
    for (let n = node; n.parentId !== undefined;) { const p = tree.nodes[n.parentId]!; addTo(p.limit, add); addTo(p.delegated, add); n = p; }
  }

  /** The tree is one record, so concurrent decisions take turns: the loser reads again and decides again (up to 80 tries, with a short random pause). */
  async #retrying<T>(run: () => Promise<T>): Promise<T> {
    let conflicts = 0;
    for (let attempt = 1; ; attempt++) {
      try { return await run(); } catch (error) {
        const race = error instanceof DomainError && error.code === "stale_revision";
        const first = error instanceof DomainError && error.code === "command_conflict" && ++conflicts <= 3;
        if (!(race || first) || attempt >= 80) throw error;
        await this.#pause(attempt);
      }
    }
  }
}
