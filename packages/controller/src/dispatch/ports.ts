import type { WorkspacePort } from "../workspace-ops/workspace-ops.js";
import type { EffectBridge } from "../domain/effects.js";
import type { JsonObject } from "../storage/types.js";
import { DomainError } from "../domain/errors.js";

/**
 * The dispatch contract (card H12). The dispatcher hands a worker host one `WorkOrder` and gets back a `WorkerHandle`; every tool call the worker makes goes through the `ToolGateway` it is given.
 * A local worker (this machine's sandbox and Pi) and a remote worker (H02) implement the same two interfaces: the order, the call request and the call result are plain JSON, so they can cross a
 * wire, and the only thing that cannot cross it is the executor of a local call, which the remote worker keeps on its side and reports through `report`.
 */

/** What the sandbox recipe is, as the dispatcher states it. The worker host turns it into a real recipe (A03); the revision is what the audit names. */
export interface RecipeSummary {
  /** The digest of the recipe the host will launch (A03: the digest of its normalised form). */
  readonly revision: string;
  /** The tools and servers the sandbox lets the agent reach. Changing it is a change of recipe. */
  readonly reach: readonly string[];
  /** What the sandbox may use (cpus, memoryMb, diskMb, processes). Present: these replace the host's default limits for this launch, narrower or wider. Changing them is a change of recipe. */
  readonly limits?: { readonly cpus?: number; readonly memoryMb?: number; readonly diskMb?: number; readonly processes?: number };
}

/** The limits the owner set for an agent's worker (card H12k); each is a whole number inside the bounds of `LOCAL_WORKER_LIMIT_BOUNDS`. */
export interface ContractLimits { readonly cpus?: number; readonly memoryMb?: number; readonly diskMb?: number; readonly processes?: number; readonly wallTimeMs?: number }

/**
 * The dispatch contract of one attempt as it travels to a worker (card H12a): the task contract's ceiling and budget, the owner's limits and best-effort setting as they stood at the launch, and what the worker must itself
 * enforce. The digest binds it to the order (attempt, generation, route, recipe, expiry), so a worker confirms exactly what it was given and the controller can tell. Plain JSON.
 */
export interface DispatchContract {
  /** The wire format of this object; a worker that does not speak it refuses the order. */
  readonly format: number;
  /** The version of the task's contract this was read from. */
  readonly taskContractVersion: number;
  /** The task contract's permission ceiling (`tool.<name>`, `class.<class>`); the controller judges every call against it, the worker only shows it to the agent. */
  readonly permissions: readonly string[];
  readonly budget?: { readonly maxMinutes?: number; readonly maxAttempts?: number; readonly maxCost?: number; readonly held?: { readonly costMicros?: number; readonly computeMs?: number } };
  /** The owner's limits for this launch (absent: none were set). A worker that cannot hold them in full refuses, unless `bestEffort`. */
  readonly limits?: ContractLimits;
  readonly bestEffort: boolean;
  /**
   * Card W12: the digest of the goal anchor at the top of the order's `content` (absent: no anchor was put there). The worker that must re-insert the anchor after a cut finds the block in the content by this digest and no
   * other, so a task text that holds a block of its own is never taken for the controller's. It is covered by the contract's digest.
   */
  readonly anchorDigest?: string;
  /** What the worker must enforce itself (`limits`, `wall-time`); a worker that does not know a name in it refuses the order. */
  readonly requires: readonly string[];
  /** SHA-256 over the contract and the order's identity, recipe and expiry (`contractDigest`). */
  readonly digest: string;
}

