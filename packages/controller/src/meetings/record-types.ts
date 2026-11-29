import type { JsonObject } from "../storage/types.js";
import type { BallotValue, QuorumRule, ThresholdRule, VoteOutcome, Tally, TieBreak } from "./votes.js";

/** What kind of entry the meeting record holds. Motions, amendments, votes are made only by their own commands (they carry structure); the others are appended with `append`. */
export type EntryKind = "statement" | "owner-message" | "motion" | "amendment" | "ruling" | "vote" | "correction" | "presence";
export const ENTRY_KINDS: readonly EntryKind[] = ["statement", "owner-message", "motion", "amendment", "ruling", "vote", "correction", "presence"];
/** Marks a statement for the summary: a key update, an unresolved question, an action, or a stand-up plan item. */
export type EntryTag = "update" | "question" | "action" | "plan";
export const ENTRY_TAGS: readonly EntryTag[] = ["update", "question", "action", "plan"];

/** A record a statement rests on. Private records (an agent's desk, scratch) cannot be shared with the meeting's readers: a conclusion that rests on one is published marked unverifiable. */
export interface SourceCite { readonly kind: string; readonly id: string; readonly revision?: number }

export interface MeetingEntryBody {
  readonly recordId: string;
  readonly occurrenceId: string;
  readonly projectId: string;
  readonly seq: number;
  readonly kind: EntryKind;
  /** The authenticated principal that wrote the entry down. */
  readonly by: string;
  /** Who spoke: the same principal, or (when the controller wrote down a turn) the roster agent whose turn it was. */
  readonly speaker: string;
  readonly at: string;
  readonly text: string;
  readonly tag?: EntryTag;
  readonly assignee?: string;
  readonly taskId?: string;
  readonly motionId?: string;
  readonly motionVersion?: number;
  /** A correction points at the entry it corrects (the original is never changed). */
  readonly corrects?: string;
  /** A ruling by the owner that overrules an earlier ruling. */
  readonly overrules?: string;
  /** A statement that answers an earlier question entry. */
  readonly answers?: string;
  readonly sources?: readonly SourceCite[];
  /** Structured content of motion, amendment and vote entries (the ballot table, the changes proposed). */
  readonly data?: JsonObject;
}

export interface Tagged { readonly entryId: string; readonly seq: number; readonly tag: EntryTag; readonly speaker: string; readonly text: string; readonly assignee?: string; readonly taskId?: string; readonly sources?: readonly SourceCite[]; readonly answeredBy?: string; readonly correctedBy?: string }

export type RecordState = "open" | "ended" | "interrupted";

export interface RecordBody {
  readonly occurrenceId: string;
  readonly projectId: string;
  readonly title: string;
  readonly state: RecordState;
  /** The agent chairing (it may or may not be on the roster). Absent: no chair, so a tie fails. */
  readonly chair?: string;
  readonly chairChanges: number;
  /** Fixed when the record was opened (the occurrence's roster). A later schedule edit, a new agent or a second session adds no voice. */
  readonly roster: readonly string[];
  /** Roster members who could not be asked when the occurrence was made (paused, suspended, stopped): absent, not abstaining. */
  readonly withheld: readonly string[];
  /** Roster members who took part (joined, spoke or voted). */
  readonly attended: readonly string[];
  readonly ownerPresent: boolean;
  readonly ownerJoins: number;
  readonly endsAt: string;
  readonly nextSeq: number;
  readonly tagged: readonly Tagged[];
  /** Entries that have been corrected: the target, the correction entries in order, and the text now in force (the original entry is never changed). */
  readonly corrections: readonly { readonly target: string; readonly entries: readonly string[]; readonly text: string }[];
  readonly motions: readonly string[];
  readonly openedAt: string;
  readonly openedBy: string;
  readonly endedAt?: string;
  readonly endedBy?: string;
  readonly endReason?: string;
  /** The owner's answers to questions this meeting put to them when a decision was deferred (card M05), oldest first, the newest 10 kept. Written when the owner answers; the question's own record stays the source. */
  readonly ownerAnswers?: readonly OwnerAnswerNote[];
}

