import { createHash } from "node:crypto";
import { canonicalJson } from "../storage/json.js";
import type { Aggregate, AggregateRef, Change, ControllerStorage, JsonObject } from "../storage/types.js";
import type { DecisionService, RecordDecision } from "../decisions/decisions.js";
import { GATE_TOPIC, normalTopic, TOPIC } from "../decisions/records.js";
import { DomainError } from "../domain/errors.js";
import { derivedId } from "../domain/ids.js";
import { onlyKnown, revision as checkRevision, type TaskBody, type View } from "../domain/model.js";
import { CommandRunner, view, type RunnerOptions } from "../domain/runner.js";
import type { BudgetService } from "../budgets/budgets.js";
import type { GrantService } from "../security/grants.js";
import type { ProjectService } from "../domain/service.js";
import type { AssignmentService } from "../domain/assignments.js";
import { allows, inTaskScope } from "../security/access.js";
import { scopedCommandId } from "../security/credentials.js";
import type { NoActor, Principal } from "../security/principals.js";
import { redactText } from "../security/redact.js";
import { clean, invalid, optionalPlain, plain, whole } from "../standups/shared.js";
import { ATTENDANCE_LIMITS, type MeetingDecision } from "./attendance.js";
import { MEETING_LIMITS, authorityOf, type AgendaBody, type MeetingService, type OccurrenceBody, type OwnerQuestionBody } from "./meetings.js";
import { safeSlice } from "../lifecycle/handoff-cut.js";
import {
  ENTRY_TAGS, FINAL_MOTION_STATES,
  type BallotBody, type ChangeRecord, type DecisionLogBody, type DecisionLogOutcome, type DecisionPattern, type DecisionRecordBody, type MeetingEntryBody, type EntryKind, type EntryTag, type MotionBody, type MotionState, type OpenIndexBody, type UnloggedIndexBody, type WideningWindowBody, type OwnerResponse,
  type PlanBody, type ProcedureNote, type ProposedChange, type RecordBody, type SourceCite, type MeetingSummaryBody, type SummaryContent,
} from "./record-types.js";
import { buildSummary } from "./summary.js";
import { PROCEDURE_KIND, noteOf, type ProcedureBody } from "./procedure-types.js";
import { BALLOT_VALUES, castingOutcome, tallyOf, verdictOf, type BallotValue, type CountedBallot, type QuorumRule, type ThresholdRule, type VoteOutcome, type Tally, type TieBreak } from "./votes.js";

export type * from "./record-types.js";

/** How a kind of change is carried out. The controller registers one per kind it is willing to let a meeting decide (for example `task.update`). */
export interface ChangeApplier {
  /** The access action the carrying agent must hold, at the moment the change is applied, for the change's target (an action of the A02 grants). */
  readonly action: string;
  /** The project the target belongs to; `undefined` when it does not exist. */
  project(target: { kind: string; id: string }): Promise<string | undefined>;
  /**
   * Set for a kind of change that widens what someone may do or spend (a grant, a budget): the approval policy's class for it. Such a kind is allowed in a motion (owner decision 2026-10-29, answer to question 3 of the M02d design set),
   * but the decision waits for the owner unless the policy lets that class through (`widening`); otherwise it is carried out only once the owner agrees.
   */
  readonly widens?: "access-change" | "spend";
  /** Carries the change out. `commandId` is stable per change, so a repeat after a crash does it once. A `stale_revision` refusal means the target moved and the change is not applied. */
  apply(change: { readonly commandId: string; readonly actor: string; readonly target: { kind: string; id: string }; readonly expectedRevision: number; readonly patch: JsonObject; /** Who allowed it: `owner:agreed` (the owner agreed to the decision) `policy:<class>` (the approval policy let its class through) or `steward:<class>` (the steward agent allowed it). */ readonly agreedBy: string; /** The principal the effect was started as (fixed when the change entered `applying`; `actor` is the same value). */ readonly actedAs?: string }): Promise<{ revision?: number }>;
}

/**
 * A budget raise for a task, decided in a meeting (card M02e). It widens spend, so it is carried out only with the owner's agreement or where the approval policy lets spend through (the profile, with a specific setting
 * overriding it); it adds exactly the amounts the decision named to the task it named, as the controller's own identity, recording who allowed it.
 */
export function budgetRaiseApplier(budgets: Pick<BudgetService, "raiseAgreed">, controller: Principal, projects: Pick<ProjectService, "getTask">): ChangeApplier {
  return {
    action: "budget.manage",
    widens: "spend",
    async project(target) { return target.kind === "task" ? (await projects.getTask(target.id))?.projectId : undefined; },
    async apply(change) {
      const patch = change.patch as { costMicros?: unknown; computeMs?: unknown };
      const known = Object.keys(patch).every((k) => k === "costMicros" || k === "computeMs");
      const number = (v: unknown): number | undefined => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : undefined);
      const costMicros = number(patch.costMicros); const computeMs = number(patch.computeMs);
      if (!known || (patch.costMicros !== undefined && costMicros === undefined) || (patch.computeMs !== undefined && computeMs === undefined) || (costMicros === undefined && computeMs === undefined)) {
        throw new DomainError("invalid_command", "a budget raise names costMicros and/or computeMs as positive whole numbers and nothing else");
      }
      if (change.target.kind !== "task") throw new DomainError("invalid_command", "a budget raise targets a task");
      await budgets.raiseAgreed(controller, { commandId: change.commandId, taskId: change.target.id, ...(costMicros === undefined ? {} : { costMicros }), ...(computeMs === undefined ? {} : { computeMs }), decisionId: change.commandId, agreedBy: change.agreedBy });
      return {};
    },
  };
}

/** Task titles and descriptions, through the project service (which checks the expected revision itself). */
export function taskUpdateApplier(projects: ProjectService): ChangeApplier {
  return {
    action: "task.update",
    async project(target) { return target.kind === "task" ? (await projects.getTask(target.id))?.projectId : undefined; },
    async apply(change) {
      const patch = change.patch as { title?: unknown; description?: unknown };
      const done = await projects.updateTask({
        commandId: change.commandId, actor: change.actor, taskId: change.target.id, expectedRevision: change.expectedRevision,
        ...(typeof patch.title === "string" ? { title: patch.title } : {}), ...(typeof patch.description === "string" ? { description: patch.description } : {}),
      });
      return { revision: done.revision };
    },
  };
}

/**
 * An ownership change decided in a meeting (card M02e): the task goes to another agent through the assignment service (a transfer when it is assigned, an assignment when it is released or never was). The carrying agent must
 * hold `assignment.manage` for the task. An assignee does receive things: automatic admission of attempts, the task's title and description in the work order, the task's budget draw and the coordinator's inquiries. So the new
 * owner must be an active agent. If it lacks `attempt.work` or `task.read` on the task the move is still made at once (owner decision 2026-10-30, no accept-first step) and a warning names the missing rights. The move is not a grant of rights: the new holder gets none by it. The dispatcher does not run an attempt for an agent that lacks `attempt.work` or `task.read` on the task (it opens the normal grant blocker naming what is missing), so the work waits until the owner grants them.
 *
 * The patch carries the assignment as it stood when the decision was made: `from` (the owner's agent id, or null when the task was released or never assigned) and, when an assignment record exists, its `generation` and `revision`.
 * The move is refused unless the assignment still matches (a later transfer or release by the owner stands); if it already shows the new owner at a later generation this very change was carried out and nothing is done.
 * The transfer command is built from these decision-time values only, so a replay has the same payload. A task with a running attempt is refused: the hand-off service is the way to move it (a later card).
 */
export function taskReassignApplier(
  assignments: Pick<AssignmentService, "getAssignment" | "assignTask" | "transferTask" | "history">, projects: Pick<ProjectService, "getTask">,
  principals: { get(id: string): Promise<{ state: string } | undefined> },
  missingRights: (agentPrincipalId: string, projectId: string, taskId: string) => Promise<readonly string[]>,
  warn?: (event: { readonly commandId: string; readonly agent: string; readonly taskId: string; readonly projectId: string; readonly missing: readonly string[] }) => Promise<void>,
): ChangeApplier {
  const bad = (why: string): never => { throw new DomainError("invalid_command", why); };
  const whole1 = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 1;
  return {
    action: "assignment.manage",
    async project(target) { return target.kind === "task" ? (await projects.getTask(target.id))?.projectId : undefined; },
    async apply(change) {
      const patch = change.patch as { toAgent?: unknown; from?: unknown; generation?: unknown; revision?: unknown; via?: unknown };
      if (patch.via !== undefined && patch.via !== "recovery") bad("via, when given, is recovery");
      if (Object.keys(patch).some((k) => !["toAgent", "from", "generation", "revision", "via"].includes(k)) || typeof patch.toAgent !== "string" || !AGENT.test(patch.toAgent)) bad("a reassignment names toAgent (agent:<name>), the assignment it observed (from, generation, revision) and nothing else");
      const toAgent = patch.toAgent as string;
      if (!(patch.from === null || (typeof patch.from === "string" && AGENT.test(patch.from)))) bad("a reassignment names from: the agent that held the task when it was decided, or null when it was released or never assigned");
      if ((patch.generation === undefined) !== (patch.revision === undefined) || (patch.generation !== undefined && (!whole1(patch.generation) || !whole1(patch.revision)))) bad("a reassignment names the observed generation and revision together, as positive whole numbers, or neither (never assigned)");
      if (patch.generation === undefined && patch.from !== null) bad("an assigned task's reassignment names the observed generation and revision");
      if (change.target.kind !== "task") bad("a reassignment targets a task");
      const from = patch.from as string | null;
      const observed = (patch.generation as number | undefined) ?? 0;
      const observedRevision = patch.revision as number | undefined;
      const to = { kind: "agent", id: toAgent.slice("agent:".length) };
      const taskId = change.target.id;
      const current = await assignments.getAssignment(taskId);
      const reason = (patch.via === "recovery" ? `recovery step (${change.agreedBy}); ${change.commandId}` : `agreed in a meeting (${change.agreedBy}); ${change.commandId}`).slice(0, 500);
      const holder = current !== undefined && current.state === "assigned" && current.owner !== undefined ? `${current.owner.kind}:${current.owner.id}` : null;
      const generation = current === undefined ? 0 : current.generation;
      // The owner's warning is part of the change: a failure to record it propagates, the change stays "applying" and is replayed (the move is already done then, and the warning is made again under its own stable command ID).
      // Only the chair's notice is best effort (inside the sink). A refusal from the notification service is turned into "unavailable" so the change is retried, not marked failed after the move was made.
      const warnOnce = async (): Promise<void> => {
        const projectId = (await projects.getTask(taskId))?.projectId ?? "";
        const missing = await missingRights(toAgent, projectId, taskId).catch(() => ["task.read", "attempt.work"]);
        if (missing.length === 0 || warn === undefined) return;
        try { await warn({ commandId: change.commandId, agent: toAgent, taskId, projectId, missing: [...missing].slice(0, 10) }); }
        catch (error) { throw error instanceof DomainError ? new DomainError("unavailable", `the warning about ${toAgent} could not be recorded yet: ${error.message}`, { cause: error }) : error; }
      };
      // This very change, already carried out (or the same owner is in place): nothing to do beyond a warning a crash may have cut off. That is repeated only when the holder's generation is the one this decision's own move began
      // (its reason carries the change's command ID); a later move of the owner to the same agent by hand is not this decision's and warns nothing.
      if (holder === toAgent && generation >= observed) {
        if (generation > observed) {
          const own = (await assignments.history(taskId)).find((g) => g.generation === observed + 1);
          if (own !== undefined && own.owner.kind === "agent" && `agent:${own.owner.id}` === toAgent && typeof own.reason === "string" && own.reason.includes(change.commandId)) await warnOnce();
        }
        return {};
      }
      const principal = await principals.get(toAgent);
      if (principal === undefined || principal.state !== "active") bad(`${toAgent} is not an active agent`);
      if (holder !== from || generation !== observed) throw new DomainError("stale_revision", `the assignment of ${taskId} changed since the decision (now ${holder ?? "unassigned"} at generation ${generation}, was ${from ?? "unassigned"} at generation ${observed})`);
      if (current !== undefined && current.activeAttemptId !== undefined) bad("the task has a running attempt: use a hand-off");
      // Owner decision 2026-10-30: the move is made at once, with no accept-first step; a new holder that lacks rights for the work is reported in a warning after the move.
      const done = from !== null
        ? await assignments.transferTask({ commandId: change.commandId, actor: change.actor, taskId, expectedRevision: observedRevision!, to, reason })
        : await assignments.assignTask({ commandId: change.commandId, actor: change.actor, taskId, ...(observedRevision === undefined ? {} : { expectedRevision: observedRevision }), owner: to, reason });
      await warnOnce();
      return { revision: done.revision };
    },
  };
}

/**
 * A grant of rights decided in a meeting (card M02e). The target is the project the grant is for; the patch names the agent, the one action and when it ends. It widens rights, so it is carried out only with the
 * owner's agreement or where the owner set the access-change cell by hand (a specific setting overrides the profile; the engine otherwise keeps a change of rights a decision for the owner). The carrying agent must
 * hold `principal.manage`. The grant is direct, for this project only, and ends.
 */
export function grantApplier(grants: Pick<GrantService, "grantAgreed">, controller: Principal, projects?: Pick<ProjectService, "getTask">): ChangeApplier {
  return {
    action: "principal.manage",
    widens: "access-change",
    async project(target) { return target.kind === "project" ? target.id : undefined; },
    async apply(change) {
      const patch = change.patch as { grantee?: unknown; action?: unknown; expiresAt?: unknown; basis?: unknown; taskId?: unknown };
      const bad = (why: string): never => { throw new DomainError("invalid_command", `a grant names ${why}`); };
      if (Object.keys(patch).some((k) => !["grantee", "action", "expiresAt", "basis", "taskId"].includes(k))) bad("grantee, action, expiresAt, basis and optionally one taskId and nothing else");
      if (change.target.kind !== "project") bad("the project it is for as its target");
      if (typeof patch.grantee !== "string" || typeof patch.action !== "string" || typeof patch.expiresAt !== "string") bad("an agent, one action and an end time");
      let resource: { kind: string; id: string } | undefined;
      if (patch.taskId !== undefined) {
        if (typeof patch.taskId !== "string" || patch.taskId.length === 0 || projects === undefined) bad("a task of the project as its taskId");
        const task = await projects!.getTask(patch.taskId as string);
        if (task === undefined || task.projectId !== change.target.id) bad("a task of the project as its taskId");
        resource = { kind: "task", id: patch.taskId as string };
      }
      await grants.grantAgreed(controller, { commandId: change.commandId, grantee: patch.grantee as string, action: patch.action as string, project: change.target.id, ...(resource === undefined ? {} : { resource }), expiresAt: patch.expiresAt as string, basis: typeof patch.basis === "string" && patch.basis.length > 0 ? patch.basis : "agreed in a meeting", decisionId: change.commandId, agreedBy: change.agreedBy });
      return {};
    },
  };
}

export interface RecordOptions extends RunnerOptions {
  /** The agent's grants and restrictions as they are now (A02): production wiring is the principal service's lookup passed through `GrantService.effective`. Never taken from a caller. Missing or `undefined`: the agent holds nothing. */
  readonly authority?: (agentPrincipalId: string) => Promise<Principal | undefined>;
  /** What a meeting may decide, by kind of change. */
  readonly appliers?: Readonly<Record<string, ChangeApplier>>;
  /** Whether a cited record can be shared with the meeting's readers. Default: nothing can (so a conclusion that cites a record is published as unverifiable). Asking for a rationale never grants access to a source. */
  readonly shareable?: (cite: SourceCite) => Promise<boolean>;
  /** Writes a short narrative overview of a record that is already complete. If it throws, the summary is kept without it. */
  readonly narrate?: (input: { readonly summary: SummaryContent }) => Promise<string>;
  /**
   * Told of each change of a decision that was carried out or not carried out, once it has a final state (card C09f): the target, the outcome and the reason, for the task activity. Best effort and repeatable (the caller derives a stable
   * command ID from the decision and the change); a failure never changes the decision.
   */
  readonly onChange?: (event: { decisionId: string; index: number; projectId: string; target: { kind: string; id: string }; state: "applied" | "not-applied"; summary: string; reason?: string }) => Promise<void>;
  /** Whether the approval policy lets a class of widening change be carried out without asking the owner (spend follows the profile: strict asks, derived and autonomous let it through in development; rights are the owner's unless the owner set that cell by hand). Missing: always ask the owner. */
  readonly widening?: (cls: "access-change" | "spend", projectId: string) => Promise<"allow" | "ask">;
  /** The most widening changes (grants, budget raises) one decision may have carried out without the owner's agreement (the policy letting them through); more wait for the owner. Missing, or resolving to undefined: no limit. The owner agreeing to the decision lifts it (card M02g). */
  readonly policyWideningLimit?: (projectId: string) => Promise<number | undefined>;
  /** The most widening changes one project may have started on a delegate's leave (the approval policy or the steward) inside `windowMinutes`, counted across all its decisions, so splitting a list over several decisions cannot get round the per-decision limit. Missing or undefined: no cap. At the cap a widening change waits for the owner, as at the per-decision limit; the owner's agreement lifts it (card M02h). */
  readonly policyWideningCap?: (projectId: string) => Promise<{ readonly max: number; readonly windowMinutes: number } | undefined>;
  /**
   * The steward agent (card M02h): asked about a widening change the approval policy would leave to the owner, when `stewardEnabled` says it may decide that class in that project (default: never). It sees a bounded description
   * (no patch words) and answers allow or ask; anything else, a throw or a timeout counts as ask, so a failing steward only sends the change to the owner. An allow starts the change as `steward:<class>`, under the same limits as the policy's leave.
   */
  readonly steward?: (input: StewardInput) => Promise<{ readonly verdict: "allow" | "ask"; readonly reason?: string }>;
  /** Seconds the steward has to answer (default 60). */
  readonly stewardSeconds?: number;
  /** Seconds the narrator has to write an overview (default 60, as the steward); past that the summary is kept without one, marked `overviewFailed`. */
  readonly narrateSeconds?: number;
  readonly stewardEnabled?: (cls: "access-change" | "spend", projectId: string) => Promise<boolean>;
  /** Minutes after which a decision that stayed put back to waiting for the owner (a held decision) ends as a decline, so silence never widens anything. Missing or 0: holds never expire. Checked by the sweep (card M02h). */
  readonly holdExpiryMinutes?: () => Promise<number | undefined>;
  /** How much of the decision log one read scans: entries per storage read and the most reads per call (default 100 and 20). */
  readonly logScan?: { readonly pageSize: number; readonly reads: number };
  /** Minutes a vote stays open (default 10), unless the vote names its own. */
  readonly voteMinutes?: number;
  /** Minutes after a meeting ends before the lease hands its outcomes back by itself (default 60; card M03i). Until then the owner, a host or a service can return them with a question to the owner. */
  readonly autoReturnMinutes?: number;
  /** Configured quorum & adoption threshold rules read when a vote opens and pinned on the motion so mid-vote changes never affect an open vote (card M06). */
  readonly voteRules?: () => Promise<{ readonly quorum?: QuorumRule; readonly threshold?: ThresholdRule }>;
}

/** What the steward agent is shown about a change: the kind, class, target, a cut and redacted summary of what the agents wrote, a digest of the patch, safe counters, and how much widening this decision has already done on a delegate's leave. */
export interface StewardInput {
  readonly decisionId: string;
  readonly projectId: string;
  readonly kind: string;
  readonly widens: "access-change" | "spend";
  readonly target: { readonly kind: string; readonly id: string };
  readonly summary: string;
  readonly patchHash: string;
  readonly counters: { readonly [key: string]: number | string };
  readonly delegatedInDecision: number;
}

/** The counting behind `learnedPatterns`, on its own so it is tested without a store. */
export function patternsOf(entries: readonly DecisionLogBody[], minAgreed: number): DecisionPattern[] {
  const groups = new Map<string, { projectId: string; kind: string; widens: "access-change" | "spend"; agreed: number; refused: number; delegated: number; other: number; ownerAsked: number }>();
  for (const e of entries) {
    if (e.widens === undefined) continue;
    const key = JSON.stringify([e.projectId, e.kind, e.widens]);
    const g = groups.get(key) ?? { projectId: e.projectId, kind: e.kind, widens: e.widens, agreed: 0, refused: 0, delegated: 0, other: 0, ownerAsked: 0 };
    if (e.outcome === "applied" && e.decidedBy === "owner") { g.agreed++; if (e.setting === "ask") g.ownerAsked++; }
    else if (e.outcome === "applied") g.delegated++;
    else if (e.outcome === "declined" || e.outcome === "overridden") g.refused++;
    else g.other++;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => (a.projectId + a.kind < b.projectId + b.kind ? -1 : 1)).map((g) => {
    const base = { projectId: g.projectId, kind: g.kind, widens: g.widens, ownerAgreed: g.agreed, ownerRefused: g.refused, delegatedApplied: g.delegated, notApplied: g.other };
    // Only changes the policy actually asked about count as evidence for letting the class through; a clean record is no refusal and no failure of any kind.
    if (g.ownerAsked < minAgreed || g.refused > 0 || g.other > 0) return base;
    return { ...base, suggestion: { set: "allow" as const, cls: g.widens, projectId: g.projectId, text: `You agreed to all ${g.ownerAsked} ${g.kind} changes the policy asked you about for this project and never refused or lost one; if you want them without asking, set the approval policy for ${g.widens === "spend" ? "spend" : "rights"} in this project to allow.` } };
  });
}

export const RECORD_LIMITS = {
  text: 4000, reason: 500, entries: 1000, systemEntries: 50, motions: 30, trail: 60, tagged: 100, corrections: 100, changes: 10, versions: 20, sources: 5, openRecords: 100, patchBytes: 4000,
  voteMinutes: 10, voteMinutesMax: 120, abandonMinutes: 120, page: 100, retries: 12, history: 10, pendingAlternatives: 8, askOwner: 10, ownerAnswers: 10, autoReturnMinutes: 60, autoReturnPerPass: 5, autoReturnIndex: 50, stewardSeconds: 60, narratePerPass: 3, pendingScan: 200,
} as const;

const AGENT = /^agent:[a-z0-9][a-z0-9-]{0,39}$/;
const OCCURRENCE_ID = /^mto-[a-z2-7]{20}$/;
const RECORD_ID = /^mrc-[a-z2-7]{20}$/;
const MOTION_ID = /^mmo-[a-z2-7]{20}$/;
const DECISION_ID = /^mdn-[a-z2-7]{20}$/;
const ENTRY_ID = /^mte-[a-z2-7]{20}-[0-9]{1,5}$/;
const AGENDA_ID = /^mag-[a-z2-7]{20}$/;
const TASK_ID = /^task-[a-z2-7]{20}$/;
/** What a meeting may never decide, whatever is registered: permissions, budgets, configuration and the like. A motion widens nothing. */
const NEVER = /^(?:\*|principal\.|grant|restriction|budget\.|config\.|routing\.|review\.policy|catalog\.|environment\.|mcp\.|agent\.manage|recovery\.|resource\.scope|project\.participants|events\.)/;

const OPEN_KIND = "meeting-record-open";
/** Per project: ended records whose outcomes the lease still has to hand back (card M03i). */
const RETURN_KIND = "meeting-record-return";
const LOG_KIND = "meeting-decision-log";
/** Per project: the decisions that may still lack log lines (see `UnloggedIndexBody`). */
const UNLOGGED_KIND = "meeting-decision-unlogged";
const WINDOW_KIND = "meeting-widening-window";
/** Agreed on a delegate's leave rather than by the owner: the approval policy or the steward agent (not the vote's own `policy:none`). */
const delegated = (agreedBy: string | undefined): boolean => agreedBy !== undefined && agreedBy !== "policy:none" && (agreedBy.startsWith("policy:") || agreedBy.startsWith("steward:"));
/**
 * The starts of the cap's rolling window still inside it at `now` (card M02h): those less than one window old. A start stamped later than `now` (the clock was set back) still counts until the clock has passed it by one window: a clock set
 * back never frees places early; the block it can cause lasts the set-back plus one window, and the owner's agreement lifts it at any time.
 */