export interface WorkOrder {
  readonly attemptId: string;
  readonly taskId: string;
  readonly projectId: string;
  readonly agentId: string;
  readonly generation: number;
  readonly harness?: string;
  /** The model route the harness must use (`provider/model`). */
  readonly route: string;
  /** The task credential: shown here once, kept by nobody else. The worker uses it for the controller's state API; the controller does not need it for calls through the gateway. */
  readonly credential: string;
  readonly recipe: RecipeSummary;
  /** The agent's environment revision this attempt is pinned to (card A09 sixth slice): a host that mounts the agent's environment mounts this revision, never whichever is active now. Absent: the agent has no environment. */
  readonly environmentRevision?: number;
  /** The text of the task and the request ID of the turn: the same attempt always names the same request, so a restart finds the original. */
  readonly content: string;
  readonly requestId: string;
  /** The attempt is over at this time whatever the worker does. Absent: no time limit was set. */
  readonly expiresAt?: string;
  /** The attempt's lease as a duration in ms (card H08b): how long the controller holds it without a heartbeat. A worker counts it on its own monotonic clock, never against the controller's `until`. */
  readonly leaseMs?: number;
  /** Set when the attempt resumes earlier work: the conversation checkpoint to continue from. */
  readonly resumeFrom?: JsonObject;
  /** Set when the attempt resumes after calls waited for an approval: what to tell the agent (which calls were approved, denied or ran out). */
  readonly resumeNote?: string;
  /**
   * Set when the attempt starts on a route other than the one its task last ran on (card C07g): `content` ends with the owner's context rebuilt for this route (`chars` characters, the separator included), its kept pieces and
   * the references of what was cut. `measured` is false when the route's fixed part was not measured yet: a host that can measure its own process rebuilds that part before the first call (`RuntimeGuards.context.rebuildView`).
   */
  readonly startupView?: { readonly route: string; readonly measured: boolean; readonly chars: number };
  /**
   * What `content` is made of, in characters (card C07i): the task's own text, the project's rules, the paragraph of what the task was handed with and the rebuilt route view, and the records that paragraph names (where the
   * originals are kept). Read by the controller's starting-size watch only; it is not sent to a remote host.
   */
  readonly startParts?: { readonly task: number; readonly rules: number; readonly handoff: number; readonly view: number; readonly refs?: readonly string[] };
  /** The dispatch contract (card H12a). A remote worker confirms it before its first tool call; a local host applies the same figures through its own builder. */
  readonly contract?: DispatchContract;
  /**
   * Updates a side line of work selected for this task and brought back when it returned (card G09: C05 `applyUpdates` then `resume`), oldest first. The host places each in the task's conversation before the turn, as
   * an update entry that keeps `origin`, under `requestId`, so a conversation that already holds one applies it once. A remote host is offered them too (checked at `place`, and by the worker before it starts the order).
   */
  readonly contextUpdates?: readonly ContextUpdate[];
}

/** One selected update as a work order carries it (card G09). */
export interface ContextUpdate { readonly requestId: string; readonly text: string; readonly origin: string }
/**
 * The bounds of a work order's selected updates: how many, the characters of each text and origin (longer text is cut), and the characters of all their texts together (past that the oldest whole updates are left out
 * and noted; `boundContextUpdates`).
 */
export const CONTEXT_UPDATE_LIMITS = { items: 20, text: 20_000, origin: 300, total: 64_000 } as const;

/**
 * How a turn ended (card W02), as the worker classified its last reply: the worker channel's kinds (`@nimblenewt/contracts` `TURN_END_KINDS`, restated: the controller does not depend on the contracts package) and `unknown` for a worker
 * that did not say. A result without one, or with one not listed here, is read as `unknown`, never as `normal`.
 */
export const TURN_END_KINDS = ["length", "empty-visible-text", "no-work-end", "announced-step-without-tool-call", "normal", "unknown"] as const;
export type TurnEndKind = (typeof TURN_END_KINDS)[number];
export const turnEndKindOf = (value: unknown): TurnEndKind => (typeof value === "string" && (TURN_END_KINDS as readonly string[]).includes(value) ? (value as TurnEndKind) : "unknown");

/** W09 fixes: how a worker's replies were cut (restated from `@nimblenewt/contracts` `ReplyCut`). */
export interface ReplyCut { readonly cuts: number; readonly limit: number; readonly ceiling: number }
/** A reply-cut record when `value` is one (exact keys, whole numbers, at most 1,000 cuts, a limit from 1 to the ceiling, a ceiling at most 1,000,000); otherwise undefined. */
export function replyCutOf(value: unknown): ReplyCut | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).sort().join(",") !== "ceiling,cuts,limit") return undefined;
  const ok = (n: unknown, max: number): n is number => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= max;
  if (!ok(v["cuts"], 1000) || !ok(v["ceiling"], 1_000_000) || !ok(v["limit"], v["ceiling"] as number) || (v["limit"] as number) < 1) return undefined;
  return { cuts: v["cuts"] as number, limit: v["limit"] as number, ceiling: v["ceiling"] as number };
}