/** One owner answer as the meeting record carries it: the question's ID (its record), the topic and the words asked and answered, cut for the record. */
export interface OwnerAnswerNote { readonly questionId: string; readonly topic: string; readonly question: string; readonly answer: string; readonly answeredAt: string }

export type MotionState = "proposed" | "voting" | "tie-pending" | "adopted" | "rejected" | "failed" | "no-quorum" | "tabled" | "void";
export const FINAL_MOTION_STATES: readonly MotionState[] = ["adopted", "rejected", "failed", "no-quorum", "tabled", "void"];

/** What a motion would change if adopted. The carrier is the roster agent whose authority the change relies on: it must hold the action at the moment the change is applied. */
export interface ProposedChange {
  readonly id: string;
  /** A kind the controller knows how to apply (a registered applier), for example `task.update`. */
  readonly kind: string;
  readonly agent: string;
  readonly target: { readonly kind: string; readonly id: string };
  /** The revision of the target the proposal was made against. If the target moved, the change is not applied. */
  readonly expectedRevision: number;
  readonly patch: JsonObject;
  readonly summary: string;
}

export interface MotionBody {
  readonly recordId: string;
  readonly occurrenceId: string;
  readonly projectId: string;
  readonly number: number;
  readonly proposer: string;
  readonly version: number;
  readonly text: string;
  readonly versions: readonly { readonly version: number; readonly text: string; readonly by: string; readonly at: string; readonly entryId: string }[];
  /** The entries about this motion, in order: the motion itself, amendments, rulings, the vote. */
  readonly trail: readonly { readonly entryId: string; readonly seq: number; readonly kind: EntryKind }[];
  /** The owner-decision topic the motion touches, if any: a recorded owner decision on it is not overridden. */
  readonly topic?: string;
  /** Optional plain-English scope of the motion (card M06). */
  readonly scope?: string;
  /** Optional plain-English rationale for the motion (card M06). */
  readonly rationale?: string;
  readonly agendaItemId?: string;
  readonly changes: readonly ProposedChange[];
  readonly sources?: readonly SourceCite[];
  readonly state: MotionState;
  readonly chairAtOpen?: string;
  /** Pinned when the vote opens so changing quorum/threshold settings mid-vote never affects an open vote (card M06). */
  readonly quorumAtOpen?: QuorumRule;
  readonly thresholdAtOpen?: ThresholdRule;
  readonly limitMinutes: number;
  readonly votingOpenedAt?: string;
  readonly closesAt?: string;
  readonly heldAt?: string;
  readonly castingDeadline?: string;
  readonly closedAt?: string;
  readonly decisionId?: string;
  readonly voidReason?: string;
  /** Why it ended without a decision (tabled, or void), and whether that was handed back to its agenda item. */
  readonly outcomeReturned?: boolean;
  /** How many ballots (and revisions) have been cast: every one moves the motion's revision, so closing and casting cannot miss each other. */
  readonly ballots?: number;
  readonly createdAt: string;
}

export interface BallotHistory { readonly version: number; readonly value: BallotValue; readonly reason: string; readonly at: string; readonly trigger: string }

export interface BallotBody {
  readonly motionId: string;
  readonly recordId: string;
  readonly projectId: string;
  readonly voter: string;
  /** The motion version the current ballot is bound to. A ballot for another version does not count. */
  readonly version: number;
  readonly value: BallotValue;
  readonly reason: string;
  readonly sources?: readonly SourceCite[];
  readonly at: string;
  /** Every ballot and revision, oldest first, with what triggered it. */
  readonly history: readonly BallotHistory[];
  /** The owner messages this voter has already revised for (at most one revision per message). */
  readonly revisedFor: readonly string[];
  /** The record's sequence counter when the ballot was cast: an owner message numbered after it is a reason to revise. */
  readonly castAtSeq?: number;
}

export type ChangeState = "adopted" | "applying" | "applied" | "not-applied";
export type NotAppliedCode = "recommendation" | "conflict" | "unauthorized" | "owner" | "gate" | "missing" | "failed" | "expired";