export const windowStarts = (w: WideningWindowBody | undefined, now: string, windowMinutes: number): string[] => {
  const t = ms(now);
  const starts = Array.isArray(w?.starts) ? w.starts.filter((s): s is string => typeof s === "string" && Number.isFinite(ms(s))) : [];
  return starts.filter((s) => t - ms(s) < windowMinutes * 60_000);
};
/** Why a decision no longer takes the owner's answer: answered, or (card M02h) its hold ran out unanswered, which is a decline made by time and not the owner's. */
const answeredText = (d: { readonly ownerResponse: string; readonly holdExpiredAt?: string }): string =>
  d.holdExpiredAt !== undefined ? `nobody answered this decision in time, so it ended as declined at ${d.holdExpiredAt}; to carry it out now, put it to a meeting again` : `the owner already answered (${d.ownerResponse})`;
/** Model output kept as text (the narrator's overview, the steward's reason): control and text-direction characters removed, so a stored or shown text cannot hide or reorder what it says. */
// Built from a string (escapes as text): a literal line or paragraph separator in a regular expression literal would end the line in the emitted code.
const MODEL_TEXT_STRIP = new RegExp("[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u2069\\ufeff]", "g");
export const plainModelText = (text: string): string => text.replace(MODEL_TEXT_STRIP, "");
/** How many decisions one sweep call looks at for missing log lines, and how many storage reads the log reader makes. */
const LOG_SWEEP_DECISIONS = 20;
const LOG_READ_PAGES = 20;
/** Counters for the decision log that carry no content: amounts of a budget raise, the action a grant names, otherwise only how many fields the patch has. */
function logCounters(c: ChangeRecord): { [key: string]: number | string } {
  const p = c.patch as Record<string, unknown>;
  const out: { [key: string]: number | string } = { fields: Object.keys(p).length };
  if (c.kind === "budget.raise") { if (typeof p["costMicros"] === "number") out["costMicros"] = p["costMicros"]; if (typeof p["computeMs"] === "number") out["computeMs"] = p["computeMs"]; }
  else if (c.kind === "grant.add" && typeof p["action"] === "string") out["action"] = p["action"].slice(0, 80);
  return out;
}

const isService = (p: Principal): boolean => (p.kind === "owner" || p.kind === "host" || p.kind === "service") && p.taskScope === undefined;
const ms = (iso: string): number => Date.parse(iso);
const addMinutes = (iso: string, minutes: number): string => new Date(ms(iso) + minutes * 60_000).toISOString();
const entryIdOf = (recordId: string, seq: number): string => `mte-${recordId.slice(4)}-${seq}`;
const forbidden = (by: Principal, what: string): DomainError => new DomainError("forbidden", `${by.id} may not ${what}`);
const known = <T>(a: Aggregate | undefined): T | undefined => (a === undefined ? undefined : (a.body as unknown as T));
const json = (value: object): JsonObject => JSON.parse(JSON.stringify(value)) as JsonObject;
const jsonClean = (value: object): JsonObject => clean(value as Record<string, unknown>);

interface Draft {
  readonly kind: EntryKind;
  readonly by: string;
  readonly speaker: string;
  readonly text: string;
  readonly tag?: EntryTag;
  readonly assignee?: string;
  readonly taskId?: string;
  readonly motionId?: string;
  readonly motionVersion?: number;
  readonly corrects?: string;
  readonly overrules?: string;
  readonly answers?: string;
  readonly sources?: readonly SourceCite[];
  readonly data?: JsonObject;
}

interface Loaded { readonly agg: Aggregate; readonly body: RecordBody }

/**
 * Votes, decisions and meeting summaries (card M02). It keeps the *record* of a meeting and the rules the record enforces; running the meeting (the floor, the rounds, the chair's questions) is the procedure cards' job (M05, M06), which
 * call these commands.
 *
 * - **A transcript of typed entries.** Statements, owner messages, motions, amendments, rulings, votes, corrections and presence, in order, appended one record at a time under a sequence number. Nothing is edited: a correction is a new
 *   entry linked to the one it corrects. The transcript is durable the moment an entry is acknowledged, whether or not the meeting is later interrupted or a summarizer fails.
 * - **Motions and ballots.** A motion has versions; a material amendment makes a new version and needs a fresh vote. Ballots (with a required reason, abstentions included) are bound to the version, individual, hidden until the vote
 *   concludes, and revealed together; the roster is fixed when the record opens, so duplicate sessions, new agents and late roster edits add no voice. Quorum is a majority of the roster; the owner is never needed for it; absence is never
 *   approval. A tie is broken by the chair without a double vote (`votes.ts`). A vote has a time limit and a lease: a stuck vote or an abandoned record is closed by `sweep`.
 * - **Decisions.** A concluded motion becomes a decision record with the tally, the table of reasons, the dissent and a link to the discussion. An adopted decision is *in scope* only when the agenda item allows the team to act, no owner
 *   decision stands on its topic, and the carrying agents hold the action now (A02); otherwise it stays a recommendation. It is applied change by change, each against the revision it was proposed on: a target that moved means "not applied".
 *   A decision never grants anything, so an old grant is not reopened, and a grant revoked since the meeting is not honoured.
 * - **Owner presence.** The owner's arrival and departure are entries; the arrival reports what has already been adopted and applied. With the owner present an adopted decision waits for the owner's response; its absence leaves an in-scope
 *   decision actionable. The owner may agree, decline, or make a separate alternative decision (C08's record), which needs no re-vote.
 * - **Summary.** Built from the records alone: attendance, key updates, decisions with reasons and a link to the discussion, dissent, unresolved questions, actions, and the plan; adopted is kept apart from applied. A conclusion that rests on a
 *   private record is marked unverifiable for readers who cannot be shown it.
 */
/** The owner decisions marked on a meeting decision, oldest first (the first version's single value is a list of one). */
const marked = (d: DecisionRecordBody): readonly string[] => [...new Set([...(d.pendingAlternative === undefined ? [] : [d.pendingAlternative]), ...(d.pendingAlternatives ?? [])])];
/** How the owner is told what became of an owner decision of theirs that is not linked to the meeting decision: in force, in dispute (and how to settle it) or replaced. */
const standing = (state: string): string => (state === "active" ? "is in force" : state === "disputed" ? "conflicts with another of your instructions, so nothing on that topic is in force until you choose" : "has since been replaced");
const repairHint = (topic: string, state: string): string => (state === "active" ? `if it should not stand, say what you decide on topic "${topic}" now (a later decision of yours replaces it)` : state === "disputed" ? "settle that conflict to choose" : "");
/**
 * The refusal when the owner's own decision was recorded under this command ID but is not the answer to this meeting decision: the meeting decision no longer waits for an answer (answered meanwhile, or it never waited: `neverWaited`), or the ID belongs to another meeting decision
 * (`elsewhere`). The owner is told the decision's id, topic and state, that it is not linked, and how to repair it.
 */
const orphanError = (id: string, topic: string, state: string, response: string, how: "waited" | "neverWaited" | "elsewhere" | "unknown" = "waited"): DomainError => {
  const hint = repairHint(topic, state);
  const why = how === "elsewhere" ? "but for another meeting decision, not for this one" : how === "unknown" ? "but nothing shows which meeting decision it was for (it was recorded before that was kept), so it is not used for this one" : how === "neverWaited" ? `but this meeting decision does not wait for your answer (${response})` : `but this meeting decision no longer waits for an answer (${response})`;
  return new DomainError("invalid_command", `your decision ${id} on topic "${topic}" was recorded under this command ID and ${standing(state)}, ${why}; your decision is not linked to it${hint === "" ? "" : `; ${hint}`}`, { field: "alternative" });
};
/**
 * What an owner's answer to a decision did (card M02h). `ownerDecisionId` the owner's own decision when the answer was an alternative; `ownerDecisionDisputed` when that decision conflicts with another instruction on its topic.
 * `applied` the changes carried out in all after an agreement; `stillApplying` a started change could not be finished just now; `passFailed` carrying out stopped with changes still adopted; `replayed` the same command sent again.
 * From the record before and after the call, each change in exactly one count: `carriedOut` carried out by this call, `refused` the codes of those it refused, `alreadyDone` done before, `refusedBefore` refused before, `stillOpen` still adopted or applying (`applying` of them started).
 */
export interface OwnerAnswer { ownerDecisionId?: string; orphanedDecisions?: { id: string; topic: string; state: string }[]; applied?: number; stillApplying?: true; passFailed?: true; replayed?: true; ownerDecisionDisputed?: true; carriedOut: number; refused: string[]; alreadyDone: number; refusedBefore: number; stillOpen: number; applying: number }

export class MeetingRecordService {
  readonly #runner: CommandRunner;
  readonly #deps: { meetings?: MeetingService; decisions?: DecisionService };
  readonly #options: RecordOptions;
  /** Per project: the listed meeting the next hand-back pass starts from (see `#sweepReturns`). Bounded by the projects swept. */
  readonly #returnFrom = new Map<string, string>();