export interface WorkerTurnResult {
  readonly status: "completed" | "failed" | "cancelled";
  /** How the turn ended (card W02). Absent (a worker from before W02, a remote worker that does not say): `unknown`. */
  readonly endKind?: TurnEndKind;
  /** The length of the last reply's visible text (trimmed), when the worker said. */
  readonly visibleChars?: number;
  /** Card W04: how many times the worker continued the turn after it yielded without a tool call or work.end (its own bound is 3), when it said. The model calls of those continuations are in `usage` like any other: nothing is charged twice. */
  readonly nudges?: number;
  /** W09 fixes: the worker's replies cut at the reply limit with no visible text (a reasoning model that spent the limit thinking), the reply limit it raised to and the ceiling, when any was. A malformed one is left out. */
  readonly replyCut?: ReplyCut;
  readonly text?: string;
  readonly error?: string;
  /** Card H07b: set only by the controller's own remote service when an offer was put back before the host read it (the policy refused it meanwhile). The turn never ran, so the dispatcher ends the attempt and admits the task again. A worker cannot send it (the wire result refuses unknown fields). */
  readonly withdrawn?: true;
  /** The conversation checkpoint at the end of the turn (opaque to the controller). */
  readonly checkpoint?: JsonObject;
  /** Model usage of the turn, for budget accounting. */
  readonly usage?: TurnUsage;
}

export interface TurnUsage {
  /** The worker's own sequence number of the turn this report is for. When present it is the idempotency key: a report sent again (a retry) is charged once. */
  readonly turnSeq?: number;
  readonly costMicros?: number; readonly computeMs?: number; readonly cache?: { readonly backend: string; readonly route: string; readonly cachedTokens: number; readonly computedTokens: number; readonly writtenTokens: number } }

export interface WorkerHandle {
  /** The version of the worker software that runs the attempt (recorded on the attempt). */
  readonly workerVersion: string;
  /**
   * A name for this turn's result that is the same in every controller process (a remote placement: `result:<attempt>:<placement>`), so figures the turn reports are charged once even when a new primary takes the attempt
   * over and takes the same stored result after the old one had charged it (card H09b). Absent: the turn's figures are keyed per process (a local worker's turn cannot be taken over).
   */
  readonly resultKey?: string;
  /** Runs the turn. Every tool call goes through `gateway`. Resolves with the turn's result; rejects only when the worker itself broke. */
  run(gateway: ToolGateway): Promise<WorkerTurnResult>;
  /** Takes a conversation checkpoint at a safe boundary (after the in-flight calls have settled). */
  checkpoint(): Promise<JsonObject>;
  /** Restarts the sandbox with another recipe, continuing the conversation from `from` (a checkpoint taken by `checkpoint`). The conversation context survives. */
  restart(recipe: RecipeSummary, from: JsonObject): Promise<void>;
  /** Tells the agent something (a recipe was widened, an approval arrived). Optional. */
  tell?(text: string): Promise<void>;
  /**
   * Card M04h: whether the conversation is idle right now: the turn is running but no model call and no tool call is in progress (the agent waits for something outside, such as a background job). Optional: a worker that cannot tell
   * (a remote one, an older one) leaves it out and its attempt is never taken to be idle. A failure reads as "not idle".
   */
  idle?(): Promise<boolean>;
  /** Ends the worker: kills the sandbox and everything in it. Safe to repeat. */
  stop(): Promise<void>;
}

/**
 * What a host can say about the work in an attempt's checkout (card W03), for the blocker of an agent that kept stopping early: the steps of its `PLAN.md` that are checked and those that are not (the agent's own words, shown
 * quoted), and the diff stat of the checkout against the task's base. Either part is absent when the host could not look.
 */