export interface ChangeRecord extends ProposedChange {
  readonly state: ChangeState;
  readonly code?: NotAppliedCode;
  readonly reason?: string;
  readonly appliedRevision?: number;
  /** Who allowed the change, recorded when it enters `applying` so a replay uses the same basis. */
  readonly agreedBy?: string;
  /** The principal id the effect is carried out as, recorded when the change enters `applying`: the command digest includes the actor, so a replay by someone else (the service after the owner's agreement) must reuse it. */
  readonly actedAs?: string;
  /** The approval policy's cell for this change's widening class as it was when the change was started or refused (the decision log keeps it; absent for a kind that widens nothing and for an owner's decline). */
  readonly setting?: "allow" | "ask";
  /** Set while the decision waits for the owner: this widening change was put aside for the owner's answer (the policy asks, or a limit was reached). The other changes of a held decision still go ahead; the owner's answer makes the flag meaningless. */
  readonly waiting?: true;
  /** The steward agent's reason, when it allowed this change (agreedBy is then `steward:<class>`); redacted and cut. */
  readonly stewardReason?: string;
  readonly at?: string;
}

/**
 * The project's widening changes started on a delegate's leave (the approval policy or the steward): the cap across decisions (card M02h). A rolling window: `starts` holds the start time of each such change still inside the window
 * (at most the cap, 500), so "N in any 24 hours" holds at every moment and there is no burst of twice the cap around a reset.
 */
export interface WideningWindowBody { readonly projectId: string; readonly starts: readonly string[] }

export type OwnerResponse = "not-asked" | "pending" | "agreed" | "declined" | "alternative";

export interface DecisionRecordBody {
  readonly motionId: string;
  readonly recordId: string;
  readonly occurrenceId: string;
  readonly projectId: string;
  readonly number: number;
  readonly version: number;
  readonly text: string;
  readonly outcome: VoteOutcome;
  readonly tally?: Tally;
  readonly tie?: TieBreak;
  /** Every voter's last ballot with its reason (the original ballots and revisions are in the ballot records). */
  readonly table: readonly { readonly voter: string; readonly value: BallotValue; readonly reason: string; readonly revisions: number; readonly sources?: readonly SourceCite[] }[];
  /** Those who voted against the outcome, and those who abstained. */
  readonly dissent: readonly { readonly voter: string; readonly value: BallotValue; readonly reason: string }[];
  readonly abstained: readonly string[];
  /** The discussion this decision came from: the sequence numbers to read in the full-discussion view, and the entries that bear on it. */
  readonly discussion: { readonly fromSeq: number; readonly toSeq: number; readonly entryIds: readonly string[] };
  /** `in-scope`: the team may carry it out within authority it already has. `recommendation`: it advises, and nothing is applied. */
  readonly scope: "in-scope" | "recommendation";
  readonly scopeReason?: string;
  readonly changes: readonly ChangeRecord[];
  readonly ownerResponse: OwnerResponse;
  /** Set when the decision was put back to waiting for the owner part way through (the widening limit, or the policy asking at apply time): changes that widen nothing still go ahead, only widening ones wait. Absent: a pending decision holds all its changes. */
  readonly held?: true;
  /** When the decision was first put back to waiting for the owner; a hold that stays unanswered for the owner's chosen number of days ends as a decline (card M02h). */
  readonly heldAt?: string;
  /** Set when the hold ran out unanswered: the decision ended as a decline made by time, not by the owner (its changes carry the code `expired`). */
  readonly holdExpiredAt?: string;
  readonly ownerDecisionId?: string;
  /** The owner decisions alternative answers to this decision were about to record (card M02h), oldest first, without repeats, at most `RECORD_LIMITS.pendingAlternatives`: each is written before its decision is recorded, so a crash between the record and the answer is found again. The list stays after the answer; a decision in it is the owner's answer's own only if it is `ownerDecisionId`. Whether one was recorded for this decision is read from the owner decision's `origin.meetingDecisionId`. */
  readonly pendingAlternatives?: readonly string[];
  /** Written by the first version of the marker (one value); read as a list of one. */
  readonly pendingAlternative?: string;
  readonly ownerRespondedAt?: string;
  readonly agendaItemId?: string;
  readonly topic?: string;
  readonly sources?: readonly SourceCite[];
  readonly concludedAt: string;
}