  private constructor(runner: CommandRunner, deps: { meetings?: MeetingService; decisions?: DecisionService }, options: RecordOptions) { this.#runner = runner; this.#deps = deps; this.#options = options; }

  static withEpoch(storage: ControllerStorage, epoch: number, deps: { meetings?: MeetingService; decisions?: DecisionService } = {}, options: RecordOptions = {}): MeetingRecordService {
    return new MeetingRecordService(new CommandRunner(storage, epoch, options), deps, options);
  }

  // ---- opening and presence ----------------------------------------------------------------------------------------------------------------

  /**
   * Opens the record of a live meeting that is still planned: owner, host, service, or `meeting.manage` in the project. The roster is the occurrence's (fixed from here on); those it could not reach are absent, not abstaining.
   * `chair` is an agent (on the roster or not); with none, a tie fails.
   */
  async open(by: Principal, command: NoActor & { occurrenceId: string; chair?: string }): Promise<{ id: string; replayed: boolean }> {
    onlyKnown(command, ["commandId", "occurrenceId", "chair"]);
    const occurrenceId = typeof command.occurrenceId === "string" && OCCURRENCE_ID.test(command.occurrenceId) ? command.occurrenceId : invalid("occurrenceId", "is not a meeting ID");
    const chair = command.chair === undefined ? undefined : await this.#agent(command.chair, "chair");
    const id = derivedId("mrc", occurrenceId);
    const result = await this.#cmd("meeting.record.open", by, command.commandId, async () => ({
      payload: clean({ occurrenceId, chair }),
      build: async () => {
        const occ = known<OccurrenceBody>(await this.#runner.get("meeting-occurrence", occurrenceId));
        if (occ === undefined || !(isService(by) || allows(by, "meeting.manage", occ.projectId))) throw forbidden(by, "open that meeting's record");
        if (occ.mode !== "live" || occ.state !== "planned") throw new DomainError("invalid_command", `meeting ${occurrenceId} is ${occ.mode === "live" ? occ.state : "a catch-up report"}; there is nothing to hold`, { field: "occurrenceId" });
        if ((await this.#runner.get("meeting-record", id)) !== undefined) throw new DomainError("invalid_command", `meeting ${occurrenceId} already has a record`, { field: "occurrenceId" });
        const now = this.#runner.now();
        const index = await this.#runner.get(OPEN_KIND, occ.projectId);
        const ids = known<OpenIndexBody>(index)?.ids ?? [];
        if (ids.length >= RECORD_LIMITS.openRecords) throw new DomainError("unavailable", `${RECORD_LIMITS.openRecords} meeting records are already open in this project; finish some first`);
        const withheld = occ.participants.filter((p) => p.status !== "eligible" && p.status !== "owner-invited").map((p) => p.id);
        const body: RecordBody = {
          occurrenceId, projectId: occ.projectId, title: occ.title, state: "open", ...(chair === undefined ? {} : { chair }), chairChanges: 0, roster: occ.participants.map((p) => p.id), withheld, attended: [],
          ownerPresent: false, ownerJoins: 0, endsAt: occ.endsAt, nextSeq: 1, tagged: [], corrections: [], motions: [], openedAt: now, openedBy: by.id,
        };
        const ref: AggregateRef = { kind: "meeting-record", id };
        const indexBody: OpenIndexBody = { projectId: occ.projectId, ids: [...ids, id] };
        const indexChange: Change = index === undefined ? { type: "create", ref: { kind: OPEN_KIND, id: occ.projectId }, body: json(indexBody) } : { type: "update", ref: { kind: OPEN_KIND, id: occ.projectId }, expectedRevision: index.revision, body: json(indexBody) };
        return { ref, creates: true, changes: [{ type: "create", ref, body: json(body) }, indexChange], detail: { projectId: occ.projectId, occurrenceId } };
      },
    }));
    return { id: result.id, replayed: result.replayed };
  }

  /** Names or removes the chair (owner, host, service, or a manager). A vote opened under another chair can no longer take a casting vote: its tie fails. */
  async setChair(by: Principal, command: NoActor & { recordId: string; chair: string | null }): Promise<void> {
    onlyKnown(command, ["commandId", "recordId", "chair"]);
    const recordId = this.#recordId(command.recordId);
    const chair = command.chair === null ? null : await this.#agent(command.chair, "chair");
    await this.#cmd("meeting.record.chair", by, command.commandId, async () => ({
      payload: { recordId, chair },
      build: async () => {
        const head = await this.#open(recordId);
        if (!this.#controls(by, head.body)) throw forbidden(by, "change that meeting's chair");
        const { chair: _old, ...rest } = head.body;
        void _old;
        const next: RecordBody = { ...rest, ...(chair === null ? {} : { chair }), chairChanges: head.body.chairChanges + 1 };
        const done = this.#append(head, next, [{ kind: "presence", by: by.id, speaker: by.id, text: chair === null ? "The chair was removed." : `${chair} is now the chair.` }]);
        return { ref: done.ref, creates: false, changes: done.changes, detail: { projectId: head.body.projectId } };
      },
    }));
  }

  /** A roster member joins the meeting (it can be asked, and counts as present). Absent members (paused, suspended, stopped when the meeting was made) cannot join: that is the owner's wake decision, not this one. */
  async join(by: Principal, command: NoActor & { recordId: string }): Promise<void> { await this.#presence(by, command, "joined"); }
  async leave(by: Principal, command: NoActor & { recordId: string }): Promise<void> { await this.#presence(by, command, "left"); }

  async #presence(by: Principal, command: NoActor & { recordId: string }, what: "joined" | "left"): Promise<void> {
    onlyKnown(command, ["commandId", "recordId"]);
    const recordId = this.#recordId(command.recordId);
    await this.#cmd(`meeting.record.${what}`, by, command.commandId, async () => ({
      payload: { recordId },
      build: async () => {
        const head = await this.#open(recordId);
        if (!this.#member(by, head.body)) throw forbidden(by, "take part in that meeting");
        const attended = head.body.attended.includes(by.id) ? head.body.attended : [...head.body.attended, by.id];
        const done = this.#append(head, { ...head.body, attended }, [{ kind: "presence", by: by.id, speaker: by.id, text: `${by.id} ${what}.` }]);
        return { ref: done.ref, creates: false, changes: done.changes, detail: { projectId: head.body.projectId } };
      },
    }));
  }

  /**
   * The owner arrives (only the authenticated owner). Recorded as a durable entry that reports what has already happened: votes open, decisions adopted, and what was and was not applied, from the records. Arrival decides nothing.
   */
  async ownerJoin(by: Principal, command: NoActor & { recordId: string }): Promise<{ report: string }> {
    onlyKnown(command, ["commandId", "recordId"]);
    if (by.kind !== "owner") throw forbidden(by, "join as the owner");
    const recordId = this.#recordId(command.recordId);
    let report = "";
    await this.#cmd("meeting.record.owner-join", by, command.commandId, async () => ({
      payload: { recordId },
      build: async () => {
        const head = await this.#open(recordId);
        const lines = await this.#progress(head.body);
        report = lines;
        // A decision adopted while the owner was away but not yet carried out waits for the owner now that they are here.
        const holds: Change[] = [];
        for (const id of head.body.motions) {
          const m = known<MotionBody>(await this.#runner.get("meeting-motion", id));
          const agg = m?.decisionId === undefined ? undefined : await this.#runner.get("meeting-decision", m.decisionId);
          const d = known<DecisionRecordBody>(agg);
          if (agg === undefined || d === undefined || d.outcome !== "adopted" || d.scope !== "in-scope" || d.ownerResponse !== "not-asked") continue;
          if (d.changes.some((c) => c.state === "adopted") && !d.changes.some((c) => c.state === "applying")) holds.push({ type: "update", ref: { kind: "meeting-decision", id: agg.id }, expectedRevision: agg.revision, body: json({ ...d, ownerResponse: "pending" }) });
        }
        const done = this.#append(head, { ...head.body, ownerPresent: true, ownerJoins: head.body.ownerJoins + 1 }, [{ kind: "presence", by: by.id, speaker: by.id, text: `The owner joined. ${lines}`, data: { ownerJoined: true } }]);
        return { ref: done.ref, creates: false, changes: [...done.changes, ...holds], detail: { projectId: head.body.projectId } };
      },
    }));
    if (report === "") report = await this.#progressOf(recordId);
    return { report };
  }

  /** The owner leaves. Departure authorizes nothing: a decision that waits for the owner still waits. */
  async ownerLeave(by: Principal, command: NoActor & { recordId: string }): Promise<void> {
    onlyKnown(command, ["commandId", "recordId"]);
    if (by.kind !== "owner") throw forbidden(by, "leave as the owner");
    const recordId = this.#recordId(command.recordId);
    await this.#cmd("meeting.record.owner-leave", by, command.commandId, async () => ({
      payload: { recordId },
      build: async () => {
        const head = await this.#open(recordId);
        const done = this.#append(head, { ...head.body, ownerPresent: false }, [{ kind: "presence", by: by.id, speaker: by.id, text: "The owner left. Nothing is authorized by leaving; a decision waiting for the owner still waits." }]);
        return { ref: done.ref, creates: false, changes: done.changes, detail: { projectId: head.body.projectId } };
      },
    }));
  }

  // ---- entries ----------------------------------------------------------------------------------------------------------------------------

  /**
   * Appends a statement, an owner message, a ruling or a correction. Motions, amendments and votes have their own commands. An agent writes as itself; the controller (owner, host or service) may write down a roster agent's turn with
   * `speaker`, and the entry then shows both. Only the owner writes owner messages and overrules a ruling; only the chair rules. A correction is a new entry linked to the original, which is kept.
   */
  async append(by: Principal, command: NoActor & {
    recordId: string; kind: "statement" | "owner-message" | "ruling" | "correction"; text: string; speaker?: string; tag?: EntryTag; assignee?: string; taskId?: string; motionId?: string; corrects?: string; overrules?: string; answers?: string; sources?: readonly SourceCite[];
  }): Promise<{ id: string; seq: number; replayed: boolean }> {
    onlyKnown(command, ["commandId", "recordId", "kind", "text", "speaker", "tag", "assignee", "taskId", "motionId", "corrects", "overrules", "answers", "sources"]);
    const recordId = this.#recordId(command.recordId);
    if (!["statement", "owner-message", "ruling", "correction"].includes(command.kind as string)) invalid("kind", "must be statement, owner-message, ruling or correction (motions, amendments and votes have their own commands)");
    const text = plain(command.text, "text", RECORD_LIMITS.text);
    const tag = command.tag === undefined ? undefined : (ENTRY_TAGS as readonly string[]).includes(command.tag) ? command.tag : invalid("tag", `must be one of ${ENTRY_TAGS.join(", ")}`);
    if (tag !== undefined && command.kind !== "statement") invalid("tag", "only a statement is tagged");
    const assignee = command.assignee === undefined ? undefined : await this.#agent(command.assignee, "assignee");
    if (assignee !== undefined && tag !== "action" && tag !== "plan") invalid("assignee", "only an action or a plan item has an assignee");
    const taskId = command.taskId === undefined ? undefined : (typeof command.taskId === "string" && TASK_ID.test(command.taskId) ? command.taskId : invalid("taskId", "is not a task ID"));
    if (taskId !== undefined && tag !== "action" && tag !== "plan") invalid("taskId", "only an action or a plan item names a task");
    const motionId = command.motionId === undefined ? undefined : this.#motionId(command.motionId);
    if (motionId !== undefined && command.kind !== "ruling") invalid("motionId", "only a ruling is about a motion");
    const corrects = command.corrects === undefined ? undefined : this.#entryId(command.corrects, "corrects");
    if ((corrects !== undefined) !== (command.kind === "correction")) invalid("corrects", "a correction names the entry it corrects, and nothing else does");
    const overrules = command.overrules === undefined ? undefined : this.#entryId(command.overrules, "overrules");
    if (overrules !== undefined && command.kind !== "ruling") invalid("overrules", "only a ruling overrules");
    const answers = command.answers === undefined ? undefined : this.#entryId(command.answers, "answers");
    if (answers !== undefined && command.kind !== "statement") invalid("answers", "only a statement answers a question");
    const sources = this.#sources(command.sources);
    if (command.speaker !== undefined && (command.kind === "ruling" || command.kind === "owner-message")) invalid("speaker", "a ruling is the chair's own and an owner message the owner's own: nobody writes them down for another");
    const speakerAsked = command.speaker === undefined ? undefined : await this.#agent(command.speaker, "speaker");
    const result = await this.#cmd("meeting.record.append", by, command.commandId, async () => ({
      payload: clean({ recordId, kind: command.kind, text, speaker: speakerAsked, tag, assignee, taskId, motionId, corrects, overrules, answers, sources }),
      build: async () => {
        const head = await this.#open(recordId);
        const rec = head.body;
        if (speakerAsked !== undefined && !isService(by)) throw forbidden(by, "write down another agent's turn");
        const speaker = speakerAsked ?? by.id;
        const changes: Change[] = [];
        let next: RecordBody = rec;
        if (command.kind === "owner-message") {
          if (by.kind !== "owner" || speakerAsked !== undefined) throw forbidden(by, "write an owner message");
        } else if (command.kind === "ruling") {
          const chairIsAuthor = rec.chair !== undefined && by.id === rec.chair && speakerAsked === undefined;
          if (!(by.kind === "owner" || chairIsAuthor)) throw forbidden(by, "rule in that meeting");
          if (overrules !== undefined) {
            if (by.kind !== "owner") throw forbidden(by, "overrule a ruling");
            const earlier = await this.#entry(recordId, overrules);
            if (earlier === undefined || earlier.kind !== "ruling") invalid("overrules", "is not a ruling of this meeting");
          }
        } else if (command.kind === "statement") {
          if (speakerAsked === undefined ? !this.#speaks(by, rec) : !this.#speaksId(speakerAsked, rec)) throw forbidden(by, "speak in that meeting");
        }
        if (taskId !== undefined) {
          const task = known<TaskBody>(await this.#runner.get("task", taskId));
          if (task?.projectId !== rec.projectId) invalid("taskId", "is not a task of this meeting's project");
        }
        if (assignee !== undefined && !rec.roster.includes(assignee) && assignee !== rec.chair) invalid("assignee", "is not on this meeting's roster");
        let motion: Aggregate | undefined;
        if (motionId !== undefined) {
          motion = await this.#runner.get("meeting-motion", motionId);
          const m = known<MotionBody>(motion);
          if (motion === undefined || m === undefined || m.recordId !== recordId) invalid("motionId", "is not a motion of this meeting");
          if (m !== undefined && FINAL_MOTION_STATES.includes(m.state)) invalid("motionId", `motion ${m.number} is already ${m.state}`);
        }
        if (command.kind === "correction" && corrects !== undefined) {
          const target = await this.#entry(recordId, corrects);
          if (target === undefined || !["statement", "owner-message", "ruling"].includes(target.kind)) invalid("corrects", "is not an entry of this meeting that can be corrected");
          if (!(by.id === target?.speaker || by.kind === "owner" || (rec.chair !== undefined && by.id === rec.chair) || isService(by))) throw forbidden(by, "correct that entry");
          const prior = rec.corrections.find((c) => c.target === corrects);
          if (prior === undefined && rec.corrections.length >= RECORD_LIMITS.corrections) throw new DomainError("unavailable", `${RECORD_LIMITS.corrections} entries have already been corrected in this meeting`);
          const nextId = entryIdOf(recordId, rec.nextSeq);
          const corrections = prior === undefined ? [...rec.corrections, { target: corrects, entries: [nextId], text }] : rec.corrections.map((c) => (c.target === corrects ? { target: corrects, entries: [...c.entries, nextId], text } : c));
          next = { ...next, corrections, tagged: rec.tagged.map((t) => (t.entryId === corrects ? { ...t, text, correctedBy: nextId } : t)) };
        }
        if (answers !== undefined) {
          const q = rec.tagged.find((t) => t.entryId === answers);
          if (q === undefined || q.tag !== "question") invalid("answers", "is not a question of this meeting");
          next = { ...next, tagged: next.tagged.map((t) => (t.entryId === answers ? { ...t, answeredBy: entryIdOf(recordId, rec.nextSeq) } : t)) };
        }
        if (motion !== undefined && motionId !== undefined) {
          const m = known<MotionBody>(motion)!;
          if (m.trail.length >= RECORD_LIMITS.trail) throw new DomainError("unavailable", `motion ${m.number} already has ${RECORD_LIMITS.trail} entries`);
          changes.push({ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: motion.revision, body: json({ ...m, trail: [...m.trail, { entryId: entryIdOf(recordId, rec.nextSeq), seq: rec.nextSeq, kind: "ruling" }] }) });
        }
        const draft = { kind: command.kind, by: by.id, speaker, text, ...jsonDraft({ tag, assignee, taskId, motionId, corrects, overrules, answers }), ...(sources === undefined ? {} : { sources }) } as Draft;
        const done = this.#append(head, next, [draft]);
        // The entry is the command's subject, so a repeat answers with the entry it made.
        return { ref: { kind: "meeting-entry", id: entryIdOf(recordId, rec.nextSeq) }, creates: true, changes: [...done.changes, ...changes], detail: { projectId: rec.projectId, kind: command.kind, seq: rec.nextSeq } };
      },
    }));
    return { id: result.id, seq: Number(result.id.slice(result.id.lastIndexOf("-") + 1)), replayed: result.replayed };
  }

  // ---- motions ------------------------------------------------------------------------------------------------------------------------------

  /**
   * A roster member (or the chair) moves a motion. It may name the owner-decision topic it touches (a recorded owner decision on it is never overridden), the agenda item it answers (not an owner instruction, which is planned and not
   * voted on), and the changes it would make: only kinds the controller registered, never a permission, budget or configuration change, each against the revision of its target.
   */
  async move(by: Principal, command: NoActor & { recordId: string; text: string; topic?: string; agendaItemId?: string; changes?: readonly Omit<ProposedChange, "id">[]; sources?: readonly SourceCite[] }): Promise<{ id: string; replayed: boolean }> {
    onlyKnown(command, ["commandId", "recordId", "text", "topic", "agendaItemId", "changes", "sources"]);
    const recordId = this.#recordId(command.recordId);
    const text = plain(command.text, "text", RECORD_LIMITS.text);
    const topic = command.topic === undefined ? undefined : (TOPIC.test(normalTopic(String(command.topic))) ? normalTopic(String(command.topic)) : invalid("topic", "must be 1 to 80 letters, digits, spaces and . _ / -"));
    const agendaItemId = command.agendaItemId === undefined ? undefined : (typeof command.agendaItemId === "string" && AGENDA_ID.test(command.agendaItemId) ? command.agendaItemId : invalid("agendaItemId", "is not an agenda item ID"));
    const sources = this.#sources(command.sources);
    const proposed = await this.#changes(command.changes);
    const id = derivedId("mmo", scopedCommandId(by.id, command.commandId));
    const result = await this.#cmd("meeting.motion.move", by, command.commandId, async () => ({
      payload: clean({ recordId, text, topic, agendaItemId, changes: proposed, sources }),
      build: async () => {
        const head = await this.#open(recordId);
        const rec = head.body;
        if (!this.#speaks(by, rec)) throw forbidden(by, "move a motion in that meeting");
        if (proposed.length > 0 && topic === undefined && agendaItemId === undefined) invalid("topic", "a motion that changes things names the owner-decision topic it touches, or the agenda item it answers, so that a recorded owner decision is never overridden unseen");
        if (rec.motions.length >= RECORD_LIMITS.motions) throw new DomainError("unavailable", `${RECORD_LIMITS.motions} motions have already been moved in this meeting`);
        for (const c of proposed) {
          if (!rec.roster.includes(c.agent)) invalid("changes", `${c.agent} is not on this meeting's roster`);
          const project = await this.#options.appliers?.[c.kind]?.project(c.target);
          if (project !== rec.projectId) invalid("changes", `the target ${c.target.kind} ${c.target.id} is not in this meeting's project`);
        }
        if (agendaItemId !== undefined) {
          const item = known<AgendaBody>(await this.#runner.get("agenda-item", agendaItemId));
          if (item === undefined || item.projectId !== rec.projectId || item.occurrenceId !== rec.occurrenceId || (item.state !== "scheduled" && item.state !== "discussed")) invalid("agendaItemId", "is not an item on this meeting's agenda");
          else if (!authorityOf(item.intent).votable) invalid("agendaItemId", "that topic is an explicit owner instruction: the team plans how to carry it out and does not vote on whether to");
        }
        const now = this.#runner.now();
        const motionRef: AggregateRef = { kind: "meeting-motion", id };
        const seq = rec.nextSeq;
        const entryId = entryIdOf(recordId, seq);
        const motion: MotionBody = {
          recordId, occurrenceId: rec.occurrenceId, projectId: rec.projectId, number: rec.motions.length + 1, proposer: by.id, version: 1, text, versions: [{ version: 1, text, by: by.id, at: now, entryId }],
          trail: [{ entryId, seq, kind: "motion" }], ...(topic === undefined ? {} : { topic }), ...(agendaItemId === undefined ? {} : { agendaItemId }), changes: proposed, ...(sources === undefined ? {} : { sources }),
          state: "proposed", limitMinutes: this.#options.voteMinutes ?? RECORD_LIMITS.voteMinutes, createdAt: now,
        };
        const attended = rec.attended.includes(by.id) || !rec.roster.includes(by.id) ? rec.attended : [...rec.attended, by.id];
        const done = this.#append(head, { ...rec, motions: [...rec.motions, id], attended }, [{
          kind: "motion", by: by.id, speaker: by.id, text: `Motion ${motion.number}: ${text}`, motionId: id, motionVersion: 1, ...(sources === undefined ? {} : { sources }),
          data: json({ number: motion.number, changes: proposed.map((c) => ({ id: c.id, kind: c.kind, summary: c.summary })), ...(topic === undefined ? {} : { topic }) }),
        }]);
        return { ref: motionRef, creates: true, changes: [{ type: "create", ref: motionRef, body: json(motion) }, ...done.changes], detail: { projectId: rec.projectId, recordId } };
      },
    }));
    return { id: result.id, replayed: result.replayed };
  }

  /**
   * The chair (or the owner, host, service) amends a motion. A *material* amendment makes a new version, sets the vote back to proposed (earlier ballots are bound to the old version and no longer count) and needs a fresh vote.
   * A non-material wording change is allowed only before voting opens.
   */
  async amend(by: Principal, command: NoActor & { motionId: string; expectedVersion: number; text: string; material: boolean; changes?: readonly Omit<ProposedChange, "id">[] }): Promise<{ version: number }> {
    onlyKnown(command, ["commandId", "motionId", "expectedVersion", "text", "material", "changes"]);
    const motionId = this.#motionId(command.motionId);
    const expectedVersion = whole(command.expectedVersion, "expectedVersion", 1, 1000);
    const text = plain(command.text, "text", RECORD_LIMITS.text);
    if (typeof command.material !== "boolean") invalid("material", "must say whether the amendment changes the substance");
    const replaced = command.changes === undefined ? undefined : await this.#changes(command.changes);
    if (replaced !== undefined && !command.material) invalid("changes", "a change to what the motion does is a material amendment");
    let version = 0;
    await this.#cmd("meeting.motion.amend", by, command.commandId, async () => ({
      payload: clean({ motionId, expectedVersion, text, material: command.material, changes: replaced }),
      build: async () => {
        const found = await this.#runner.get("meeting-motion", motionId);
        const motion = known<MotionBody>(found);
        if (found === undefined || motion === undefined) throw forbidden(by, "amend that motion");
        const head = await this.#open(motion.recordId);
        if (!this.#chairOrOwner(by, head.body)) throw forbidden(by, "amend that motion");
        if (motion.version !== expectedVersion) throw new DomainError("stale_revision", `motion ${motion.number} is at version ${motion.version}, not ${expectedVersion}`, { currentRevision: found.revision });
        if (motion.state !== "proposed" && motion.state !== "voting") throw new DomainError("invalid_command", `motion ${motion.number} is ${motion.state}; it cannot be amended`, { field: "motionId" });
        if (motion.state === "voting" && !command.material) invalid("material", "once voting has opened every amendment changes what is voted on and is material");
        if (motion.versions.length >= RECORD_LIMITS.versions) throw new DomainError("unavailable", `motion ${motion.number} has been amended ${RECORD_LIMITS.versions} times; table it and move a new one`);
        if (replaced !== undefined) for (const c of replaced) {
          if (!head.body.roster.includes(c.agent)) invalid("changes", `${c.agent} is not on this meeting's roster`);
          if ((await this.#options.appliers?.[c.kind]?.project(c.target)) !== head.body.projectId) invalid("changes", `the target ${c.target.kind} ${c.target.id} is not in this meeting's project`);
        }
        const nextVersion = command.material ? motion.version + 1 : motion.version;
        version = nextVersion;
        const seq = head.body.nextSeq;
        const entryId = entryIdOf(motion.recordId, seq);
        const now = this.#runner.now();
        const { closesAt: _c, heldAt: _h, votingOpenedAt: _v, chairAtOpen: _a, ...rest } = motion;
        void _c; void _h; void _v; void _a;
        const next: MotionBody = {
          ...rest, text, version: nextVersion, changes: replaced ?? motion.changes, state: "proposed",
          versions: command.material ? [...motion.versions, { version: nextVersion, text, by: by.id, at: now, entryId }] : motion.versions.map((v) => (v.version === motion.version ? { ...v, text } : v)),
          trail: [...motion.trail, { entryId, seq, kind: "amendment" }],
        };
        if (motion.trail.length >= RECORD_LIMITS.trail) throw new DomainError("unavailable", `motion ${motion.number} already has ${RECORD_LIMITS.trail} entries`);
        const done = this.#append(head, head.body, [{ kind: "amendment", by: by.id, speaker: by.id, text: `${command.material ? "Material amendment" : "Amendment"} to motion ${motion.number}${command.material ? ` (now version ${nextVersion}; a fresh vote is needed)` : ""}: ${text}`, motionId, motionVersion: nextVersion }]);
        return { ref: { kind: "meeting-motion", id: motionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: found.revision, body: json(next) }, ...done.changes], detail: { projectId: motion.projectId, material: command.material } };
      },
    }));
    return { version };
  }

  /** The chair ends discussion of a motion without a vote (for example to research it): tabled, with a reason. The owner, host or service can too. */
  async table(by: Principal, command: NoActor & { motionId: string; reason: string }): Promise<void> {
    onlyKnown(command, ["commandId", "motionId", "reason"]);
    const motionId = this.#motionId(command.motionId);
    const reason = plain(command.reason, "reason", RECORD_LIMITS.reason);
    await this.#cmd("meeting.motion.table", by, command.commandId, async () => ({
      payload: { motionId, reason },
      build: async () => {
        const found = await this.#runner.get("meeting-motion", motionId);
        const motion = known<MotionBody>(found);
        if (found === undefined || motion === undefined) throw forbidden(by, "table that motion");
        const head = await this.#open(motion.recordId);
        if (!this.#chairOrOwner(by, head.body)) throw forbidden(by, "table that motion");
        if (motion.state !== "proposed") throw new DomainError("invalid_command", `motion ${motion.number} is ${motion.state}; only a motion not yet put to a vote can be tabled`, { field: "motionId" });
        const seq = head.body.nextSeq;
        const done = this.#append(head, head.body, [{ kind: "ruling", by: by.id, speaker: by.id, text: `Motion ${motion.number} is tabled: ${reason}`, motionId, motionVersion: motion.version }]);
        const next: MotionBody = { ...motion, state: "tabled", closedAt: this.#runner.now(), voidReason: reason, trail: [...motion.trail, { entryId: entryIdOf(motion.recordId, seq), seq, kind: "ruling" }] };
        return { ref: { kind: "meeting-motion", id: motionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: found.revision, body: json(next) }, ...done.changes], detail: { projectId: motion.projectId } };
      },
    }));
  }

  // ---- voting --------------------------------------------------------------------------------------------------------------------------------

  /** Opens the vote on the current version (chair, owner, host or service). The quorum is fixed by the roster; if too few members can be asked for a binding vote the vote is deferred (refused here). */
  async openVote(by: Principal, command: NoActor & { motionId: string; expectedVersion: number; limitMinutes?: number }): Promise<{ closesAt: string }> {
    onlyKnown(command, ["commandId", "motionId", "expectedVersion", "limitMinutes"]);
    const motionId = this.#motionId(command.motionId);
    const expectedVersion = whole(command.expectedVersion, "expectedVersion", 1, 1000);
    const limit = command.limitMinutes === undefined ? undefined : whole(command.limitMinutes, "limitMinutes", 1, RECORD_LIMITS.voteMinutesMax);
    let closesAt = "";
    await this.#cmd("meeting.vote.open", by, command.commandId, async () => ({
      payload: clean({ motionId, expectedVersion, limitMinutes: limit }),
      build: async () => {
        const found = await this.#runner.get("meeting-motion", motionId);
        const motion = known<MotionBody>(found);
        if (found === undefined || motion === undefined) throw forbidden(by, "open that vote");
        const head = await this.#open(motion.recordId);
        if (!this.#chairOrOwner(by, head.body)) throw forbidden(by, "open that vote");
        if (motion.version !== expectedVersion) throw new DomainError("stale_revision", `motion ${motion.number} is at version ${motion.version}, not ${expectedVersion}`, { currentRevision: found.revision });
        if (motion.state !== "proposed") throw new DomainError("invalid_command", `motion ${motion.number} is ${motion.state}; a vote opens on a motion that is proposed`, { field: "motionId" });
        // The procedure (card M06): a motion that has gone through the comment rounds is voted on only when its objection check is settled. The owner's own order to open the vote is the owner's ruling and passes.
        const proc = known<ProcedureBody>(await this.#runner.get(PROCEDURE_KIND, derivedId("mpr", motionId)));
        if (proc !== undefined && by.kind !== "owner" && proc.stage !== "ready") throw new DomainError("invalid_command", `motion ${motion.number} is at the ${proc.stage} stage of its procedure (${proc.stage === "ruling" ? "an objection or a request for research waits for the chair's or the owner's ruling" : "the comment rounds and the objection check come first"}); a vote opens when it is ready`, { field: "motionId" });
        const rules = (await this.#options.voteRules?.()) ?? {};
        const quorumRule: QuorumRule = rules.quorum ?? "majority";
        const thresholdRule: ThresholdRule = rules.threshold ?? "majority";
        const tally = tallyOf(head.body.roster, head.body.withheld, [], quorumRule);
        if (tally.eligible < tally.quorum) throw new DomainError("invalid_command", `only ${tally.eligible} of ${tally.roster} members can be asked and ${tally.quorum} are needed, so a binding vote is deferred; reports and discussion go on`, { field: "motionId" });
        for (const o of head.body.motions) {
          if (o === motionId) continue;
          const other = known<MotionBody>(await this.#runner.get("meeting-motion", o));
          if (other?.state === "voting" || other?.state === "tie-pending") invalid("motionId", `motion ${other.number} is being voted on; one vote at a time`);
        }
        const now = this.#runner.now();
        const minutes = limit ?? motion.limitMinutes;
        closesAt = addMinutes(now, minutes);
        const seq = head.body.nextSeq;
        const done = this.#append(head, head.body, [{ kind: "vote", by: by.id, speaker: by.id, text: `Voting opened on motion ${motion.number} (version ${motion.version}). A majority of the roster (${tally.quorum} of ${tally.roster}) must cast ballots; closes at ${closesAt}.`, motionId, motionVersion: motion.version, data: { phase: "opened", closesAt } }]);
        const next: MotionBody = { ...motion, state: "voting", limitMinutes: minutes, votingOpenedAt: now, closesAt, quorumAtOpen: quorumRule, thresholdAtOpen: thresholdRule, ...(head.body.chair === undefined ? {} : { chairAtOpen: head.body.chair }), trail: [...motion.trail, { entryId: entryIdOf(motion.recordId, seq), seq, kind: "vote" }] };
        return { ref: { kind: "meeting-motion", id: motionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: found.revision, body: json(next) }, ...done.changes], detail: { projectId: motion.projectId } };
      },
    }));
    return { closesAt };
  }

  /** The owner starts an inquiry: the open vote is held (no ballot can be cast or revised) and its clock stops. Owner, host or service. */
  async hold(by: Principal, command: NoActor & { motionId: string }): Promise<void> { await this.#hold(by, command, true); }
  /** Ends the hold: the vote's remaining time resumes where it stopped. */
  async resume(by: Principal, command: NoActor & { motionId: string }): Promise<void> { await this.#hold(by, command, false); }

  async #hold(by: Principal, command: NoActor & { motionId: string }, holding: boolean): Promise<void> {
    onlyKnown(command, ["commandId", "motionId"]);
    const motionId = this.#motionId(command.motionId);
    await this.#cmd(holding ? "meeting.vote.hold" : "meeting.vote.resume", by, command.commandId, async () => ({
      payload: { motionId },
      build: async () => {
        const found = await this.#runner.get("meeting-motion", motionId);
        const motion = known<MotionBody>(found);
        if (found === undefined || motion === undefined) throw forbidden(by, "hold that vote");
        const head = await this.#open(motion.recordId);
        if (!isService(by)) throw forbidden(by, "hold that vote");
        if (motion.state !== "voting") throw new DomainError("invalid_command", `motion ${motion.number} is ${motion.state}; only an open vote is held`, { field: "motionId" });
        const now = this.#runner.now();
        let next: MotionBody;
        if (holding) {
          if (motion.heldAt !== undefined) throw new DomainError("invalid_command", `the vote on motion ${motion.number} is already held`, { field: "motionId" });
          next = { ...motion, heldAt: now };
        } else {
          if (motion.heldAt === undefined || motion.closesAt === undefined) throw new DomainError("invalid_command", `the vote on motion ${motion.number} is not held`, { field: "motionId" });
          const { heldAt: _h, ...rest } = motion;
          void _h;
          next = { ...rest, closesAt: new Date(ms(motion.closesAt) + Math.max(0, ms(now) - ms(motion.heldAt))).toISOString() };
        }
        const done = this.#append(head, head.body, [{ kind: "vote", by: by.id, speaker: by.id, text: holding ? `The vote on motion ${motion.number} is held: no ballot can be cast or revised until it resumes.` : `The vote on motion ${motion.number} resumes.`, motionId, motionVersion: motion.version, data: { phase: holding ? "held" : "resumed" } }]);
        return { ref: { kind: "meeting-motion", id: motionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: found.revision, body: json(next) }, ...done.changes], detail: { projectId: motion.projectId } };
      },
    }));
  }

  /**
   * A roster member casts its own ballot (never another's: the voter is the authenticated agent). A reason is required, abstentions too. One ballot per motion version; a voter may revise only because of an owner message that arrived
   * after its ballot, once per message (`ownerMessageEntryId`). Nobody else sees the ballot until the vote concludes, except the owner. Casting is refused when the vote is not open, is held, or its time has run out.
   */
  async castBallot(by: Principal, command: NoActor & { motionId: string; version: number; value: BallotValue; reason: string; sources?: readonly SourceCite[]; ownerMessageEntryId?: string }): Promise<{ revised: boolean }> {
    onlyKnown(command, ["commandId", "motionId", "version", "value", "reason", "sources", "ownerMessageEntryId"]);
    const motionId = this.#motionId(command.motionId);
    const version = whole(command.version, "version", 1, 1000);
    const value = (BALLOT_VALUES as readonly string[]).includes(command.value) ? command.value : invalid("value", "must be yes, no or abstain");
    const reason = plain(command.reason, "reason", RECORD_LIMITS.reason);
    const sources = this.#sources(command.sources);
    const trigger = command.ownerMessageEntryId === undefined ? undefined : this.#entryId(command.ownerMessageEntryId, "ownerMessageEntryId");
    let revised = false;
    await this.#cmd("meeting.vote.ballot", by, command.commandId, async () => ({
      payload: clean({ motionId, version, value, reason, sources, trigger }),
      build: async () => {
        const found = await this.#runner.get("meeting-motion", motionId);
        const motion = known<MotionBody>(found);
        const headAgg = motion === undefined ? undefined : await this.#runner.get("meeting-record", motion.recordId);
        const rec = known<RecordBody>(headAgg);
        // A member who may not vote and a vote that is not there get the same answer.
        if (found === undefined || motion === undefined || headAgg === undefined || rec === undefined || by.kind !== "agent" || by.asOf === undefined || !inTaskScope(by, rec.projectId) || !rec.roster.includes(by.id) || rec.withheld.includes(by.id)) throw forbidden(by, "vote on that motion");
        if (rec.state !== "open") throw new DomainError("invalid_command", `the meeting is ${rec.state}`, { field: "motionId" });
        if (motion.state !== "voting" || motion.closesAt === undefined) throw new DomainError("invalid_command", `motion ${motion.number} is not open for ballots (it is ${motion.state})`, { field: "motionId" });
        if (motion.heldAt !== undefined) throw new DomainError("invalid_command", `the vote on motion ${motion.number} is held for the owner's inquiry; no ballot can be cast or revised`, { field: "motionId" });
        const now = this.#runner.now();
        if (ms(now) >= ms(motion.closesAt)) throw new DomainError("invalid_command", `the time for voting on motion ${motion.number} is over`, { field: "motionId" });
        if (motion.version !== version) throw new DomainError("stale_revision", `motion ${motion.number} is at version ${motion.version}; a ballot is bound to one version`, { currentRevision: found.revision });
        const id = derivedId("mbl", `${motionId}:${by.id}`);
        const ref: AggregateRef = { kind: "meeting-ballot", id };
        const existing = await this.#runner.get("meeting-ballot", id);
        const prior = known<BallotBody>(existing);
        // Every ballot moves the motion's revision, so a vote closed (or amended, or held) at the same moment either sees this ballot or makes it retry: no acknowledged ballot is missing from a tally.
        const guard: Change = { type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: found.revision, body: json({ ...motion, ballots: (motion.ballots ?? 0) + 1 }) };
        const at = now;
        if (prior === undefined || existing === undefined) {
          if (trigger !== undefined) invalid("ownerMessageEntryId", "there is no earlier ballot to revise");
          const body: BallotBody = { motionId, recordId: motion.recordId, projectId: rec.projectId, voter: by.id, version, value, reason, ...(sources === undefined ? {} : { sources }), at, history: [{ version, value, reason, at, trigger: "initial" }], revisedFor: [] };
          return { ref, creates: true, changes: [{ type: "create", ref, body: json({ ...body, castAtSeq: rec.nextSeq }) }, guard], detail: { projectId: rec.projectId, version } };
        }
        revised = prior.version === version;
        let revisedFor = prior.revisedFor;
        let why = "new-version";
        if (prior.version === version) {
          if (trigger === undefined) throw new DomainError("invalid_command", "you have already voted on this version; you may revise only after an owner message, naming it", { field: "ownerMessageEntryId" });
          const message = await this.#entry(motion.recordId, trigger);
          if (message === undefined || message.kind !== "owner-message") invalid("ownerMessageEntryId", "is not an owner message of this meeting");
          if (prior.revisedFor.includes(trigger)) throw new DomainError("invalid_command", "you have already revised for that owner message", { field: "ownerMessageEntryId" });
          if (message !== undefined && message.seq < (prior.castAtSeq ?? 0)) invalid("ownerMessageEntryId", "that owner message came before your ballot");
          if (prior.history.length >= RECORD_LIMITS.history) throw new DomainError("unavailable", `a ballot may be revised ${RECORD_LIMITS.history - 1} times at most`);
          revisedFor = [...prior.revisedFor, trigger];
          why = `owner-message:${trigger}`;
        } else if (trigger !== undefined) invalid("ownerMessageEntryId", "a ballot on a new version is not a revision");
        const body: BallotBody = { ...prior, version, value, reason, ...(sources === undefined ? {} : { sources }), at, revisedFor, history: [...prior.history.slice(-(RECORD_LIMITS.history - 1)), { version, value, reason, at, trigger: why }] };
        const { sources: _s, ...withoutSources } = body;
        void _s;
        return { ref, creates: false, changes: [{ type: "update", ref, expectedRevision: existing.revision, body: json({ ...(sources === undefined ? withoutSources : body), castAtSeq: rec.nextSeq }) }, guard], detail: { projectId: rec.projectId, version } };
      },
    }));
    return { revised };
  }

  /**
   * Closes a vote (chair, owner, host or service) once every member who could be asked has voted, or the time limit has passed. The tally and the table are revealed together, in a vote entry and a decision record. A tie that only
   * the chair can break stays open for the chair's casting vote, for the vote's time limit again.
   */
  async closeVote(by: Principal, command: NoActor & { motionId: string }): Promise<{ state: MotionState; decisionId?: string }> {
    onlyKnown(command, ["commandId", "motionId"]);
    const motionId = this.#motionId(command.motionId);
    return this.#close(by, command.commandId, motionId, undefined);
  }

  /** The chair's single casting vote on a tie (a chair who is not on the roster, abstained or cast nothing). Only the chair the vote opened under, only on a tie, once, and before the casting window runs out. */
  async castingVote(by: Principal, command: NoActor & { motionId: string; value: "yes" | "no"; reason: string }): Promise<{ state: MotionState; decisionId?: string }> {
    onlyKnown(command, ["commandId", "motionId", "value", "reason"]);
    const motionId = this.#motionId(command.motionId);
    if (command.value !== "yes" && command.value !== "no") invalid("value", "a casting vote is yes or no");
    const reason = plain(command.reason, "reason", RECORD_LIMITS.reason);
    return this.#close(by, command.commandId, motionId, { value: command.value, reason });
  }

  async #close(by: Principal, userCommandId: unknown, motionId: string, casting: { value: "yes" | "no"; reason: string } | undefined, fixedCommandId?: string): Promise<{ state: MotionState; decisionId?: string }> {
    let state: MotionState = "voting";
    let decisionId: string | undefined;
    const commandId = fixedCommandId ?? scopedCommandId(by.id, userCommandId);
    await this.#retrying(() => this.#runner.command(casting === undefined ? "meeting.vote.close" : "meeting.vote.casting", { commandId, actor: by.id }, async () => ({
      payload: { motionId, ...(casting === undefined ? {} : casting) },
      build: async () => {
        const found = await this.#runner.get("meeting-motion", motionId);
        const motion = known<MotionBody>(found);
        if (found === undefined || motion === undefined) throw forbidden(by, "close that vote");
        const head = await this.#open(motion.recordId);
        const rec = head.body;
        const now = this.#runner.now();
        const expired = (motion.closesAt !== undefined && motion.heldAt === undefined && ms(now) >= ms(motion.closesAt));
        const ballots = await this.#ballots(motionId, motion, rec);
        const quorumRule: QuorumRule = motion.quorumAtOpen ?? "majority";
        const thresholdRule: ThresholdRule = motion.thresholdAtOpen ?? "majority";
        const tally = tallyOf(rec.roster, rec.withheld, ballots, quorumRule);
        const chairCanCast = rec.chair !== undefined && rec.chair === motion.chairAtOpen && !rec.withheld.includes(rec.chair);
        if (casting !== undefined) {
          if (motion.state !== "tie-pending" || motion.castingDeadline === undefined) throw new DomainError("invalid_command", `motion ${motion.number} is not waiting for a casting vote`, { field: "motionId" });
          if (rec.chair === undefined || by.id !== rec.chair || by.kind !== "agent" || !chairCanCast) throw forbidden(by, "cast the casting vote");
          if (ms(now) > ms(motion.castingDeadline)) throw new DomainError("invalid_command", `the time for the casting vote on motion ${motion.number} is over; the tie fails`, { field: "motionId" });
          const cast = castingOutcome(rec.chair, casting.value, casting.reason, tally);
          return this.#conclude(head, found, motion, ballots, tally, cast.outcome, cast.tie, by, (s, d) => { state = s; decisionId = d; });
        }
        if (!this.#chairOrOwner(by, rec)) throw forbidden(by, "close that vote");
        if (motion.state === "tie-pending") {
          if (motion.castingDeadline === undefined || ms(now) <= ms(motion.castingDeadline)) throw new DomainError("invalid_command", `motion ${motion.number} waits for the chair's casting vote until ${motion.castingDeadline ?? "its deadline"}`, { field: "motionId" });
          return this.#conclude(head, found, motion, ballots, tally, "failed", { how: "none", reason: `tied ${tally.yes}-${tally.no} and the chair gave no casting vote in time` }, by, (s, d) => { state = s; decisionId = d; });
        }
        if (motion.state !== "voting") throw new DomainError("invalid_command", `motion ${motion.number} is ${motion.state}; there is no open vote to close`, { field: "motionId" });
        if (motion.heldAt !== undefined) throw new DomainError("invalid_command", `the vote on motion ${motion.number} is held for the owner's inquiry`, { field: "motionId" });
        if (!expired && tally.silent.length > 0) throw new DomainError("invalid_command", `${tally.silent.length} member(s) have not voted and the time limit (${motion.closesAt ?? "-"}) has not passed`, { field: "motionId" });
        // Only the chair the vote opened under counts: a chair named or changed since gets neither its ballot nor a casting vote.
        const verdict = verdictOf(tally, ballots, rec.chair !== undefined && rec.chair === motion.chairAtOpen ? rec.chair : undefined, rec.roster, chairCanCast, thresholdRule);
        if (verdict.state === "decided") return this.#conclude(head, found, motion, ballots, tally, verdict.outcome, verdict.tie, by, (s, d) => { state = s; decisionId = d; });
        // A tie only the chair can break: the vote stays unrevealed until the casting vote or its deadline.
        state = "tie-pending";
        const seq = rec.nextSeq;
        const deadline = addMinutes(now, motion.limitMinutes);
        const done = this.#append(head, rec, [{ kind: "vote", by: by.id, speaker: by.id, text: `The vote on motion ${motion.number} is tied. The chair may cast a single casting vote until ${deadline}; otherwise the tie fails. The ballots are revealed when the vote concludes.`, motionId, motionVersion: motion.version, data: { phase: "tie", castingDeadline: deadline } }]);
        const next: MotionBody = { ...motion, state: "tie-pending", castingDeadline: deadline, trail: [...motion.trail, { entryId: entryIdOf(motion.recordId, seq), seq, kind: "vote" }] };
        return { ref: { kind: "meeting-motion", id: motionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: found.revision, body: json(next) }, ...done.changes], detail: { projectId: motion.projectId, state: "tie-pending" } };
      },
    })));
    return { state, ...(decisionId === undefined ? {} : { decisionId }) };
  }

  /** Builds the change list that concludes a vote: the motion, its decision record, the vote entry that reveals the table, and the head. */
  async #conclude(head: Loaded, found: Aggregate, motion: MotionBody, ballots: readonly CountedBallot[], tally: Tally, outcome: VoteOutcome, tie: TieBreak | undefined, by: Principal, report: (state: MotionState, decisionId: string) => void) {
    const rec = head.body;
    const motionId = found.id;
    const now = this.#runner.now();
    const decisionId = derivedId("mdn", motionId);
    const table = rec.roster.flatMap((voter) => {
      const b = ballots.find((x) => x.voter === voter);
      return b === undefined ? [] : [{ voter, value: b.value, reason: b.reason, revisions: b.revisions }];
    });
    const sourcesOf = new Map<string, readonly SourceCite[]>();
    for (const t of table) {
      const rec2 = known<BallotBody>(await this.#runner.get("meeting-ballot", derivedId("mbl", `${motionId}:${t.voter}`)));
      if (rec2?.sources !== undefined) sourcesOf.set(t.voter, rec2.sources);
    }
    const rows = table.map((t) => ({ ...t, ...(sourcesOf.has(t.voter) ? { sources: sourcesOf.get(t.voter)! } : {}) }));
    const against = (v: BallotValue): boolean => (outcome === "adopted" ? v === "no" : outcome === "rejected" ? v === "yes" : false);
    const dissent = table.filter((t) => against(t.value)).map((t) => ({ voter: t.voter, value: t.value, reason: t.reason }));
    const abstained = table.filter((t) => t.value === "abstain").map((t) => t.voter);
    const scope = outcome === "adopted" ? await this.#scope(motion, rec) : { scope: "in-scope" as const };
    const adopted = outcome === "adopted";
    const changeRecords: ChangeRecord[] = !adopted ? [] : motion.changes.map((c) => (scope.scope === "recommendation" ? { ...c, state: "not-applied" as const, code: "recommendation" as const, reason: scope.reason ?? "advisory only", at: now } : { ...c, state: "adopted" as const }));
    // A change that widens rights or spend waits for the owner unless the approval policy lets its class through, whether or not the owner is in the room.
    let widensAsk = false;
    if (adopted && scope.scope === "in-scope") for (const c of changeRecords) { const cls = this.#options.appliers?.[c.kind]?.widens; if (cls !== undefined && (this.#options.widening === undefined || (await this.#options.widening(cls, motion.projectId).catch(() => "ask" as const)) !== "allow")) {
      // A class the owner has given the steward agent to judge is not put to the owner at the vote: the steward is asked when the change is carried out, and its "ask" (or its failure) puts the decision back to waiting for the owner then (card M02h).
      if (this.#options.steward !== undefined && this.#options.stewardEnabled !== undefined && await this.#options.stewardEnabled(cls, motion.projectId).catch(() => false)) continue;
      widensAsk = true;
    } }
    const ownerResponse: OwnerResponse = adopted && scope.scope === "in-scope" && changeRecords.length > 0 && (rec.ownerPresent || widensAsk) ? "pending" : "not-asked";
    const voteSeq = rec.nextSeq;
    const voteEntry = entryIdOf(motion.recordId, voteSeq);
    const trail = [...motion.trail, { entryId: voteEntry, seq: voteSeq, kind: "vote" as const }];
    const decision: DecisionRecordBody = {
      motionId, recordId: motion.recordId, occurrenceId: motion.occurrenceId, projectId: motion.projectId, number: motion.number, version: motion.version, text: motion.text, outcome, tally, ...(tie === undefined ? {} : { tie }),
      table: rows, dissent, abstained, discussion: { fromSeq: trail[0]!.seq, toSeq: voteSeq, entryIds: trail.map((t) => t.entryId) },
      scope: scope.scope, ...(scope.reason === undefined ? {} : { scopeReason: scope.reason }), changes: changeRecords, ownerResponse,
      ...(motion.agendaItemId === undefined ? {} : { agendaItemId: motion.agendaItemId }), ...(motion.topic === undefined ? {} : { topic: motion.topic }), ...(motion.sources === undefined ? {} : { sources: motion.sources }), concludedAt: now,
    };
    const words = outcome === "adopted" ? "adopted" : outcome === "rejected" ? "rejected" : outcome === "no-quorum" ? "not decided: no quorum" : "failed";
    const text = `Motion ${motion.number} ${words}. Yes ${tally.yes}, no ${tally.no}, abstain ${tally.abstain}; ${tally.cast} of ${tally.roster} cast ballots (quorum ${tally.quorum}).${tie === undefined ? "" : ` ${tie.reason}.`}`;
    const done = this.#append(head, rec, [{ kind: "vote", by: by.id, speaker: by.id, text, motionId, motionVersion: motion.version, data: json({ phase: "closed", outcome, tally, table: rows.map((r) => ({ voter: r.voter, value: r.value, reason: r.reason })), ...(tie === undefined ? {} : { tie }) }) }]);
    const next: MotionBody = { ...motion, state: outcome, closedAt: now, decisionId, trail };
    const { castingDeadline: _c, ...closed } = next;
    void _c;
    report(outcome, decisionId);
    // A decision the team may carry out is entered in the project's unlogged index in the same save, so a lost log line is found again by the sweep.
    const unlogged: Change[] = [];
    if (adopted && scope.scope === "in-scope" && changeRecords.length > 0) {
      const idx = await this.#runner.get(UNLOGGED_KIND, motion.projectId);
      const body: UnloggedIndexBody = { projectId: motion.projectId, ids: [...(known<UnloggedIndexBody>(idx)?.ids ?? []), decisionId], ...(known<UnloggedIndexBody>(idx)?.from === undefined ? {} : { from: known<UnloggedIndexBody>(idx)!.from! }) };
      unlogged.push(idx === undefined ? { type: "create", ref: { kind: UNLOGGED_KIND, id: motion.projectId }, body: json(body) } : { type: "update", ref: { kind: UNLOGGED_KIND, id: motion.projectId }, expectedRevision: idx.revision, body: json(body) });
    }
    return {
      ref: { kind: "meeting-motion", id: motionId }, creates: false,
      changes: [{ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: found.revision, body: json(closed) } as Change, { type: "create", ref: { kind: "meeting-decision", id: decisionId }, body: json(decision) } as Change, ...unlogged, ...done.changes],
      detail: { projectId: motion.projectId, outcome },
    };
  }

  /** Decides what an adopted motion is: a decision the team may carry out, or a recommendation. */
  async #scope(motion: MotionBody, rec: RecordBody): Promise<{ scope: "in-scope" | "recommendation"; reason?: string }> {
    if (motion.agendaItemId !== undefined) {
      const item = known<AgendaBody>(await this.#runner.get("agenda-item", motion.agendaItemId));
      if (item === undefined || !authorityOf(item.intent).executes) return { scope: "recommendation", reason: "the agenda topic asked for discussion or a recommendation; nothing is done because of it" };
    }
    // The topics an owner decision could stand on: the one the motion names and the agenda item's own topic, so a motion cannot dodge the check by leaving its topic out.
    const topics = new Set<string>();
    if (motion.topic !== undefined) topics.add(motion.topic);
    if (motion.agendaItemId !== undefined) {
      const item = known<AgendaBody>(await this.#runner.get("agenda-item", motion.agendaItemId));
      const t = item === undefined ? undefined : normalTopic(item.topic);
      if (t !== undefined && TOPIC.test(t)) topics.add(t);
    }
    for (const topic of topics) {
      const decisions = this.#deps.decisions;
      const owner = decisions === undefined ? undefined : await this.#ownerDecisionOn(rec.projectId, topic);
      if (decisions === undefined || owner !== "none") return { scope: "recommendation", reason: decisions === undefined ? `topic "${topic}" cannot be checked against the owner's decisions, so it stays a recommendation` : `the owner has ${owner === "decided" ? "decided" : "an unresolved conflict on"} "${topic}"; a vote does not override it` };
    }
    if (motion.changes.length > 0) {
      let any = false;
      for (const c of motion.changes) if ((await this.#mayCarry(c, rec.projectId)) === undefined) any = true;
      if (!any) return { scope: "recommendation", reason: "no carrying agent holds the authority these changes need, and a vote grants none" };
    }
    return { scope: "in-scope" };
  }

  async #ownerDecisionOn(projectId: string, topic: string): Promise<"none" | "decided" | "disputed"> {
    const decisions = this.#deps.decisions;
    if (decisions === undefined) return "decided";
    const ownerLike = { id: "owner:meeting-record", kind: "owner", name: "meeting-record", grants: [], asOf: this.#runner.now() } as Principal;
    const found = await decisions.authoritative(ownerLike, { projectId, topic });
    return found === undefined ? "decided" : found.status === "none" ? "none" : found.status;
  }

  /** `undefined` when the agent may carry the change out now; otherwise the reason it may not. */
  async #mayCarry(c: ProposedChange, projectId: string): Promise<string | undefined> {
    const applier = this.#options.appliers?.[c.kind];
    if (applier === undefined) return `no applier is registered for ${c.kind}`;
    if (applier.widens === undefined && NEVER.test(applier.action)) return `${applier.action} is never decided by a vote`;
    const who = await this.#options.authority?.(c.agent).catch(() => undefined);
    if (who === undefined) return `${c.agent} holds no authority that can be checked`;
    return allows(who, applier.action, projectId, { resource: c.target, now: this.#runner.now() }) ? undefined : `${c.agent} does not hold ${applier.action} on ${c.target.kind} ${c.target.id} now`;
  }

  // ---- applying -------------------------------------------------------------------------------------------------------------------------------

  /**
   * Carries out an adopted, in-scope decision (owner, host or service), change by change. Each change is checked just before it is applied: the owner's response (a decision waits for an owner who is present), an implementation hold on
   * the task, the carrying agent's authority *now* (a grant revoked since the meeting is not honoured, and nothing here reopens one), and the revision of the target (a target that moved is "not applied", with the reason). Progress
   * is saved around each change, and the change's command ID is stable, so a crash and a repeat apply it once.
   */
  async apply(by: Principal, command: { decisionId: string }): Promise<{ applied: number; notApplied: number; pending: number; waitingFor?: "owner" }> {
    onlyKnown(command, ["decisionId"]);
    if (!isService(by)) throw forbidden(by, "apply a meeting decision");
    const decisionId = this.#decisionId(command.decisionId);
    return this.#applyDecision(by, decisionId);
  }

  /** Whatever happens while changes are carried out (a thrown error included), the lines of the changes that have already reached a final state are written; a log failure never changes the result. */
  async #applyDecision(by: Principal, decisionId: string): Promise<{ applied: number; notApplied: number; pending: number; waitingFor?: "owner" }> {
    try { return await this.#applyChanges(by, decisionId); } finally { await this.#logChanges(decisionId); }
  }

  async #applyChanges(by: Principal, decisionId: string): Promise<{ applied: number; notApplied: number; pending: number; waitingFor?: "owner" }> {
    for (let index = 0; index < RECORD_LIMITS.changes; index++) {
      const found = await this.#runner.get("meeting-decision", decisionId);
      const d = known<DecisionRecordBody>(found);
      if (found === undefined || d === undefined) throw new DomainError("not_found", "that decision does not exist");
      const tally = (): { applied: number; notApplied: number; pending: number; waitingFor?: "owner" } => ({
        applied: d.changes.filter((c) => c.state === "applied").length, notApplied: d.changes.filter((c) => c.state === "not-applied").length, pending: d.changes.filter((c) => c.state === "adopted" || c.state === "applying").length,
        ...(d.ownerResponse === "pending" ? { waitingFor: "owner" as const } : {}),
      });
      if (d.outcome !== "adopted" || d.scope !== "in-scope" || (d.ownerResponse === "pending" && d.held !== true)) return tally();
      // A decision held part way waits only for the changes put aside for the owner (`waiting`): a change already started and every other change (the vote carried the ones that widen nothing; a widening one is judged on its own) go on,
      // whatever their order in the list (card M02h).
      const change = d.changes.find((c) => c.state === "applying" || (c.state === "adopted" && (d.ownerResponse !== "pending" || c.waiting !== true)));
      if (change === undefined) { await this.#announceChanges(decisionId); return tally(); }
      let limitNow: number | undefined;
      const countPolicy = (body: DecisionRecordBody, exceptId: string): number => body.changes.filter((c) => c.id !== exceptId && (c.state === "applied" || c.state === "applying") && delegated(c.agreedBy)).length;
      let capNow: { readonly max: number; readonly windowMinutes: number } | undefined;
      // `agreement` is set for the save that starts a change: it holds only while the change is still adopted and the owner's response is still the one the agreement was worked out from.
      const save = async (next: ChangeRecord, agreement?: string): Promise<boolean> => {
        let lost = false;
        try { await this.#retrying(() => this.#runner.command("meeting.decision.change", { commandId: `${decisionId}:${change.id}:${next.state}`.slice(0, 120), actor: by.id }, async () => ({
          payload: { decisionId, changeId: change.id, to: next.state },
          build: async () => {
            const cur = await this.#runner.get("meeting-decision", decisionId);
            const body = known<DecisionRecordBody>(cur)!;
            const now = this.#runner.now();
            const window: Change[] = [];
            if (agreement !== undefined) {
              const here = body.changes.find((c) => c.id === change.id);
              if (here?.state !== "adopted" || body.ownerResponse !== d.ownerResponse) { lost = true; throw new DomainError("invalid_command", "the owner answered before this change started"); }
              // The limit is counted again here, on the record the save will replace: a concurrent start of another widening change in the same decision is seen on the retry (card M02g).
              if (limitNow !== undefined && delegated(agreement) && countPolicy(body, change.id) >= limitNow) { lost = true; throw new DomainError("invalid_command", "the decision reached its limit of widening changes before this change started"); }
              // The project's count across decisions is read and raised in the same save as the start, so two decisions starting at once cannot both take the last place (the save is retried on a moved revision and counts again).
              if (capNow !== undefined && delegated(agreement)) {
                const win = await this.#runner.get(WINDOW_KIND, body.projectId);
                const w = known<WideningWindowBody>(win);
                // A rolling window (any `windowMinutes`, not a calendar day or a window reset at a fixed time): only the starts still inside it count.
                const starts = windowStarts(w, now, capNow.windowMinutes);
                if (starts.length >= capNow.max) { lost = true; throw new DomainError("invalid_command", "the project reached its limit of widening changes across decisions before this change started"); }
                const wb: WideningWindowBody = { projectId: body.projectId, starts: [...starts, now] };
                window.push(win === undefined ? { type: "create", ref: { kind: WINDOW_KIND, id: body.projectId }, body: json(wb) } : { type: "update", ref: { kind: WINDOW_KIND, id: body.projectId }, expectedRevision: win.revision, body: json(wb) });
              }
            }
            const changes = body.changes.map((c) => { if (c.id !== change.id || (c.state !== "adopted" && c.state !== "applying")) return c; const { waiting: _w, ...rest } = next; void _w; return { ...rest, at: now }; });
            return { ref: { kind: "meeting-decision", id: decisionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-decision", id: decisionId }, expectedRevision: cur!.revision, body: json({ ...body, changes }) }, ...window], detail: { projectId: body.projectId, change: change.id, to: next.state } };
          },
        }))); } catch (error) { if (lost) return false; throw error; }
        return true;
      };
      // The policy's cell for the change's widening class, read once when the change is started or refused and kept on the change (the decision log reads it from there).
      let cell: "allow" | "ask" | undefined;
      // Until the change has been started, a refusal is saved only while the change is still adopted and the owner's answer is the one this pass worked from; if the owner answered meanwhile the pass reads the decision again (card M02g).
      let started = change.state === "applying";
      // Who allowed the start and who acted, kept on a refusal after the start (the stale copy of the change lacks them), so the log shows the policy's or the owner's start.
      let carried: { agreedBy?: string; actedAs?: string; stewardReason?: string } = {};
      const refuse = async (code: ChangeRecord["code"], reason: string): Promise<void> => { await save({ ...change, ...carried, state: "not-applied", ...(code === undefined ? {} : { code }), ...((cell ?? change.setting) === undefined ? {} : { setting: cell ?? change.setting }), reason }, started ? undefined : "refusal"); };
      // The change is put aside for the owner and the decision goes back to waiting for them, only while the owner's answer is still the one this pass worked from; needs_you then shows it, an agree carries out what is left and a decline refuses it.
      // A decision already held only has this change marked (the others keep going). The first hold stamps the time the expiry counts from.
      const holdForOwner = async (): Promise<void> => {
        let moved = false;
        try { await this.#retrying(() => this.#runner.command("meeting.decision.limit-hold", { commandId: `${decisionId}:limit-hold:${change.id}`.slice(0, 120), actor: by.id }, async () => ({
          payload: { decisionId, changeId: change.id },
          build: async () => {
            const cur = await this.#runner.get("meeting-decision", decisionId);
            const body = known<DecisionRecordBody>(cur)!;
            if (body.ownerResponse !== d.ownerResponse || (body.ownerResponse === "pending" && body.held !== true)) { moved = true; throw new DomainError("invalid_command", "the owner answered meanwhile"); }
            return { ref: { kind: "meeting-decision", id: decisionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-decision", id: decisionId }, expectedRevision: cur!.revision, body: json({ ...body, ownerResponse: "pending", held: true, heldAt: body.heldAt ?? this.#runner.now(), changes: body.changes.map((c) => (c.id === change.id && c.state === "adopted" ? { ...c, waiting: true as const, ...(cell === undefined ? {} : { setting: cell }) } : c)) }) }], detail: { projectId: body.projectId, limit: "reached" } };
          },
        }))); } catch (error) { if (!moved) throw error; }
      };
      if (change.state === "adopted") {
        const applier = this.#options.appliers?.[change.kind];
        if (applier === undefined) { await refuse("failed", `no applier is registered for ${change.kind}`); continue; }
        if (applier.widens !== undefined) cell = this.#options.widening === undefined ? "ask" : await this.#options.widening(applier.widens, d.projectId).catch(() => "ask" as const);
        // What would be refused whatever the owner says comes first (card M02h): a change that cannot be carried out is refused, not put to the owner, who would be asked about something that cannot happen.
        if (change.target.kind === "task" && this.#deps.decisions !== undefined) {
          const blocked = (await this.#deps.decisions.guard(change.target.id, "start")).blockedBy;
          if (blocked.length > 0) { await refuse("gate", `an owner gate or a superseded decision blocks work on the task (${blocked.join(", ")})`); continue; }
        }
        const why = await this.#mayCarry(change, d.projectId);
        if (why !== undefined) { await refuse("unauthorized", why); continue; }
        const target = await this.#runner.get(change.target.kind, change.target.id);
        if (target === undefined) { await refuse("missing", `${change.target.kind} ${change.target.id} no longer exists`); continue; }
        if (target.revision !== change.expectedRevision) { await refuse("conflict", `${change.target.kind} ${change.target.id} is at revision ${target.revision}, not ${change.expectedRevision} as proposed`); continue; }
        let allowedBy: "policy" | "steward" = "policy";
        // The policy may have tightened since the vote: a widening change goes ahead without the owner's agreement only while the policy still lets its class through, or the steward agent (when the owner enabled it for the class) allows it.
        // The owner was never asked about it, so the decision goes back to waiting for the owner (their agree carries it out, their decline refuses it) instead of ending in a refusal.
        if (applier.widens !== undefined && d.ownerResponse !== "agreed" && cell !== "allow") {
          const stewardAllows = await this.#askSteward(decisionId, d, change, applier.widens);
          if (stewardAllows === undefined) { await holdForOwner(); continue; }
          allowedBy = "steward";
          carried = { stewardReason: stewardAllows };
        }
        // A limit on how much widening one decision may do without the owner: the policy's leave covers that many changes. At the limit the decision waits for the owner (as when the policy asks), the rest stay adopted, and the owner's agreement carries them out.
        if (applier.widens !== undefined && d.ownerResponse !== "agreed") {
          limitNow = this.#options.policyWideningLimit === undefined ? undefined : await this.#options.policyWideningLimit(d.projectId).catch(() => 0);
          if (limitNow !== undefined && countPolicy(d, change.id) >= limitNow) { await holdForOwner(); continue; }
          // The same across decisions: the project's count in the window (read again inside the save that starts the change). A cap that cannot be read counts as reached.
          capNow = this.#options.policyWideningCap === undefined ? undefined : await this.#options.policyWideningCap(d.projectId).catch(() => ({ max: 0, windowMinutes: 1 }));
          if (capNow !== undefined) {
            const w = known<WideningWindowBody>(await this.#runner.get(WINDOW_KIND, d.projectId));
            if (windowStarts(w, this.#runner.now(), capNow.windowMinutes).length >= capNow.max) { await holdForOwner(); continue; }
            if (capNow.max <= 0) { await holdForOwner(); continue; }
          }
        }
        // Who allowed it is fixed now and kept: a replay after a crash uses it (the grant basis is part of the command digest), and a later owner decline does not cancel a change already started.
        const agreedBy = d.ownerResponse === "agreed" ? "owner:agreed" : `${allowedBy}:${applier.widens ?? "none"}`;
        // The owner may have declined since this was read: then the change is not started, and the decline's own record stands.
        // The actor of the effect is fixed the same way: the command digest includes it, and a replay may run under another principal (the owner agreed, the service recovers).
        if (!(await save({ ...change, state: "applying", agreedBy, actedAs: by.id, ...(cell === undefined ? {} : { setting: cell }), ...(carried.stewardReason === undefined ? {} : { stewardReason: carried.stewardReason }) }, agreedBy))) continue;
        started = true;
        carried = { ...carried, agreedBy, actedAs: by.id };
      }
      const applier = this.#options.appliers?.[change.kind];
      if (applier === undefined) { await refuse("failed", `no applier is registered for ${change.kind}`); continue; }
      try {
        const agreedBy = change.agreedBy ?? carried.agreedBy ?? (d.ownerResponse === "agreed" ? "owner:agreed" : `policy:${applier.widens ?? "none"}`);
        const done = await applier.apply({ commandId: `mtg:${decisionId}:${change.id}`, actor: change.actedAs ?? by.id, actedAs: change.actedAs ?? by.id, target: change.target, expectedRevision: change.expectedRevision, patch: change.patch, agreedBy });
        // The final record keeps who allowed it and who acted (the decision log reads them from here).
        await save({ ...change, agreedBy, actedAs: change.actedAs ?? by.id, ...(carried.stewardReason === undefined ? {} : { stewardReason: carried.stewardReason }), ...((cell ?? change.setting) === undefined ? {} : { setting: cell ?? change.setting }), state: "applied", ...(done.revision === undefined ? {} : { appliedRevision: done.revision }) });
      } catch (error) {
        if (error instanceof DomainError && error.code === "stale_revision") await refuse("conflict", `${change.target.kind} ${change.target.id} changed meanwhile: ${error.message}`);
        else if (error instanceof DomainError && ["invalid_command", "forbidden", "not_found", "invalid_transition"].includes(error.code)) await refuse("failed", error.message);
        else throw error;
      }
    }
    await this.#announceChanges(decisionId);
    return this.#applyDecisionTally(decisionId);
  }

  /**
   * The steward agent's say on a widening change the policy leaves to the owner (card M02h): the reason when it allows it, otherwise undefined (not configured, not enabled for this class here, said ask, failed, answered nonsense or took
   * too long: every one of those sends the change to the owner). It is shown no patch words and cannot name anything to do; it only answers allow or ask.
   */
  async #askSteward(decisionId: string, d: DecisionRecordBody, change: ChangeRecord, cls: "access-change" | "spend"): Promise<string | undefined> {
    const steward = this.#options.steward;
    if (steward === undefined || this.#options.stewardEnabled === undefined) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!(await this.#options.stewardEnabled(cls, d.projectId))) return undefined;
      const input: StewardInput = {
        decisionId, projectId: d.projectId, kind: change.kind, widens: cls, target: change.target, summary: redactText(change.summary).slice(0, 200),
        patchHash: createHash("sha256").update(canonicalJson(change.patch)).digest("hex"), counters: logCounters(change), delegatedInDecision: d.changes.filter((c) => c.id !== change.id && (c.state === "applied" || c.state === "applying") && delegated(c.agreedBy)).length,
      };
      const ms2 = (this.#options.stewardSeconds ?? RECORD_LIMITS.stewardSeconds) * 1000;
      const out = await Promise.race([steward(input), new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("the steward took too long")), ms2); })]);
      if (out === null || typeof out !== "object" || out.verdict !== "allow") return undefined;
      const reason = redactText(plainModelText(typeof out.reason === "string" ? out.reason : "")).replace(/\s+/g, " ").trim().slice(0, 300);
      return reason === "" ? "the steward agent allowed it" : reason;
    } catch { return undefined; } finally { if (timer !== undefined) clearTimeout(timer); }
  }

  /**
   * The decision log (card M02f): one append-only line per change that has reached a final state, written once (the line's ID and command ID come from the decision, the change and the outcome, so a repeat of the apply, a replay after a
   * restart and a late sweep all find it already there). Best effort like the observer: a failure to log never changes the decision, and the sweep fills the gap (the unlogged index lists the decisions that may still lack a line). It keeps no words of the change: a digest of the patch and safe counters.
   */
  async #logChanges(decisionId: string): Promise<void> {
    try {
      const d = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
      if (d === undefined) return;
      let complete = true;
      for (const c of d.changes) {
        if (c.state !== "applied" && c.state !== "not-applied") { complete = false; continue; }
        try {
          const outcome: DecisionLogOutcome = c.state === "applied" ? "applied" : c.code === "owner" ? (d.ownerResponse === "alternative" ? "overridden" : "declined") : c.code === "unauthorized" || c.code === "gate" ? "refused" : "not-applied";
          const id = derivedId("mdl", `${decisionId}:${c.id}:${outcome}`);
          const ref: AggregateRef = { kind: LOG_KIND, id };
          if (await this.#runner.get(LOG_KIND, id) !== undefined) continue;
          const widens = this.#options.appliers?.[c.kind]?.widens;
          // Rights that were withdrawn after the owner agreed: the owner allowed it, the rights check refused it.
          const withdrawn = outcome === "refused" && c.code === "unauthorized" && c.agreedBy === undefined && d.ownerResponse === "agreed";
          const agreedBy = c.agreedBy ?? (withdrawn ? "owner:agreed" : undefined);
          const decidedBy: DecisionLogBody["decidedBy"] = agreedBy === undefined ? (outcome === "declined" || outcome === "overridden" ? "owner" : "none")
            : agreedBy.startsWith("owner:") ? "owner" : agreedBy === "policy:none" ? "vote" : agreedBy.startsWith("policy:") ? "policy" : agreedBy.startsWith("steward:") ? "steward" : "none";
          const code = withdrawn ? "rights_withdrawn" as const : c.code;
          const body: DecisionLogBody = {
            decisionId, changeId: c.id, projectId: d.projectId, kind: c.kind, targetKind: c.target.kind, outcome, ...(code === undefined ? {} : { code }), decidedBy,
            ...(agreedBy === undefined ? {} : { agreedBy }), ...(c.actedAs === undefined ? {} : { actedAs: c.actedAs }), ...(widens === undefined ? {} : { widens }), ...(widens === undefined || c.setting === undefined ? {} : { setting: c.setting }),
            ownerResponse: c.agreedBy?.startsWith("policy:") === true || c.agreedBy?.startsWith("steward:") === true ? "not-asked" : d.ownerResponse, patchHash: createHash("sha256").update(canonicalJson(c.patch)).digest("hex"), counters: logCounters(c), changedAt: c.at ?? d.concludedAt, loggedAt: this.#runner.now(),
          };
          await this.#retrying(() => this.#runner.command("meeting.decision.log", { commandId: `mdl:${decisionId}:${c.id}:${outcome}`.slice(0, 120), actor: "service:meeting-records" }, async () => ({
            payload: { decisionId, changeId: c.id, outcome },
            build: async () => ({ ref, creates: true, changes: [{ type: "create", ref, body: json(body) }], detail: { projectId: d.projectId, outcome } }),
          })));
        } catch { complete = false; /* the log never changes the decision; the sweep writes what is missing */ }
      }
      if (complete && d.scope === "in-scope" && d.ownerResponse !== "pending") await this.#unindex(d.projectId, decisionId);
    } catch { /* the log never changes the decision */ }
  }

  /** Takes a decision whose lines are all written out of the project's unlogged index. */
  async #unindex(projectId: string, decisionId: string): Promise<void> {
    if (!known<UnloggedIndexBody>(await this.#runner.get(UNLOGGED_KIND, projectId))?.ids.includes(decisionId)) return;
    await this.#retrying(() => this.#runner.command("meeting.decision.logged", { commandId: `mdl-done:${decisionId}`.slice(0, 120), actor: "service:meeting-records" }, async () => ({
      payload: { decisionId },
      build: async () => {
        const idx = (await this.#runner.get(UNLOGGED_KIND, projectId))!;
        const cur = known<UnloggedIndexBody>(idx)!;
        const ids = cur.ids.filter((x) => x !== decisionId);
        return { ref: { kind: UNLOGGED_KIND, id: projectId }, creates: false, changes: [{ type: "update", ref: { kind: UNLOGGED_KIND, id: projectId }, expectedRevision: idx.revision, body: json({ ...cur, ids, from: cur.from === undefined || cur.from >= ids.length ? 0 : cur.from }) }], detail: { projectId } };
      },
    })));
  }

  /** The sweep's part of the log: looks at up to 20 decisions of the project from the unlogged index (round-robin, so a decision that waits for the owner does not starve the rest) and writes the lines that are missing. Returns the decisions it saw. */
  async #sweepLog(projectId: string): Promise<string[]> {
    const idx = known<UnloggedIndexBody>(await this.#runner.get(UNLOGGED_KIND, projectId));
    if (idx === undefined || idx.ids.length === 0) return [];
    const start = (idx.from ?? 0) % idx.ids.length;
    const take = Math.min(LOG_SWEEP_DECISIONS, idx.ids.length);
    const picked = Array.from({ length: take }, (_, i) => idx.ids[(start + i) % idx.ids.length]!);
    for (const id of picked) await this.#logChanges(id);
    if (idx.ids.length > take) {
      try {
        const fresh = await this.#runner.get(UNLOGGED_KIND, projectId);
        const cur = known<UnloggedIndexBody>(fresh);
        if (fresh !== undefined && cur !== undefined && cur.ids.length > 0) await this.#runner.command("meeting.decision.log-cursor", { commandId: `mdl-cursor:${projectId}:${fresh.revision}`.slice(0, 120), actor: "service:meeting-records" }, async () => ({
          payload: { projectId, revision: fresh.revision },
          build: async () => ({ ref: { kind: UNLOGGED_KIND, id: projectId }, creates: false, changes: [{ type: "update", ref: { kind: UNLOGGED_KIND, id: projectId }, expectedRevision: fresh.revision, body: json({ ...cur, from: (start + take) % cur.ids.length }) }], detail: { projectId } }),
        }));
      } catch { /* a moved cursor is only a delay */ }
    }
    return picked;
  }

  /**
   * Learning from the log (card M02h): for each project and kind of widening change in the part of the log read (at most 2000 entries, the log reader's own bound), how the changes were decided, and a suggestion where the owner has agreed
   * `minAgreed` times or more (default 5) and never declined, overridden or seen one refused or fail. Owner only. It reads and counts; it never sets a policy, so what is learned is only ever offered to the owner, who accepts by changing
   * the approval policy. With little data (a new installation) it says nothing, which is the honest answer until production data exists.
   */
  async learnedPatterns(by: Principal, query: { projectId?: string; minAgreed?: number } = {}): Promise<{ patterns: DecisionPattern[]; scanned: number; scanLimited: boolean }> {
    onlyKnown(query, ["projectId", "minAgreed"]);
    if (by.kind !== "owner" || by.taskScope !== undefined) throw forbidden(by, "read what the decision log suggests");
    const min = query.minAgreed === undefined ? 5 : Number.isSafeInteger(query.minAgreed) && query.minAgreed >= 2 && query.minAgreed <= 100 ? query.minAgreed : invalid("minAgreed", "must be 2 to 100");
    const entries: View<DecisionLogBody>[] = [];
    let after: string | undefined;
    let scanLimited = false;
    for (;;) {
      const page = await this.decisionLog(by, { limit: 100, ...(query.projectId === undefined ? {} : { projectId: query.projectId }), ...(after === undefined ? {} : { after }) });
      entries.push(...page.entries);
      if (page.scanLimited === true) scanLimited = true;
      if (page.next === undefined || entries.length >= 2000) { scanLimited = scanLimited || page.next !== undefined; break; }
      after = page.next;
    }
    return { patterns: patternsOf(entries, min), scanned: entries.length, scanLimited };
  }

  /**
   * The decision log, newest-agnostic in ID order, a page at a time (owner only): `limit` 1 to 100 (default 50), `after` the cursor a page returned as `next`; filters `kind`, `outcome`, `projectId`. Read-only.
   */
  async decisionLog(by: Principal, query: { kind?: string; outcome?: string; projectId?: string; after?: string; limit?: number } = {}): Promise<{ entries: View<DecisionLogBody>[]; next?: string; scanLimited?: true }> {
    onlyKnown(query, ["kind", "outcome", "projectId", "after", "limit"]);
    if (by.kind !== "owner" || by.taskScope !== undefined) throw forbidden(by, "read the decision log");
    const limit = query.limit === undefined ? 50 : Number.isInteger(query.limit) && query.limit >= 1 && query.limit <= 100 ? query.limit : invalid("limit", "must be 1 to 100");
    if (query.kind !== undefined && (typeof query.kind !== "string" || query.kind.length === 0 || query.kind.length > 80)) invalid("kind", "must be a kind of change");
    if (query.outcome !== undefined && !(["applied", "not-applied", "refused", "declined", "overridden"] as unknown[]).includes(query.outcome)) invalid("outcome", "must be applied, not-applied, refused, declined or overridden");
    if (query.projectId !== undefined && (typeof query.projectId !== "string" || query.projectId.length === 0 || query.projectId.length > 80)) invalid("projectId", "must be a project ID");
    if (query.after !== undefined && (typeof query.after !== "string" || !/^mdl-[a-z2-7]{20}$/.test(query.after))) invalid("after", "must be a cursor from an earlier page");
    const out: View<DecisionLogBody>[] = [];
    let after = query.after;
    const pageSize = this.#options.logScan?.pageSize ?? 100;
    const maxReads = this.#options.logScan?.reads ?? LOG_READ_PAGES;
    // At most LOG_READ_PAGES storage reads a call: a filter that matches little stops early with `scanLimited` and a cursor to go on from.
    for (let reads = 0; ; reads++) {
      if (reads === maxReads) return { entries: out, ...(after === undefined ? {} : { next: after }), scanLimited: true };
      const page = await this.#runner.list(LOG_KIND, { ...(after === undefined ? {} : { afterId: after }), limit: pageSize });
      for (const a of page) {
        after = a.id;
        const b = a.body as unknown as DecisionLogBody;
        if ((query.kind !== undefined && b.kind !== query.kind) || (query.outcome !== undefined && b.outcome !== query.outcome) || (query.projectId !== undefined && b.projectId !== query.projectId)) continue;
        if (out.length === limit) return { entries: out, next: out[out.length - 1]!.id };
        out.push(view<DecisionLogBody>(a));
      }
      if (page.length < pageSize) return { entries: out };
    }
  }

  /**
   * The adopted decisions that wait for the owner's answer (agree, decline or an alternative), for the owner's "needs you" list (card M02g): decisions in scope whose response is pending and that still have a change left to carry out.
   * Owner only. Reads at most 10 pages of 100 decisions (the cost of one reply is capped there); `truncated` says decisions beyond them were not read. A pending index would replace the scan (card M02h).
   */
  async ownerPending(by: Principal, limit = 50): Promise<{ items: { id: string; revision: number; projectId: string; since: string; left: number; applied: number; applying: number; text: string; topic?: string }[]; truncated: boolean }> {
    if (by.kind !== "owner" || by.taskScope !== undefined) return { items: [], truncated: false };
    const items: { id: string; revision: number; projectId: string; since: string; left: number; applied: number; applying: number; text: string; topic?: string }[] = [];
    // The decisions that may still need something (the projects' unlogged indexes), not every decision ever made (card M02h): a decision waiting for the owner always has a change left, so it is always in an index.
    const live = await this.#liveDecisions();
    for (const a of live.decisions) {
      const d = a.body as unknown as DecisionRecordBody;
      if (d.outcome !== "adopted" || d.scope !== "in-scope" || d.ownerResponse !== "pending") continue;
      const left = d.changes.filter((c) => c.state === "adopted" || c.state === "applying").length;
      if (left === 0) continue;
      if (items.length >= limit) return { items, truncated: true };
      // The topic the owner would recognise: the motion's own, else the topic of the agenda item it answered (the same two topics an owner decision is checked on).
      const agenda = d.topic === undefined && d.agendaItemId !== undefined ? known<AgendaBody>(await this.#runner.get("agenda-item", d.agendaItemId)) : undefined;
      const agendaTopic = agenda === undefined ? undefined : normalTopic(agenda.topic);
      const topic = d.topic ?? (agendaTopic !== undefined && TOPIC.test(agendaTopic) ? agendaTopic : undefined);
      items.push({ id: a.id, revision: a.revision, projectId: d.projectId, since: d.concludedAt, left, applied: d.changes.filter((c) => c.state === "applied").length, applying: d.changes.filter((c) => c.state === "applying").length, text: d.text.slice(0, 300), ...(topic === undefined ? {} : { topic }) });
    }
    return { items, truncated: live.truncated };
  }

  /**
   * The pending-decisions index (card M02h): the decisions of every project that may still need something (the unlogged indexes hold a decision until each change has reached a final state, its line is written and the owner is not
   * pending), read in a bounded number (`pendingScan`, 200); `truncated` says more exist. Replaces reading up to 1000 decisions of all history.
   */
  async #liveDecisions(): Promise<{ decisions: Aggregate[]; truncated: boolean }> {
    const decisions: Aggregate[] = [];
    const indexes = await this.#runner.list(UNLOGGED_KIND, { limit: 100 });
    let truncated = indexes.length === 100;
    for (const index of indexes) {
      for (const id of (index.body as unknown as UnloggedIndexBody).ids) {
        if (decisions.length >= RECORD_LIMITS.pendingScan) return { decisions, truncated: true };
        const found = await this.#runner.get("meeting-decision", id);
        if (found !== undefined) decisions.push(found);
      }
    }
    return { decisions, truncated };
  }

  /**
   * What the owner can act on by chat (card M02h): the motions still open in the meetings that are open (to open or close a vote, or table), and the adopted decisions whose agreed changes are not all carried out
   * although the owner no longer has to answer (to carry them out again). Owner only (not a task-scoped credential); text is cut so a line can show it. `truncated` says more exist than were read.
   */
  async ownerControls(by: Principal, limit = 50): Promise<{ meetings: { id: string; projectId: string; title: string; chair?: string; motions: { id: string; number: number; text: string; topic?: string; state: MotionState; version: number }[] }[]; unfinished: { id: string; projectId: string; text: string; topic?: string; left: number; applying: number }[]; truncated: boolean }> {
    const none = { meetings: [], unfinished: [], truncated: false };
    if (by.kind !== "owner" || by.taskScope !== undefined) return none;
    const meetings: { id: string; projectId: string; title: string; chair?: string; motions: { id: string; number: number; text: string; topic?: string; state: MotionState; version: number }[] }[] = [];
    let truncated = false;
    const indexes = await this.#runner.list(OPEN_KIND, { limit: 100 });
    if (indexes.length === 100) truncated = true;
    read: for (const index of indexes) {
      for (const recordId of (index.body as unknown as OpenIndexBody).ids) {
        const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
        if (rec === undefined || rec.state !== "open") continue;
        if (meetings.length >= limit) { truncated = true; break read; }
        const motions: { id: string; number: number; text: string; topic?: string; state: MotionState; version: number }[] = [];
        for (const motionId of rec.motions) {
          const m = known<MotionBody>(await this.#runner.get("meeting-motion", motionId));
          if (m === undefined || FINAL_MOTION_STATES.includes(m.state)) continue;
          motions.push({ id: motionId, number: m.number, text: m.text.slice(0, 300), ...(m.topic === undefined ? {} : { topic: m.topic }), state: m.state, version: m.version });
        }
        meetings.push({ id: recordId, projectId: rec.projectId, title: rec.title.slice(0, 120), ...(rec.chair === undefined ? {} : { chair: rec.chair }), motions });
      }
    }
    const unfinished: { id: string; projectId: string; text: string; topic?: string; left: number; applying: number }[] = [];
    const live = await this.#liveDecisions();
    if (live.truncated) truncated = true;
    for (const a of live.decisions) {
      const d = a.body as unknown as DecisionRecordBody;
      // A decision that still waits for the owner is answered, not carried out. One the owner declined can still hold a change that had started (it stays applying until applied again).
      if (d.outcome !== "adopted" || d.scope !== "in-scope" || d.ownerResponse === "pending") continue;
      const left = d.changes.filter((c) => c.state === "adopted" || c.state === "applying").length;
      if (left === 0) continue;
      if (unfinished.length >= limit) { truncated = true; break; }
      unfinished.push({ id: a.id, projectId: d.projectId, text: d.text.slice(0, 300), ...(d.topic === undefined ? {} : { topic: d.topic }), left, applying: d.changes.filter((c) => c.state === "applying").length });
    }
    return { meetings, unfinished, truncated };
  }

  /**
   * The meetings whose outcomes are still to be handed back (card M05), for the owner who wants to return them and, if they like, be asked about the decisions that were deferred: for each record (open or ended) the concluded motions that
   * answer an agenda topic and are not yet returned, with `deferred` set on those that were not decided (tabled, failed, no quorum, void). Owner only (not a task credential). Reads at most 10 pages of 100 records; `truncated` says more exist.
   */
  async ownerOutcomes(by: Principal, limit = 50): Promise<{ meetings: { id: string; projectId: string; title: string; motions: { id: string; number: number; text: string; state: MotionState; deferred: boolean }[] }[]; truncated: boolean }> {
    if (by.kind !== "owner" || by.taskScope !== undefined) return { meetings: [], truncated: false };
    const meetings: { id: string; projectId: string; title: string; motions: { id: string; number: number; text: string; state: MotionState; deferred: boolean }[] }[] = [];
    let after: string | undefined;
    for (let pages = 0; pages < 10; pages++) {
      const page = await this.#runner.list("meeting-record", { ...(after === undefined ? {} : { afterId: after }), limit: 100 });
      for (const a of page) {
        after = a.id;
        const rec = a.body as unknown as RecordBody;
        const motions: { id: string; number: number; text: string; state: MotionState; deferred: boolean }[] = [];
        for (const motionId of rec.motions) {
          const m = known<MotionBody>(await this.#runner.get("meeting-motion", motionId));
          if (m === undefined || m.agendaItemId === undefined || m.outcomeReturned === true || !FINAL_MOTION_STATES.includes(m.state)) continue;
          motions.push({ id: motionId, number: m.number, text: safeSlice(m.text, 300), state: m.state, deferred: m.state !== "adopted" && m.state !== "rejected" });
        }
        if (motions.length === 0) continue;
        if (meetings.length >= limit) return { meetings, truncated: true };
        meetings.push({ id: a.id, projectId: rec.projectId, title: safeSlice(rec.title, 120), motions });
      }
      if (page.length < 100) return { meetings, truncated: false };
    }
    return { meetings, truncated: (await this.#runner.list("meeting-record", { ...(after === undefined ? {} : { afterId: after }), limit: 1 })).length > 0 };
  }

  /** Tells the observer of every change that has reached a final state; each is told again on a repeat of the apply, which the observer's stable command IDs make harmless. */
  async #announceChanges(decisionId: string): Promise<void> {
    if (this.#options.onChange === undefined) return;
    const d = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
    if (d === undefined) return;
    for (const [index, c] of d.changes.entries()) {
      if (c.state !== "applied" && c.state !== "not-applied") continue;
      try { await this.#options.onChange({ decisionId, index, projectId: d.projectId, target: { kind: c.target.kind, id: c.target.id }, state: c.state, summary: c.summary, ...(c.reason === undefined ? {} : { reason: c.reason }) }); } catch { /* an observer never changes the decision */ }
    }
  }

  async #applyDecisionTally(decisionId: string): Promise<{ applied: number; notApplied: number; pending: number; waitingFor?: "owner" }> {
    const d = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId))!;
    // The pass can end on its last allowed change being the one that makes the decision wait for the owner; the answer says so as the early returns do (card M02h).
    return { applied: d.changes.filter((c) => c.state === "applied").length, notApplied: d.changes.filter((c) => c.state === "not-applied").length, pending: d.changes.filter((c) => c.state === "adopted" || c.state === "applying").length, ...(d.ownerResponse === "pending" ? { waitingFor: "owner" as const } : {}) };
  }

  /**
   * The owner answers an adopted decision (only the authenticated owner). `agree` lets it be applied (and applies it). `decline` refuses the changes not yet applied: what was already applied stays reported as applied. `alternative`
   * records the owner's own wording as a separate owner decision (C08) and refuses the changes not yet applied; no re-vote is needed. The vote and the owner's decision stay separate records.
   */
  async ownerRespond(by: Principal, command: NoActor & { decisionId: string; response: "agree" | "decline" | "alternative"; alternative?: Omit<RecordDecision, "commandId"> & { commandId: string } }): Promise<OwnerAnswer> {
    onlyKnown(command, ["commandId", "decisionId", "response", "alternative"]);
    if (by.kind !== "owner" || by.taskScope !== undefined) throw forbidden(by, "answer for the owner");
    const decisionId = this.#decisionId(command.decisionId);
    const before = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
    if (!["agree", "decline", "alternative"].includes(command.response as string)) invalid("response", "must be agree, decline or alternative");
    if ((command.response === "alternative") !== (command.alternative !== undefined)) invalid("alternative", "is needed for an alternative, and only for one");
    let ownerDecisionId: string | undefined;
    let ownerDecisionDisputed = false;
    if (command.alternative !== undefined) {
      if (command.alternative === null || typeof command.alternative !== "object" || Array.isArray(command.alternative)) invalid("alternative", "must be the owner's own decision (an object)");
      // The checks the decision service makes on a fresh call are made on a reused one too: no unknown field, and a version that is a whole number.
      onlyKnown(command.alternative as unknown as Record<string, unknown>, ["commandId", "projectId", "taskId", "category", "topic", "statement", "wording", "gate", "source", "basedOn", "session", "stance"]);
      if (!Number.isSafeInteger(command.alternative.basedOn) || command.alternative.basedOn < 0) invalid("alternative", "basedOn must be the version this session saw (0 if nothing was decided yet)");
      // Both command IDs are scoped to the owner the same way, so one shared by both would record the owner decision and then collide with the answer: refused before anything is written.
      if (command.alternative.commandId === command.commandId) invalid("alternative", "its commandId must differ from the answer's commandId");
      if (this.#deps.decisions === undefined) throw new DomainError("unavailable", "owner decisions are not available here");
      const found = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
      if (found === undefined) throw new DomainError("not_found", "that decision does not exist");
      if (command.alternative.projectId !== found.projectId) invalid("alternative", "must be in the meeting's project");
      // The owner decision this alternative's command ID stands for, if it was recorded already (a call that crashed after recording it and before the answer was saved, or the same answer sent again).
      // It is reused, never recorded twice; but only if it says what this call says: the same command ID with other words is a different command.
      const altId = derivedId("dec", scopedCommandId(by.id, command.alternative.commandId));
      const recordedAlt = await this.#deps.decisions.get(by, altId);
      if (recordedAlt !== undefined) {
        // What the decision service keeps of its command, compared as it stores it (the words exactly as given, the topic normalised, the gate topic for a gate): project, task, category, gate, topic, statement, wording, source channel and turn, and the session.
        // Left out: `basedOn` (the chat reads it again when the owner confirms). A stance other than decided is refused here as the service refuses it.
        const alt = command.alternative;
        if (alt.stance !== undefined && alt.stance !== "decided") invalid("alternative", `a ${alt.stance} is not a decision; nothing was recorded`);
        const src = (x: unknown): string => JSON.stringify([(x as { channel?: unknown } | undefined)?.channel, (x as { turnId?: unknown } | undefined)?.turnId]);
        const same = recordedAlt.projectId === alt.projectId && recordedAlt.taskId === alt.taskId && recordedAlt.category === alt.category && recordedAlt.gate === alt.gate
          && recordedAlt.topic === (alt.category === "gate" ? GATE_TOPIC : normalTopic(typeof alt.topic === "string" ? alt.topic : ""))
          && recordedAlt.statement === alt.statement && recordedAlt.wording === alt.wording && src(recordedAlt.source) === src(alt.source)
          && (recordedAlt.origin as { session?: string } | undefined)?.session === alt.session;
        if (!same) throw new DomainError("command_conflict", `command ID ${alt.commandId.slice(0, 60)} was already used for a different decision`, { field: "alternative" });
        // The owner decision stands for this meeting decision only if it was recorded for it: it is linked here (a repeat), or marked here before it was recorded (a crash before the answer was saved). Another meeting decision's is refused.
        // It was recorded for this meeting decision (the owner decision says so) and is linked to it or was marked on it first. One recorded before the owner decision kept that is never claimed for a meeting decision through the marker alone.
        const forId = recordedAlt.origin.meetingDecisionId;
        if (found.ownerDecisionId !== altId && !(forId === decisionId && marked(found).includes(altId)) && found.outcome === "adopted" && found.scope === "in-scope" && (found.ownerResponse === "pending" || found.ownerResponse === "not-asked")) throw orphanError(altId, recordedAlt.topic, recordedAlt.state, found.ownerResponse, forId === undefined ? "unknown" : "elsewhere");
        ownerDecisionId = altId;
      }
      // An answer already given by an alternative stands only for the same alternative (a repeat); another one is refused (the answer command below would refuse it as already answered too).
      // If this very command's own decision was recorded and the meeting decision cannot take it any more, the owner is told the decision stands (it is not withdrawn: nothing here can do that safely).
      const orphaned = (what: string): DomainError => recordedAlt === undefined ? new DomainError("invalid_command", what, { field: "decisionId" }) : orphanError(altId, recordedAlt.topic, recordedAlt.state, found.outcome !== "adopted" || found.scope !== "in-scope" ? "it was not adopted for the team to carry out" : found.ownerResponse, found.outcome !== "adopted" || found.scope !== "in-scope" ? "neverWaited" : "waited");
      if (found.ownerResponse === "alternative") { if (ownerDecisionId === undefined || found.ownerDecisionId !== ownerDecisionId) throw orphaned("the owner already answered (alternative)"); }
      else if (found.outcome !== "adopted" || found.scope !== "in-scope" || (found.ownerResponse !== "pending" && found.ownerResponse !== "not-asked")) throw orphaned("that decision does not wait for the owner");
      if (ownerDecisionId === undefined) {
        // What the decision service would refuse is refused before anything is written (a refused alternative leaves the meeting decision as it was).
        const refusal = await this.#deps.decisions.refusal(by, command.alternative);
        if (refusal !== undefined) invalid("alternative", refusal);
        // Marked first: if this call stops after the owner decision is recorded, the marker is how it is found again, and how an answer given differently is told about it. The list is bounded; at the bound a new alternative is refused until the decision is answered.
        const listed = marked(found);
        if (!listed.includes(altId)) {
          if (listed.length >= RECORD_LIMITS.pendingAlternatives) {
            // Marked attempts count whether or not they were recorded (one may have stopped before the record, or been refused after the marker); the owner is told how many were.
            let recordedCount = 0;
            for (const id of listed) if ((await this.#deps.decisions.get(by, id).catch(() => undefined))?.origin.meetingDecisionId === decisionId) recordedCount++;
            invalid("alternative", `${listed.length} earlier alternatives of yours to this meeting decision were begun and never saved as its answer (${recordedCount} of them recorded); answer it with agree or decline (to decide otherwise, decline and say what you decide on the topic), or send one of them again through the API`);
          }
          await this.#cmd("meeting.decision.owner-pending", by, derivedId("dec", `pending:${decisionId}:${altId}`), async () => ({
            payload: { decisionId, pendingAlternative: altId },
            build: async () => {
              const head = await this.#runner.get("meeting-decision", decisionId);
              const d = known<DecisionRecordBody>(head);
              if (head === undefined || d === undefined) throw new DomainError("not_found", "that decision does not exist");
              if (d.outcome !== "adopted" || d.scope !== "in-scope" || (d.ownerResponse !== "pending" && d.ownerResponse !== "not-asked")) throw new DomainError("invalid_command", answeredText(d), { field: "decisionId" });
              const list = marked(d);
              if (!list.includes(altId) && list.length >= RECORD_LIMITS.pendingAlternatives) invalid("alternative", "too many earlier alternatives to this meeting decision were begun and never saved as its answer");
              const { pendingAlternative: _old, ...rest } = d; void _old;
              return { ref: { kind: "meeting-decision", id: decisionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-decision", id: decisionId }, expectedRevision: head.revision, body: json({ ...rest, pendingAlternatives: list.includes(altId) ? list : [...list, altId] }) }], detail: { projectId: d.projectId } };
            },
          }));
        }
        const recorded = await this.#deps.decisions.record(by, command.alternative, { meetingDecisionId: decisionId });
        if (!recorded.recorded) invalid("alternative", recorded.reason);
        else ownerDecisionId = recorded.id;
      }
    }
    const answerCommand = () => this.#cmd("meeting.decision.owner", by, command.commandId, async () => ({
      payload: clean({ decisionId, response: command.response, ownerDecisionId }),
      build: async () => {
        const found = await this.#runner.get("meeting-decision", decisionId);
        const d = known<DecisionRecordBody>(found);
        if (found === undefined || d === undefined) throw new DomainError("not_found", "that decision does not exist");
        if (d.outcome !== "adopted" || d.scope !== "in-scope") throw new DomainError("invalid_command", "only an adopted decision the team may carry out waits for the owner", { field: "decisionId" });
        if (d.ownerResponse !== "pending" && d.ownerResponse !== "not-asked") throw new DomainError("invalid_command", answeredText(d), { field: "decisionId" });
        const now = this.#runner.now();
        const response: OwnerResponse = command.response === "agree" ? "agreed" : command.response === "decline" ? "declined" : "alternative";
        const reason = command.response === "decline" ? "the owner declined it" : `the owner chose an alternative (${ownerDecisionId ?? ""})`;
        const changes = command.response === "agree" ? d.changes : d.changes.map((c) => (c.state === "adopted" ? { ...c, state: "not-applied" as const, code: "owner" as const, reason, at: now } : c));
        // The owner's answer ends the wait: the flag that marked a decision put back to waiting part way goes, so a decided decision never carries it (card M02h).
        const { held: _held, ...settled } = d; void _held;
        const next: DecisionRecordBody = { ...settled, changes, ownerResponse: response, ownerRespondedAt: now, ...(ownerDecisionId === undefined ? {} : { ownerDecisionId }) };
        return { ref: { kind: "meeting-decision", id: decisionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-decision", id: decisionId }, expectedRevision: found.revision, body: json(next) }], detail: { projectId: d.projectId, response } };
      },
    }));
    const recordedHere = command.alternative !== undefined && ownerDecisionId !== undefined;
    let answered: Awaited<ReturnType<typeof answerCommand>>;
    try { answered = await answerCommand(); } catch (error) {
      // Another answer won the race after this call recorded the owner's decision: say that it stands.
      if (recordedHere && error instanceof DomainError && error.code === "invalid_command") {
        const now = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
        const mine = await this.#deps.decisions!.get(by, ownerDecisionId!);
        if (now !== undefined && mine !== undefined && now.ownerResponse !== "pending" && now.ownerResponse !== "not-asked" && !(now.ownerResponse === "alternative" && now.ownerDecisionId === ownerDecisionId)) throw orphanError(ownerDecisionId!, mine.topic, mine.state, now.ownerResponse);
      }
      throw error;
    }
    // The answer is saved. What follows (carrying out the agreed changes, or finishing a change that had already started when the owner declined; nothing else would finish it, a sweep does not apply decisions) must not undo or hide it:
    // a failure of the applier leaves the change applying and is reported as `stillApplying` (card M02h).
    let stillApplying = false;
    let applied: number | undefined;
    if (command.response === "agree") {
      try { applied = (await this.#applyDecision(by, decisionId)).applied; } catch { stillApplying = true; /* the change stays applying; a later apply finishes it */ }
    } else {
      const left = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
      if (left?.changes.some((c) => c.state === "applying") === true) { try { await this.#applyDecision(by, decisionId); } catch { stillApplying = true; } }
      else await this.#logChanges(decisionId);
    }
    // The owner's own decision may conflict with another instruction on its topic (recorded, but not in force until the owner chooses): that is read from the decision itself, so a repeat tells it too.
    if (ownerDecisionId !== undefined && this.#deps.decisions !== undefined) ownerDecisionDisputed = (await this.#deps.decisions.get(by, ownerDecisionId).catch(() => undefined))?.state === "disputed";
    // What this answer did to the changes, from the record before and after (the changes keep their order).
    const after = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
    const now = after?.changes ?? [];
    // A repeat of an answer still runs the pass, so it counts what it itself finished or refused, from the record as it stood when it started.
    const was = before?.changes ?? [];
    const carriedOut = now.filter((c, n) => c.state === "applied" && was[n]?.state !== "applied").length;
    const refused = now.flatMap((c, n) => (c.state === "not-applied" && was[n]?.state !== "not-applied" ? [c.code ?? "failed"] : []));
    // `stillApplying` is true only when a change really was started and stays applying; a pass that threw before starting anything leaves the changes adopted (`passFailed`).
    const applyingNow = now.filter((c) => c.state === "applying").length;
    // Every owner decision recorded for this meeting decision and never linked to its answer (this answer is another one, or the call that recorded it stopped before the answer was saved) is told, from the marker as it stood before this call. Only a decision whose own origin says it
    // was recorded for this meeting decision counts: one recorded for another meeting decision, before that was kept, or never recorded is not told as this one's.
    const orphanedDecisions: { id: string; topic: string; state: string }[] = [];
    if (this.#deps.decisions !== undefined && before !== undefined) {
      for (const id of marked(before)) {
        if (id === ownerDecisionId) continue;
        const lost = await this.#deps.decisions.get(by, id).catch(() => undefined);
        if (lost !== undefined && lost.origin.meetingDecisionId === decisionId) orphanedDecisions.push({ id, topic: lost.topic, state: lost.state });
      }
    }
    return {
      ...(ownerDecisionId === undefined ? {} : { ownerDecisionId }), ...(orphanedDecisions.length === 0 ? {} : { orphanedDecisions }), ...(applied === undefined ? {} : { applied }), ...(stillApplying && applyingNow > 0 ? { stillApplying: true as const } : {}), ...(stillApplying && applyingNow === 0 ? { passFailed: true as const } : {}),
      ...(answered.replayed ? { replayed: true as const } : {}), ...(ownerDecisionDisputed ? { ownerDecisionDisputed: true as const } : {}),
      carriedOut, refused, alreadyDone: was.filter((c) => c.state === "applied").length, refusedBefore: was.filter((c) => c.state === "not-applied").length, stillOpen: now.filter((c) => c.state === "adopted" || c.state === "applying").length, applying: applyingNow,
    };
  }

  // ---- ending ----------------------------------------------------------------------------------------------------------------------------------

  /**
   * Ends the record (owner, host or service): `ended` normally, `interrupted` when the meeting was cut short. Motions that were not concluded are void ("not concluded"), an open vote included. The transcript stays complete and readable;
   * the summary is built from it by `summarize`, which this does not depend on. It does not settle the M01 occurrence: the procedure calls `MeetingService.settle` as well.
   */
  async finish(by: Principal, command: NoActor & { recordId: string; interrupted?: boolean; reason?: string }): Promise<{ voided: string[] }> {
    onlyKnown(command, ["commandId", "recordId", "interrupted", "reason"]);
    const recordId = this.#recordId(command.recordId);
    const reason = optionalPlain(command.reason, "reason", RECORD_LIMITS.reason);
    return this.#finish(by, recordId, command.interrupted === true, reason, scopedCommandId(by.id, command.commandId));
  }

  async #finish(by: Principal, recordId: string, interrupted: boolean, reason: string | undefined, commandId: string): Promise<{ voided: string[] }> {
    let voided: string[] = [];
    await this.#retrying(() => this.#runner.command("meeting.record.finish", { commandId, actor: by.id }, async () => ({
      payload: clean({ recordId, interrupted, reason }),
      build: async () => {
        const head = await this.#open(recordId);
        if (!isService(by)) throw forbidden(by, "end that meeting");
        const rec = head.body;
        const now = this.#runner.now();
        const changes: Change[] = [];
        voided = [];
        let entries = 0;
        for (const id of rec.motions) {
          const found = await this.#runner.get("meeting-motion", id);
          const m = known<MotionBody>(found);
          if (found === undefined || m === undefined || FINAL_MOTION_STATES.includes(m.state)) continue;
          const why = m.state === "voting" || m.state === "tie-pending" ? "the meeting ended during an open vote; the vote is void and not concluded" : "the meeting ended before it was put to a vote";
          voided.push(id);
          entries++;
          changes.push({ type: "update", ref: { kind: "meeting-motion", id }, expectedRevision: found.revision, body: json({ ...m, state: "void", closedAt: now, voidReason: why }) });
        }
        const text = `The meeting ${interrupted ? "was interrupted" : "ended"}${reason === undefined ? "" : `: ${reason}`}.${voided.length === 0 ? "" : ` ${voided.length} motion(s) were not concluded.`}`;
        const next: RecordBody = { ...rec, state: interrupted ? "interrupted" : "ended", endedAt: now, endedBy: by.id, ...(reason === undefined ? {} : { endReason: reason }), ownerPresent: false };
        const done = this.#append(head, next, [{ kind: "presence", by: by.id, speaker: by.id, text, data: { ended: true, interrupted } }], true);
        const index = await this.#runner.get(OPEN_KIND, rec.projectId);
        const ids = known<OpenIndexBody>(index)?.ids ?? [];
        if (index !== undefined) changes.push({ type: "update", ref: { kind: OPEN_KIND, id: rec.projectId }, expectedRevision: index.revision, body: json({ projectId: rec.projectId, ids: ids.filter((x) => x !== recordId) }) });
        void entries;
        // A meeting with outcomes to hand back is listed for the lease (bounded: a full list leaves the rest to the owner, a host or a service returning them by hand).
        const returns = await this.#runner.get(RETURN_KIND, rec.projectId);
        const waiting = known<OpenIndexBody>(returns)?.ids ?? [];
        if (!waiting.includes(recordId) && waiting.length < RECORD_LIMITS.autoReturnIndex && await this.#hasOutcomes(rec)) {
          const body: OpenIndexBody = { projectId: rec.projectId, ids: [...waiting, recordId] };
          changes.push(returns === undefined ? { type: "create", ref: { kind: RETURN_KIND, id: rec.projectId }, body: json(body) } : { type: "update", ref: { kind: RETURN_KIND, id: rec.projectId }, expectedRevision: returns.revision, body: json(body) });
        }
        return { ref: done.ref, creates: false, changes: [...done.changes, ...changes], detail: { projectId: rec.projectId, interrupted } };
      },
    })));
    return { voided };
  }

  /**
   * The lease: closes votes whose time is up (`tied` lists those that came to a tie and now wait for the chair's casting vote), fails ties whose casting window is over, and ends records nobody finished (two hours past the meeting's end), so nothing stays open for ever. Owner, host or service. Each step has a
   * command ID derived from the record, so repeating the sweep, or running it on several processes, does each step once.
   */
  async sweep(by: Principal, command: { projectId: string }): Promise<{ closed: string[]; tied: string[]; failedTies: string[]; interrupted: string[]; logChecked: string[]; returned: string[]; returnFailed: string[]; expired?: string[]; narrated?: string[] }> {
    onlyKnown(command, ["projectId"]);
    if (!isService(by)) throw forbidden(by, "sweep meeting records");
    const projectId = typeof command.projectId === "string" ? command.projectId : invalid("projectId", "is not a project ID");
    const closed: string[] = [];
    const tied: string[] = [];
    const failedTies: string[] = [];
    const interrupted: string[] = [];
    const ids = known<OpenIndexBody>(await this.#runner.get(OPEN_KIND, projectId))?.ids ?? [];
    // One record whose step fails does not hold back the others, the log check or the hand-back (card M03i review); the first failure is raised after all were tried.
    let fault: unknown;
    for (const recordId of ids) try {
      const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
      if (rec === undefined || rec.state !== "open") continue;
      const now = this.#runner.now();
      for (const motionId of rec.motions) {
        const found = await this.#runner.get("meeting-motion", motionId);
        const m = known<MotionBody>(found);
        if (found === undefined || m === undefined) continue;
        const key = `sweep:${motionId}:${m.state}:${found.revision}`;
        if (m.state === "voting" && m.heldAt === undefined && m.closesAt !== undefined && ms(now) >= ms(m.closesAt)) {
          const r = await this.#close(by, undefined, motionId, undefined, scopedCommandId(by.id, key));
          (r.state === "tie-pending" ? tied : closed).push(motionId);
        } else if (m.state === "tie-pending" && m.castingDeadline !== undefined && ms(now) > ms(m.castingDeadline)) {
          await this.#close(by, undefined, motionId, undefined, scopedCommandId(by.id, key));
          failedTies.push(motionId);
        }
      }
      if (ms(this.#runner.now()) > ms(rec.endsAt) + RECORD_LIMITS.abandonMinutes * 60_000) {
        await this.#finish(by, recordId, true, "nobody finished this meeting record; it was closed by the lease", scopedCommandId(by.id, `sweep:${recordId}:finish`));
        interrupted.push(recordId);
      }
    } catch (error) { fault ??= error; }
    // A log line lost to a crash or a failed write is written here (bounded per call).
    const logChecked = await this.#sweepLog(projectId).catch((error: unknown) => { fault ??= error; return [] as string[]; });
    const handBack = await this.#sweepReturns(by, projectId).catch((error: unknown) => { fault ??= error; return { returned: [] as string[], failed: [] as string[] }; });
    // An ended meeting that waits for its outcomes to go back gets its summary, with the narrator's overview, written once (card M02h).
    const narrated = await this.#sweepNarration(by, projectId).catch((error: unknown) => { fault ??= error; return [] as string[]; });
    // A hold that stayed unanswered past the owner's chosen time ends as a decline (card M02h).
    const expired = await this.#expireHolds(by, projectId).catch((error: unknown) => { fault ??= error; return [] as string[]; });
    if (fault !== undefined) throw fault;
    return { closed, tied, failedTies, interrupted, logChecked, returned: handBack.returned, returnFailed: handBack.failed, expired, narrated };
  }

  /**
   * Ends the holds that nobody answered in time (card M02h): a decision put back to waiting for the owner (`held`) that is older than `holdExpiryMinutes` becomes a decline made by time. Changes not started are refused with the code
   * `expired` (never carried out: silence widens nothing); a change already started finishes under the agreement it started with, as after an owner's decline. Reads at most 200 decisions of the project's unlogged index per pass (a decision
   * that waits for the owner stays in it), and is safe to repeat.
   */
  async #expireHolds(by: Principal, projectId: string): Promise<string[]> {
    const read = await this.#options.holdExpiryMinutes?.().catch(() => undefined);
    const minutes = read === undefined || !Number.isFinite(read) || read <= 0 ? undefined : read;
    const ids = known<UnloggedIndexBody>(await this.#runner.get(UNLOGGED_KIND, projectId))?.ids ?? [];
    const out: string[] = [];
    for (const decisionId of ids.slice(0, RECORD_LIMITS.pendingScan)) {
      const d = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
      // A decision that expired with a change already started: the expiry's save and the drive of that change are two steps, so a stop between them is finished here, on every pass, whatever the expiry setting is now (the change
      // goes on under the agreement it started with; the expiry itself never starts anything). It stays in the unlogged index until that change is final, so it is found again.
      if (d !== undefined && d.holdExpiredAt !== undefined && d.changes.some((c) => c.state === "applying")) { await this.#applyDecision(by, decisionId).catch(() => undefined); continue; }
      if (minutes === undefined) continue;
      if (d === undefined || d.ownerResponse !== "pending" || d.held !== true || d.outcome !== "adopted" || d.scope !== "in-scope") continue;
      if (ms(this.#runner.now()) - ms(d.heldAt ?? d.concludedAt) < minutes * 60_000) continue;
      let ended = false;
      await this.#cmd("meeting.decision.expire", by, `exp:${decisionId}`.slice(0, 120), async () => ({
        payload: { decisionId },
        build: async () => {
          const cur = await this.#runner.get("meeting-decision", decisionId);
          const body = known<DecisionRecordBody>(cur);
          if (cur === undefined || body === undefined) throw new DomainError("not_found", "that decision does not exist");
          // Re-read: the owner may have answered since the scan, and then nothing is ended here.
          if (body.ownerResponse !== "pending" || body.held !== true) throw new DomainError("invalid_command", "the owner answered meanwhile");
          const now = this.#runner.now();
          const reason = `nobody answered within ${Math.round(minutes / 1440 * 10) / 10} days, so it was treated as declined`;
          const { held: _held, ...rest } = body; void _held;
          const next: DecisionRecordBody = { ...rest, ownerResponse: "declined", holdExpiredAt: now, changes: body.changes.map((c) => { if (c.state !== "adopted") return c; const { waiting: _w, ...plain2 } = c; void _w; return { ...plain2, state: "not-applied" as const, code: "expired" as const, reason, at: now }; }) };
          ended = true;
          return { ref: { kind: "meeting-decision", id: decisionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-decision", id: decisionId }, expectedRevision: cur.revision, body: json(next) }], detail: { projectId, hold: "expired" } };
        },
      })).catch((error: unknown) => { if (!(error instanceof DomainError && error.code === "invalid_command")) throw error; });
      if (!ended) continue;
      out.push(decisionId);
      const left = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId));
      if (left?.changes.some((c) => c.state === "applying") === true) await this.#applyDecision(by, decisionId).catch(() => undefined);
      else await this.#logChanges(decisionId);
    }
    return out;
  }

  /**
   * The narrator's turn (card M02h): an ended meeting still listed for its hand-back (the meetings that have outcomes to return) that has no summary yet gets one, with the overview the narrator wrote; at most three per pass, once each (a
   * narrator that fails leaves the summary without an overview, marked `overviewFailed`, and is not asked again by the sweep; `summarize` can be called again by hand). Does nothing without a narrator.
   */
  async #sweepNarration(by: Principal, projectId: string): Promise<string[]> {
    if (this.#options.narrate === undefined) return [];
    const done: string[] = [];
    const ids = known<OpenIndexBody>(await this.#runner.get(RETURN_KIND, projectId))?.ids ?? [];
    for (const recordId of ids) {
      if (done.length >= RECORD_LIMITS.narratePerPass) break;
      const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
      if (rec === undefined || rec.state === "open") continue;
      if (await this.#runner.get("meeting-summary", derivedId("msu", recordId)) !== undefined) continue;
      await this.summarize(by, { commandId: `narrate:${recordId}`, recordId });
      done.push(recordId);
    }
    return done;
  }

  /** Whether an ended record has a motion that answers an agenda topic and whose outcome has not gone back. */
  async #hasOutcomes(rec: RecordBody): Promise<boolean> {
    for (const id of rec.motions) { const m = known<MotionBody>(await this.#runner.get("meeting-motion", id)); if (m?.agendaItemId !== undefined && m.outcomeReturned !== true) return true; }
    return false;
  }

  /**
   * Hands the outcomes of ended meetings back by itself (card M03i), without a question to the owner: an hour (`autoReturnMinutes`) after the meeting ended, so that the owner has had the time to return them with a question first. At most
   * five records per pass; a record whose outcomes all went back leaves the list. Runs as the caller of `sweep` (owner, host or service), through `returnOutcomes`, so it settles each item once however often it runs.
   */
  async #sweepReturns(by: Principal, projectId: string): Promise<{ returned: string[]; failed: string[] }> {
    const returned: string[] = [];
    const failed: string[] = [];
    const wait = (this.#options.autoReturnMinutes ?? RECORD_LIMITS.autoReturnMinutes) * 60_000;
    const ids = known<OpenIndexBody>(await this.#runner.get(RETURN_KIND, projectId))?.ids ?? [];
    // A fair rotation (card M03i review): each pass starts where the last one ran out of room, so meetings whose hand-back keeps failing or staying pending cannot take the five places of every pass and starve the meetings listed
    // after them. The place is kept in memory (a write per pass would grow the store); after a restart the pass starts from the front again.
    const from = ids.indexOf(this.#returnFrom.get(projectId) ?? "");
    const order = from <= 0 ? ids : [...ids.slice(from), ...ids.slice(0, from)];
    this.#returnFrom.delete(projectId);
    const finished: string[] = [];
    let handled = 0;
    for (const recordId of order) {
      const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
      if (rec === undefined) { finished.push(recordId); continue; }
      if (rec.state === "open" || ms(this.#runner.now()) < ms(rec.endedAt ?? rec.endsAt) + wait) continue;
      if (handled >= RECORD_LIMITS.autoReturnPerPass) { this.#returnFrom.set(projectId, recordId); break; }
      handled++;
      try {
        const r = await this.returnOutcomes(by, { recordId });
        if (r.returned.length > 0) returned.push(recordId);
        if (r.pending.length === 0) finished.push(recordId);
      } catch { failed.push(recordId); }
    }
    if (finished.length > 0) {
      await this.#retrying(() => this.#runner.command("meeting.record.returned-list", { commandId: `mtg-return-list:${createHash("sha256").update(`${projectId}\0${finished.join(",")}`).digest("hex").slice(0, 32)}`, actor: by.id }, async () => ({
        payload: { projectId, finished },
        build: async () => {
          const cur = await this.#runner.get(RETURN_KIND, projectId);
          const now = known<OpenIndexBody>(cur)?.ids ?? [];
          return { ref: { kind: RETURN_KIND, id: projectId }, creates: false, changes: cur === undefined ? [] : [{ type: "update", ref: { kind: RETURN_KIND, id: projectId }, expectedRevision: cur.revision, body: json({ projectId, ids: now.filter((x) => !finished.includes(x)) }) }], detail: { projectId } };
        },
      })));
    }
    return { returned, failed };
  }

  // ---- summary ---------------------------------------------------------------------------------------------------------------------------------

  /**
   * Writes (or refreshes) the stored summary snapshot and the project's latest stand-up plan (owner, host or service). The summary is built from the records alone; the optional narrative overview comes from the configured summarizer,
   * and if that throws the snapshot is still written, marked `overviewFailed`. Safe to call again after more has happened (a decision applied, the owner's answer).
   */
  async summarize(by: Principal, command: NoActor & { recordId: string }): Promise<{ builds: number; overviewFailed?: string }> {
    onlyKnown(command, ["commandId", "recordId"]);
    const recordId = this.#recordId(command.recordId);
    if (!isService(by)) throw forbidden(by, "summarize a meeting");
    let out: { builds: number; overviewFailed?: string } = { builds: 0 };
    await this.#cmd("meeting.summary.write", by, command.commandId, async () => ({
      payload: { recordId },
      build: async () => {
        const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
        if (rec === undefined) throw new DomainError("not_found", "that meeting record does not exist");
        const content = await this.#summaryOf(recordId, rec);
        let overview: string | undefined;
        let overviewFailed: string | undefined;
        if (this.#options.narrate !== undefined) {
          try {
            // The narrator is a model call: it has the same time limit as the steward, so a model that never answers cannot hold up the sweep that writes summaries (card M02h); a late answer is dropped.
            let timer: ReturnType<typeof setTimeout> | undefined;
            const raw = await Promise.race([this.#options.narrate({ summary: content }), new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("it took too long")), (this.#options.narrateSeconds ?? RECORD_LIMITS.stewardSeconds) * 1000); })]).finally(() => { if (timer !== undefined) clearTimeout(timer); });
            const cleaned = typeof raw === "string" ? plainModelText(raw).trim() : "";
            if (cleaned === "" || redactText(cleaned) !== cleaned || [...cleaned].length > RECORD_LIMITS.text) overviewFailed = "the summarizer returned nothing usable";
            else overview = cleaned;
          } catch (error) { overviewFailed = redactText(`the summarizer failed: ${error instanceof Error ? error.message : String(error)}`).slice(0, 300); }
        }
        const id = derivedId("msu", recordId);
        const prior = await this.#runner.get("meeting-summary", id);
        const builds = (known<MeetingSummaryBody>(prior)?.builds ?? 0) + 1;
        const now = this.#runner.now();
        const body: MeetingSummaryBody = { occurrenceId: rec.occurrenceId, recordId, projectId: rec.projectId, builds, builtAt: now, content, ...(overview === undefined ? {} : { overview }), ...(overviewFailed === undefined ? {} : { overviewFailed }) };
        out = { builds, ...(overviewFailed === undefined ? {} : { overviewFailed }) };
        const ref: AggregateRef = { kind: "meeting-summary", id };
        const changes: Change[] = [prior === undefined ? { type: "create", ref, body: json(body) } : { type: "update", ref, expectedRevision: prior.revision, body: json(body) }];
        const plan = await this.#runner.get("meeting-plan", rec.projectId);
        const latest = known<PlanBody>(plan);
        if (content.plan.length > 0 && (latest === undefined || latest.recordId === recordId || ms(latest.at) <= ms(rec.openedAt))) {
          const pb: PlanBody = { projectId: rec.projectId, occurrenceId: rec.occurrenceId, recordId, at: rec.openedAt, items: content.plan };
          changes.push(plan === undefined ? { type: "create", ref: { kind: "meeting-plan", id: rec.projectId }, body: json(pb) } : { type: "update", ref: { kind: "meeting-plan", id: rec.projectId }, expectedRevision: plan.revision, body: json(pb) });
        }
        return { ref, creates: prior === undefined, changes, detail: { projectId: rec.projectId, builds } };
      },
    }));
    // A repeat of a command that already applied is answered with the snapshot as it stands.
    if (out.builds === 0) out = { builds: known<MeetingSummaryBody>(await this.#runner.get("meeting-summary", derivedId("msu", recordId)))?.builds ?? 0 };
    return out;
  }

  /**
   * Hands each concluded motion's outcome back to the agenda item it answered (and so to the conversation that item came from), through M03's path. The caller is the owner or a manager (M01's rule for changing an item). Safe to repeat.
   *
   * `askOwner` (card M05) puts a question to the owner for a decision that was deferred (a motion that was tabled, failed, found no quorum or was voided): `true` for every such motion, or a list of `{ motionId, question? }` (the words are
   * the caller's, else they are made from the motion). Only the owner, a host or a service holding `meeting.manage` may ask, never an agent, an outside app or a task credential, and a refused caller changes nothing. The question is the
   * agenda item's own (`setAgendaState`), so it is bounded there (10 open per project): a meeting that would pass the cap still returns its outcome, without the question, and says so in `notAsked`. A repeat asks nothing twice.
   */
  async returnOutcomes(by: Principal, command: { recordId: string; askOwner?: boolean | readonly { motionId: string; question?: string }[] }): Promise<{ returned: string[]; pending: string[]; asked: string[]; notAsked: { motionId: string; reason: string }[] }> {
    onlyKnown(command, ["recordId", "askOwner"]);
    const recordId = this.#recordId(command.recordId);
    const meetings = this.#deps.meetings;
    if (meetings === undefined) throw new DomainError("unavailable", "the meeting service is not available here");
    const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
    // Settling each item goes through `setAgendaState`, where a task credential's management grant does not reach other agents' topics (M03h follow-up): such a credential is refused here, before any motion is marked returned.
    if (rec === undefined || !this.#controls(by, rec)) throw forbidden(by, "return that meeting's outcomes");
    const plan = this.#askPlan(command.askOwner);
    // The same rule `setAgendaState` applies to a question for the owner, checked here first so that nothing moves for a caller who may not ask.
    if (plan !== undefined && (by.kind === "agent" || by.kind === "client" || by.taskScope !== undefined || !allows(by, "meeting.manage", rec.projectId))) throw forbidden(by, "ask the owner a question for a meeting");
    if (plan !== undefined && typeof command.askOwner === "object") {
      for (const named of plan.words.keys()) {
        const m = rec.motions.includes(named) ? known<MotionBody>(await this.#runner.get("meeting-motion", named)) : undefined;
        if (m === undefined) throw new DomainError("not_found", `motion ${named} is not in that meeting`, { field: "askOwner" });
        if (m.state === "adopted" || m.state === "rejected") throw new DomainError("invalid_command", `motion ${m.number} was decided (${m.state}), so nothing about it was deferred to ask the owner`, { field: "askOwner" });
        if (m.agendaItemId === undefined) throw new DomainError("invalid_command", `motion ${m.number} answers no agenda topic, so there is nothing to attach a question to`, { field: "askOwner" });
      }
    }
    const returned: string[] = [];
    const pending: string[] = [];
    const asked: string[] = [];
    const notAsked: { motionId: string; reason: string }[] = [];
    let open: number | undefined;
    for (const motionId of rec.motions) {
      const found = await this.#runner.get("meeting-motion", motionId);
      const m = known<MotionBody>(found);
      if (found === undefined || m === undefined || m.agendaItemId === undefined || m.outcomeReturned === true || !FINAL_MOTION_STATES.includes(m.state)) continue;
      const item = await this.#runner.get("agenda-item", m.agendaItemId);
      const ib = known<AgendaBody>(item);
      if (item === undefined || ib === undefined) continue;
      const d = m.decisionId === undefined ? undefined : known<DecisionRecordBody>(await this.#runner.get("meeting-decision", m.decisionId));
      const decided = m.state === "adopted" || m.state === "rejected";
      const note = d === undefined ? `Motion ${m.number}: ${m.state}. ${m.voidReason ?? "Nothing was decided."}` : `Motion ${m.number} was ${d.outcome} (yes ${d.tally?.yes ?? 0}, no ${d.tally?.no ?? 0}). ${d.scope === "recommendation" && d.outcome === "adopted" ? "It is a recommendation: nothing was done because of it." : ""}`.trim();
      const wants = !decided && plan !== undefined && (plan.all || plan.words.has(motionId));
      let question: string | undefined;
      if (wants) {
        if (open === undefined) open = await meetings.ownerQuestions(by, rec.projectId).then((q) => q.open.length, () => 0);
        if (open >= MEETING_LIMITS.ownerQuestionsOpen) notAsked.push({ motionId, reason: `${MEETING_LIMITS.ownerQuestionsOpen} questions to the owner are already open in this project; the outcome is returned without a question` });
        else {
          // The made words quote an agent's topic and motion: each excerpt is one line (a line of its own cannot pass for the system speaking), cut between whole characters (a split pair is refused as text, which
          // would fail the whole hand-back on every try), and anything credential-shaped the cut or the joining could form is redacted rather than refused.
          const excerpt = (s: string, n: number): string => safeSlice(s.replace(/\s+/g, " ").trim(), n);
          const reason = excerpt(m.voidReason ?? "", 120);
          question = plan.words.get(motionId) ?? redactText(safeSlice(`On "${excerpt(ib.topic, 80)}": motion ${m.number} ("${excerpt(m.text, 160)}") ended ${m.state}${reason === "" ? "" : ` (${reason})`}, so nothing was decided. How should the team go on?`, MEETING_LIMITS.ownerQuestion));
          open += 1;
        }
      }
      // Whether the item's question was asked in this very meeting (by an earlier try of this hand-back, whoever made it), not one left on the topic by an earlier meeting.
      const askedHere = async (): Promise<boolean> => {
        if (ib.ownerQuestionId === undefined) return false;
        const q = known<OwnerQuestionBody>(await this.#runner.get("owner-question", ib.ownerQuestionId));
        return q !== undefined && q.agendaItemId === m.agendaItemId && q.occurrenceId === rec.occurrenceId;
      };
      let settled = false;
      try {
        // An undecided motion whose topic is already deferred (by an earlier try of this hand-back, this caller's or another's, or by another motion) moves nothing: deferring it again is not a move and would be refused.
        if (ib.state === "scheduled" || ib.state === "discussed" || (decided && ib.state === "deferred")) {
          settled = true;
          // A repeat after the motion could not be marked returned finds the item already moved by this very command (same ID, the revision since changed): that settling stands and is not made again, nor is its question.
          await meetings.setAgendaState(by, decided
            ? { commandId: `ret-${motionId}`, itemId: m.agendaItemId, expectedRevision: item.revision, to: "resolved", outcomeRef: m.decisionId ?? motionId, outcomeNote: note.slice(0, 1000) }
            : { commandId: `ret-${motionId}`, itemId: m.agendaItemId, expectedRevision: item.revision, to: "deferred", reason: (m.voidReason ?? `the motion ended ${m.state}`).slice(0, 500), nextStep: question === undefined ? "it is on the next meeting's agenda" : "the owner was asked; it is on the next meeting's agenda with the question", ...(question === undefined ? {} : { ownerQuestion: question }) }).catch(async (error: unknown) => {
            // Only an item that is no longer waiting in the meeting can have been moved by an earlier try of this command; a conflict on a scheduled item is a real one.
            if (!(error instanceof DomainError) || error.code !== "command_conflict" || ib.state === "scheduled") throw error;
            settled = question !== undefined && await askedHere();
          });
        } else if (question !== undefined) settled = await askedHere();
        await this.#retrying(() => this.#runner.command("meeting.motion.returned", { commandId: `mtg-returned:${motionId}`, actor: by.id }, async () => ({
          payload: { motionId },
          build: async () => {
            const cur = await this.#runner.get("meeting-motion", motionId);
            return { ref: { kind: "meeting-motion", id: motionId }, creates: false, changes: [{ type: "update", ref: { kind: "meeting-motion", id: motionId }, expectedRevision: cur!.revision, body: json({ ...known<MotionBody>(cur)!, outcomeReturned: true }) }], detail: { projectId: m.projectId } };
          },
        })));
        returned.push(motionId);
        if (question !== undefined && settled) asked.push(motionId);
        // Another motion or an earlier hand-back already settled this topic (resolved, deferred or queued again) without a question of this meeting, so there is no state change to hang one on.
        else if (question !== undefined) { notAsked.push({ motionId, reason: `the topic is already ${ib.state}, settled by another motion or an earlier hand-back of this meeting, so it takes no question` }); open = (open ?? 1) - 1; }
      } catch (error) {
        if (error instanceof DomainError && (error.code === "stale_revision" || error.code === "unavailable")) pending.push(motionId);
        else throw error;
      }
    }
    return { returned, pending, asked, notAsked };
  }

  /** What `askOwner` means: absent or false, nothing; true, every deferred motion with made words; a list, those motions with the caller's words or made ones. */
  #askPlan(value: unknown): { all: boolean; words: Map<string, string | undefined> } | undefined {
    if (value === undefined || value === false) return undefined;
    if (value === true) return { all: true, words: new Map() };
    if (!Array.isArray(value) || value.length === 0 || value.length > RECORD_LIMITS.askOwner) throw new DomainError("invalid_command", `askOwner is true, or a list of 1 to ${RECORD_LIMITS.askOwner} motions`, { field: "askOwner" });
    const words = new Map<string, string | undefined>();
    for (const one of value as unknown[]) {
      if (one === null || typeof one !== "object" || Array.isArray(one)) throw new DomainError("invalid_command", "askOwner lists motions as { motionId, question? }", { field: "askOwner" });
      onlyKnown(one as Record<string, unknown>, ["motionId", "question"]);
      const { motionId, question } = one as { motionId?: unknown; question?: unknown };
      if (typeof motionId !== "string" || !MOTION_ID.test(motionId)) throw new DomainError("invalid_command", "askOwner names a motion by its ID", { field: "askOwner" });
      if (words.has(motionId)) throw new DomainError("invalid_command", `motion ${motionId} is listed twice in askOwner`, { field: "askOwner" });
      words.set(motionId, question === undefined ? undefined : plain(question, "question", MEETING_LIMITS.ownerQuestion));
    }
    return { all: false, words };
  }

  /**
   * The decisions of a meeting in the form M04's `endMeeting` takes (owner, host or service): each adopted decision the team may carry out that changes tasks names those tasks, so their agents revalidate their next actions
   * before continuing (an attendee's own paused task stays paused until it acknowledges; an absent agent is sent a notice). Changes that were refused are left out. `more` counts decisions beyond what `endMeeting` accepts.
   */
  async attendanceDecisions(by: Principal, command: { recordId: string }): Promise<{ decisions: MeetingDecision[]; more: number }> {
    onlyKnown(command, ["recordId"]);
    const recordId = this.#recordId(command.recordId);
    if (!isService(by)) throw forbidden(by, "list a meeting's decisions for attendance");
    const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
    if (rec === undefined) throw new DomainError("not_found", "that meeting record does not exist");
    const out: MeetingDecision[] = [];
    let more = 0;
    for (const id of rec.motions) {
      const m = known<MotionBody>(await this.#runner.get("meeting-motion", id));
      const d = m?.decisionId === undefined ? undefined : known<DecisionRecordBody>(await this.#runner.get("meeting-decision", m.decisionId));
      if (m?.decisionId === undefined || d === undefined || d.outcome !== "adopted" || d.scope !== "in-scope") continue;
      const tasks = [...new Set(d.changes.filter((c) => c.target.kind === "task" && c.state !== "not-applied").map((c) => c.target.id))].slice(0, ATTENDANCE_LIMITS.decisionTasks);
      if (tasks.length === 0) continue;
      if (out.length >= ATTENDANCE_LIMITS.decisions) { more++; continue; }
      out.push({ ref: m.decisionId, summary: redactText(d.text).slice(0, 300), supersedes: tasks });
    }
    return { decisions: out, more };
  }

  // ---- reads ------------------------------------------------------------------------------------------------------------------------------------

  /** The meeting record, for the owner, a manager or reader of the project's meetings, or a roster member or the chair. Anyone else gets `undefined`, as for a record that does not exist. */
  async record(viewer: Principal, recordId: string): Promise<View<RecordBody> | undefined> {
    const raw = await this.#readable(viewer, recordId);
    return raw === undefined ? undefined : this.#strip(viewer, raw);
  }

  /** The record as stored, if the viewer may read it (the citations are still on it: only the code in here sees it this way). */
  async #readable(viewer: Principal, recordId: string): Promise<View<RecordBody> | undefined> {
    const found = typeof recordId === "string" && RECORD_ID.test(recordId) ? await this.#runner.get("meeting-record", recordId) : undefined;
    const body = known<RecordBody>(found);
    return found === undefined || body === undefined || !this.#canRead(viewer, body) ? undefined : view<RecordBody>(found);
  }

  /** The record of one occurrence. */
  async recordFor(viewer: Principal, occurrenceId: string): Promise<View<RecordBody> | undefined> {
    return typeof occurrenceId === "string" && OCCURRENCE_ID.test(occurrenceId) ? this.record(viewer, derivedId("mrc", occurrenceId)) : undefined;
  }

  /**
   * The full discussion, in order and paged: every entry with the corrections made to it linked (`correctedBy`, and `currentText`, the text now in force beside the original). Entries that rest on a record the reader cannot be shown
   * come back with `verifiable: false` and no citation. A ballot is not here while a vote is open: it is revealed with the vote entry when the vote concludes.
   */
  async discussion(viewer: Principal, recordId: string, page: { fromSeq?: number; toSeq?: number; limit?: number } = {}): Promise<{ entries: DiscussionEntry[]; next?: number } | undefined> {
    onlyKnown(page, ["fromSeq", "toSeq", "limit"]);
    const head = await this.#readable(viewer, recordId);
    if (head === undefined) return undefined;
    const from = page.fromSeq === undefined ? 1 : whole(page.fromSeq, "fromSeq", 1, 100_000);
    const to = page.toSeq === undefined ? head.nextSeq - 1 : whole(page.toSeq, "toSeq", 1, 100_000);
    const limit = page.limit === undefined ? 50 : whole(page.limit, "limit", 1, RECORD_LIMITS.page);
    const entries: DiscussionEntry[] = [];
    let seq = from;
    for (; seq <= Math.min(to, head.nextSeq - 1) && entries.length < limit; seq++) {
      const found = await this.#runner.get("meeting-entry", entryIdOf(recordId, seq));
      const body = known<MeetingEntryBody>(found);
      if (found === undefined || body === undefined) continue;
      const corrected = head.corrections.find((c) => c.target === found.id);
      const shown = await this.#showSources(viewer, body.sources);
      entries.push({ id: found.id, ...body, sources: shown.cites, verifiable: shown.verifiable, ...(corrected === undefined ? {} : { correctedBy: corrected.entries, currentText: corrected.text }) });
    }
    return { entries, ...(seq <= Math.min(to, head.nextSeq - 1) ? { next: seq } : {}) };
  }

  async motion(viewer: Principal, motionId: string): Promise<View<MotionBody> | undefined> {
    const found = typeof motionId === "string" && MOTION_ID.test(motionId) ? await this.#runner.get("meeting-motion", motionId) : undefined;
    const body = known<MotionBody>(found);
    if (found === undefined || body === undefined || (await this.#readable(viewer, body.recordId)) === undefined) return undefined;
    return this.#strip(viewer, view<MotionBody>(found));
  }

  /**
   * The ballots of a motion. While the vote is open only the owner sees them all (and a voter its own); everyone else is told only whether they are hidden. After it concludes every reader of the meeting sees every ballot with its
   * history (the original ballots and revisions, each with what triggered it).
   */
  async ballots(viewer: Principal, motionId: string): Promise<{ hidden: true; cast?: number } | { hidden: false; ballots: View<BallotBody>[] } | undefined> {
    const motion = await this.motion(viewer, motionId);
    if (motion === undefined) return undefined;
    const head = known<RecordBody>(await this.#runner.get("meeting-record", motion.recordId))!;
    const rows: View<BallotBody>[] = [];
    for (const voter of head.roster) {
      const b = await this.#runner.get("meeting-ballot", derivedId("mbl", `${motionId}:${voter}`));
      if (b !== undefined) rows.push(await this.#strip(viewer, view<BallotBody>(b)));
    }
    // Individual ballots are shown only once a tally was concluded; until then (or when the vote was voided or the motion tabled) a voter sees only its own, the owner included.
    if (motion.decisionId !== undefined) return { hidden: false, ballots: rows };
    const own = rows.filter((r) => r.voter === viewer.id);
    return own.length > 0 ? { hidden: false, ballots: own } : { hidden: true };
  }

  async decision(viewer: Principal, decisionId: string): Promise<View<DecisionRecordBody> | undefined> {
    const found = typeof decisionId === "string" && DECISION_ID.test(decisionId) ? await this.#runner.get("meeting-decision", decisionId) : undefined;
    const body = known<DecisionRecordBody>(found);
    if (found === undefined || body === undefined || (await this.#readable(viewer, body.recordId)) === undefined) return undefined;
    return this.#strip(viewer, view<DecisionRecordBody>(found));
  }

  /**
   * Why a decision was taken, from the record: who moved it, how it was amended and ruled on, what each member voted and why, how the tie (if any) was broken, why it is a decision or only a recommendation, what the owner said, and
   * what happened to each change. Every line points at its entry. Asking grants nothing: a line that rests on a record the reader cannot see says so and shows no citation.
   */
  async why(viewer: Principal, decisionId: string): Promise<{ decision: View<DecisionRecordBody>; lines: { text: string; entryId?: string; seq?: number; verifiable: boolean }[] } | undefined> {
    const d = await this.decision(viewer, decisionId);
    if (d === undefined) return undefined;
    const motion = known<MotionBody>(await this.#runner.get("meeting-motion", d.motionId))!;
    const lines: { text: string; entryId?: string; seq?: number; verifiable: boolean }[] = [];
    for (const t of motion.trail) {
      const e = known<MeetingEntryBody>(await this.#runner.get("meeting-entry", t.entryId));
      if (e === undefined) continue;
      const shown = await this.#showSources(viewer, e.sources);
      lines.push({ text: `${e.kind} by ${e.speaker}: ${e.text}`, entryId: t.entryId, seq: t.seq, verifiable: shown.verifiable });
    }
    const raw = known<DecisionRecordBody>(await this.#runner.get("meeting-decision", decisionId))!;
    for (const r of raw.table) {
      const shown = await this.#showSources(viewer, r.sources);
      lines.push({ text: `${r.voter} voted ${r.value}${r.revisions > 1 ? ` (revised ${r.revisions - 1} time(s))` : ""}: ${r.reason}`, verifiable: shown.verifiable });
    }
    if (d.tally !== undefined) lines.push({ text: `Result: ${d.outcome}. Yes ${d.tally.yes}, no ${d.tally.no}, abstain ${d.tally.abstain}; ${d.tally.cast} of ${d.tally.roster} cast ballots, quorum ${d.tally.quorum}.`, verifiable: true });
    if (d.tie !== undefined) lines.push({ text: `Tie: ${d.tie.reason}`, verifiable: true });
    if (d.outcome === "adopted") lines.push({ text: d.scope === "in-scope" ? "The team may carry this out within authority it already holds." : `It is a recommendation: ${d.scopeReason ?? "advisory only"}.`, verifiable: true });
    if (d.ownerResponse !== "not-asked") lines.push({ text: `The owner: ${d.ownerResponse}${d.ownerDecisionId === undefined ? "" : ` (owner decision ${d.ownerDecisionId})`}.`, verifiable: true });
    for (const c of d.changes) lines.push({ text: `Change ${c.id} (${c.summary}): ${c.state}${c.reason === undefined ? "" : `, ${c.reason}`}.`, verifiable: true });
    return { decision: d, lines };
  }

  /**
   * The meeting summary as it stands now, built from the records (so it always matches what was applied), with the stored snapshot's overview if there is one. Conclusions that rest on a private record are marked unverifiable; the owner
   * additionally sees which records.
   */
  async summary(viewer: Principal, recordId: string): Promise<{ content: SummaryContent; overview?: string; overviewFailed?: string; snapshot?: { builds: number; builtAt: string; current: boolean }; privateSources?: { ref: string; cites: readonly SourceCite[] }[] } | undefined> {
    const head = await this.#readable(viewer, recordId);
    if (head === undefined) return undefined;
    const content = await this.#summaryOf(recordId, head);
    const stored = known<MeetingSummaryBody>(await this.#runner.get("meeting-summary", derivedId("msu", recordId)));
    const privateSources = viewer.kind === "owner" ? await this.#privateSources(head, recordId) : undefined;
    return {
      content, ...(stored?.overview === undefined ? {} : { overview: stored.overview }), ...(stored?.overviewFailed === undefined ? {} : { overviewFailed: stored.overviewFailed }),
      ...(stored === undefined ? {} : { snapshot: { builds: stored.builds, builtAt: stored.builtAt, current: canonicalJson(stored.content as unknown as JsonObject) === canonicalJson(JSON.parse(JSON.stringify(content)) as JsonObject) } }),
      ...(privateSources === undefined || privateSources.length === 0 ? {} : { privateSources }),
    };
  }

  /** The latest stand-up plan of a project, as the last meeting that had one left it. Needs `meeting.read`. */
  async latestPlan(viewer: Principal, projectId: string): Promise<View<PlanBody> | undefined> {
    const found = typeof projectId === "string" ? await this.#runner.get("meeting-plan", projectId) : undefined;
    const body = known<PlanBody>(found);
    return found === undefined || body === undefined || !(viewer.kind === "owner" || (inTaskScope(viewer, body.projectId) && (allows(viewer, "meeting.read", body.projectId) || allows(viewer, "meeting.manage", body.projectId)))) ? undefined : view<PlanBody>(found);
  }

  // ---- internals ----------------------------------------------------------------------------------------------------------------------------------

  async #cmd(type: string, by: Principal, userCommandId: unknown, prepare: Parameters<CommandRunner["command"]>[2]): Promise<Awaited<ReturnType<CommandRunner["command"]>>> {
    const commandId = scopedCommandId(by.id, userCommandId);
    return this.#retrying(() => this.#runner.command(type, { commandId, actor: by.id }, prepare));
  }

  async #retrying<T>(run: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try { return await run(); } catch (error) {
        if (!(error instanceof DomainError) || (error.code !== "stale_revision" && error.code !== "command_conflict") || attempt >= RECORD_LIMITS.retries) throw error;
      }
    }
  }

  async #agent(value: unknown, field: string): Promise<string> {
    const id = typeof value === "string" && AGENT.test(value) ? value : invalid(field, "must be an agent principal");
    const found = known<{ kind?: string; state?: string }>(await this.#runner.get("principal", id));
    if (found?.kind !== "agent" || found.state !== "active") invalid(field, `${id} is not an active agent`);
    return id;
  }

  #recordId(value: unknown): string { return typeof value === "string" && RECORD_ID.test(value) ? value : invalid("recordId", "is not a meeting record ID"); }
  #motionId(value: unknown): string { return typeof value === "string" && MOTION_ID.test(value) ? value : invalid("motionId", "is not a motion ID"); }
  #decisionId(value: unknown): string { return typeof value === "string" && DECISION_ID.test(value) ? value : invalid("decisionId", "is not a decision ID"); }
  #entryId(value: unknown, field: string): string { return typeof value === "string" && ENTRY_ID.test(value) ? value : invalid(field, "is not a meeting entry ID"); }

  #sources(value: unknown): SourceCite[] | undefined {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.length > RECORD_LIMITS.sources) return invalid("sources", `must be a list of at most ${RECORD_LIMITS.sources} records`);
    return value.map((raw: unknown) => {
      const s = raw as { kind?: unknown; id?: unknown; revision?: unknown };
      if (raw === null || typeof raw !== "object" || typeof s.kind !== "string" || !/^[a-z][a-z-]{0,39}$/.test(s.kind) || typeof s.id !== "string" || s.id.length < 1 || s.id.length > 200 || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(s.id)) return invalid("sources", "each source is {kind, id}");
      return { kind: s.kind, id: s.id, ...(typeof s.revision === "number" && Number.isSafeInteger(s.revision) && s.revision >= 1 ? { revision: s.revision } : {}) };
    });
  }

  async #changes(value: unknown): Promise<ProposedChange[]> {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > RECORD_LIMITS.changes) return invalid("changes", `must be a list of at most ${RECORD_LIMITS.changes} changes`);
    const out: ProposedChange[] = [];
    for (const [i, raw] of value.entries()) {
      const c = raw as Record<string, unknown>;
      if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return invalid("changes", "each change is an object");
      onlyKnown(c, ["kind", "agent", "target", "expectedRevision", "patch", "summary"]);
      const kind = typeof c["kind"] === "string" ? c["kind"] : invalid("changes", "a change has a kind");
      const applier = this.#options.appliers?.[kind];
      if (applier === undefined) invalid("changes", `${kind} is not a kind of change a meeting may decide`);
      else if (applier.widens === undefined && NEVER.test(applier.action)) invalid("changes", `${applier.action} is never decided by a vote: a motion widens no permission, budget or configuration`);
      const agent = await this.#agent(c["agent"], "changes.agent");
      const target = c["target"] as { kind?: unknown; id?: unknown } | undefined;
      if (target === undefined || target === null || typeof target.kind !== "string" || typeof target.id !== "string" || !/^[a-z][a-z-]{0,39}$/.test(target.kind) || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(target.id)) invalid("changes", "a change names its target as {kind, id}");
      const expectedRevision = checkRevision(c["expectedRevision"]);
      const patch = c["patch"];
      if (patch === null || typeof patch !== "object" || Array.isArray(patch) || JSON.stringify(patch).length > RECORD_LIMITS.patchBytes) invalid("changes", `a change's patch is an object of at most ${RECORD_LIMITS.patchBytes} characters`);
      if (redactText(JSON.stringify(patch)) !== JSON.stringify(patch)) invalid("changes", "a patch looks like it holds a credential or key");
      out.push({ id: `c${i + 1}`, kind, agent, target: { kind: (target as { kind: string }).kind, id: (target as { id: string }).id }, expectedRevision, patch: patch as JsonObject, summary: plain(c["summary"], "changes.summary", 300) });
    }
    return out;
  }

  async #open(recordId: string): Promise<Loaded> {
    const agg = await this.#runner.get("meeting-record", recordId);
    const body = known<RecordBody>(agg);
    if (agg === undefined || body === undefined) throw forbidden({ id: "caller" } as Principal, "use that meeting record");
    if (body.state !== "open") throw new DomainError("invalid_command", `the meeting is ${body.state}`, { field: "recordId" });
    return { agg, body };
  }

  async #entry(recordId: string, entryId: string): Promise<MeetingEntryBody | undefined> {
    const e = known<MeetingEntryBody>(await this.#runner.get("meeting-entry", entryId));
    return e !== undefined && e.recordId === recordId ? e : undefined;
  }

  /** Appends entries to a record: the new head body gets the next sequence numbers and the tagged items; returns the changes (the entries, then the head update). A meeting that is ending may exceed the entry limit by a little. */
  #append(head: Loaded, next: RecordBody, drafts: readonly Draft[], ending = false): { ref: AggregateRef; changes: Change[] } {
    let body = next;
    const changes: Change[] = [];
    const now = this.#runner.now();
    for (const d of drafts) {
      const seq = body.nextSeq;
      const system = d.kind === "presence" || d.kind === "vote";
      if (seq > RECORD_LIMITS.entries + (system || ending ? RECORD_LIMITS.systemEntries : 0)) throw new DomainError("unavailable", `this meeting already has ${RECORD_LIMITS.entries} entries`);
      const entry: MeetingEntryBody = { recordId: head.agg.id, occurrenceId: body.occurrenceId, projectId: body.projectId, seq, at: now, ...d, ...(d.sources === undefined ? {} : { sources: d.sources }) };
      const id = entryIdOf(head.agg.id, seq);
      changes.push({ type: "create", ref: { kind: "meeting-entry", id }, body: jsonClean(entry) });
      let tagged = body.tagged;
      if (d.tag !== undefined) {
        if (tagged.length >= RECORD_LIMITS.tagged) throw new DomainError("unavailable", `${RECORD_LIMITS.tagged} updates, questions, actions and plan items are already recorded in this meeting`);
        tagged = [...tagged, { entryId: id, seq, tag: d.tag, speaker: d.speaker, text: d.text.slice(0, 600), ...(d.assignee === undefined ? {} : { assignee: d.assignee }), ...(d.taskId === undefined ? {} : { taskId: d.taskId }), ...(d.sources === undefined ? {} : { sources: d.sources }) }];
      }
      const attended = d.kind === "statement" && body.roster.includes(d.speaker) && !body.attended.includes(d.speaker) ? [...body.attended, d.speaker] : body.attended;
      body = { ...body, nextSeq: seq + 1, tagged, attended };
    }
    changes.push({ type: "update", ref: { kind: "meeting-record", id: head.agg.id }, expectedRevision: head.agg.revision, body: json(body) });
    return { ref: { kind: "meeting-record", id: head.agg.id }, changes };
  }

  async #ballots(motionId: string, motion: MotionBody, rec: RecordBody): Promise<CountedBallot[]> {
    const out: CountedBallot[] = [];
    for (const voter of rec.roster) {
      if (rec.withheld.includes(voter)) continue;
      const b = known<BallotBody>(await this.#runner.get("meeting-ballot", derivedId("mbl", `${motionId}:${voter}`)));
      if (b !== undefined && b.version === motion.version) out.push({ voter, value: b.value, reason: b.reason, revisions: b.history.filter((h) => h.version === motion.version).length });
    }
    return out;
  }

  #member(by: Principal, rec: RecordBody): boolean {
    return by.kind === "agent" && by.asOf !== undefined && inTaskScope(by, rec.projectId) && rec.roster.includes(by.id) && !rec.withheld.includes(by.id);
  }

  /** Whether the principal may speak in the meeting as itself: a roster member who can be asked, or the chair. */
  #speaks(by: Principal, rec: RecordBody): boolean {
    return this.#member(by, rec) || (by.kind === "agent" && by.asOf !== undefined && rec.chair !== undefined && by.id === rec.chair && inTaskScope(by, rec.projectId));
  }

  #speaksId(id: string, rec: RecordBody): boolean { return (rec.roster.includes(id) && !rec.withheld.includes(id)) || id === rec.chair; }

  #chairOrOwner(by: Principal, rec: RecordBody): boolean {
    return isService(by) || (by.kind === "agent" && by.asOf !== undefined && rec.chair !== undefined && by.id === rec.chair && inTaskScope(by, rec.projectId));
  }

  #controls(by: Principal, rec: RecordBody): boolean { return isService(by) || (by.taskScope === undefined && allows(by, "meeting.manage", rec.projectId)); }

  #canRead(viewer: Principal, rec: RecordBody): boolean {
    if (viewer.kind === "owner") return true;
    if (!inTaskScope(viewer, rec.projectId)) return false;
    if (allows(viewer, "meeting.read", rec.projectId) || allows(viewer, "meeting.manage", rec.projectId)) return true;
    return viewer.kind === "agent" && viewer.asOf !== undefined && (rec.roster.includes(viewer.id) || viewer.id === rec.chair);
  }

  async #shared(cite: SourceCite): Promise<boolean> {
    try { return this.#options.shareable === undefined ? false : await this.#options.shareable(cite); } catch { return false; }
  }

  /** What a reader is shown of a list of citations: the owner sees them all; others see those that can be shared, and `verifiable` is false when any cannot. */
  async #showSources(viewer: Principal, cites: readonly SourceCite[] | undefined): Promise<{ cites?: readonly SourceCite[]; verifiable: boolean }> {
    if (cites === undefined || cites.length === 0) return { verifiable: true };
    if (viewer.kind === "owner") return { cites, verifiable: true };
    const shown: SourceCite[] = [];
    for (const c of cites) if (await this.#shared(c)) shown.push(c);
    return { ...(shown.length === 0 ? {} : { cites: shown }), verifiable: shown.length === cites.length };
  }

  /**
   * Removes from a record the citations the reader cannot be shown (every `sources` list, at any depth), marking the object they were on `unverifiable`. The owner sees everything. Asking for a record never reveals its sources.
   */
  async #strip<T>(viewer: Principal, value: T): Promise<T> {
    if (viewer.kind === "owner") return value;
    const walk = async (node: unknown): Promise<unknown> => {
      if (Array.isArray(node)) return Promise.all(node.map(walk));
      if (node === null || typeof node !== "object") return node;
      const out: Record<string, unknown> = {};
      let removed = false;
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (k === "sources" && Array.isArray(v)) {
          const kept: unknown[] = [];
          for (const c of v as SourceCite[]) if (await this.#shared(c)) kept.push(c); else removed = true;
          if (kept.length > 0) out[k] = kept;
        } else out[k] = await walk(v);
      }
      if (removed) out["unverifiable"] = true;
      return out;
    };
    return (await walk(value)) as T;
  }

  async #summaryOf(recordId: string, rec: RecordBody): Promise<SummaryContent> {
    const occ = known<OccurrenceBody>(await this.#runner.get("meeting-occurrence", rec.occurrenceId));
    const motions: View<MotionBody>[] = [];
    const decisions: View<DecisionRecordBody>[] = [];
    const cites = new Map<string, boolean>();
    const check = async (list: readonly SourceCite[] | undefined): Promise<void> => { for (const c of list ?? []) { const k = `${c.kind}\0${c.id}`; if (!cites.has(k)) cites.set(k, await this.#shared(c)); } };
    for (const id of rec.motions) {
      const m = await this.#runner.get("meeting-motion", id);
      if (m === undefined) continue;
      motions.push(view<MotionBody>(m));
      const did = known<MotionBody>(m)!.decisionId;
      const d = did === undefined ? undefined : await this.#runner.get("meeting-decision", did);
      if (d !== undefined) { decisions.push(view<DecisionRecordBody>(d)); const db = known<DecisionRecordBody>(d)!; await check(db.sources); for (const t of db.table) await check(t.sources); }
    }
    for (const t of rec.tagged) await check(t.sources);
    const ballotVoters = new Set<string>();
    for (const m of motions) if (m.decisionId !== undefined) for (const v of rec.roster) if ((await this.#runner.get("meeting-ballot", derivedId("mbl", `${m.id}:${v}`))) !== undefined) ballotVoters.add(v);
    const merged: RecordBody = { ...rec, attended: [...new Set([...rec.attended, ...ballotVoters])] };
    const procedure: ProcedureNote[] = [];
    for (const m of motions) { const p = known<ProcedureBody>(await this.#runner.get(PROCEDURE_KIND, derivedId("mpr", m.id))); if (p !== undefined) procedure.push(noteOf(m.number, m.id, p, FINAL_MOTION_STATES.includes(m.state))); }
    return buildSummary({ recordId, record: merged, participants: occ?.participants ?? [], motions, decisions, procedure, shared: (c) => cites.get(`${c.kind}\0${c.id}`) === true });
  }

  async #privateSources(rec: RecordBody, recordId: string): Promise<{ ref: string; cites: readonly SourceCite[] }[]> {
    void recordId;
    const out: { ref: string; cites: readonly SourceCite[] }[] = [];
    for (const t of rec.tagged) if (t.sources !== undefined) out.push({ ref: t.entryId, cites: t.sources });
    for (const id of rec.motions) {
      const m = known<MotionBody>(await this.#runner.get("meeting-motion", id));
      if (m?.sources !== undefined) out.push({ ref: id, cites: m.sources });
      const d = m?.decisionId === undefined ? undefined : known<DecisionRecordBody>(await this.#runner.get("meeting-decision", m.decisionId));
      for (const t of d?.table ?? []) if (t.sources !== undefined) out.push({ ref: `${m!.decisionId}:${t.voter}`, cites: t.sources });
    }
    return out;
  }

  /** What has happened so far, in plain lines from the records: for the owner who arrives mid-meeting. */
  async #progress(rec: RecordBody): Promise<string> {
    const lines: string[] = [];
    let adopted = 0, applied = 0, waiting = 0, notApplied = 0, rejected = 0, open = 0;
    for (const id of rec.motions) {
      const m = known<MotionBody>(await this.#runner.get("meeting-motion", id));
      if (m === undefined) continue;
      if (m.state === "proposed" || m.state === "voting" || m.state === "tie-pending") open++;
      const d = m.decisionId === undefined ? undefined : known<DecisionRecordBody>(await this.#runner.get("meeting-decision", m.decisionId));
      if (d === undefined) continue;
      if (d.outcome === "rejected" || d.outcome === "failed" || d.outcome === "no-quorum") rejected++;
      if (d.outcome !== "adopted") continue;
      adopted++;
      for (const c of d.changes) { if (c.state === "applied") applied++; else if (c.state === "not-applied") notApplied++; else waiting++; }
    }
    lines.push(`${adopted} decision(s) adopted so far; ${applied} change(s) applied, ${notApplied} not applied, ${waiting} not yet applied; ${rejected} motion(s) did not pass; ${open} motion(s) still open.`);
    return lines.join(" ");
  }

  async #progressOf(recordId: string): Promise<string> {
    const rec = known<RecordBody>(await this.#runner.get("meeting-record", recordId));
    return rec === undefined ? "" : this.#progress(rec);
  }
}

export interface DiscussionEntry extends Omit<MeetingEntryBody, "sources"> {
  readonly sources?: readonly SourceCite[] | undefined;
  readonly id: string;
  readonly verifiable: boolean;
  readonly correctedBy?: readonly string[];
  /** The text now in force when the entry has been corrected; `text` is always the original. */
  readonly currentText?: string;
}

const jsonDraft = (v: Record<string, string | undefined>): Record<string, string> => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) as Record<string, string>;