export interface WorkProgress {
  readonly plan?: { readonly done: readonly string[]; readonly open: readonly string[] };
  /** One line, e.g. `3 files changed, 10 insertions(+), 2 deletions(-); 1 commit ahead of the base`. */
  readonly diffStat?: string;
}

/**
 * What the controller asks a host to look at and run when an agent says its work is done (card W05). The host runs the checks itself, in the attempt's sandbox (the checkout as working directory, the attempt's limits), one
 * after another, each cut off at its time and output limit; the agent has no part in it.
 */
export interface DoneCheckRequest {
  /** `changedTests` (card W09 second slice): the host appends the test files the change adds or changes to `run` (see `ContractCheck.changedTests`) and reports them in `DoneCheckReport.changedTests`. */
  readonly checks: readonly { readonly name: string; readonly run: readonly string[]; readonly timeoutMs: number; readonly changedTests?: boolean }[];
  /** Paths (relative to the checkout, `/`-separated) that must be files in the checkout's last commit. */
  readonly evidence: readonly string[];
  /** Each check's standard output and error are cut at this many bytes. */
  readonly maxOutputBytes: number;
}

/**
 * One call of the agent's checkout tool (cards W09b, D04b), as the controller hands it to the host that holds the attempt: read, write or edit one file of the checkout (a path relative to it), run one bash command in it,
 * search the checkout with paged ripgrep (`search`), or list workspace callers of a changed file's exports (`callers`). File writes/edits/commands run in a sandbox of their own made from the attempt's (the checkout as /work,
 * no network, the attempt's and the owner's limits, an empty home and scratch), never in the worker process, and every action keeps paths strictly inside the checkout without following symlinks or reading `.git`.
 */
export interface CheckoutToolRequest {
  readonly action: "read" | "write" | "edit" | "run" | "search" | "callers";
  /** read/write/edit: relative file/dir path; search: optional subPath; callers: changed file path. */
  readonly path?: string;
  /** write: the whole new text; edit: the text that replaces `old`; search: literal query; callers: optional comma-separated export names. */
  readonly text?: string;
  /** edit: text that occurs exactly once in the file; search: optional continuation cursor (`nextCursor`). */
  readonly old?: string;
  readonly command?: string;
}
/** What the call came to: `body` is the file's text or the command's output (cut to the host's bound, the cut said in `truncated`), the rest plain facts (line count, exit code, time). A refusal (a path outside the checkout, no such file) is `ok: false`. */
export type CheckoutToolReport =
  | { readonly ok: true; readonly body: string; readonly facts: { readonly [key: string]: string | number | boolean | null } }
  | { readonly ok: false; readonly reason: string };

/** One check as the host ran it. `not-run`: the host could not run it (no sandbox, a launch refused); `reason` says why. `output` is the tail of what it wrote (both streams), as the host cut it. */
export interface DoneCheckRun {
  readonly name: string;
  readonly state: "passed" | "failed" | "not-run";
  readonly exitCode?: number | null;
  readonly signal?: string | null;
  readonly timedOut?: boolean;
  readonly output?: string;
  readonly reason?: string;
  readonly ms?: number;
}

/**
 * What the host found (card W05). `checkout: false`: the host holds no checkout for the task (nothing is said about the tree or the evidence). `uncommitted` lists files that differ from the last commit or are new and not ignored
 * (at most 20 are named, `uncommittedCount` is all of them); `ahead` is the number of commits the checkout's head is ahead of the task's base; `changed` the files that differ from the base, committed or not.
 */
export interface DoneCheckReport {
  readonly checkout: boolean;
  readonly tree?: {
    readonly uncommitted: readonly string[]; readonly uncommittedCount: number; readonly ahead: number; /** Files that differ from the task's base, counting what is not committed (what a submit carries). */ readonly changed?: number;
    /**
     * False when the agent cannot commit in this checkout (the worker package's layout keeps the git directory outside the sandbox; the change is committed after review, H12o): its work is then what the checkout holds against the
     * base, and the rules "committed and clean" and "a commit ahead" do not apply. Absent: the agent commits its own work.
     */
    readonly agentCommits?: boolean;
  };
  /** Whether each evidence path is a plain, non-empty file of the checkout as it stands (not ignored; what a submission would carry). */
  readonly evidence?: readonly { readonly path: string; readonly present: boolean; readonly why?: string }[];
  readonly checks: readonly DoneCheckRun[];
  /** Card W09 second slice: what the host found for the check with `changedTests` (absent when the request has none, or the host does not look: the controller then cannot judge that check). */
  readonly changedTests?: ChangedTestsReport;
}