export interface SummaryDecision {
  readonly id: string;
  readonly number: number;
  readonly text: string;
  readonly outcome: DecisionRecordBody["outcome"];
  /** adopted: voted for and not yet applied; applied / part-applied / not-applied; waiting-for-owner; recommendation: adopted but advisory; and the unadopted outcomes. */
  readonly status: "applied" | "part-applied" | "adopted" | "not-applied" | "waiting-for-owner" | "recommendation" | "rejected" | "failed" | "no-quorum" | "tabled" | "void";
  readonly verifiable: boolean;
  readonly reasons: readonly { readonly voter: string; readonly value: BallotValue; readonly reason: string; readonly verifiable: boolean }[];
  readonly dissent: readonly { readonly voter: string; readonly value: BallotValue; readonly reason: string }[];
  readonly abstained: readonly string[];
  readonly tally?: Tally;
  readonly tie?: TieBreak;
  readonly discussion: { readonly recordId: string; readonly fromSeq: number; readonly toSeq: number };
  readonly changes: readonly { readonly id: string; readonly summary: string; readonly state: ChangeState; readonly reason?: string }[];
  readonly ownerResponse: OwnerResponse;
  readonly ownerDecisionId?: string;
  /** Set when a decision carried out only in part still waits for the owner's answer for the rest, so "part-applied" is not read as finished (card M02h). */
  readonly waitingForOwner?: true;
}

export interface SummaryItem { readonly entryId: string; readonly seq: number; readonly speaker: string; readonly text: string; readonly verifiable: boolean; readonly assignee?: string; readonly taskId?: string }

/** The meeting summary, built from the records alone. */
/** What the summary says about how one motion was run (card M06): rounds, absent members skipped, objection dissent, a tabling with its follow-up work, and whether the meeting looked like an echo. */
export interface ProcedureNote {
  readonly motionId: string;
  readonly number: number;
  readonly rounds: number;
  /** Fresh passes started by a material amendment after the comment rounds. */
  readonly fresh: number;
  readonly objectionRuns: number;
  readonly skipped: readonly string[];
  readonly noResponse: readonly string[];
  readonly dissent: readonly { readonly agent: string; readonly reason: string }[];
  readonly tabled?: { readonly reason: string; readonly followUps: readonly { readonly agent: string; readonly text: string; readonly taskId?: string }[] };
  /** Every first-round stance and every ballot was the same (at least three voters): the meeting added little beyond one view. */
  readonly echo: boolean;
}

export interface SummaryContent {
  readonly occurrenceId: string;
  readonly recordId: string;
  readonly title: string;
  readonly meetingState: RecordState;
  /** The meeting was interrupted: this is what the records held when it stopped. */
  readonly partial: boolean;
  readonly attendance: {
    readonly present: readonly string[];
    readonly absent: readonly { readonly id: string; readonly why: string }[];
    readonly didNotTakePart: readonly string[];
    readonly chair?: string;
    readonly owner: { readonly present: boolean; readonly joins: number };
  };
  readonly keyUpdates: readonly SummaryItem[];
  readonly decisions: readonly SummaryDecision[];
  /** Adopted is not applied: what the meeting voted for, and separately what was carried out. */
  readonly adopted: readonly string[];
  readonly applied: readonly { readonly decisionId: string; readonly changeId: string; readonly summary: string }[];
  readonly notApplied: readonly { readonly decisionId: string; readonly changeId: string; readonly summary: string; readonly reason: string }[];
  readonly dissent: readonly { readonly decisionId: string; readonly voter: string; readonly value: BallotValue; readonly reason: string }[];
  readonly unresolved: readonly { readonly kind: "question" | "motion" | "owner"; readonly text: string; readonly ref: string }[];
  readonly actions: readonly SummaryItem[];
  readonly plan: readonly SummaryItem[];
  /** The owner's answers to the questions this meeting put to them about deferred decisions (card M03i), as the record carries them; absent when there are none. */
  readonly ownerAnswers?: readonly OwnerAnswerNote[];
  /** How each motion was run (card M06); absent when no motion went through the procedure. */
  readonly procedure?: readonly ProcedureNote[];
  /** The summary agrees with the decision records it was built from (every counted change is in exactly one list). */
  readonly consistent: boolean;
  /** Some conclusions rest on private records the readers cannot see: they are shown as claims, marked unverifiable. */
  readonly unverifiableCount: number;
}