/**
 * The test files an agent's change adds or changes against the task's base, as the host saw them after the check ran (card W09 second slice). `count` is all of them; at most `files` are listed (bounded by the host). `built` is the file the
 * check ran (the path itself for a JavaScript test, the built file for a TypeScript one), null when none was found. `titles` are the test names the file declares (`test(...)`, `it(...)`, `describe(...)`, `suite(...)`), as written,
 * bounded. `plan` is the text of PLAN.md at the top of the checkout (bounded), or why it could not be read.
 */
export interface ChangedTestsReport {
  readonly count: number;
  readonly files: readonly { readonly path: string; readonly built: string | null; readonly titles: readonly string[]; readonly subtestTitles?: readonly string[] }[];
  readonly plan: { readonly text: string } | { readonly why: string };
}

/** What a submit is checked against (card H12n): the checkout's base, the landing branch's head, the files the agent changed against the base and the files the landing branch changed since. */
export interface HostSubmitView { readonly base: string; readonly head: string; readonly mine: readonly string[]; readonly landed: readonly string[] }
/** The agent's work as the host staged it for a submission (card H12n). */
export interface HostStagedWork {
  readonly base: string; readonly tree: string; readonly patchId: string; readonly files: readonly string[];
  /**
   * Card Q04: the earlier attempts of the task that left the checkout different from what they were handed (the worker package's `LocalWorkspaces.stageWork`), and whether that list is whole. A host that does not say
   * leaves it out; the submission then fails closed (see `leftChangesBy` in `submissions/contributors.ts`).
   */
  readonly leftBy?: { readonly attempts: readonly string[]; readonly complete: boolean };
}

/** What the dispatcher knows of an attempt before its order exists: enough for a host to say whether it would take it (card H07e). */
export interface HostProbe { readonly attemptId: string; readonly taskId: string; readonly projectId: string; readonly agentId: string; readonly generation: number; readonly harness?: string; readonly route: string; readonly expiresAt?: string }

/**
 * A host refused the attempt at its start before anything was given to it (card H07b): no offer was made, so neither the order nor the task credential in it left the controller, and the attempt can be tried on
 * another host. `lasting` says whether the reasons stay until something is changed (policy, what the host can do) or pass by themselves (not connected, too many offers waiting). Any other start failure is not this.
 */
export class StartRefused extends DomainError {
  constructor(readonly hostId: string, attemptId: string, readonly reasons: readonly string[], readonly lasting: boolean, code: "invalid_command" | "unavailable" = "invalid_command") {
    super(code, `${hostId} cannot take attempt ${attemptId}: ${reasons.join("; ")}`, { field: "hostId" });
  }
}

export interface HostLocalWork {
  readonly processes: readonly { readonly attemptId?: string; readonly ref: string; readonly kind: "process" | "child"; readonly state: "running" | "uncooperative" | "unknown" }[];
  readonly costs?: readonly { readonly attemptId: string; readonly costMicros?: number; readonly computeMs?: number }[];
  /** The attempts this host has a record of. An asked attempt that is live in the dispatcher's records but not named here is one the host has forgotten (a restart): the stop reads that as unknown, not as nothing running. Absent: the host answers for every attempt asked. */
  readonly known?: readonly string[];
}

export interface WorkerHost {
  /** The host principal (`host:<name>`) this worker runs on: its place is asked of admission under this name. */
  readonly hostId: string;
  /** What one attempt asks of the host, for admission (H03). */
  readonly resources: { readonly cpus: number; readonly memoryMb: number };
  /** True when this host applies the owner's limits, best-effort setting and launch record (the host builder connected `currentLimits`, `bestEffortAllowed` and `recordLaunch`). A local host that does not say so is refused at start (card H12k). */
  readonly ownerPolicy?: boolean;
  start(order: WorkOrder): Promise<WorkerHandle>;
  /** Ends whatever this host still holds for an attempt that ended while this process had no handle for it (the controller restarted since the worker was placed). Without it a placement that outlived its controller would hold the agent's store for ever. Nothing held: nothing happens. */
  release?(attemptId: string, reason: string, signal?: AbortSignal): Promise<void>;
  /**
   * A new primary takes over an attempt another controller started on this host (card H09b): a handle on the run the host still holds (one that has already sent its result answers with it at once), or `undefined` when
   * the host holds no live run of it any more (ended, moved, or only offered: an offer dies with the controller that made it). A host that does not have it (a local host: its runs die with their controller) is never asked.
   */
  adopt?(attemptId: string): Promise<WorkerHandle | undefined>;
  /**
   * Why this host would refuse the attempt (policy, capabilities, connection), asked before a place is requested so that the dispatcher can pass over a host that would refuse and pick the next one. Empty: it would take it. A host
   * that does not say leaves it out and is judged only when the worker starts (card H07e).
   */
  refuses?(probe: HostProbe): Promise<{ readonly reasons: readonly string[]; /** False when every reason is a passing condition (not connected, not heard from lately): the attempt just waits and the owner is not told. */ readonly lasting: boolean }>;
  /**
   * How many attempts are waiting on this host that it has not taken up yet (card H07b): the dispatcher tries the less loaded of several hosts first, then keeps the configuration order. A host that does not say counts as
   * zero, and one that throws is read as zero too (the fault goes to `onError`).
   */
  load?(): Promise<number>;
  /**
   * What this host still holds for these attempts, for Stop (card L02d): the local processes and child work they started (running, asked to stop and not stopped, or of unknown state), and what the cleanup after the stop has
   * cost so far, as a running total per attempt (the controller charges only what it has not charged yet). A host that cannot say leaves it out, and nothing is claimed about what is not known. It answers only for attempts it knows and
   * throws when it cannot look (the stop then shows one unknown item instead of a clean stop).
   */
  localWork?(attemptIds: readonly string[]): Promise<HostLocalWork>;
  /** Force Stop (card L02d): kill whatever this host still holds for these attempts, without asking first. A host that cannot leaves it out; one that fails throws (the stop looks again afterwards and names what is left). */
  endLocalWork?(attemptIds: readonly string[]): Promise<void>;
  /** What the attempt's checkout holds (card W03): its plan progress and diff stat. A host that cannot look leaves it out; one that fails throws (the blocker then says the host could not tell). */
  progress?(attemptId: string, scope: { readonly taskId: string; readonly projectId: string; /** Card W08: only the plan is wanted (asked at every completed turn, where a diff stat would hash the whole checkout each time); a host may leave the diff stat out. */ readonly planOnly?: boolean }): Promise<WorkProgress | undefined>;
  /**
   * Checks the attempt's work when its agent says it is done (card W05): the checkout's state against its last commit and the task's base, the evidence files, and the contract's check commands run in the attempt's sandbox. A host
   * that cannot leaves it out, and a done of a task with a contract is then not taken as verified. One that fails throws.
   */
  verify?(attemptId: string, scope: { readonly taskId: string; readonly projectId: string }, request: DoneCheckRequest): Promise<DoneCheckReport>;
  /** Runs one call of the agent's checkout tool (card W09b) in a sandbox of its own over the attempt's checkout; `signal` stops it. A host that cannot leaves it out, and the tool is refused for its attempts. One that fails throws. */
  checkout?(attemptId: string, request: CheckoutToolRequest, signal: AbortSignal): Promise<CheckoutToolReport>;
  /**
   * What an agent's `work.end { submit: true }` is checked against (card H12n): the commit the task's checkout is based on, the landing branch's head now, the files the agent changed against the base and the files the landing
   * branch changed since. `undefined`: this host holds no checkout for the task. A host that cannot say leaves it out, and a submit from it is refused as unavailable.
   */
  submitView?(attemptId: string, scope: { readonly taskId: string; readonly projectId: string }): Promise<HostSubmitView | undefined>;
  /** Stages the task's checkout for a submission (card H12n): the base it is on, the tree and patch ID of the staged change and its files. Throws when nothing can be staged. A host that cannot leaves it out. */
  stage?(attemptId: string, scope: { readonly taskId: string; readonly projectId: string }): Promise<HostStagedWork>;
  /** The host's side of integration, landing, checkout refresh and quarantine for the checkouts it holds (cards H12l, H12m). A host with none leaves it out and those requests are refused for it. */
  readonly workspace?: WorkspacePort;
}