export interface MeetingSummaryBody {
  readonly occurrenceId: string;
  readonly recordId: string;
  readonly projectId: string;
  /** How many times the snapshot was written. */
  readonly builds: number;
  readonly builtAt: string;
  readonly content: SummaryContent;
  /** A narrative overview written by the summarizer, when one was configured and succeeded. */
  readonly overview?: string;
  /** The summarizer failed: the summary above is still complete (it never depends on it). */
  readonly overviewFailed?: string;
}

export interface PlanBody { readonly projectId: string; readonly occurrenceId: string; readonly recordId: string; readonly at: string; readonly items: readonly SummaryItem[] }

export interface OpenIndexBody { readonly projectId: string; readonly ids: readonly string[] }

/** The decisions of a project that may still lack a decision log line: added in the save that creates an in-scope adopted decision, removed once every change has reached a final state and its line exists. `from` is where the next sweep starts. */
export interface UnloggedIndexBody { readonly projectId: string; readonly ids: readonly string[]; readonly from?: number }

/** How a change of a meeting decision ended, as the decision log (card M02f) names it: carried out; not carried out (the target moved or vanished, no applier, a failure); refused by a rule (rights, a gate, the approval policy); declined or overridden by the owner. */
export type DecisionLogOutcome = "applied" | "not-applied" | "refused" | "declined" | "overridden";

/** One line of the meeting decision log: written once when a change reaches a final state, never changed. It holds no words of the change, only a digest of its patch and counters that are safe to keep (an amount, an action name). */
export interface DecisionLogBody {
  readonly decisionId: string;
  readonly changeId: string;
  readonly projectId: string;
  readonly kind: string;
  readonly targetKind: string;
  readonly outcome: DecisionLogOutcome;
  /** Why it was not carried out; `rights_withdrawn` is a refusal because the carrying agent no longer holds the right, after the owner had agreed. */
  readonly code?: NotAppliedCode | "rights_withdrawn";
  /** Who allowed it: the owner, the approval policy (a class of widening it let through), the team's vote alone (a change that widens nothing), a steward agent (reserved), or nobody (the change did not start). */
  readonly decidedBy: "owner" | "policy" | "vote" | "steward" | "none";
  readonly agreedBy?: string;
  readonly actedAs?: string;
  /** For a change that widens rights or spend: the class, and what the approval policy's cell said when the change was decided, not as it is now (`allow` lets it through without the owner, `ask` leaves it to the owner). */
  readonly widens?: "access-change" | "spend";
  readonly setting?: "allow" | "ask";
  readonly ownerResponse: OwnerResponse;
  /** SHA-256 of the canonical patch. */
  readonly patchHash: string;
  /** Kind-specific counters that carry no content: budget raise amounts, the action a grant names, how many fields any other patch has. */
  readonly counters: { readonly [key: string]: number | string };
  readonly changedAt: string;
  readonly loggedAt: string;
}

/**
 * What the decision log says about one kind of widening change in one project (card M02h): how it was decided over the entries read. `suggestion` is set only when the owner has agreed to this pattern often enough (at least `minAgreed`)
 * and never declined, overridden or seen it refused for want of rights; it names the policy cell the owner could set so they are no longer asked. Nothing here changes the policy: a learned rule is only ever offered.
 */
export interface DecisionPattern {
  readonly projectId: string;
  readonly kind: string;
  readonly widens: "access-change" | "spend";
  /** Carried out with the owner's agreement after the policy asked. */
  readonly ownerAgreed: number;
  /** Declined or overridden by the owner. */
  readonly ownerRefused: number;
  /** Carried out on the policy's or the steward's leave. */
  readonly delegatedApplied: number;
  /** Not carried out for another reason (moved on, failed, refused by a rule, rights withdrawn). */
  readonly notApplied: number;
  readonly suggestion?: { readonly set: "allow"; readonly cls: "access-change" | "spend"; readonly projectId: string; readonly text: string };
}