// ---- tool calls -----------------------------------------------------------------------------------------------------------

export interface ToolCallRequest {
  /** The worker's own ID for the call, unique within the attempt: asking again with it is the same call. */
  readonly callId: string;
  readonly tool: { readonly name: string; readonly version: string; readonly kind?: "builtin" | "mcp" | "catalog"; readonly server?: string };
  readonly args: JsonObject;
  /** The payload must not appear in any summary (a secret-bearing tool). */
  readonly restricted?: boolean;
  /** For a review: the script the call runs, and the target it acts on. */
  readonly script?: string;
  readonly target?: { readonly kind: string; readonly id: string };
  /** What the call would spend, and whether it cannot be undone and which audience it reaches: the policy decides on these (the controller never takes the agent's word for the spend already made). */
  readonly estimatedSpend?: number;
  readonly irreversible?: boolean;
  readonly branchProtected?: boolean;
  readonly audience?: string;
  readonly environment?: "development" | "testing" | "staging" | "customer-live";
}

/** How a call is carried out. A local executor runs inside the worker's sandbox; an effect goes out through the S05 ledger and its bridge, which the controller runs. */
export type ToolExecutor =
  | { readonly kind: "local"; run(signal: AbortSignal): Promise<{ readonly text: string; readonly cpuMs?: number; readonly memoryMb?: number }> }
  | {
    readonly kind: "effect"; readonly effectKind: string; readonly target: string; readonly input: JsonObject; readonly bridge: EffectBridge;
    /** Set when the confirmed effect's evidence is meant for the agent (card P04j: a built-in effect tool's own result): it becomes the call's text, kept on the operation, so a repeat of the call ID answers with it too. */
    readonly evidenceIsResult?: true;
  };

export type ToolResult =
  | { readonly state: "confirmed"; readonly operationId: string; readonly text: string }
  | { readonly state: "failed" | "cancelled" | "uncertain" | "refused"; readonly operationId: string; readonly reason: string }
  | { readonly state: "awaiting-approval"; readonly operationId: string; readonly reviewId: string; readonly reason: string }
  /** The call's outcome is not known yet (its target could not be reached); asking again with the same call ID tries again safely. */
  | { readonly state: "in-progress"; readonly operationId: string; readonly reason: string };

/** The gateway one attempt's worker calls. Bound to the attempt: it cannot be used for another. */
export interface ToolGateway {
  readonly attemptId: string;
  call(request: ToolCallRequest, executor: ToolExecutor): Promise<ToolResult>;
  /** The split form for a worker that cannot hand its executor over (a remote one): `begin` decides and records, the worker runs the call, `report` records how it ended. A call that needs the ledger cannot be split: use `call`. */
  begin(request: ToolCallRequest): Promise<{ readonly operationId: string; readonly run: true } | { readonly operationId: string; readonly run: false; readonly result: ToolResult }>;
  report(operationId: string, outcome: { readonly state: "confirmed" | "failed" | "cancelled" | "uncertain"; readonly text?: string; readonly error?: string; readonly cpuMs?: number; readonly memoryMb?: number }): Promise<ToolResult>;
  /** The model usage of a turn, so spending is recorded by the controller's accounting and not reported by the agent. */
  usage(usage: TurnUsage, requestKey?: string): Promise<void>;
  /** The worker is alive: extends the attempt's lease. Refused (`fenced`) once the attempt is no longer the task's current one. */
  heartbeat(): Promise<{ readonly until: string; readonly leaseMs?: number }>;
  /** The worker has put the owner's current decisions in front of the agent: calls refused for a changed decision revision are allowed again. */
  acknowledgeDecisions(): Promise<void>;
}
