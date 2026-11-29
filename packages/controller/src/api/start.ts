import { assignmentIdOf, type Owner } from "../domain/assignment-model.js";
import { createHash, randomUUID } from "node:crypto";
import { assignedTaskIn, projectIds, type RouteProbes } from "../dispatch/loops.js";
import { createTargetVersions, type TargetVersionOptions } from "../dispatch/target-versions.js";
import { allows } from "../security/access.js";
import { WORKER_PROTOCOL } from "../remote/protocol.js";
import { PiStateTransfers, RemotePiRestore, RemotePiState, RemoteThinkingStores, combinedPiState, localOnly } from "../remote/pi-state.js";
import { PlacementSettingsService } from "../remote/placement-settings.js";
import { QuietHostSettingsService } from "../remote/quiet-host-settings.js";
import { ReconnectSettingsService } from "../remote/reconnect-settings.js";
import { FLOOR_RETIRED_SETTINGS, FLOOR_SETTINGS, floorFollowUps, floorSourceRevision, MeetingFloorService, floorSettingsFrom, InvitationInbox, MeetingWakeHost, MEETING_LIMITS, MEETING_SETTINGS, MeetingService, meetingWakeSink, safeLongRunningOf, SAFE_LONG_RUNNING_SETTING, checkMeetingWakeTimeout, type HostWakeRequest } from "../meetings/index.js";
import { RetirementService } from "../retirement/index.js";
import { DeletionLedger, LEDGER_FILE, QuotaMeter, RETENTION_DEFAULTS, ReserveFile, RetentionService, RetentionSettingsService, combineThinkingStores, guardStorage, localThinkingStores, type RetentionValues } from "../retention/index.js";
import { JOURNAL_FILE, PENDING_FILE, keepDataLocks, type DataLockKeeper, type LockEnv } from "../backup/index.js";
import { checkpointOf, BackupConfigService, BackupEncryption, BackupEncryptionSettingService, BackupScopeSettingService, BackupSystem, BackupKeyPinService, BackupProofReminder, BackupProofStore, BackupService, BackupSigningService, SIGNING_SECRET_NAME, secretsSourceOf, sealsBackups, type SecretsSink, type SigningSecretStore, MaintenanceBarrier, NamedWork, stopAllWork, StagedRestore, applyPendingRestore, createBackup, readKeyringFile, type PendingRestore, type PiStateSource } from "../backup/index.js";
import { readFile, rm, statfs } from "node:fs/promises";
import { activeProjectIds, defaultEventSources } from "./default-sources.js";
import { ImprovementService } from "../standups/improvements.js";
import { ObservationService } from "../observations/observations.js";
import { LessonService } from "../lessons/lessons.js";
import { ExperimentService } from "../experiments/experiments.js";
import { AdoptionService } from "../adoptions/adoptions.js";
import { OwnCodeLaunchService, OwnCodeService, ownCodeStopNotice } from "../owncode/index.js";
import { installationGuards, programRoot } from "../owncode/separate.js";
import { shareableCite } from "../meetings/shareable.js";
import { reassignWarningSink } from "../meetings/reassign-warning.js";
import { MeetingDeskReadService } from "../meetings/desk-reads.js";
import { MeetingProcedureService, PROCEDURE_SETTING_KEYS, type ProcedureOptions } from "../meetings/procedure.js";
import { MeetingRecordService, type RecordOptions as MeetingRecordOptions, budgetRaiseApplier, grantApplier, taskReassignApplier, taskUpdateApplier } from "../meetings/record.js";
import { EventService, EventSourceSettingsService, type EventSource } from "../events/index.js";
import { BudgetService, holderNotice, type NotifyAggregate } from "../budgets/index.js";
import { CriticalPathService } from "../critical/index.js";
import { NOTIFICATION_LIMITS, NotificationService, UrgentWatch, workSource, type ChannelAdapter } from "../notifications/index.js";
import { EscalationLadderService, RecoveryLadderService, StallService, type ConcernEvent, type RecoveryEffects, type StallOptions } from "../health/index.js";
import { DomainError } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { ASSIGNMENT_EVENTS, AssignmentService } from "../domain/assignments.js";
import { WaitService } from "../domain/waits.js";
import { DeskService, HistoryService, RetrievalService, WorkingNoteService, ContextRouteSettingsService, StartSizeService, ThinkingStore, ThinkingService, InspectionService } from "../context/index.js";
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import {
  UnsupportedEnvironmentError, checkEnvironment, checkFilesystems, checkPrerequisites, decideStartup, detectDistribution, detectEnvironment, hostLine, overrideRequested, overriddenCheck, prerequisiteProblems, realProbes, recordHost, recordOverride,
  type EnvironmentFacts, type FilesystemDetector, type FilesystemReport, type PrerequisiteNeed, type PrerequisiteReport, type Probes, type StartupCheck,
} from "../environment/index.js";
import { AgentService } from "../agents/index.js";
import { HarnessCatalog, type HarnessDeclaration } from "../harness/index.js";
import { Reconciler } from "../domain/reconcile.js";
import { InboxService } from "../domain/inbox.js";
import { WatchService } from "../events/handling.js";
import { EffectService } from "../domain/effects.js";
import { DecisionService } from "../decisions/index.js";
import { BlockerService } from "../domain/blockers.js";
import { ContractService, WaitGraphService } from "../planning/index.js";
import { HEARTBEAT_ENV, HeartbeatWriter, ReleaseActivationService, ReleaseService, ReleaseWindowService, notificationSink, type ActivationOptions } from "../release/index.js";
import { SwarmLimitsService, SwarmService } from "../swarm/index.js";
import { remoteActionTool, ResponsibilityProbeService, httpCheckProbe, CheckRunService, noteSuspendedResponsibilities, routeUseOf, dispatchRoutesOf, CheckRunSettingsService, CoverageGapService, CoverageService, CoverageSettingsService, IncidentService, MaintenanceLeaseService, ResponsibilityEventChecks, ProjectPlanService, ProjectResourceService, ResponsibilityChecks, ResponsibilityService } from "../projects/index.js";
import { InquiryService } from "../inquiries/index.js";
import { DISPATCHER_PRINCIPAL, GrantService, PrincipalService, TaskCredentialService, type Principal } from "../security/index.js";
import { MigrationGuardService, GATE_FILE, openApprovedContract } from "../migration/index.js";
import { SqliteStorage, probeSqliteLibrary, MIGRATIONS as SQLITE_MIGRATIONS } from "../storage/sqlite/index.js";
import { PostgresStorage, probePostgresLibrary, MIGRATIONS as POSTGRES_MIGRATIONS } from "../storage/postgres/index.js";
import type { ControllerStorage } from "../storage/types.js";
import type { BeforeUpgrade } from "../storage/snapshot.js";
import { KeptSecretUseCheck, LocalHostSettingService, SetupProviderService, SetupReadinessService, keptSecretRefusal, reportKeptSecretUses } from "../setup/index.js";
import { providerKind } from "../setup/providers.js";
import type { CatalogRevocationPort, ContinuationOps, WebAccessPort } from "./operations.js";
import { StateApi } from "./state-api.js";
import { ConfigurationService } from "../configuration/index.js";
import { ConversationService, type Availability } from "../conversations/index.js";
import { AgentMessageService } from "../messaging/index.js";
import { PolicyEditService } from "../chat/index.js";
import { WebChatDoor, type WebChatOptions } from "../web/index.js";

import { CatalogPolicyService, CatalogService, ToolboxProposalService, toolboxMaintainers } from "../catalog/index.js";
import { AdmissionService, BALANCE_KEYS } from "../admission/index.js";
import { HostService } from "../hosts/index.js";
import { AdminViewService, secretWriter } from "../admin/index.js";
import { AgentSiteAllowances, NetworkGrantService } from "../network/index.js";
import { RunningCallStore, ToolExecutionService, type BoundGateway, type ScriptLaunch, type BridgeRequest, type BridgeResponse, type ToolExecutionDeps } from "../toolbridge/index.js";
import { CommandService, catalogSource } from "../commands/index.js";
import { BUILTIN_COMMANDS, backupItem } from "./operations.js";

import { wideningDecision } from "./widening.js";
import { WipBackupService, wipBackupRouter, wipTasksSource, type WipBackupPort, type WipSweepOptions } from "../wip-backup/index.js";
import { RecoveryWatermarkService, assertStartAllowed, beginWorkersHold, readControllerAuthority, readWorkersHold, workersHoldGate } from "../recovery/index.js";
import { ApprovalLoadService, IntegrationPolicyService, PolicyService, type Check as LandingCheck, ProfileSuggestionService, ProtectedBranchService, type ApprovalsFacade } from "../policy/index.js";
import { StatusService } from "../status/index.js";
import { ChatService, ChatSpendService, approvedCodeLookup, CoordinatorService, GuardedModelCall, agentLifecycle, chatRoutes, type ChatInterpreter, type CoordinatorModel, type ModelCall } from "../chat/index.js";
import { ContextBranchService } from "../branches/index.js";
import { createMeetingGate } from "../jobs/meeting-gate.js";
import { JobService, LocalJobRuns, decideAtStart, type JobLauncher, type LocalJobRunsDeps } from "../jobs/index.js";
import { McpService, RemoteMcpClient, callToolAsJob, type McpJobCall } from "../mcp/index.js";
import type { ResumePorts } from "../continuation/resume.js";
import { ContinuationService, ResumeCheckService, ResumeReviewer, ResumeSettingsService, ReviewNotRun, controllerResumePorts, type DeltaItem, type ResumeReviewModel, type ResumeReviewRoutes } from "../continuation/index.js";
import { DependencyNotes, DependencyService, RESOURCE_READ_LIMITS, RecentTexts, changeViews, keptText, resourceReader, resumeObservation, resumeProbeEnabled, type ExternalRead, type McpRead } from "../dependencies/index.js";
import { entriesLook, resumeObserver } from "../continuation/resume-observer.js";
import { ActivityService, ReplayLimitsService, ReplayService, ReplaySimulationService } from "../activity/index.js";
import { replayResolvers } from "../activity/replay-resolvers.js";
import { BoundedReviewerModel, RESUME_REVIEWER_ROUTE_SETTING, REVIEWER_CALL_LIMITS, REVIEWER_LIMITS, REVIEWER_ROUTE_SETTING, ReportInterrogator, WorkEndService, reviewerRoute, checkpointVerdict, dispatcherEndingPorts, dispatcherLanding, dispatcherStage, recordedSubmission, stagedSubmit, type EndingAttempt, type Landed, type StagedWork } from "../work-end/index.js";
import { HandoffService, PauseService, StopService, agentsUnder, controllerHandoffSources, holdLines, recipientSees, UNREADABLE, dispatchStopPorts, responsibilityHandover, describeReassigned, hostLocalWork, swarmDescendantsInfo, swarmDescendantsOf, type LocalWork } from "../lifecycle/index.js";
import { AcceptanceService, DEFECT_CYCLE_DEFAULT, DEFECT_CYCLE_SETTING, DefectService, DocObligationService, QaEvidenceService, QaReviewService, SubmissionService, decisionChangeHook, withPolicyChecks, attemptOfAgents, landingDefectsGate, landingDirectorGate, landingDocsGate, landingQaGate } from "../submissions/index.js";
import { artifactDocumentReader } from "../submissions/doc-claims.js";
import { ReviewService } from "../review/index.js";
import { CutoverService, DifficultyService, FallbackService, RoutingService, selectRoute, targetOf } from "../routing/index.js";
import { LANDING_SETTING_KEYS, landingPolicyFrom } from "./landing-policy.js";
import { SecurityDetectors, watchIntegrity } from "../notifications/security-detect.js";
import { watchdogSource } from "../notifications/watchdog.js";
import { checkLocalWorkerLimits } from "./worker-limits.js";
import { AgreedLimitsSettingsService } from "./agreed-limits-settings.js";
import { WorkerLimitsSettingsService } from "./worker-limits-settings.js";
import { CapacityLimitsService } from "../admission/caps.js";
import { StreamSettingsService } from "../generation/index.js";
import { DispatchLimitsSettingsService } from "./dispatch-limits-settings.js";
import { MaintenanceService, EnvironmentChangeApplier, type MaintenanceNotice, AccessChangeApplier, AgentMounts, MAINTENANCE_PRINCIPAL, StorageJournal, noApplier, type EnvironmentRuntime, type MaintenanceApplier, type MountResources } from "../maintenance/index.js";
import { EnvironmentService } from "../environments/index.js";
import { CleanupSettingsService, ScratchCleanupService, ownerNotices, supervisorNotice, scratchRecordId, type ScratchMode, type ScratchPorts } from "../work-end/index.js";
import { ExternalPrService, MultiRepoChangeSetService, WorkspaceOpService, type WorkspacePort } from "../workspace-ops/index.js";
import { IntegratorCapacity, IntegratorLeaseOps, IntegratorLeaseService, IntegratorPool, IntegratorWake, LandingGate, integratorCandidateIds, LandingQueueOps, LandingQueueService, MainPromotionService, describeLeases, integratorLeaseHandover } from "../landing/index.js";
import { ArtifactService, DeliverableService, FileBlobStore, TaskArtifactPublisher } from "../artifacts/index.js";
import { ServiceOperations, type ServiceTarget } from "../service-ops/index.js";
import { SimulationService } from "../simulation/index.js";
import { composeDispatch, type DispatchHandle, type DispatchStartOptions } from "./dispatch-compose.js";
import { canon } from "../backup/canon.js";
import { DatabaseTransferService, assertNotFenced, expectEpochOnFirstTake, type RestartEvent, acquireStateLock, guardStart, withStateLock, postgresFingerprint, recordFirstStart, sqliteFingerprint, postgresTargetDeps, transferTargetsFromConfig, type TransferPoint, type TransferReferences, type TransferSource, type TransferTarget } from "../transfer/index.js";
import { ConversationTransport, MCP_ENABLED_SETTING, type TransportOptions } from "../transport/index.js";
import { redactedSink, redactText } from "../security/redact.js";

export type StorageChoice =
  | { readonly kind: "sqlite"; readonly path: string }
  | { readonly kind: "postgres"; readonly url: string; readonly schema?: string; readonly maxConnections?: number; /** A stricter floor than the supported minimum (it can never be lower). Mostly for tests. */ readonly minimumServerVersionNum?: number };

export interface StartOptions {
  readonly storage: StorageChoice;
  /**
   * What the host can add to the checked resume (card L04c): `observe` (what a worker sees now for a task's recorded dependencies; without it every dependency that needs an observation reads unknown), `review` (an independent reviewer's verdict on each change;
   * without it every change is treated as relevant and the owner decides), and extra `missingContext` / `uncertainEffects` checks. Each must be repeatable.
   */
  readonly resume?: Partial<ResumePorts>;
  /**
   * The reviewer agent for a checked resume (card L04d): a model client and the routes it may use, tried in order. Without one the
   * controller treats every change as relevant, so every changed resume waits for the owner; with one, a change the reviewer judges
   * not to matter is committed without the owner. It is told the changes, the task's title and the next step its continuation
   * recorded, each quoted as data (`tellTask: false` leaves the last two out). An explicit `resume.review` wins over this.
   * The model is the host's raw client; the controller puts it behind its own routed client (card L04d, as for the chat, U03b): a credit or authentication failure blocks that provider's routes, a rate limit or an
   * outage cools the route down, and the tokens each call reports (`completeDetailed`) are counted against the daily cap on the controller's own model calls, at which no call is made and the check waits at the review.
   * `routes` absent: the routing table's eligible list for `role` (default `safety-supervisor`, which every routing table must give a fallback list), read again at every review.
   */
  readonly resumeReview?: { readonly model: ResumeReviewModel & Pick<ModelCall, "completeDetailed">; readonly routes?: ResumeReviewRoutes; readonly role?: string; readonly tellTask?: boolean };
  /**
   * The host's raw model client for the reviewer roles (card W10 wiring): the HTTP client over the owner's recorded provider addresses in the launcher. The controller bounds it (`BoundedReviewerModel`: redacted, cut, one reply
   * size), puts it behind its routed and metered client and uses it for the second agent that questions a done, on the route the owner set (`report.reviewerRoute`, a setting reachable in chat; unset: no report is questioned and each
   * done's report says so). Ignored when `reportInterrogation` is given (that explicit composition stays as it was).
   * The same bounded client is the resume reviewer (card L04d wiring) on its own owner setting (`resume.reviewerRoute`), unless `resumeReview` or `resume.review` is given: unset, unusable, at the daily cap or with a model
   * that gives no verdict, the resume check records the review as not run and every change waits for the owner (never a `review_failed` hold, never a pass).
   */
  readonly reviewerModel?: ResumeReviewModel & Pick<ModelCall, "completeDetailed">;
  /**
   * The second agent that questions an agent's done before it is recorded succeeded (card W10): a model client of its own, with no tools and no share in the agent's conversation, reached exactly as the resume reviewer is (card L04d):
   * the host's raw client behind the controller's routed client (`GuardedModelCall`: credit and authentication failures block the provider, a rate limit or an outage cools the route), its tokens counted against the daily cap on the
   * controller's own model calls (at the cap no call is made). `routes` absent: the routing table's eligible list for `role` (default `safety-supervisor`), read at every questioning. Absent: no done is questioned, and each done's
   * report records that no second agent questioned it (the done is taken on the controller's own checks, card W05).
   */
  readonly reportInterrogation?: { readonly model: ResumeReviewModel & Pick<ModelCall, "completeDetailed">; readonly routes?: ResumeReviewRoutes; readonly role?: string };
  /**
   * Where the worker of this machine keeps a task's checkout (card L04e): the folder an agent really worked in, so the resume check reads the files the task relied on there rather than in the repository's own folder (which a task's uncommitted
   * work never reaches). Asked for a task placed on this machine; `undefined` (no checkout made yet, or no worker here) falls back to the folder the task's repository is bound at. It is a folder, never read outside by the probe.
   */
  readonly resumeCheckout?: (task: { readonly taskId: string; readonly projectId: string }) => string | undefined | Promise<string | undefined>;
  /**
   * Whether a checked resume may look at the task's own checkout to see how its recorded files and directories are now (card L04d),
   * instead of leaving every one of them `unknown`. Default: yes. `false` turns the reading off, `{ maxEntries, maxBytes }` bounds it
   * tighter. A probe reads nothing outside the checkout the task's records name, and reports only what it really read. An explicit
   * `resume.observe` wins over this. With remote hosts (`dispatch.remote.hosts`), a task last placed on a remote host is looked at by
   * that host on its own disk (the `observe` workspace request, answered by a host that was started with an observer); one that does
   * not answer, and a task never placed there, leave the files `unknown`. A task placed on this machine is read here.
   */
  readonly resumeProbe?: boolean | { readonly maxEntries?: number; readonly maxBytes?: number; readonly maxTotalBytes?: number; readonly timeoutMs?: number; /** How long a remote host may take to answer a look at a task's files, in ms (default 8000); a host that does not answer leaves them unknown. */ readonly remoteWaitMs?: number };
  /**
   * Moving the controller database to another one from chat (card F04e). The databases a transfer may go to are named here by the host (a PostgreSQL address holds a password, so it is never typed in chat); with none given
   * the transfer commands answer "not configured". Needs a data directory (the transfer journal and the authority file live there). `inject` is a test hook.
   */
  readonly transfer?: { /** ONE fixed folder for the transfer journal and authority file, independent of every database path (mandatory when targets are given). */ readonly stateDirectory?: string; readonly targets: readonly TransferTarget[];
    /** Destinations as the configuration lists them, `{ name, kind: "sqlite", path }` or `{ name, kind: "postgres", url: { secret }, schema?, maxBytes? }` (card F04l): checked and built here, so a host passes the configuration's entries as they are. They are added to `targets`; a name or a place used twice is refused. */
    readonly targetEntries?: readonly unknown[];
    /** Turns a secret name into its value (the host's secret store). Needed for PostgreSQL entries: their address is only a reference in the configuration. The value is used to open, size and empty the destination and is hidden from every error, log and journal text. */
    readonly secrets?: (name: string) => Promise<string | undefined>;
    /** Checks outside the database, answered by the host (card F04l): `checkpoints` answers which recovery points' conversation checkpoints are MISSING from the agents' stores. The controller does not know the layout of Pi's stores, so it cannot check them itself. Each point's `checkpoint` is given as the JSON text the recovery-point record holds. */
    readonly references?: Pick<TransferReferences, "checkpoints">; readonly inject?: (point: TransferPoint) => void | Promise<void>; readonly onSwitched?: () => void;
    /**
     * The host's opt-in to restart the controller onto the new database by itself (card F04m): after a move (or a rollback) was answered, `run` is called once, `delayMs` later (default 1500), with what happened. The host stops this controller and starts it again
     * from its configuration, which points at the new database. Without it the controller waits for the host to be restarted. The owner can turn the automatic restart off in chat (`database.transfer.restart`).
     */
    readonly restart?: { readonly run: (event: RestartEvent) => void | Promise<void>; readonly delayMs?: number } };
  /** Where releases are staged and activated (card K02): off unless given. The release root holds `incoming`, `releases` and the activation pointer; the launcher reads the pointer. */
  readonly releases?: Omit<ActivationOptions, "runner">;
  /**
   * Liveness heartbeat (card K02): when this controller runs under the launcher, a timer writes a counter to a launcher-owned file so the launcher can tell a hung controller from a working one. Default: on when `env.NIMBLENEWT_HEARTBEAT_FILE`
   * (with `NIMBLENEWT_HEARTBEAT_TOKEN` and optionally `NIMBLENEWT_HEARTBEAT_INTERVAL_MS`) is set by the supervisor, off otherwise; `false` turns it off. An unsafe path or token only turns it off (told once).
   */
  readonly heartbeat?: false | { readonly file: string; readonly token: string; readonly intervalMs?: number };
  /** The command line and environment of the process: the operator's override is read from them (`--allow-unsupported-environment`, `NIMBLENEWT_ALLOW_UNSUPPORTED_ENVIRONMENT=1`). */
  readonly argv: readonly string[];
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Where start-up notices go. Default: standard error. */
  readonly print?: (line: string) => void;
  /** What the data directory lock asks the system (tests inject a clock, a heartbeat period, ...). */
  readonly dataLockEnv?: LockEnv;
  /** Names this controller in the epoch record. */
  readonly holder?: string;
  /** For tests: what the process is running on, instead of detecting it. */
  readonly facts?: EnvironmentFacts;
  /**
   * The data directory (card F04i). Default: the directory of the SQLite file; PostgreSQL has none unless this is given. Its file system must be on the supported list and not a network
   * file system, or the controller refuses to start (the F04h switch overrides it).
   */
  readonly dataDirectory?: string;
  /** The roots under which workspaces (checkouts) live; each one's file system must be on the supported list too. */
  readonly workspaceRoots?: readonly string[];
  /** The parts this controller runs on this machine besides the controller itself (card F04j): their tools are required at start. Default: the sandbox and the limits when a local worker host is built (`dispatch.local`), otherwise none; the sandbox and the limits are then checked by the launcher, which refuses to advertise capacity without them. */
  readonly features?: readonly ("sandbox" | "limits")[];
  /** For tests: how the file system under a path is found, instead of asking this machine. */
  readonly filesystem?: FilesystemDetector;
  /** For tests: what is present on this machine, instead of probing it. Ids not given are probed for real. */
  readonly probes?: Probes;
  /** For tests: the Linux distribution's description, instead of reading it. */
  readonly distribution?: string | null;
  /** For tests: called with errors that are not part of the API contract. */
  readonly onInternalError?: (error: unknown) => void;
  /** The harnesses this installation ships (card F08). None by default: an attempt that names a harness is then refused. The first release ships Pi only. */
  readonly harnesses?: readonly HarnessDeclaration[];
  /**
   * Card U14e: a task given to an agent starts by itself. The assignment's event is delivered to the inbox by the reconciler's pass and the inbox admits the attempt (once, whatever the repeats), which the dispatcher then
   * places on a host. Off by default, so a controller that is driven by hand (tests, a service that admits attempts itself) is unchanged. It needs exactly one shipped harness, which every such admission names.
   */
  readonly admitAssigned?: boolean;
  /**
   * Opens the conversation listener (card U02b). Off unless given. Local only by default; a remote listener needs `allowRemote`, TLS and `publicHosts` (see `TransportOptions`).
   * The listener is closed with the controller.
   */
  readonly conversationTransport?: Omit<TransportOptions, "conversations" | "principals">;
  /**
   * Opens the web chat (card U07): the responsive browser page for the owner, over the owner chat (`chat` must be given). Off unless given. `host` and `network` are required and the address is never public
   * (see `checkBinding`); `assets` are the page files (`webChatAssets()` from `@nimblenewt/ui`). The listener is closed with the controller.
   */
  readonly webChat?: Omit<WebChatOptions, "backend">;
  /**
   * The secret store the owner writes to from the Secrets page of the web chat, and the names it may never overwrite (card U08): the installation's own credential. Only presence and writing are used: nothing here reads a
   * value out, and the page, the API and the chat never return one. Absent: the page says no store is connected and offers no form.
   */
  readonly adminSecrets?: { readonly store: { readonly kind?: string; resolve(name: string): Promise<string | undefined>; set(name: string, value: string): Promise<void> }; readonly reserved?: readonly string[] };
  /** What the lifecycle says about a principal (cards L01 and L02 supply it). Default: everyone is available. */
  readonly availability?: (principalId: string) => Promise<Availability>;
  /** How the host brings an agent its `availability` hook reports stopped or suspended up for one meeting (card M04f). Called only after the owner authorized that wake (`meeting.wake`), once per meeting and agent key, and must treat a repeated key as the same request. Absent: that authorization is refused. */
  readonly meetingWake?: { readonly recover: (request: HostWakeRequest) => Promise<void>; readonly timeoutMs?: number };
  /** Stall detection's thresholds, the margin and the speeds a route is read at before it has been measured (card V01b); the controller's own pause check is not replaceable. */
  /** `clock`: the time stall concerns, their climbs and their recovery steps (manual and automatic) are judged and recorded by; absent: the dispatcher's clock, else the system clock. */
  readonly stall?: Pick<StallOptions, "thresholds" | "declaredSpeed" | "defaultReadTokensPerSecond" | "readMarginPercent" | "escalateAfterMs" | "clock">;
  /**
   * Builds the attempt dispatcher and runs its loops (card H12c): the tick, the messages, attendance, stand-up, event and decision loops. Off unless given. The loops run only while this controller
   * holds the primary epoch; a newer controller instance stops them here. See `DispatchStartOptions`.
   */
  readonly dispatch?: DispatchStartOptions;
  /**
   * The controller's reading of each call's target version, so an exact-operation approval is bound to what the target was when it was reviewed (card A05b follow-up). On by default: a branch or ref head commit, a workspace
   * file's `sha256:` digest, a record's `rev:` revision (see `createTargetVersions`), nothing for any other kind. `false` leaves every call bound by name only; limits (file size cap, git and total time) can be set for a host.
   */
  readonly targetVersions?: false | TargetVersionOptions;
  /** Meeting records (card M03i): minutes after a meeting ends before the lease hands its outcomes back by itself (default 60; the owner can return them with a question before then). */
  /**
   * The meeting procedure (card M06). The members and the chair are not wired by default: the real floor (bounded model turns) is M05's runtime. A host that has one passes it here, with `actAs` (an agent's own principal for its ballot and the
   * chair's ruling), `traits` (model family and information of a member, for seating); without `floor` the procedure's rulings, amendments, tabling and the owner's messages work and nothing asks a member for a turn.
   */
  readonly meetingProcedure?: Pick<ProcedureOptions, "floor" | "chair" | "actAs" | "traits">;
  readonly meetingRecords?: {
    readonly autoReturnMinutes?: number;
    /** The narrator (card M02h): writes the short overview of a finished meeting record from its summary, through the host's model. Without it summaries have no overview. See `meetings/agents.ts` (`narratorFrom`). */
    readonly narrate?: NonNullable<MeetingRecordOptions["narrate"]>;
    /** The steward agent (card M02h): an answer of allow or ask for a widening change the approval policy leaves to the owner; used only while the owner switched `meeting.decision.steward` on. See `meetings/agents.ts` (`stewardFrom`). */
    readonly steward?: NonNullable<MeetingRecordOptions["steward"]>;
    /**
     * Why the steward cannot answer right now, in plain words, or undefined when it can (card M02h, wiring): asked when the owner proposes switching `meeting.decision.steward` or `meeting.decision.stewardRights` on, so the proposal says the switch has
     * no effect yet instead of being accepted silently. Without a `steward` at all the same warning is given with the reason that none is configured. A decision the steward cannot answer goes to the owner as it does with the switch off.
     */
    readonly stewardUnavailable?: () => Promise<string | undefined>;
  };
  /**
   * The meeting floor (card M05): the model side of a facilitated meeting. `runner` answers one tool-less turn at a time; without it the floor's operations that need a model say so (`unavailable`) and the rest of the controller is unchanged.
   * `checkpointOf` gives a member's saved checkpoint for an owner question put to one who is not in the room.
   */
  readonly meetingFloor?: { readonly runner?: import("../meetings/floor-types.js").TurnRunner; readonly checkpointOf?: NonNullable<import("../meetings/floor.js").FloorDeps["checkpointOf"]>; readonly persona?: NonNullable<import("../meetings/floor.js").FloorDeps["persona"]>; readonly deskNotes?: NonNullable<import("../meetings/floor.js").FloorDeps["deskNotes"]>; readonly budget?: NonNullable<import("../meetings/floor.js").FloorDeps["budget"]> };
  /** Reviewed environment changes (card A09). The applier makes an approved change in the agent's environment; without one every approved change waits (pending) and the owner is not misled. */
  readonly maintenance?: { readonly applier?: MaintenanceApplier; /** The host side of the real environment applier (card A09): the disposable trial, the worker reload and the validation. With it, and without an `applier` of its own, approved package and extension requests are carried out by `EnvironmentChangeApplier`; without both, approved changes wait. */ readonly environmentRuntime?: EnvironmentRuntime; /** The host's named resources an approved mount request may mount (card A09): read-only, at `/inputs/mounts/<resource>` in the sandbox of the agent's attempts that start afterwards. Without it approved mount requests wait. */ readonly mountResources?: MountResources; /** How long the suspension for an environment change may take (default one minute). */ readonly suspendMs?: number; /** The maintenance loop period in milliseconds (default 30000). */ readonly tickMs?: number; /** The claim heartbeat in milliseconds (default a third of the lease; 0 = off). */ readonly heartbeatMs?: number };
  /**
   * How the owner is reached outside the inbox (card U11b): the named channel adapters the notification service delivers through when the owner sets the channel to `external` (Urgent items, escalations and digests
   * all go through them), and a fixed clock for tests. With the dispatcher, each tick runs `notifications.runDue` (escalation of unattended Needs-you items, Notice expiry, digests, retries); without it nothing runs it.
   */
  readonly notifications?: { readonly channels?: Record<string, ChannelAdapter>; readonly clock?: () => string };
  /** The outside controller-down watchdog's record file (card U11d, `scripts/nimblenewt-watchdog.mjs`): an outage it recorded is raised once as an Urgent item when this controller is running again. Absent: no watchdog is set up. Absolute path. */
  readonly watchdog?: { readonly file: string };
  /**
   * The protected tool bridge for catalogue tools (card T06, wired by T02b): the script runner and which hosts are this machine. Off unless given (and it needs `dispatch`). The service is built ONCE here, over the controller's one
   * catalogue, so a revocation reaches the calls it runs; `revocationPolicy` is the operator\'s own answer for a revocation that carried no owner choice: it beats the owner\'s setting, and `catalog.policy.get` says so (`source: operator`). `pauseTask` and `notice` replace the built-in pause and owner notice (tests).
   */
  readonly tools?: Pick<ToolExecutionDeps, "runner" | "isLocalHost" | "facts" | "revocationPolicy" | "pauseTask" | "notice" | "revocationWatchMs">;
  /**
   * Card T07b: long-running jobs agents start through the tool bridge. `launcher` starts a job's process in the sandbox (the worker package's `jobLauncher` over the A03 launcher); `limits` bound how many run at once, how much output
   * they write and how long a stop waits. Off unless given (and it needs `tools`): without it the bridge's job operations answer as unavailable. Whatever is given, every controller with a dispatcher decides the live jobs at start.
   */
  readonly jobs?: { readonly launcher: JobLauncher; readonly limits?: LocalJobRunsDeps["limits"] };
  /**
   * Where the artifact files are kept (card U05b). Given, the status answers check each delivered artifact against its files and say whether they match, are damaged, or were not checked; absent: they are shown as not checked and never as verified.
   * This controller only reads through it (it publishes nothing here), but opening creates the folder if it is missing, so a mistyped path shows every artifact as not matching until it is corrected. Not defaulted from the remote hosts' blob folder: name it explicitly.
   */
  readonly artifacts?: { readonly directory: string };
  /**
   * The services that operations (`service.operate`) reach (card P03). Absent: no operation can be done and no operational outcome can be recorded. Tests and the sandbox pass a `SimulatedServices`;
   * it reaches nothing outside the process.
   */
  readonly serviceTarget?: ServiceTarget;
  /**
   * The recovery watermark (card K04): a folder the recovery manifest is written to (what a promoted standby or a restored copy must hold: the epoch and counters, every record with its revision
   * and every artifact file), by this controller only while it holds the epoch, every `everyMs` (default 15 minutes; one minute to one day) through the dispatcher's sweeps. The owner reads the
   * latest one in the `database_transfer` view. Off unless given. The folder should be where the standby host can read it (a copy shipped with the artifact files).
   */
  readonly recovery?: { readonly manifestDirectory: string; readonly everyMs?: number; readonly now?: () => Date };
  /**
   * The built-in backup (card K01): a folder the backups are written to, "back up now" for the owner and, with the dispatcher, a nightly run keeping 7 daily and 4 weekly copies. Off unless given.
   * The folder should be on another disk than the database for the backup to survive that disk.
   */
  /**
   * Health probes of failed-over routes (card R04c). Off unless given, and `enabled` starts false: the owner asked for no probes to reach their model servers until they say so, so nothing sends a request on its own. `run` sends one small request to a route.
   */
  /** External event sources polled by the dispatcher each tick (card H13d). By default the built-in one, which reports tasks seen done or cancelled in the last week (card H13e); pass an empty list for none. The sources reach out, so any others are only the ones the caller chooses. */
  readonly eventSources?: readonly EventSource[];
  /** What the runtime knows about an attempt's local processes and delegated child work, and what the stop cleanup cost it (card L02d). Absent: the stop inventory does not list them. */
  readonly localWork?: LocalWork;
  /**
   * Stages an attempt's work and reports it (card H12n): the commit its checkout is based on, the tree and patch id of what is staged and the files changed. A test's or composer's own function. Absent (and `landing` absent too): the host that runs the attempt stages it (`WorkerHost.stage`, the worker package's `LocalWorkspaces.stageWork`); a host that cannot ends the submit plainly with `release_failed`.
   */
  readonly stage?: (attempt: EndingAttempt) => Promise<StagedWork>;
  /** What the task's checkout changed against its base and what the landing branch changed since (card H12n). Absent (and `stage` absent too): the host that runs the attempt says (`WorkerHost.submitView`); a host that cannot leaves the checkout unknown, so a submit is refused as unavailable. Given alone (no `stage`): a submit ends `submit_unavailable`. */
  readonly landing?: (taskId: string) => Promise<Landed | undefined>;
  /**
   * The HOST PORT of the scratch cleanup (owner decision 2026-10-30): executes a cleanup order on the attempt's controller-created scratch workspace and reports what an agent installed or left running (never removed). Idempotent by `order.key`.
   * Absent (no host here can do it): scratch is kept. `cleanupDefault` is the start-up default of the owner's `cleanup` setting (`after-handoff` unless set).
   */
  readonly scratchHost?: { readonly remove: NonNullable<ScratchPorts["order"]> };
  readonly cleanupDefault?: ScratchMode;
  /** The installation's retention defaults (card K06): the profile the owner's chat settings override. Everything that deletes is off unless a default here turns it on; the owner changes any value by chatting. */
  readonly retention?: { readonly defaults?: Partial<RetentionValues>; /** The least time between two automatic runs when the owner turned `autoRun` on (default one hour). */ readonly autoEveryMs?: number };
  readonly routeProbes?: { readonly run: RouteProbes["run"]; readonly intervalMs?: number; readonly enabled?: boolean };
  /**
   * The optional work-in-progress backup's sweep (card P02b). Off unless given, and even then pushes only for a project whose owner turned the backup on in chat. `port` is the host that holds the checkouts (the worker's
   * `WipBackupHost` fits it; it runs its own secret scan, `createWipScanner`), `tasks` says which tasks of a project have work in progress and who they belong to. A failed backup and a left-out file are reported to the owner as notices.
   * `tasks` may be left out: the controller then offers every ready, in-progress or blocked task of the project that some host has taken an attempt of (the host that last took it is the executor). `localHostId` is the ID of THE
   * worker host `port` belongs to (this computer's): with it, a task that works on any other host is refused with a plain reason (a remote host cannot carry the call over the worker protocol), and a restore goes only to this host.
   */
  readonly wipBackup?: { readonly port: WipBackupPort; readonly tasks?: WipSweepOptions["tasks"]; readonly localHostId?: string };
  readonly backup?: { readonly directory: string; readonly everyMs?: number; readonly retention?: { readonly daily: number; readonly weekly: number }; readonly version?: string; readonly now?: () => Date;
    /** Encrypted backups (card K01b). Off unless given. `keyringFile` is made on the host by `backup encryption-setup`; the passcode and recovery files are the out-of-band files the owner points the proof at (never the chat). If the keyring cannot be read the controller does not start: it never falls back to plain backups. */
    readonly encryption?: { readonly keyringFile: string; readonly passcodeFile?: string; readonly recoveryFile?: string };
    /** Signs every backup (card K01b3). Off unless given. `store` is the host's secret store (F09: `resolve` and `set`); the private key lives there under `secretName` (default `backup-signing-key`) and nowhere else. The public keys are recorded in the database as the owner's record of who signs. With it, backups are refused rather than written unsigned, and a restore through the controller requires a valid signature. */
    readonly signing?: { readonly store: SigningSecretStore; readonly secretName?: string };
    /** Secret values in encrypted backups (card K01b). Off unless given: without it a backup holds references only. `store` is the host's secret store (F09) and `names` the secret names this installation uses (the host passes the configuration's references): when encryption is on (either scope) their values go into one sealed file in each backup, and a restore puts them back into the store where it has none. The backup-signing key is never carried. */
    readonly secrets?: { readonly store: SigningSecretStore; readonly names: () => readonly string[] | Promise<readonly string[]> };
    /** The agents' own conversation stores on this machine (card K01h): copied into every backup and put back by a restore. */
    readonly piState?: PiStateSource;
    /** Restoring from inside the running controller (card K01h; PostgreSQL card K01i, which needs `dataDirectory` for the marker, key and journal). `piFinal` says where a conversation store goes (default: `restored-pi-state/<id>` in the data directory); `onStaged` is told when a restore waits for the restart (the controller does not end its own process). */
    readonly restore?: { /** How often (ms) the stores a restore left for remote hosts are offered to them (default 30 000; card K01i). */ readonly remotePiEveryMs?: number; readonly piFinal?: (id: string) => string | undefined; readonly onStaged?: (pending: PendingRestore) => void;
      /** How this host restarts the controller once a restore is staged (card K01i): `automatic` closes this controller and starts it again (called `delayMs` after the restore is staged, so the owner's reply goes out first); `instruction` is what the owner must do here when it is not automatic. Absent: the owner is told to stop and start the controller the usual way. */
      readonly restart?: { readonly automatic?: () => void | Promise<void>; readonly instruction?: string; /** Default 1000 ms after the restore is staged. */ readonly delayMs?: number } } };
  /**
   * Owner chat (card U03): the interpreter that reads the owner's messages (in the launcher, a model on the routing table's coordinator routes, not metered against the daily cap so the owner can always change that cap by chat; a scripted one in tests) and, optionally, the persistent coordinator's model and credential. Absent: no chat service is built.
   * The approval profile (A07), status explanations (U05) and conversational policy edits (U04) are composed in. The coordinator is controller-managed and nothing depends on it: when it is paused, stopped or its routes fail, the chat and the rest of the controller carry on.
   */
  readonly chat?: {
    readonly interpreter: ChatInterpreter;
    readonly coordinator?: { readonly model: CoordinatorModel; /** The coordinator agent's credential, held by the controller. */ readonly token: () => Promise<string | undefined>; /** Where its routes come from at each question (the routing table, via `chatRoutes`); absent: the routes stored with it. */ readonly routes?: () => Promise<readonly string[]> | readonly string[]; /** The routes for a hosted coordinator whose agent has a `defaultProfile` (card U03d); absent: the routing table's own for that profile (local, unpaid), via `chatRoutes`. */ readonly profileRoutes?: (profile: string) => Promise<readonly string[]> | readonly string[] };
  };
}

export interface Controller {
  readonly api: StateApi;
  readonly storage: ControllerStorage;
  readonly epoch: number;
  readonly check: StartupCheck;
  /** What was found under the data directory and the workspace roots (supported or not, and whether names fold). */
  readonly filesystems: readonly FilesystemReport[];
  /** What each prerequisite probe found. */
  readonly prerequisites: readonly PrerequisiteReport[];
  readonly services: {
    /** The integrator lease of each landing branch (card L03j, the first part of P10): for the code that composes the landing; a hand-off releases or (owner's choice) moves the sender's. */
    readonly integratorLeases: IntegratorLeaseService;
    /** Card P10b: the wake of free integrators for queued work, as the controller's rounds run it (`round`), and what a landing task lands. */
    readonly integratorWake: IntegratorWake;
    /** The door to the landing queues (card P10). */
    readonly landingQueue: LandingQueueOps;
    /** The optional work-in-progress backup (card P02b): the launcher reads the NAMES of the secrets owners chose for pushing, so the host's file scan looks for their values. */
    readonly wipBackup: WipBackupService;
    /** Retention, quotas, archive, export and deletion, and their settings (card K06). */
    readonly retention: RetentionService; readonly retirement: RetirementService; readonly retentionSettings: RetentionSettingsService; /** The named writers the maintenance barrier holds besides the stores (card K01i); tests read what was wrapped and what is held. */ readonly barrierWork: NamedWork;
    readonly backups?: BackupService;
    /** Reviewed environment changes (card A09). */
    readonly maintenance: MaintenanceService;
    /** What approved network and mount requests give agents (card A09); present when `dispatch.network` (sites) or `maintenance.mountResources` (mounts) was given. */ readonly agentSites?: AgentSiteAllowances; readonly agentMounts?: AgentMounts;
    readonly environments: EnvironmentService;
    readonly workEnd: WorkEndService; readonly scratchCleanup: ScratchCleanupService; readonly acceptance: AcceptanceService;
    /** The one catalogue (revoke path and tool bridge share it). */
    readonly catalog: CatalogService;
    readonly principals: PrincipalService; readonly taskCredentials: TaskCredentialService; readonly grants: GrantService; readonly projects: ProjectService; readonly assignments: AssignmentService;
    readonly waits: WaitService; readonly stall: StallService; readonly desks: DeskService; readonly histories: HistoryService; readonly retrieval: RetrievalService; readonly inquiries: InquiryService; readonly agents: AgentService; readonly harnesses: HarnessCatalog; readonly contracts: ContractService; readonly graph: WaitGraphService; readonly resources: ProjectResourceService; readonly plans: ProjectPlanService; readonly responsibilities: ResponsibilityService; readonly reviews: ReviewService; readonly conversations: ConversationService; readonly configuration: ConfigurationService; readonly routing: RoutingService; readonly records: MeetingRecordService; readonly activity: ActivityService; readonly continuations: ContinuationService; readonly resumes: ResumeCheckService; readonly handoffs: HandoffService; readonly cutover: CutoverService; readonly fallback: FallbackService; readonly pauses: PauseService; readonly branches: ContextBranchService;
    readonly jobs: JobService;
    /** Guided editing of the model providers, and the address and credential name of each one's model server (card U14). */
    readonly setupProviders: SetupProviderService;
    readonly localHost: LocalHostSettingService;
    readonly ownCodeLaunch: OwnCodeLaunchService;
    readonly mainPromotion: MainPromotionService;
    readonly externalPrs: ExternalPrService;
    readonly changeSets: MultiRepoChangeSetService;
  };
  /** The dispatcher and the driver of its loops, when `dispatch` was given and the dispatcher could be provisioned. */
  readonly dispatch?: DispatchHandle;
  /** The tool bridge's execution service, when `tools` was given and the dispatcher was built. It is the only one: it subscribes to revocations of `services.catalog`. */
  readonly tools?: ToolExecutionService;
  /** The jobs this machine runs for agents (card T07b), when `jobs` and `tools` were given and the dispatcher was built. */
  readonly jobRuns?: LocalJobRuns;
  /** A long-running MCP operation as a job (card T07b): admitted as `by` on an approved server, called over the dispatcher's MCP client, ended with its answer or recorded outcome-unknown. Present when `dispatch.mcp` was given and the dispatcher was built. */
  readonly mcpJobs?: { call(by: Principal, call: McpJobCall): ReturnType<typeof callToolAsJob> };
  /** What the start-up rule decided for the jobs that were live when this controller started (card T07b), when the dispatcher was built. */
  readonly jobsAtStart?: { readonly decided: number; readonly failed: number };
  /** The web chat listener, when `webChat` was given. */
  readonly webChat?: WebChatDoor;
  /** The owner chat and the coordinator, when `chat` was given. */
  readonly chat?: ChatService;
  readonly coordinator?: CoordinatorService;
  /** Why the dispatcher was not built although it was asked for (for example the owner disabled `service:dispatcher`). */
  readonly dispatchProblem?: string;
  /** The conversation listener's address, when it was asked for. */
  readonly conversationUrl?: string;
  close(): Promise<void>;
}

/** The directories the registered projects keep their checkouts in, each once, as absolute paths, apart from the roots already checked. A location that is not a local path is not a workspace. */
async function checkoutRoots(storage: ControllerStorage, already: ReadonlySet<string>): Promise<string[]> {
  const seen = new Set<string>(already);
  const found: string[] = [];
  for (let afterId: string | undefined; ;) {
    const page = await storage.listAggregates("project", { ...(afterId === undefined ? {} : { afterId }), limit: 200 });
    for (const a of page) {
      // A retired project's checkouts are no longer worked in: a mount that has gone away must not keep the controller from starting.
      if ((a.body as unknown as { state?: string }).state === "archived") continue;
      for (const repository of (a.body as unknown as { repositories?: readonly { location?: unknown }[] }).repositories ?? []) {
        if (typeof repository.location !== "string" || !isAbsolute(repository.location)) continue;
        const path = resolve(repository.location);
        if (!seen.has(path)) { seen.add(path); found.push(path); }
      }
    }
    if (page.length < 200) return found;
    afterId = page[page.length - 1]!.id;
  }
}

/**
 * The controller's start-up path (first built with card U01). In order:
 * 1. Detect the environment (operating system, Node.js), the file systems under the data directory and workspaces (F04i) and the prerequisites (git, the database library, the sandbox tools
 *    where asked; F04j), and decide once with `decideStartup`: a supported one passes silently, an unsupported one **refuses to start** with what was found, what is supported, how to test or
 *    install it and the exact override, unless the operator gave the override; then it prints the notice and goes on. A missing hard prerequisite is refused whatever the switch says.
 * 2. Open the storage. For PostgreSQL the server's version is checked too: an unsupported server is refused unless the override was given (the adapter is told so), and then it is added to the notice.
 * 3. Take the primary epoch and write the audit record of an override (once per epoch). Nothing is written for a supported environment as an override (`environment.override`); the host record (`environment.host`) is written on every start.
 * 4. Build the services and the state API on that epoch.
 * Nothing else about behaviour changes under the override.
 */

/** The locks section of a hand-off when every kind of hold was read and none is held (card L03j). */
export const LOCKS_NONE = "none: the sender holds no integrator lease for this task, no workspace operation or freeze is on its checkout, and the sender's responsibilities hold no resource claims";

export async function startController(options: StartOptions): Promise<Controller> {
  const dir = options.dataDirectory ?? (options.storage.kind === "sqlite" ? dirname(resolve(options.storage.path)) : undefined);
  // One controller owns a data directory at a time (card K01h): a second start, or a restore swap under a running one, is refused with the holder named. The lock is taken once the environment checks have passed (a refused start creates nothing).
  const box: { lock?: DataLockKeeper } = {};
  const say = options.print ?? ((line: string) => { process.stderr.write(`${line}\n`); });
  const take = options.storage.kind !== "sqlite" || dir === undefined ? undefined : async (): Promise<DataLockKeeper | undefined> => {
    // A second controller on the same store takes the epoch and the first stops (card F04i), so a start that finds a LIVE holder goes on without the lock (told once; the keeper takes it when the holder lets go), unless it is about to swap a restore in under that holder.
    // Any other reason the lock cannot be taken (a torn lock file, a takeover in progress, ...) refuses the start.
    box.lock = await keepDataLocks([dir, dirname(resolve((options.storage as { path: string }).path))], { warn: say, ...(options.dataLockEnv ?? {}) }, { tolerateBusy: () => !existsSync(join(dir, PENDING_FILE)) && !existsSync(join(dir, JOURNAL_FILE)) });
    return box.lock;
  };
  try {
    // Whatever an internal fault says reaches the embedder's sink with credential shapes already redacted (an error can quote a command line, a header or a provider's reply).
    const sink = options.onInternalError;
    const safe: StartOptions = sink === undefined ? options : { ...options, onInternalError: redactedSink(sink) };
    const controller = await startControllerWith(safe, take);
    const close = controller.close;
    return { ...controller, close: async () => { try { await close(); } finally { await box.lock?.release(); } } };
  } catch (error) { await box.lock?.release(); throw error; }
}

/**
 * The owner's inbox text for a maintenance request that waits on the owner: IDs and the kind only (the request's own text stays in the request, which only its readers see). For a protected request it names the
 * administrators who may decide it too, as many as fit in the inbox's detail limit, and how many more there are (card A09 follow-up T6, review).
 */
/**
 * Card B06 (fourth slice): the installation's other files a development checkout must be apart from, besides the folders given to `installationGuards` inline. Resolved against the working directory,
 * as the controller opens them. The heartbeat file is the one the start below beats into (an empty name is none).
 */
export function ownCodeExtraGuards(options: Pick<StartOptions, "backup" | "recovery" | "watchdog" | "heartbeat" | "env">): { backupKeyring?: string; backupPasscode?: string; backupRecovery?: string; recoveryManifests?: string; watchdogFile?: string; heartbeatFile?: string } {
  const e = options.backup?.encryption;
  const heartbeatFile = options.heartbeat === false ? undefined : options.heartbeat?.file ?? options.env[HEARTBEAT_ENV.file];
  return {
    ...(e === undefined ? {} : { backupKeyring: resolve(e.keyringFile), ...(e.passcodeFile === undefined ? {} : { backupPasscode: resolve(e.passcodeFile) }), ...(e.recoveryFile === undefined ? {} : { backupRecovery: resolve(e.recoveryFile) }) }),
    ...(options.recovery === undefined ? {} : { recoveryManifests: resolve(options.recovery.manifestDirectory) }),
    ...(options.watchdog === undefined ? {} : { watchdogFile: resolve(options.watchdog.file) }),
    ...(heartbeatFile === undefined || heartbeatFile === "" ? {} : { heartbeatFile: resolve(heartbeatFile) }),
  };
}
/** The record kind of an administrator's notice, and the short code of the administrator that makes its record ID its own. */
export const ADMIN_NOTICE_REF = "maintenance-admin";
const adminCode = (administratorId: string): string => createHash("sha256").update(administratorId).digest("hex").slice(0, 8);

/**
 * The project an administrator's notice belongs to: the first, in order, of the projects in which the agent holds a live grant that is not a tool grant (a grant for every project names none). Undefined for an agent that is gone,
 * not active, or works in no project (card A09 follow-up T6b).
 */
export async function administratorProject(principal: { id: string; kind: string; name: string; state?: string; grants: readonly unknown[] } | undefined, effective: (p: { id: string; kind: string; name: string; grants: never }) => Promise<{ grants: readonly { action: string; project: string; expiresAt?: string }[] }>): Promise<string | undefined> {
  if (principal === undefined || principal.kind !== "agent" || principal.state !== "active") return undefined;
  const now = new Date().toISOString();
  const projects = (await effective(principal as never)).grants.filter((g) => g.project !== "*" && !g.action.startsWith("tool.") && (g.expiresAt === undefined || g.expiresAt > now)).map((g) => g.project).sort();
  return projects[0];
}

/**
 * The text of an administrator's own notice: IDs and the kind only, within the inbox's 200-unit limit (the cut never splits a surrogate pair), and neutral: it says who may decide, not what to decide (the request's
 * own text stays in the request, which only its readers see).
 */
export function maintenanceAdminDetail(n: Pick<MaintenanceNotice, "agentId" | "kind" | "administratorId">): string {
  const max = NOTIFICATION_LIMITS.detail;
  const full = `${n.agentId} asked for a ${n.kind} change. ${n.administratorId ?? "An administrator"} may decide it (maintenance.get reads it, maintenance.decide records the verdict); the owner may too.`;
  const text = full.length <= max ? full : `${n.agentId} asked for a ${n.kind} change; ${n.administratorId ?? "an administrator"} may decide it with maintenance.decide.`;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

export function maintenanceOwnerDetail(n: Pick<MaintenanceNotice, "agentId" | "kind" | "administratorIds">): string {
  const max = NOTIFICATION_LIMITS.detail;
  const admins = n.administratorIds ?? [];
  if (admins.length === 0) return `${n.agentId} asked for an environment change (${n.kind}) that you decide. Read it with maintenance.get and decide with maintenance.decide.`.slice(0, max);
  const head = `${n.agentId} asked for a ${n.kind} change that you decide (maintenance.decide); administrators may too: `;
  const named: string[] = [];
  for (const [i, a] of admins.entries()) {
    const rest = admins.length - i - 1;
    if ((head + [...named, a].join(", ") + (rest === 0 ? "." : ` +${rest} more.`)).length > max) break;
    named.push(a);
  }
  const more = admins.length - named.length;
  return (named.length === 0 ? `${head}${admins.length} (maintenance.settings.get names them).` : `${head}${named.join(", ")}${more === 0 ? "." : ` +${more} more.`}`).slice(0, max);
}

async function startControllerWith(options: StartOptions, takeLock: (() => Promise<DataLockKeeper | undefined>) | undefined): Promise<Controller> {
  if (options.meetingWake !== undefined) checkMeetingWakeTimeout(options.meetingWake.timeoutMs);
  if (options.tools !== undefined && options.dispatch === undefined) throw new Error("options.tools needs options.dispatch: the tool bridge runs over the dispatcher, so without it the tools would be ignored");
  if (options.jobs !== undefined && options.tools === undefined) throw new Error("options.jobs needs options.tools: agents start jobs through the tool bridge, so without it the launcher would never be used");
  const print = options.print ?? ((line: string) => { process.stderr.write(`${line}\n`); });
  const override = overrideRequested(options.argv, options.env);
  const facts = options.facts ?? detectEnvironment();
  const dataDirectory = options.dataDirectory ?? (options.storage.kind === "sqlite" ? dirname(resolve(options.storage.path)) : undefined);
  const filesystems: FilesystemReport[] = await checkFilesystems([...(dataDirectory === undefined ? [] : [{ role: "data directory" as const, path: dataDirectory }]), ...(options.workspaceRoots ?? []).map((path) => ({ role: "workspace" as const, path }))], { platform: facts.platform, ...(options.filesystem === undefined ? {} : { detect: options.filesystem }) });
  // A controller that builds a local worker host runs agents in the sandbox on this machine, so the sandbox tools and the limits mechanism are required at start with the same found / required / install / switch message as every other prerequisite (card F04j). `features` says so explicitly (a test, or a controller whose workers are all remote).
  // Card H12k: a bad limit for local agents refuses the start, not the first attempt.
  checkLocalWorkerLimits(options.dispatch?.local?.limits);
  const features = options.features ?? (options.dispatch?.local === undefined ? [] : ["sandbox", "limits"] as const);
  const needs: PrerequisiteNeed[] = ["start", options.storage.kind, ...features];
  const prerequisites = await checkPrerequisites({ platform: facts.platform, needs, probes: { ...realProbes({ sqlite: probeSqliteLibrary, postgres: probePostgresLibrary }), ...(options.probes ?? {}) } });
  const distribution = options.distribution === undefined ? detectDistribution() : options.distribution ?? undefined;
  const host = hostLine(distribution, facts.platform, facts.arch);
  let check: StartupCheck;
  try { check = decideStartup([...checkEnvironment(facts), ...filesystems.flatMap((f) => (f.problem === undefined ? [] : [f.problem])), ...prerequisiteProblems(prerequisites)], { allowUnsupported: override, host }); } catch (error) {
    // A refusal is always shown to the operator, whoever called this.
    if (error instanceof UnsupportedEnvironmentError) print(error.message);
    throw error;
  }
  for (const line of check.output) print(line);

  let backupEncryption: BackupEncryption | undefined;
  if (options.backup?.encryption !== undefined) {
    const e = options.backup.encryption;
    try { backupEncryption = new BackupEncryption({ keyring: await readKeyringFile(e.keyringFile), keyringFile: e.keyringFile, backupsFolder: options.backup.directory, ...(e.passcodeFile === undefined ? {} : { passcodeFile: e.passcodeFile }), ...(e.recoveryFile === undefined ? {} : { recoveryFile: e.recoveryFile }), ...(options.backup.now === undefined ? {} : { now: options.backup.now }) }); } catch { throw new Error("backups are set to be encrypted but the keyring file cannot be read or is not valid; no backup is made without it"); }
  }
  // Signing is not optional where backups are encrypted (card K01b): every backup is signed by the key the server holds in the secret store, so a restore can tell a backup this installation made from one someone else prepared.
  if (options.backup?.encryption !== undefined && options.backup.signing === undefined) throw new Error("backups are set to be encrypted but no secret store is given for the backup-signing key (backup.signing); every backup is signed, so no backup is made without it");
  const backupSecrets = options.backup?.secrets === undefined ? undefined : { source: secretsSourceOf(options.backup.secrets.store, options.backup.secrets.names, [options.backup.signing?.secretName ?? SIGNING_SECRET_NAME]), sink: { get: (name: string) => options.backup!.secrets!.store.resolve(name), set: (name: string, value: string) => options.backup!.secrets!.store.set(name, value), refuses: (name: string) => name === (options.backup!.signing?.secretName ?? SIGNING_SECRET_NAME) } satisfies SecretsSink };
  let storage: ControllerStorage;
  // A restore the owner prepared from inside the previous run is swapped in now, before the database is opened (card K01h).
  const dataLock = takeLock === undefined ? undefined : await takeLock();
  // A database transfer (card F04e) decides which database is the authoritative one: an interrupted transfer is settled and a start on any other database is refused, before anything is opened.
  const sourcePlace: TransferSource = options.storage.kind === "sqlite" ? { kind: "sqlite", fingerprint: await sqliteFingerprint(options.storage.path), name: "the SQLite database" } : { kind: "postgres", fingerprint: postgresFingerprint(options.storage.url, options.storage.schema), name: "the PostgreSQL database" };
  const stateInput = options.transfer?.stateDirectory;
  if (stateInput !== undefined && !isAbsolute(stateInput)) throw new Error("transfer.stateDirectory must be an absolute path (it is the one fixed place of the transfer journal and authority file)");
  const stateDirectory = stateInput === undefined ? undefined : await canon(stateInput);
  // Destinations from the configuration are built now (a bad entry stops the start with its index and problem), and joined to the ones the host gave.
  const configuredTargets = options.transfer?.targetEntries === undefined ? [] : await transferTargetsFromConfig(options.transfer.targetEntries, { openStorage: (path) => SqliteStorage.open({ path }), statfs: (path) => statfs(path),
    ...(options.transfer.secrets === undefined ? {} : { postgres: postgresTargetDeps(options.transfer.secrets) }) });
  const transferTargets: readonly TransferTarget[] = [...(options.transfer?.targets ?? []), ...configuredTargets];
  for (const [i, t] of transferTargets.entries()) {
    const twin = transferTargets.findIndex((o, j) => j < i && (o.name === t.name || o.fingerprint === t.fingerprint));
    if (twin >= 0) throw new Error(`database transfer targets: ${t.name} is the same name or the same place as ${transferTargets[twin]!.name}`);
  }
  if (transferTargets.length > 0 && stateDirectory === undefined) throw new Error("database transfer targets are configured without a transfer state directory (transfer.stateDirectory): the journal and the authority file need one fixed place that does not depend on a database path");
  const piStateLocal = options.backup?.piState ?? options.dispatch?.local?.piState?.source;
  // A store of a remote host (named `rh.<host>.<key>` in a backup) is never put back into a folder of this machine's own: `localOnly` leaves it to the controller's data directory, from where `remotePiRestore` delivers it to its host (card K01i).
  const piFinal = localOnly(options.backup?.restore?.piFinal ?? options.dispatch?.local?.piState?.final);
  // The conversation stores of remote hosts (card K01i): asked of each host over the worker channel when a backup is made; the files travel in a transfer the controller receives (`piTransfers`). Staged in the data directory, never in a backup folder.
  const remotePiConfigured = options.backup !== undefined && dataDirectory !== undefined && options.dispatch?.remote !== undefined;
  const piTransfers = remotePiConfigured ? new PiStateTransfers({ directory: join(dataDirectory!, "pi-remote-in") }) : undefined;
  // Leftovers of a run that was cut off (a half-received transfer) are removed; nothing here is a record.
  if (remotePiConfigured) for (const d of ["pi-remote-in", "pi-remote-out"]) await rm(join(dataDirectory!, d), { recursive: true, force: true }).catch(() => undefined);
  const remotePiState = piTransfers === undefined ? undefined : new RemotePiState({
    directory: join(dataDirectory!, "pi-remote-in"), transfers: piTransfers,
    hosts: async () => (dispatch?.remote === undefined ? { ask: [], unreachable: [] } : dispatch.remote.piStateHosts(dispatch.principal)),
    ask: async (hostId, operation, requestId, transferId, waitMs) => dispatch!.remote!.askPiState(dispatch!.principal, hostId, operation, requestId, transferId, { waitMs }),
  });
  const piState = combinedPiState(piStateLocal, remotePiState);
  // An existing database that is about to be upgraded to a newer schema is copied first, when backups are configured (card K01): if the copy cannot be made, the upgrade does not happen.
  const beforeUpgrade: BeforeUpgrade | undefined = options.backup === undefined ? undefined : async (notice) => {
    // Signed with the key in the secret store (card K01b3), so a restore of it on a signing installation is not refused as unsigned; the database, and so the signing record, is not open yet.
    const signing = options.backup!.signing;
    const signer = signing === undefined ? undefined : await BackupSigningService.storeSigner(signing.store, signing.secretName);
    await createBackup({ snapshot: notice.snapshot }, { root: options.backup!.directory, kind: "pre-upgrade", version: options.backup!.version ?? "0.0.0", ...(options.backup!.now === undefined ? {} : { now: options.backup!.now }), ...(backupEncryption === undefined ? {} : { encryption: backupEncryption.keyring }), ...(piStateLocal === undefined ? {} : { piState: piStateLocal }), ...(signer === undefined ? {} : { signer }) });
    print(`The database is being upgraded from schema ${notice.from} to ${notice.to}; a backup of it as it was is in ${options.backup!.directory}.`);
  };
  // Settling the journal is a short step under the state folder's lock, so two starts (or a start and a transfer) cannot each see the files before the other changed them. The lock is NOT held across the slow work that follows (a staged
  // restore's swap, the migrations of the database); the holder check is made under it again, and the epoch is taken with the epoch that check read (card F04m), so nothing slips in between.
  if (stateDirectory !== undefined) await withStateLock(stateDirectory, async () => { const settled = await guardStart(stateDirectory, sourcePlace, undefined, "later"); if (settled.note !== undefined) print(settled.note); }, { wait: true });
  let seenEpoch: number | undefined;
  // Card K03: a destructive migration runs only after the owner allowed it (`migration.contract.approve`). The approval is kept in a file in the data directory AND in the database; the database is first opened
  // with every destructive migration deferred, and only when the file agrees with the approval the database holds is it opened again allowing them (a file written by anything else allows nothing).
  const gateFile = dataDirectory === undefined ? undefined : join(dataDirectory, GATE_FILE);
  let openPg: ((contractThrough: number) => Promise<PostgresStorage>) | undefined;
  {
    if (options.storage.kind === "sqlite" && dataDirectory !== undefined) await applyPendingRestore(dataDirectory, resolve(options.storage.path), print, { ...(piFinal === undefined ? {} : { piFinal }), ...(dataLock === undefined || !(await dataLock.isHeld()) ? {} : { lock: dataLock }) });
    // PostgreSQL (card K01i): a restore staged in a new schema is swapped in before the schema is opened; the marker, key and journal are in the data directory the host gave.
    if (options.storage.kind === "postgres" && dataDirectory !== undefined) await applyPendingRestore(dataDirectory, { postgres: { url: options.storage.url, schema: options.storage.schema ?? "nimblenewt" } }, print, { ...(piFinal === undefined ? {} : { piFinal }) });
    if (options.storage.kind === "postgres") {
      const pgOptions: Extract<typeof options.storage, { kind: "postgres" }> = options.storage;
      openPg = (contractThrough: number): Promise<PostgresStorage> => PostgresStorage.open({ connectionString: pgOptions.url, allowUnsupportedServer: override, ...(contractThrough > 0 ? { contractThrough } : {}), ...(beforeUpgrade === undefined ? {} : { beforeUpgrade }), ...(pgOptions.schema === undefined ? {} : { schema: pgOptions.schema }), ...(pgOptions.maxConnections === undefined ? {} : { maxConnections: pgOptions.maxConnections }), ...(pgOptions.minimumServerVersionNum === undefined ? {} : { minimumServerVersionNum: pgOptions.minimumServerVersionNum }) }).catch((error: unknown) => { if (error instanceof Error && error.message.startsWith("NimbleNewt will not start")) print(error.message); throw error; });
      const pg = await openPg(0);
      storage = pg;
      const server = pg.unsupportedServer;
      if (server !== undefined) {
        // Only reachable with the override: the adapter refused otherwise. Fold the server into the one decision, so it is printed and audited with the rest (the notice is printed once, covering everything).
        const full = overriddenCheck([...check.problems, server], check.host ?? host);
        // When an operating-system or Node.js problem already printed the notice, only the server's own line is new.
        for (const line of check.output.length === 0 ? full.output : full.output.filter((l) => l.includes(`${server.item}: found ${server.found}`))) print(line);
        check = full;
      }
    } else {
      storage = await SqliteStorage.open({ path: options.storage.path, allowNetworkFilesystem: override, ...(beforeUpgrade === undefined ? {} : { beforeUpgrade }) });
    }
    {
      const s = options.storage;
      storage = await openApprovedContract<ControllerStorage>({ storage, gateFile, migrations: s.kind === "postgres" ? POSTGRES_MIGRATIONS : SQLITE_MIGRATIONS, print,
        reopen: async (contractThrough) => (s.kind === "postgres" ? openPg!(contractThrough) : SqliteStorage.open({ path: s.path, allowNetworkFilesystem: override, contractThrough, ...(beforeUpgrade === undefined ? {} : { beforeUpgrade }) })) });
    }
    // A database a transfer left stays fenced inside the database itself: it starts only if the authority file names it for that transfer (checked before the epoch is taken, under the state lock, and again guarded by the transfer files).
    try {
      if (stateDirectory === undefined) seenEpoch = await assertNotFenced(stateDirectory, sourcePlace, storage);
      else {
        await withStateLock(stateDirectory, async () => { const settled = await guardStart(stateDirectory, sourcePlace, undefined, storage); if (settled.note !== undefined) print(settled.note); seenEpoch = await assertNotFenced(stateDirectory, sourcePlace, storage); }, { wait: true });
      }
      // Card K05: once a controller promotion fenced this store, only the successor it named may start (a returning old controller is refused), and nobody while its fence stands without one. Read at the
      // epoch the checks above read, which the epoch take below expects, so a promotion that fences the store after this check makes the take fail.
      await assertStartAllowed(storage, options.holder ?? "controller", seenEpoch);
    } catch (error) { await storage.close().catch(() => undefined); throw error; }
  }
  if (seenEpoch !== undefined) storage = expectEpochOnFirstTake(storage, seenEpoch);
  // Retention in front of writes (card K06): the disk-full reserve and the optional quotas. The meter reads the unwrapped storage; the settings the guard consults are wired below once the epoch is known.
  const reserve = dataDirectory === undefined ? undefined : new ReserveFile(join(dataDirectory, ".nn-reserve"));
  const quotaMeter = new QuotaMeter(storage);
  let currentRetention: () => Promise<RetentionValues> = async () => ({ ...RETENTION_DEFAULTS, ...(options.retention?.defaults ?? {}) });
  storage = guardStorage(storage, { ...(reserve === undefined ? {} : { reserve }), meter: quotaMeter, values: () => currentRetention() });

  let dispatch: DispatchHandle | undefined;
  let transferLive: DatabaseTransferService | undefined;
  let toolsLive: ToolExecutionService | undefined;
  let jobRuns: LocalJobRuns | undefined;
  // What the start has set going, for the one shutdown (`stopAll`) that both the controller's close() and a start that fails part way use: the same order, and once.
  // Not `maintenanceLive`: the start's body declares a variable of that name of its own (the readiness view's), which would hide this one.
  let maintenanceToStop: MaintenanceService | undefined;
  let scratchCleanupLive: ScratchCleanupService | undefined;
  let backupsLive: BackupService | undefined;
  let transportLive: ConversationTransport | undefined;
  let webChatLive: WebChatDoor | undefined;
  let heartbeat: HeartbeatWriter | undefined;
  let remotePiTimer: ReturnType<typeof setInterval> | undefined;
  let maintenanceTimer: ReturnType<typeof setTimeout> | undefined;
  let maintenanceStopped = false;
  let stopping: Promise<void> | undefined;
  let remotePiFirst: ReturnType<typeof setTimeout> | undefined;
  // Ends the owner's HTTP probe requests that are out (card P04i), after the dispatcher's stop, as close() did.
  const probeStop = new AbortController();
  // Every step is tried in both uses, so one that fails never leaves a later one (a listener, the storage) open: the shutdown runs once, so a second close() could not finish it later.
  // `strict` (close()): the first failure of the dispatcher's stop, the transport, the web chat, the backups or the storage is raised once every step has run. Not strict (a failed start): none is raised, so none hides the start-up error.
  // The scratch cleanup stops after the dispatcher's loops and before the storage closes, so none of its runs writes to a closed storage.
  const stopAll = (strict: boolean): Promise<void> => (stopping ??= (async () => {
    let failed: { readonly error: unknown } | undefined;
    const quiet = async (f: () => unknown): Promise<void> => { try { await f(); } catch { /* set aside, as before */ } };
    const step = async (f: () => unknown): Promise<void> => { try { await f(); } catch (error) { if (strict) failed ??= { error }; } };
    try {
      maintenanceStopped = true;
      if (remotePiTimer !== undefined) clearInterval(remotePiTimer);
      if (remotePiFirst !== undefined) clearTimeout(remotePiFirst);
      await quiet(() => transferLive?.dispose());
      if (maintenanceTimer !== undefined) clearTimeout(maintenanceTimer);
      await quiet(() => maintenanceToStop?.close());
      await quiet(() => toolsLive?.dispose());
      await quiet(() => jobRuns?.close());
      await step(() => dispatch?.driver.stop());
      probeStop.abort();
      await quiet(() => scratchCleanupLive?.close());
      await quiet(() => dispatch?.closeWorkers());
      await step(() => transportLive?.close());
      await step(() => webChatLive?.close());
      await step(() => backupsLive?.finish());
      await step(() => storage.close());
    } finally { await heartbeat?.stop().catch(() => undefined); }
    if (failed !== undefined) throw failed.error;
  })());
  try {
    const projects = await ProjectService.open(storage, { holder: options.holder ?? "controller" });
    const epoch = projects.epoch;
    // Card K05, clause 3: the first start of a promoted successor holds its workers until each host that held work of the fenced controller is reconciled. Written now, before the dispatcher or the worker channel runs;
    // a restart reads it again. A hold that cannot be written stops the start (nothing may run without it).
    const holdNow = (): string => options.dispatch?.clock?.() ?? new Date().toISOString();
    const workersHold = workersHoldGate(storage, epoch, await beginWorkersHold(storage, epoch, holdNow), holdNow);
    const recoveryWatermark = options.recovery === undefined ? undefined : new RecoveryWatermarkService({ storage, epoch, directory: options.recovery.manifestDirectory, ...(options.recovery.everyMs === undefined ? {} : { everyMs: options.recovery.everyMs }), ...(options.recovery.now === undefined ? {} : { now: options.recovery.now }) });
    // Jobs admitted before this moment were live under an earlier controller: the start-up rule decides them (card T07b).
    const startedAt = new Date().toISOString();
    // Card K01c: which pre-upgrade snapshots K03's rollback period still needs. The guard is built further down, so it is reached through this reference; until it exists, or when its record cannot be read, nothing is said and every snapshot is kept.
    let migrationGuardRef: MigrationGuardService | undefined;
    const preUpgradeNeed = async (): Promise<Awaited<ReturnType<MigrationGuardService["preUpgradeNeed"]>>> => { try { return await migrationGuardRef?.preUpgradeNeed(); } catch { return undefined; } };
    // The retention policy (card K06): the owner's chat settings over the installation defaults. Cached for a few seconds for the write guard; a change refreshes it and sets the reserve again.
    let retentionCache: { at: number; values: RetentionValues } | undefined;
    // The owner's `dataLockStaleMinutes` that could not be written into the lock file (on Windows a reader can keep the file busy for longer than the bounded retry): the lock keeps its previous setting, and this is said.
    const lockSettingFailed = (error: unknown): void => print(`The data directory lock's stale time could not be written; the lock keeps its previous setting until the setting is changed again or the lock is taken anew (a restart, or a lock that was lost and retaken): ${error instanceof Error ? error.message : String(error)}`);
    const retentionSettings: RetentionSettingsService = RetentionSettingsService.withEpoch(storage, epoch, {
      ...(options.retention?.defaults === undefined ? {} : { defaults: options.retention.defaults }),
      preUpgradeDays: async () => (await preUpgradeNeed())?.periodDays ?? null,
      onChange: async (values) => { retentionCache = { at: Date.now(), values }; quotaMeter.invalidate(); await dataLock?.setStaleMinutes(values.dataLockStaleMinutes).catch(lockSettingFailed); await reserve?.apply(values.reserveBytes).catch((error: unknown) => print(`The retention reserve could not be set: ${error instanceof Error ? error.message : String(error)}`)); },
    });
    currentRetention = async () => { if (retentionCache !== undefined && Date.now() - retentionCache.at < 5_000) return retentionCache.values; const values = await retentionSettings.effective(); retentionCache = { at: Date.now(), values }; return values; };
    await currentRetention().then((v) => dataLock?.setStaleMinutes(v.dataLockStaleMinutes).catch(lockSettingFailed)).catch(() => undefined);
    try { await reserve?.apply((await currentRetention()).reserveBytes); } catch (error) { print(`The retention reserve could not be set: ${error instanceof Error ? error.message : String(error)}`); }
    // The backup public key is pinned the first time it is loaded; a different one is refused until the owner approved its fingerprint (card K01b).
    const backupKeyPin = backupEncryption === undefined ? undefined : BackupKeyPinService.withEpoch(storage, epoch);
    const backupClock = options.backup?.now === undefined ? {} : { clock: () => options.backup!.now!().toISOString() };
    // Whether this installation made encrypted backups before (a pinned key), read before this start pins one: such an installation with no recorded setting keeps "everything" (card K01b: never narrowed silently).
    const madeEncryptedBefore = backupEncryption !== undefined && await BackupKeyPinService.withEpoch(storage, epoch).hasPin();
    // The secret names that may never be read as a credential sent to another party (task T4): the Secrets form's reserved list, a renamed backup signing key, and the transfer targets' address secrets,
    // which the controller knows from its own options even when it is started without the launcher and without `adminSecrets`. A model provider's key, a work-in-progress backup's push credential, a
    // network grant's credential and an off-machine backup target's credential are each refused these names (and the owner's credential and the fixed installation names) when recorded and when read.
    const transferSecretNames = (options.transfer?.targetEntries ?? []).flatMap((t) => { const n = (t as { url?: { secret?: unknown } } | null)?.url?.secret; return typeof n === "string" ? [n] : []; });
    const keptSecretNames = (): readonly string[] => [...(options.adminSecrets?.reserved ?? []), ...(options.backup?.signing?.secretName === undefined ? [] : [options.backup.signing.secretName]), ...transferSecretNames];
    const backupConfig = options.backup === undefined ? undefined : BackupConfigService.withEpoch(storage, epoch, backupClock, keptSecretNames);
    const backupEncryptionSetting = options.backup === undefined ? undefined : BackupEncryptionSettingService.withEpoch(storage, epoch, { ...backupClock, keyringConfigured: backupEncryption !== undefined, carriesSecrets: backupSecrets !== undefined, ...(backupEncryption === undefined ? {} : { enableProof: () => backupEncryption!.recoveryProofFresh() ? undefined : "turning backup encryption back on needs a proof that the recovery file still opens the backup key, as at setup: run backup.encryption.verify with the recovery method (the file put on the host for the moment), then switch it on again" }) });
    // The owner's backup scope (card K01d): which bulk records the manual and scheduled backups leave out. Off until the owner sets it.
    const backupScope = options.backup === undefined ? undefined : BackupScopeSettingService.withEpoch(storage, epoch, backupClock);
    // An installation that has made encrypted backups does not quietly go plain because the configuration lost its keyring: that needs the owner's recorded switch-off (card K01b3).
    if (backupEncryption === undefined && backupEncryptionSetting !== undefined && await BackupKeyPinService.withEpoch(storage, epoch).hasPin() && (await backupEncryptionSetting.effective()).enabled) {
      throw new Error("this installation has made encrypted backups, but the configuration no longer names a keyring file; no plain backup is made. Restore the keyring option, or have the owner switch backup encryption off (backup.encryption.set) first.");
    }
    // An installation that has signed backups does not quietly go unsigned (and its restores unchecked) because the configuration lost the signing option (card K01b3).
    if (options.backup !== undefined && options.backup.signing === undefined && await BackupSigningService.hasRecord(storage)) {
      throw new Error("this installation signs its backups, but the configuration no longer gives the signing key's secret store; no unsigned backup is made and no restore goes unchecked. Restore the signing option.");
    }
    const backupSigning = options.backup?.signing === undefined ? undefined : BackupSigningService.withEpoch(storage, epoch, options.backup.signing.store, { ...backupClock, ...(options.backup.signing.secretName === undefined ? {} : { secretName: options.backup.signing.secretName }) });
    if (backupSigning !== undefined) {
      const signing = await backupSigning.ensure();
      print(signing.first ? `Backups are signed; the signing key (${signing.keyId.slice(0, 16)}) is made and its public half recorded. Save the public key off this machine (backup.signing.status).` : signing.changed ? `Warning: the signing key in the secret store is not the one last recorded; it is now recorded as a new generation (${signing.keyId.slice(0, 16)}). If you did not change it, check the secret store.` : `Backups are signed (key ${signing.keyId.slice(0, 16)}).`);
    }
    if (backupEncryption !== undefined) {
      const initial = await backupEncryptionSetting!.initialize(madeEncryptedBefore);
      if (initial.created) print(`Backup encryption is on for ${initial.scope === "secrets" ? "secrets only (the secret values are sealed; the rest of a backup stays plain)" : "everything"}${madeEncryptedBefore ? ", as before" : ""}; the owner can change it by telling the chat.`);
      await backupEncryption.attachProofStore(BackupProofStore.withEpoch(storage, epoch));
      const pinned = await backupKeyPin!.check(backupEncryption.keyring);
      print(pinned.first ? `Backups are encrypted; the backup key (fingerprint ${pinned.fingerprint}) is now pinned to this installation.` : pinned.approved ? `The backup key was replaced with the one the owner approved (fingerprint ${pinned.fingerprint}).` : `Backups are encrypted (fingerprint ${pinned.fingerprint}).`);
      for (const warning of backupEncryption.warnings()) print(`Warning: ${warning}.`);
    }
    // Card F04k: the workspaces are the checkouts of the registered projects, so their file systems are checked at every start, not only for roots the caller listed. Registered checkouts exist only once the
    // storage is open, so the decision is made again with these problems added: refused unless the F04h override was given, and then audited with the rest.
    const roots = await checkoutRoots(storage, new Set((options.workspaceRoots ?? []).map((r) => resolve(r))));
    if (roots.length > 0) {
      const reports = await checkFilesystems(roots.map((path) => ({ role: "workspace" as const, path })), { platform: facts.platform, ...(options.filesystem === undefined ? {} : { detect: options.filesystem }) });
      filesystems.push(...reports);
      const extra = reports.flatMap((f) => (f.problem === undefined ? [] : [f.problem]));
      if (extra.length > 0) {
        try {
          const decided = decideStartup([...check.problems, ...extra], { allowUnsupported: override, host: check.host ?? host });
          for (const line of check.output.length === 0 ? decided.output : decided.output.filter((l) => extra.some((p) => l.includes(`${p.item}: found ${p.found}`)))) print(line);
          check = decided;
        } catch (error) {
          if (error instanceof UnsupportedEnvironmentError) print(error.message);
          throw error;
        }
      }
    }
    await recordHost(storage, epoch, check.host ?? host);
    await recordOverride(storage, epoch, check);
    const principals = PrincipalService.withEpoch(storage, epoch);
    const taskCredentials = TaskCredentialService.withEpoch(storage, epoch);
    const agreedLimits = AgreedLimitsSettingsService.withEpoch(storage, epoch);
    const chatSpend = ChatSpendService.withEpoch(storage, epoch);
    const grants = GrantService.withEpoch(storage, epoch, { agreedLimits: () => agreedLimits.effective() });
    const catalog = HarnessCatalog.of(options.harnesses ?? []);
    const contracts = ContractService.withEpoch(storage, epoch);
    // Card B06: optional agent work on NimbleNewt's own code (off by default). Its start gate is part of the attempt gate: no attempt starts in the NimbleNewt development project without an approved request.
    // Its third slice: the development project works only in a checkout of its own, apart from the folders this controller runs from (judged from the project's records against these, at every start).
    const ownCode = OwnCodeService.withEpoch(storage, epoch, { projects, checkout: { places: (projectId, limit) => resources.localPlaces(projectId, limit), guarded: installationGuards({ programRoot: programRoot(), runtime: dirname(process.execPath), ...(dataDirectory === undefined ? {} : { dataDirectory }), ...(options.storage.kind === "sqlite" ? { databaseFile: resolve(options.storage.path) } : {}), ...(stateDirectory === undefined ? {} : { stateDirectory }), ...(options.releases === undefined ? {} : { releaseRoot: options.releases.root, ...(options.releases.incoming === undefined ? {} : { releaseIncoming: options.releases.incoming }) }), ...(options.artifacts === undefined ? {} : { artifactDirectory: resolve(options.artifacts.directory) }), ...(options.backup === undefined ? {} : { backupDirectory: resolve(options.backup.directory) }), ...ownCodeExtraGuards(options) }) } });
    const ownCodeLaunchActor = { id: "service:owncode-launch", kind: "service", name: "owncode-launch", grants: [] } as unknown as Principal;
    const ownCodeLaunch = OwnCodeLaunchService.withEpoch(storage, epoch, {
      verifyDisposableEnvironment: async (by, env) => { await environments.verify(by, { agentId: env.agentId, revision: env.revision, observed: {} }); },
      onActivity: async (e) => { await activity.record(ownCodeLaunchActor, { commandId: e.commandId, taskId: e.taskId, kind: "lifecycle", summary: e.summary, manifest: { refs: [{ kind: "owncode-launch", id: e.proposalId }] }, outcome: "confirmed" } as never); },
    });
    const assignments = AssignmentService.withEpoch(storage, epoch, projects, { attemptGate: async (taskId, harness) => catalog.checkAttempt(await contracts.recoveryOf(taskId), harness) ?? (await ownCode.checkAttempt(taskId)) });
    const waits = WaitService.withEpoch(storage, epoch, assignments);
    const desks = DeskService.withEpoch(storage, epoch);
    const histories = HistoryService.withEpoch(storage, epoch);
    const retrieval = RetrievalService.withEpoch(storage, epoch, desks, histories);
    const inquiries = InquiryService.withEpoch(storage, epoch, { histories, retrieval, waits, assignments });
    const agents = AgentService.withEpoch(storage, epoch);
    await agents.seedStandardRoles(); // the standard role templates exist on a new installation (card H11b)
    // Card L01: the pause gates supply the availability the conversations and the reviews consult, so a paused agent's messages are queued and a paused reviewer is skipped; whatever else the lifecycle reports (suspended, stopped) comes through `options.availability`.
    // Card M04h: unless the embedding application supplies its own wake path, the controller is the host for the owner's meeting wake: an agent a finished stop holds reports stopped (not paused) and available for the one open meeting it was woken for.
    let wakeHost: MeetingWakeHost | undefined;
    const pauses = PauseService.withEpoch(storage, epoch, { waits }, { ...(options.availability === undefined ? {} : { otherAvailability: options.availability }), ...(options.meetingWake !== undefined ? {} : { pausedAvailability: (p: string, o?: { readonly meetingWake?: boolean }) => wakeHost?.availability(p, o) ?? Promise.resolve(undefined) }) });
    // Suspected stalls: a task under a pause is assessed as paused, never as stalled (card L01).
    // The routing table is refused unless the coordinator, the safety supervisor and every other role in it have a valid fallback list (card R04).
    const routing = RoutingService.withEpoch(storage, epoch, {}, {});
    const setupReadiness = SetupReadinessService.withEpoch(storage, epoch, { startedAt: new Date().toISOString() }); // the local host setting is recorded on the system clock
    const setupProviders = SetupProviderService.withEpoch(storage, epoch, {}, {}, keptSecretNames);
    const localHost = LocalHostSettingService.withEpoch(storage, epoch);
    // A speed given in the start options wins; otherwise the reading speed a route declares in the routing table is used until the route has been measured (card V01c).
    const declaredSpeed: NonNullable<StartOptions["stall"]>["declaredSpeed"] = async (route, hostId) => {
      const given = options.stall?.declaredSpeed === undefined ? undefined : await options.stall.declaredSpeed(route, hostId);
      if (given?.readTokensPerSecond !== undefined) return given;
      const entry = (await routing.get())?.routes[route];
      return entry?.readTokensPerSecond === undefined ? undefined : { readTokensPerSecond: entry.readTokensPerSecond };
    };
    // Card B02: what the controller sees go wrong or get put right (a denied request, a failed review, a stall confirmed as a failure and its later recovery) is kept as an observation, deduplicated by the record it comes from and limited per project and hour; a failure to record one never touches the event.
    const observations = ObservationService.withEpoch(storage, epoch);
    const observing = { id: "service:observations", kind: "service", name: "observations", grants: [] } as unknown as Principal;
    const observe = async (command: Parameters<ObservationService["record"]>[1]): Promise<void> => { try { await observations.record(observing, command); } catch (error) { options.onInternalError?.(error); } };
    // Card B02, second slice: a stall concern confirmed as a failure, and its recovery, each observed once per episode of the concern (the event names the stage and the episode).
    const observeConcern = async (e: ConcernEvent): Promise<void> => {
      const what = e.kind.replace("_", " ");
      const steps = e.steps.length === 0 ? "" : ` after ${e.steps.length} recovery step(s) (${e.steps.join(", ")})`;
      const event = `${e.stage}.${e.episode}`;
      await observe(e.stage === "confirmed"
        ? { commandId: `obs-stall:${e.concernId}:${event}`, kind: "failure", summary: `${e.by ?? "someone"} confirmed that task ${e.taskId} is stalled (${what}).`, detail: e.reason, sources: [{ kind: "stall-concern", id: e.concernId, event }] }
        : { commandId: `obs-stall:${e.concernId}:${event}`, kind: "recovery", summary: `Task ${e.taskId} recovered from a ${what} stall${steps}.`, detail: e.reason, sources: [{ kind: "stall-concern", id: e.concernId, event }] });
    };
    // How long an undecided concern waits at each level of the supervisor ladder: the owner's setting, else the installation's `stall.escalateAfterMs`, else 24 hours (owner decision 2026-10-30, supervisor ladder).
    const escalationLadder = EscalationLadderService.withEpoch(storage, epoch);
    // The recovery action ladder (card V02c): its effects are bound below, once the services they use are built.
    const recoveryLadder = RecoveryLadderService.withEpoch(storage, epoch);
    let recoveryRun: RecoveryEffects | undefined;
    // The automatic recovery steps (card V02c) run in the dispatcher's tick (loop `recovery.auto-step`) and judge "no answer in time" by the stall service's clock, which is the dispatcher's unless one is given for stall detection.
    const stallClock = options.stall?.clock ?? options.dispatch?.clock;
    const stall = StallService.withEpoch(storage, epoch, assignments, waits, { ...(options.stall ?? {}), ...(stallClock === undefined ? {} : { clock: stallClock }), onConcern: observeConcern, recoveryPolicy: () => recoveryLadder.policy(), recoveryEffects: { run: (action, ctx) => (recoveryRun ?? (() => { throw new DomainError("unavailable", "recovery steps are not available yet"); })()).run(action, ctx), unavailable: (action, ctx) => (recoveryRun?.unavailable?.(action, ctx) ?? Promise.resolve(undefined)) }, ladderHours: () => escalationLadder.hours(), ladderDamaged: async (n) => { await notifications.emitFromController({ commandId: n.id, kind: "maintenance", level: "needs-you", ref: { kind: "principal", id: "dispatcher" }, detail: n.detail }); }, declaredSpeed, isPaused: (taskId) => pauses.isPaused(taskId) });
    // Durable job records (card T07): a permitted background job's result goes to the pause service; no MCP connection check is bound until an MCP client exists, so no MCP operation is admitted.
    // The time a job or a review took is charged to its task by the dispatcher's budget service once that is built; a charge that fails is reported, and the job or review stands (card R05f).
    const charged = async (usage: { commandId: string; activity: "review" | "background-job"; taskId: string; agentId?: string; computeMs: number }): Promise<void> => { try { await dispatch?.chargeUse(usage); } catch (error) { options.onInternalError?.(error); } };
    // Card T07b: the dispatcher's principal is the job host (it runs agents' jobs here and decides the live ones at start); a stop asked for any job reaches the process that runs it here; an MCP operation is admitted only on an approved server.
    const mcpForJobs = McpService.withEpoch(storage, epoch);
    const jobs = JobService.withEpoch(storage, epoch, { pauses }, { host: DISPATCHER_PRINCIPAL, connections: { usable: (serverId) => mcpForJobs.usable(serverId) }, onCancel: (jobId, force) => { void jobRuns?.stop(jobId, force).catch((error: unknown) => options.onInternalError?.(error)); }, background: (principal, request) => pauses.recordFinishedJob(principal, request), longRunningGate: createMeetingGate({ attendance: () => (dispatch === undefined ? undefined : { service: dispatch.attendance, by: dispatch.principal }), ownerOf: async (taskId) => { const owner = (await assignments.getAssignment(taskId))?.owner; return owner?.kind === "agent" ? `agent:${owner.id}` : undefined; } }), longRunningLocks: async () => (dispatch === undefined ? [] : dispatch.attendance.meetingLocks()), onUsage: (u) => charged({ commandId: u.commandId, activity: "background-job", taskId: u.taskId, computeMs: u.computeMs }), wakes: true });
    // The reviewer's host is the one its running attempt is on, or the host a moved attempt is pinned to (known once the dispatcher is built); without one, or when the lookup fails, the host is not judged.
    // Card B03: versioned lessons, their links and evidence; the outcomes are told to the proposers by the dispatcher's loop (dispatch-compose), which has the notices.
    const lessons = LessonService.withEpoch(storage, epoch);
    // Card B04: bounded baseline experiments (pinned criteria, runs in disposable environments, saved results); nothing here spends or launches anything.
    // A run's environment is checked against A08's revisions (slice 2); the environment service is made further down, and this is only called once requests are served.
    const experiments = ExperimentService.withEpoch(storage, epoch, { environments: { verify: (by, ref) => environments.verify(by, ref) } });
    // Card B05 (first slice): adoption of what an improved experiment tried, after an independent review under a grant already held, and its withdrawal when monitoring shows a regression. A tool is
    // looked up in the catalog as the reviewer sees it (made further down; only called once requests are served); adopting never publishes, installs or grants anything.
    // Card B05, affected-work slice: after a withdrawal the controller reads the project's tool run records (with history.read, as itself), tells each unfinished task that ran the withdrawn version in its
    // activity, and tells the owner once with a Notice. The services are looked up when a look runs (after start), so their order here does not matter.
    const adoptionLooker = { id: "service:adoption-looks", kind: "service", name: "adoption-looks", asOf: "2026-01-01T00:00:00.000Z", grants: [{ action: "history.read", project: "*" }] } as unknown as Principal;
    const adoptions = AdoptionService.withEpoch(storage, epoch, { tools: { get: (by, name, version) => catalogService.get(by, name, version), standingOf: (name, version) => catalogService.standingOf(name, version) }, looks: {
      usage: (projectId, after, limit) => catalogService.usage(adoptionLooker, { projectId, limit, ...(after === undefined ? {} : { after }) }),
      paused: (taskId) => pauses.isPaused(taskId),
      tell: async (taskId, commandId, summary, adoptionId) => { await activity.record(adoptionLooker, { commandId, taskId, kind: "lifecycle", summary, manifest: { refs: [{ kind: "adoption", id: adoptionId }] }, outcome: "confirmed" } as never); },
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "notice", ref: { kind: "adoption", id: n.adoptionId }, projectId: n.projectId, detail: n.detail }); },
    } });
    const reviews = ReviewService.withEpoch(storage, epoch, {
      onDecided: async (e) => { if (e.verdict === "deny") await observe({ commandId: `obs-deny:${e.requestId}`, kind: "correction", summary: `${e.decidedBy} denied a request to use ${e.tool} on task ${e.taskId}.`, detail: e.reason, sources: [{ kind: "review", id: e.requestId }] }); await activity.record({ id: "service:reviews", kind: "service", name: "reviews", grants: [] } as Principal, { commandId: `rev-act:${e.requestId}:${e.verdict}`, taskId: e.taskId, kind: "approval", summary: `${e.decidedBy} ${e.verdict === "allow" ? "approved" : "denied"} ${e.tool}: ${e.reason}`, manifest: { refs: [{ kind: "review", id: e.requestId }] }, outcome: "confirmed" } as never); },
      onApprovalStall: async (e) => { await observe({ commandId: `obs-stall:${e.requestId}:${e.stage}`, kind: "approval-stall", summary: `Approval for ${e.tool} on task ${e.taskId} stalled (${e.stage}).`, detail: e.reason, sources: [{ kind: "review", id: e.requestId }] }); },
      onRedundantPrompt: async (e) => { await observe({ commandId: `obs-redundant:${e.requestId}`, kind: "redundant-prompt", summary: `${e.requester} asked again for ${e.tool} on task ${e.taskId}, already covered by ${e.clearedBy}.`, sources: [{ kind: "review", id: e.clearedBy }] }); },
      onUsage: (u) => charged({ commandId: u.commandId, activity: "review", taskId: u.taskId, agentId: u.agentId, computeMs: u.computeMs }), availability: pauses.workAvailability /* a meeting wake does not make a stopped agent a reviewer (card M04h) */, reviewerHost: async (principalId) => { try { return await dispatch?.hostOfAgent(principalId); } catch { return undefined; } } });
    const graph = WaitGraphService.withEpoch(storage, epoch, contracts, BlockerService.withEpoch(storage, epoch), { extraEdges: (projectId, tasks) => reviews.waitEdges(projectId, tasks) });

    // Where local-only data may go: the owner's setting over the approval profile's default, consulted at every placement on a remote host unless the operator gave a placement policy of their own (card H07c).
    const placement = PlacementSettingsService.withEpoch(storage, epoch);
    // A move of an attempt (the owner's, or the quiet-host pass's) judges the data location by the same setting when the controller supplies the placement policy and the operator gave no relocation policy: a host the owner lets hold local-only data at a placement may hold it after a move.
    const reconnectSettings = ReconnectSettingsService.withEpoch(storage, epoch);
    const reconnect = { get: (by: Principal) => reconnectSettings.get(by), set: (owner: Principal, command: Parameters<typeof reconnectSettings.set>[1]) => reconnectSettings.set(owner, command), decideReaccept: (owner: Principal, command: never) => { if (owner.kind !== "owner") throw new DomainError("forbidden", `${owner.id} may not decide on taking an attempt up again`); if (dispatch?.remote === undefined) throw new DomainError("unavailable", "remote workers are not running"); return dispatch.remote.decideReaccept(owner, command); }, pending: (owner: Principal, page: { after?: string; limit?: number }) => { if (owner.kind !== "owner") throw new DomainError("forbidden", `${owner.id} may not list the attempts waiting for a decision`); if (dispatch?.remote === undefined) throw new DomainError("unavailable", "remote workers are not running"); return dispatch.remote.pending(owner, page); } };
    const withPlacement = <T extends NonNullable<StartOptions["dispatch"]>>(dispatch: T): T => (dispatch?.remote === undefined || (dispatch.remote.placementPolicy !== undefined && dispatch.remote.reaccept !== undefined && dispatch.remote.patienceMs !== undefined && dispatch.remote.confirmWindowMs !== undefined) ? dispatch : Object.create(dispatch, { remote: { value: { ...dispatch.remote, ...(dispatch.remote.placementPolicy === undefined ? { placementPolicy: placement.policy(), ...(dispatch.remote.relocationPolicy === undefined ? { relocationPolicy: async () => ({ dataHosts: [...((await placement.policy()()).dataHosts ?? [])] }) } : {}) } : {}), ...(dispatch.remote.reaccept === undefined ? { reaccept: () => reconnectSettings.effective() } : {}), ...(dispatch.remote.patienceMs === undefined ? { patienceMs: () => reconnectSettings.patienceMs() } : {}), ...(dispatch.remote.confirmWindowMs === undefined ? { confirmWindowMs: () => reconnectSettings.confirmWindowMs() } : {}) }, enumerable: true } }) as T); // not a spread: the options are read when the dispatcher is built, not here
    // A change of the owner's P/PC allocation lets waiting work in at once through an admission sweep (card B01), like a change of the caps; the sweep is bound once admission exists below.
    let allocationChanged: ((revision: number) => Promise<void>) | undefined;
    const configuration = ConfigurationService.withEpoch(storage, epoch, { routing, settings: MEETING_SETTINGS, onChanged: async (c) => { if (c.layer === "installation" && c.keys.some((k) => (BALANCE_KEYS as readonly string[]).includes(k))) await allocationChanged?.(c.revision); } });
    const conversations = ConversationService.withEpoch(storage, epoch, { availability: pauses.availability });
    const resources = ProjectResourceService.withEpoch(storage, epoch);
    const plans = ProjectPlanService.withEpoch(storage, epoch);
    const responsibilities = ResponsibilityService.withEpoch(storage, epoch);
    const responsibilityChecks = ResponsibilityChecks.withEpoch(storage, epoch, responsibilities);
    const incidents = IncidentService.withEpoch(storage, epoch, responsibilities);
    const leases = MaintenanceLeaseService.withEpoch(storage, epoch, responsibilities, incidents);
    const coverageSettings = CoverageSettingsService.withEpoch(storage, epoch);
    const coverage = CoverageService.withEpoch(storage, epoch, coverageSettings);
    // Events wake responsibilities, due checks become observations or bounded tasks, and the times nothing was watching are kept (card P04f).
    // The routes an answering agent's calls can reach, from its default routing profile (T3): a provider outage is listed for a responsibility only when its agent can use that route, account or endpoint (unknown: listed).
    const gapReader = { id: "service:coverage-gaps", kind: "owner", name: "coverage-gaps", grants: [] } as unknown as Principal;
    // A check runs as a dispatched task, whose route comes from the task's difficulty profile (not from the agent), so every route an execution profile can lead to counts as reachable; a custom route resolver is not known (T3 review).
    const executionProfiles = DifficultyService.withEpoch(storage, epoch, routing, contracts);
    const coverageGaps = CoverageGapService.withEpoch(storage, epoch, { routesOf: async (ownerId) => {
      if (options.dispatch?.route !== undefined) return undefined;
      const agent = await agents.get(gapReader, ownerId.startsWith("agent:") ? ownerId.slice("agent:".length) : ownerId);
      const table = await routing.get();
      if (agent === undefined || table === undefined || cutoverLive === undefined) return undefined;
      const dispatched = dispatchRoutesOf(await executionProfiles.profiles(gapReader), table.profiles);
      const topology = await cutoverLive.topology();
      return routeUseOf(agent, table.profiles, (route) => { const t = targetOf(topology, route); return { canonical: t.canonical, account: t.account, endpoint: t.endpoint }; }, { dispatched, tableRoutes: Object.keys(table.routes) });
    } });
    const checkSettings = CheckRunSettingsService.withEpoch(storage, epoch);
    const eventChecks = ResponsibilityEventChecks.withEpoch(storage, epoch, { responsibilities, checks: responsibilityChecks, events: EventService.withEpoch(storage, epoch), gaps: coverageGaps });
    // The owner's HTTP probes (card P04i): a responsibility with one has its due checks taken by the controller itself, with no agent; the request runs apart from the pass and its answer is taken on a later one.
    // Only the primary controller asks (a controller another start took the database from sends nothing), and closing ends the requests out.
    const checkProbes = ResponsibilityProbeService.withEpoch(storage, epoch);
    // `probeStop` (the requests' stop) is made before the start's `try`, so the shared shutdown (`stopAll`) ends the requests out in close() and in a failed start.
    const checkRun = CheckRunService.withEpoch(storage, epoch, { responsibilities, checks: responsibilityChecks, incidents, settings: checkSettings, projects, assignments, probe: httpCheckProbe({ setting: (id) => checkProbes.setting(id), primary: async () => (await storage.currentEpoch()) === epoch, signal: probeStop.signal }) });
    // Questions to the owner (card U12): agents ask through the API, the owner sees and answers them; the owner is told through the notifications.
    // The plain 09:00 digest gives way to scheduled stand-ups (card U11d) when they carry every decision it would tell: the active stand-ups of live projects. The stand-up service starts with the dispatcher; until then, or when it fails, none is known and the owner is told.
    const standupProjects = async (): Promise<ReadonlySet<string>> => {
      const live = dispatch?.standups as unknown as { activeProjects?: () => Promise<ReadonlySet<string>> } | undefined;
      if (live?.activeProjects === undefined) return new Set();
      return live.activeProjects();
    };
    // The critical path the owner marked (card U11d, "U11f"): ranks the Needs-you view and the digest and is watched for the Urgent trigger.
    const critical = CriticalPathService.withEpoch(storage, epoch, { edges: (projectId) => contracts.activeEdges(projectId), ...(options.notifications?.clock === undefined ? {} : { clock: options.notifications.clock }) });
    const notifications = NotificationService.withEpoch(storage, epoch, { standupProjects, holdsUp: () => critical.holdsUp(), timeZone: async () => { const v = await configuration.installationValue("meeting.timeZone"); return typeof v === "string" ? v : undefined; }, ...(options.notifications?.channels === undefined ? {} : { channels: options.notifications.channels }), ...(options.notifications?.clock === undefined ? {} : { clock: options.notifications.clock }) });
    const messages = AgentMessageService.withEpoch(storage, epoch, {
      onSent: async (e) => { await activity.record({ id: "service:messages", kind: "service", name: "messages", grants: [] } as Principal, { commandId: `msg-act:${e.messageId}`, taskId: e.taskId, kind: e.ownerSent ? "owner-message" : "agent-message", summary: `${e.sender} sent ${e.to} a ${e.class} message: ${e.purpose}`, manifest: { refs: [{ kind: "agent-message", id: e.messageId }] }, outcome: "dispatched" } as never); },
      availability: pauses.availability, taskPaused: (t) => pauses.isPaused(t), guard: (t) => pauses.guard(t), waits, assignments, inquiries, notifications });
    // Card U09b: a side line of work is a lane in the task's replay. Each change of a branch is a step on the lane named by the branch ID, written by the controller (a service identity), so the replay verifies the lane against the branch registry.
    const branches = ContextBranchService.withEpoch(storage, epoch, { histories, retrieval, onChange: async (e) => {
      const words = e.what === "opened" ? "was opened from this task" : e.what === "suspended" ? "was set aside" : e.what === "restored" ? "was brought back" : e.what === "redirected" ? "now returns somewhere else" : "finished and the work went back";
      const purpose = e.what === "opened" ? ((await storage.getAggregate({ kind: "context-branch", id: e.branchId }))?.body as { purpose?: unknown } | undefined)?.purpose : undefined;
      await activity.record({ id: "service:branches", kind: "service", name: "branches", grants: [] } as Principal, { commandId: `brn-act:${createHash("sha256").update(`${e.key}|${e.what}`).digest("hex").slice(0, 40)}`, taskId: e.taskId, kind: "branch", summary: `A side line of work ${e.branchId} ${words}${typeof purpose === "string" ? `: ${purpose}` : ""}.`, branch: e.branchId, manifest: { refs: [{ kind: "context-branch", id: e.branchId }] }, outcome: "confirmed" } as never);
    } });
    // Decisions recorded here block the next action of affected tasks through the stored guard; interrupting a generation already running is the dispatcher's own instance of the service (card C08b).
    let qaReview: QaReviewService | undefined; // set where the QA evidence service is made (card Q02, review policy)
    let qaForDecisions: QaEvidenceService | undefined; // set where the QA service is made; read when a decision change reaches a task (card Q02)
    // One hook for the API's decision service and the dispatcher's (which finishes a pass the API left pending): a QA fault goes to the internal-fault sink, never to the decision.
    const qaDecisionHook = decisionChangeHook(() => qaForDecisions, options.onInternalError);
    const decisions = DecisionService.withEpoch(storage, epoch, { events: EventService.withEpoch(storage, epoch), effects: EffectService.withEpoch(storage, epoch, assignments), taskReached: qaDecisionHook });
    // A new request for more budget tells the owner when it is addressed to them (card R05c). Only the controller's own facts go in the notice, never the requester's words.
    const notifyAggregate: NotifyAggregate = async (n) => { await notifications.emitFromController({ commandId: `bgt-agg-${n.noticeId}`, kind: "maintenance", level: "needs-you", ref: { kind: "budget-aggregate", id: n.noticeId }, detail: `${n.text.slice(0, 400)} Change it with budget.aggregate.set.` }); };
    const budgets = BudgetService.withEpoch(storage, epoch, { agreedLimits: () => agreedLimits.effective(), notifyAggregate, notify: async (n) => { if (n.to === "owner") await notifications.emitFromController({ commandId: `bgt-req-${n.requestId}`, kind: "maintenance", level: "needs-you", ref: { kind: "budget-request", id: n.requestId }, detail: `${n.requestedBy} asked for more budget for task ${n.taskId} (${n.costMicros} millionths, ${n.computeMs} ms of compute). Decide it with budget.decide.` }); else if (n.to.startsWith("agent:")) { const { purpose, text } = holderNotice(n); await messages.noticeFromController({ commandId: `bgt-hold-${n.requestId}`, taskId: n.parentTaskId ?? n.taskId, to: n.to, purpose, text, admit: "budget.manage" }); } } });
    // Event watches (card H13): an agent's watch on a stream, its handling attempts and the failed queue, which the status answers and the state API read.
    const watchService = WatchService.withEpoch(storage, epoch, { events: EventService.withEpoch(storage, epoch), inbox: InboxService.withEpoch(storage, epoch, assignments), assignments, projects });
    // A schedule that names no zone uses the owner's `meeting.timeZone` setting (card M01c).
    const invitationInbox = InvitationInbox.withEpoch(storage, epoch);
    const meetingLead = async (): Promise<number> => { const v = await configuration.installationValue("meeting.leadMinutes"); return typeof v === "number" ? v : MEETING_LIMITS.leadDefault; };
    const meetings = MeetingService.withEpoch(storage, epoch, { inquiries }, { ...(options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock }) /* the meeting service creates the occurrences the dispatcher's attendance looks for, so both read one clock */, availability: pauses.availability, leadMinutes: meetingLead, ownerTimeZone: async () => { const v = await configuration.installationValue("meeting.timeZone"); return typeof v === "string" ? v : undefined; } });
    // The host's workspace port is reached only through this closure, which the dispatch composer fills in (card H12m): there is no other way to it from outside the workspace service.
    let workspacePort: ((taskId: string) => Promise<WorkspacePort | undefined>) | undefined;
    // The integrator leases of landing (card P10), on the controller's own clock (the one the meetings and the dispatcher read). A landing is made only under the project's lease on the landing branch the owner's policy names.
    const integratorLeases = IntegratorLeaseService.withEpoch(storage, epoch, { ...(options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock }) });
    const landingBranchOf = landingPolicyFrom(configuration, (projectId) => branchSettings.landingOf(projectId));
    // The wake (card P10b) is made below, once the capacity view it reads exists; the lease door, the pool and the workspace service ask it what a landing task's own credential reaches (`landingReach`).
    let integratorWakeRef: IntegratorWake | undefined;
    const landingReach = async (by: Principal) => (integratorWakeRef === undefined ? undefined : integratorWakeRef.landingReach(by));
    const integratorLeaseOps = new IntegratorLeaseOps(integratorLeases, {
      landingReach,
      activeAgent: async (agentId) => { const p = await principals.get(`agent:${agentId}`); return p !== undefined && p.kind === "agent" && p.state === "active"; },
      landingBranch: async (call) => (await landingBranchOf(call)).branch,
      onForcedRelease: async (_by, l, why) => { await activity.record({ id: "service:integrator-leases", kind: "service", name: "integrator-leases", grants: [] } as Principal, { commandId: `lease-force:${l.leaseId}:${l.fence}`, taskId: l.taskId, kind: "ownership", summary: why === "owner" ? `The owner took the integrator lease of branch ${l.branch} away from ${l.holder} (fence ${l.fence}).` : `The integrator lease of branch ${l.branch} held by ${l.holder} (fence ${l.fence}) was ended because ${l.holder} is no longer an active agent.`, manifest: { refs: [{ kind: "task", id: l.taskId }] }, outcome: "confirmed" } as never); },
    });
    // The landing queue of each project's landing branch (card P10): approved code submissions wait there oldest first, and a landing lands only the oldest, exactly its approved base and tree.
    const landingQueue = LandingQueueService.withEpoch(storage, epoch, { ...(options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock }) });
    // The integrators' pool across projects (card P10b): a free integrator takes the lease of the landing branch whose queued work waited longest, among the projects it may land on, through the lease door above.
    const integratorPool = new IntegratorPool(integratorLeases, integratorLeaseOps, landingQueue, {
      landingReach,
      landingBranch: async (call) => (await landingBranchOf(call)).branch,
      activeAgent: async (agentId) => { const p = await principals.get(`agent:${agentId}`); return p !== undefined && p.kind === "agent" && p.state === "active"; },
    });
    // Who can land a landing branch now (card P10b): the owner's landing_queue view says why approved work waits when no integrator is free. Read-only, the pool's own rule, on the same lease clock.
    // The wake (card P10b): it is read by the capacity view (an integrator woken for a landing is busy, and the branch shows it), and it judges who is free through that same view, so it is bound after both exist.
    const integratorCapacity = new IntegratorCapacity(integratorLeases, { agents: () => integratorCandidateIds(storage), principal: (id) => principals.current(id), wakes: () => integratorWakeRef!.now(), assignmentOf: (taskId) => assignments.getAssignment(taskId) });
    // A free integrator is woken for a landing branch with approved work and no live lease (card P10b): a landing task assigned to it, which the dispatcher admits in a `landing` place with its budget held on the work's task.
    const integratorWake = IntegratorWake.withEpoch(storage, epoch, {
      queue: landingQueue, leases: integratorLeases, capacity: integratorCapacity, projects, assignments,
      landingBranch: async (call) => (await landingBranchOf(call)).branch,
      activeAgent: async (agentId) => { const p = await principals.get(`agent:${agentId}`); return p !== undefined && p.kind === "agent" && p.state === "active"; },
    }, { ...(options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock }) });
    integratorWakeRef = integratorWake;
    // The landing gate's required checks (card P09), with those the project's review policy adds for the task (card Q02). One function for the gate and the queue, so they cannot disagree.
    const landingRequiredChecks = async (projectId: string, taskId?: string): Promise<readonly LandingCheck[]> => { const base = (await integration.effective(projectId)).requiredChecks; const extra = qaReview === undefined ? [] : await qaReview.landingChecks(projectId, taskId); return withPolicyChecks(base, extra); };
    const landingQueueOps = new LandingQueueOps(landingQueue, {
      approvalOf: (submissionId) => submissions.approvalOf(submissionId),
      // Card Q02 (second review): a carried approval is queued only where the landing gate's review check proves it (the host computes the reviewed earlier submission's own patch).
      reviewChecked: async (projectId, taskId) => (await landingRequiredChecks(projectId, taskId)).includes("review"),
      landingBranch: async (call) => (await landingBranchOf(call)).branch,
      projectOfTask: (taskId) => integratorLeases.projectOfTask(taskId),
      // Reservations and escalation (card P10): the project's refresh-round cap; the director (each director of the project, in its inbox) and the owner are told, the owner as needs-you when the project has no director.
      refreshCap: async (projectId) => (await integration.effective(projectId)).refreshRounds,
      // Card P10 with Q04: work returned to its author because it overlapped landed files counts as a repair cycle, against the project's `review.repairCycles`; the task's holder is told in its inbox while it is active.
      repairCycles: async (projectId) => { const v = (await configuration.projectValues([DEFECT_CYCLE_SETTING], projectId))[DEFECT_CYCLE_SETTING]; return typeof v === "number" ? v : DEFECT_CYCLE_DEFAULT; },
      tell: async (n) => { await messages.noticeFromController({ commandId: n.commandId, taskId: n.taskId, to: n.to.startsWith("agent:") ? n.to : `agent:${n.to}`, purpose: n.purpose ?? "your approved work was returned: it overlaps work that landed", text: n.text }); },
      activeAgent: async (agentId) => { const p = await principals.get(`agent:${agentId}`); return p !== undefined && p.kind === "agent" && p.state === "active"; },
      isDirector: async (by, projectId) => { const now = new Date().toISOString(); return by.kind === "agent" && (await agents.directorsOf(projectId, now)).includes(by.id); },
      // Card P10 (hand-off): the task's holder now answers for its queued work; the submitter only while nobody else holds the task.
      holderOf: async (taskId) => { const a = await assignments.getAssignment(taskId); return a?.state === "assigned" ? a.owner : undefined; },
      // Card P10 (ninth slice): a take-out judges the holder on the assignment record inside the queue's own write.
      holderRecord: { refOf: (taskId) => ({ kind: "assignment", id: assignmentIdOf(taskId) }), ownerOf: (body) => { const a = body as unknown as { state?: string; owner?: Owner }; return a.state === "assigned" ? a.owner : undefined; } },
      escalate: async (n) => {
        // A move to the back (card P10, twelfth slice review) is its own notice ("landing-move"), and so is the release of a reserved place ("landing-release", second review): on the task's record either would be
        // merged into an open item about the same task (the hold escalation, which needs the owner when no director could be told), replacing that item's text with "nothing is needed from you" while it still needs the owner.
        const directors = await agents.directorsOf(n.projectId, new Date().toISOString());
        // Only a director that was actually told counts: when none could be (none in the project, or none can receive notices about this task), the owner is asked to decide.
        let toldDirectors = 0;
        for (const d of directors) { try { await messages.noticeFromController({ commandId: `${n.commandId}:${d}`.slice(0, 120), taskId: n.taskId, to: d, purpose: n.why === "released" ? "a reserved place in the landing queue was released" : n.why === "deferred" ? "an approved first place in the landing queue was moved to the back" : "the landing queue needs the director's decision", text: n.text }); toldDirectors++; } catch { /* the owner is still told */ } }
        await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: toldDirectors === 0 && n.why !== "released" && n.why !== "deferred" ? "needs-you" : "notice", ref: n.why === "deferred" ? { kind: "landing-move", id: n.taskId } : n.why === "released" ? { kind: "landing-release", id: n.taskId } : { kind: "task", id: n.taskId }, projectId: n.projectId, detail: n.why === "released" ? `Landing queue of ${n.branch.slice(0, 40)}: task ${n.taskId}'s reserved place was released after waiting too long for approved work, so the others land. Nothing is needed from you.`.slice(0, 200) : n.why === "deferred" ? `Landing queue of ${n.branch.slice(0, 40)}: task ${n.taskId}'s approved work had been first for a day without landing, so it was moved to the back and the others can land. Nothing was removed; nothing is needed from you.`.slice(0, 200) : `Landing queue of ${n.branch.slice(0, 40)} waits on task ${n.taskId} (${n.why === "front" ? "first for too long" : n.why === "round" ? "stale again after its reserved place" : n.why === "returns" ? "its work overlapped landed files again, at the repair-cycle limit" : "returned work, nobody holds the task"}). ${toldDirectors === 0 ? "No director could be told: you decide, or take it out." : "The director was told."}`.slice(0, 200) });
      },
    });
    const workspaceOps = WorkspaceOpService.withEpoch(storage, epoch, {
      landingReach,
      landingQueue: { check: (by, call) => landingQueueOps.checkLanding(by, call), landedChanges: (projectId, branch, submissionId) => landingQueueOps.landedChanges(projectId, branch, submissionId), returned: (call) => landingQueueOps.returned(call) },
      onRound: async (r) => { await landingQueueOps.afterRound(r); },
      landingLease: async (by, call) => {
        let branch: string | undefined;
        try { branch = (await landingBranchOf(call)).branch; } catch { throw new DomainError("unavailable", "the landing settings could not be read, so no lease can be matched to the landing branch; nothing was landed"); }
        return integratorLeaseOps.checkLanding(by, { ...call, branch });
      },
      // Card P10 (sixth slice): an integration writes the shared tree the landing branch's work lands in, so on a project with a landing branch it is made under that branch's lease (as a landing), by the owner,
      // while the branch's landing queue is empty. A project with no landing branch: as before.
      integrationGate: async (by, call) => {
        let branch: string | undefined;
        try { branch = (await landingBranchOf(call)).branch; } catch { throw new DomainError("unavailable", "the landing settings could not be read, so it is not known whether the integration needs the integrator lease; nothing was written"); }
        if (branch === undefined) return undefined;
        // Who may, and the queue, first (P10 sixth-slice review): an agent is told plainly that only the owner integrates here, not asked for a lease that would never let it.
        await landingQueueOps.checkIntegration(by, { taskId: call.taskId, projectId: call.projectId, branch });
        let lease: { leaseId: string; fence: number };
        try { lease = await integratorLeaseOps.checkLanding(by, { ...call, branch }); } catch (error) {
          if (error instanceof DomainError) throw new DomainError(error.code, `an integration writes the shared tree of landing branch ${branch.slice(0, 80)}, so it is made under that branch's integrator lease, as a landing is: ${error.message}`.slice(0, 600), error.field === undefined ? {} : { field: error.field });
          throw error;
        }
        return { branch, ...lease };
      },
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "needs-you", ref: { kind: "task", id: n.taskId }, detail: n.text }); },
      quiesce: { around: (scope, operation, run, after, tag, status) => dispatch === undefined ? run({ attempts: [] }) : dispatch.quiesce.around(scope, operation, run, after, tag, status) },
      portOf: async (taskId) => workspacePort?.(taskId),
      assignee: async (taskId) => { const a = await assignments.getAssignment(taskId); return a?.state === "assigned" ? a.owner?.id : undefined; },
      paused: (taskId) => pauses.isPaused(taskId),
      attemptOf: async (attemptId) => {
        if (dispatch === undefined) return undefined;
        const d = await dispatch.dispatcher.get(dispatch.principal, attemptId);
        return d === undefined ? undefined : { taskId: d.taskId, agentId: d.agentId, live: d.state !== "finished", ...(d.stopped === undefined ? {} : { stopped: true }) };
      },
      attempts: { live: async (taskId) => (await dispatch?.attemptControl.live(taskId)) ?? [], frozenReason: async (id) => dispatch?.attemptControl.frozenReason(id), release: async (id) => { await dispatch?.attemptControl.release(id); }, tell: async (id, text) => (await dispatch?.attemptControl.tell(id, text)) ?? false, stop: async (id, reason) => { await dispatch?.attemptControl.stop(id, reason); } },
      // Card H12o: a release may commit an approved submission; whether it is approved is the submissions' word (built below, reached only when a request is made).
      approvalOf: (submissionId) => submissions.approvalOf(submissionId),
      // Card P09: a landing is made only when the project's required checks (its integration policy) passed on the exact tree it would make; a refusal goes back to the author with the results.
      landingGate: (call) => landingGate.evaluate(call),
      // Card P09 (read-once windows): the judged records are read again as the very last step before the host is asked to land.
      landingRecheck: (record) => landingGate.recheck(record),
      tellAuthor: async (n) => { await messages.noticeFromController({ commandId: n.commandId, taskId: n.taskId, to: n.to.startsWith("agent:") ? n.to : `agent:${n.to}`, purpose: "your landing was refused by the required checks", text: n.text }); },
    });
    const landingGate = new LandingGate({
      // Card Q02 (review policy): a project whose policy says independent review gates completion also requires `review` and `qa` of the tasks in its scope.
      requiredChecks: landingRequiredChecks,
      tests: (taskId, authors) => contracts.landingTests(taskId, authors),
      approvalOf: (submissionId) => submissions.approvalOf(submissionId),
      // Card Q02 (review): the earlier submissions of the same claimed patch, so the host computes the real patch of each before a carried verdict or QA evidence counts.
      samePatch: (submissionId) => submissions.carriedSources(submissionId),
      // Card P09: the `qa` check reads the submission's QA gate (independent evidence, as the owner would).
      qaGate: async (submissionId) => landingQaGate(qaEvidence)(submissionId),
      // Card P09 (fourth slice): the `docs` check reads the documents describing the task that are not yet verified against the submission's code (read only).
      docsGate: async (taskId, submissionId) => landingDocsGate(docObligations)(taskId, submissionId),
      // Card P09 (sixth slice): the `director` check reads the newest director sign-off recorded on the submission (the existing signoff submissions; no new approval path).
      directorGate: async (submissionId) => landingDirectorGate(submissions)(submissionId),
      // Card Q04 (fifth slice): the `defects` check reads the defects reported against the task's deliverables (finished ones do not block; an owner-accepted one stands as the owner decided).
      defectsGate: async (taskId) => landingDefectsGate(defects)(taskId),
      now: () => new Date().toISOString(),
    });
    const blobStore = options.artifacts === undefined ? undefined : await FileBlobStore.open({ directory: options.artifacts.directory });
    // Card C09h: an artifact published for a task through the API (by the owner, or by an agent, including a local worker through its tool bridge) is an `artifact-version` step of the task's activity.
    // The step is keyed by the artifact, so a repeated publish shows once; the name is the publisher's words and is quoted as such. Remote workers' artifacts are recorded by the dispatch composer's own service.
    const checked = blobStore === undefined ? undefined : ArtifactService.withEpoch(storage, epoch, blobStore, {
      onPublished: async (e) => { await activity.record({ id: "service:artifacts", kind: "service", name: "artifacts", grants: [] } as Principal, { commandId: `artv:${e.artifactId}`, taskId: e.taskId, kind: "artifact-version", summary: `${e.actor} published artifact ${JSON.stringify(e.name)} (${e.files} file${e.files === 1 ? "" : "s"}).`, manifest: { refs: [{ kind: "artifact", id: e.artifactId }] }, outcome: "confirmed" } as never); },
    });
    // Replay reads: a reviewer reads only a task it was asked to review and sensitive content needs `history.sensitive.read` (card U09). The review-assignment source is the one the submissions use (Q01c): until it is composed (as it is not for submissions) no reviewer reads a task's activity.
    // A host reads the activity of a task only while it holds a live attempt of it (the attempts come from the dispatcher when it is composed; without one no host reads any task's steps).
    const activity = ActivityService.withEpoch(storage, epoch, {
      roles: (_id, scope, by) => agents.rolesOfPrincipalIn(by, scope.projectId, new Date().toISOString()),
      hostOwnsAttempt: async (hostId, taskId) => {
        for (const attemptId of (await dispatch?.attemptControl.live(taskId)) ?? []) {
          const found = await storage.getAggregate({ kind: "dispatch", id: attemptId });
          if ((found?.body as { hostId?: unknown } | undefined)?.hostId === hostId) return true;
        }
        return false;
      },
    });
    // Replay reads the activity records (card U09) and, for the owner's explicit look, the kept thinking (card U09b); a side line is verified when the context-branch registry holds a branch of that name for the task (card U09b).
    const replayLimits = ReplayLimitsService.withEpoch(storage, epoch);
    // Card U09b: the thinking the workers report is kept by the store (bounded, redacted, owner switch, removed by the retention rule thinkingDays); the owner's reads go through ThinkingService (inspection policy, redaction, a recorded look).
    const thinkingStore = ThinkingStore.withEpoch(storage, epoch);
    const thinkingService = ThinkingService.withEpoch(storage, epoch, thinkingStore.source(), InspectionService.withEpoch(storage, epoch));
    const replay = ReplayService.withEpoch(storage, epoch, activity, { limits: replayLimits, thinking: thinkingService, thinkingRemoval: thinkingStore, resolvers: replayResolvers({ messages: { get: (v, i) => messages.get(v, i) }, submissions: { get: (b, i) => submissions.get(b, i) }, reviews: { get: (b, i) => reviews.get(b, i) as never }, ...(checked === undefined ? {} : { artifacts: { get: (i) => checked.get(i) } }), branches: { view: (v, i) => branches.view(v, i) } }), branchKnown: async (taskId, lane) => (((await storage.getAggregate({ kind: "context-branch", id: lane }))?.body as { taskId?: unknown } | undefined)?.taskId === taskId) });
    // Card U09b: a rerun is a separate owner-only simulation in an isolated scope (it holds only the activity reads and its own record), never part of the replay.
    // Simulation scopes (card P07): the same effect ledger, which runs an effect of a scope only through the scope's simulated stand-in and refuses any real bridge for it. The scope holds no real target, tool, model or message port;
    // the grant service is reached only by the owner's separate step after a simulation (`simulation.grant`). A replay rerun is recorded in the task's own scope, the same one every time.
    const simulation = SimulationService.withEpoch(storage, epoch, { effects: EffectService.withEpoch(storage, epoch, undefined, { holder: "simulation" }), grants });
    const replaySimulation = ReplaySimulationService.withEpoch(storage, epoch, activity, {}, { replayScope: (by, taskId, scopeId) => simulation.replayScope(by, taskId, scopeId), noteReplay: (scopeId, id) => simulation.noteReplay(scopeId, id) });
    // The stop service is built after the status service (it uses the pause service), so the readiness view reaches it through this.
    let maintenanceLive: MaintenanceService | undefined;
    let accessLive: { sites?: AgentSiteAllowances; mounts?: AgentMounts } = {};
    const unavailableMaintenance = (): never => { throw new DomainError("unavailable", "environment change requests are not ready yet"); };
    const environments = EnvironmentService.withEpoch(storage, epoch, { reservedDigest: (name) => catalogService.systemDigest(name), skillUsable: (by, versionId) => catalogService.usableVersion(by, versionId) });
    let stopsLive: StopService | undefined;
    // Built further down; the routing status view (card R04c) reads it through these.
    let cutoverLive: CutoverService | undefined;
    const cutoverNow = (): CutoverService => { if (cutoverLive === undefined) throw new DomainError("unavailable", "routing controls are not ready"); return cutoverLive; };
    // The meeting record service is built after the status service (it needs the grants and budgets); the chat reading of the decision log reaches it when it is there (card M02g).
    let recordsLive: MeetingRecordService | undefined;
    let resumesLive: ResumeCheckService | undefined;
    // Built further down too; the owner's release status view (card X09b part 2) reads the tests and the staging through these.
    let releaseLive: ReleaseService | undefined;
    const releaseNow = (): ReleaseService => { if (releaseLive === undefined) throw new DomainError("unavailable", "release testing is not ready"); return releaseLive; };
    let activationLive: ReleaseActivationService | undefined;
    let releaseWindowsLive: ReleaseWindowService | undefined;
    let backupSystemRef: BackupSystem | undefined;
    // Card C07i: the starting-size watch's records, read by the task status, the start_size view and the state API (the dispatcher's guards write them).
    const startSizes = StartSizeService.withEpoch(storage, epoch);
    // The approval views (cards A07b, A07c; U08): the load figures, the standing-rule proposals and the profile suggestion. A proposal is accepted against the owner's grants.maxDays setting, read for the accepting owner.
    const approvalPolicy = PolicyService.withEpoch(storage, epoch, grants, { roles: (id) => agents.rolesOfPrincipal(id) });
    const profileSuggestion = ProfileSuggestionService.withEpoch(storage, epoch, approvalPolicy);
    const approvalLoad = ApprovalLoadService.withEpoch(storage, epoch, grants, { profile: profileSuggestion });
    const approvals: ApprovalsFacade = {
      load: {
        load: (by, days) => approvalLoad.load(by, days), proposals: (by, state) => approvalLoad.proposals(by, state), propose: (by, c) => approvalLoad.propose(by, c),
        accept: async (by, c) => ApprovalLoadService.withEpoch(storage, epoch, grants, { profile: profileSuggestion, maxDays: async () => { const v = (await configuration.effective(by))?.values["grants.maxDays"]?.value; return typeof v === "number" && Number.isSafeInteger(v) && v >= 1 ? v : undefined; } }).accept(by, c),
        acceptBySwitching: (by, c) => approvalLoad.acceptBySwitching(by, c), dismiss: (by, c) => approvalLoad.dismiss(by, c),
      },
      suggestion: { check: (by) => profileSuggestion.check(by), answer: (by, c) => profileSuggestion.answer(by, c) },
    };
    // The optional work-in-progress backup (card P02b): off for every project until the owner turns it on. The protected-branch rule is read at use (it is declared just below).
    const wipBackup = WipBackupService.withEpoch(storage, epoch, { grants, kept: keptSecretNames, ensureGrantee: async () => { if ((await principals.get("service:dispatcher")) === undefined) await principals.provisionService("dispatcher"); }, branches: { isProtected: (projectId, branch) => branchSettings.isProtected(projectId, branch) } });
    // The work-in-progress backup's product wiring (card P02b): which host a task works on is the dispatcher's own record of where it last placed an attempt; a restore and a backup reach only the worker host the operator gave.
    const wipPlaced = async (taskId: string): Promise<string | undefined> => (dispatch === undefined ? undefined : dispatch.dispatcher.placedHostOf(dispatch.principal, taskId));
    const wipPort: WipBackupPort | undefined = options.wipBackup === undefined ? undefined : options.wipBackup.localHostId === undefined ? options.wipBackup.port : wipBackupRouter({ localHostId: options.wipBackup.localHostId, local: options.wipBackup.port, placed: wipPlaced });
    const wipTasks: WipSweepOptions["tasks"] = options.wipBackup?.tasks ?? wipTasksSource({ tasks: projects, assignment: (taskId) => assignments.getAssignment(taskId), placed: wipPlaced });
    const wipBackupApi = { get: (by: Principal, projectId: string) => wipBackup.get(by, projectId), set: (by: Principal, c: Parameters<WipBackupService["set"]>[1]) => wipBackup.set(by, c), restore: (by: Principal, c: Parameters<WipBackupService["restore"]>[1]) => wipBackup.restore(by, c, wipPort) };
    let floorLive: MeetingFloorService | undefined;
    let procedureLive: MeetingProcedureService | undefined;
    // The reads of the settings and administration pages (card U08): the same configuration, routing and host records the chat and the API change, read only. A secret is asked for presence only.
    const adminViews = new AdminViewService({
      configuration, routing: () => routing.get(), endpoints: () => setupProviders.endpoints(),
      ...(options.adminSecrets === undefined ? {} : { secrets: { ...(options.adminSecrets.store.kind === undefined ? {} : { kind: options.adminSecrets.store.kind }), has: async (name: string) => (await options.adminSecrets!.store.resolve(name)) !== undefined, ...(options.adminSecrets.reserved === undefined ? {} : { reserved: options.adminSecrets.reserved }) } }),
      hosts: async (by) => { const hostsRead = HostService.withEpoch(storage, epoch, assignments, {}); const out = []; let afterId: string | undefined; for (let i = 0; i < 5; i++) { const page = await hostsRead.list(by, { limit: 100, ...(afterId === undefined ? {} : { afterId }) }); for (const h of page.items) out.push({ hostId: h.hostId, ...(h.capabilities === undefined ? {} : { os: h.capabilities.os }), freshness: h.freshness, identity: h.identity }); if (page.next === undefined) break; afterId = page.next; } return out; },
      ...(options.dispatch?.local === undefined ? {} : { localOs: facts.platform }),
      // Compatibility and migration status (card U08): what each host's worker announced, which active agents hold a store (and a running attempt) where, and the migrations the guard knows. Plain reads.
      compat: {
        nodeVersion: facts.nodeVersion,
        hostRuntimes: async (by) => {
          const hostsRead = HostService.withEpoch(storage, epoch, assignments, {}); const out = []; let afterId: string | undefined;
          for (let i = 0; i < 2; i++) {
            const page = await hostsRead.list(by, { limit: 100, ...(afterId === undefined ? {} : { afterId }) });
            for (const h of page.items) {
              const ses = dispatch?.remote === undefined ? undefined : await dispatch.remote.session(dispatch.principal, h.hostId).catch(() => undefined);
              out.push({ hostId: h.hostId, identity: h.identity, freshness: h.freshness, ...(dispatch?.inProcessHosts.includes(h.hostId) === true ? { inProcess: true } : {}), ...(h.capabilities === undefined ? {} : { os: h.capabilities.os }), ...(ses?.protocol === undefined ? {} : { protocol: ses.protocol }), ...(ses?.workerVersion === undefined ? {} : { workerVersion: ses.workerVersion }), ...(ses?.refusal === undefined ? {} : { refusal: { at: ses.refusal.at, reason: ses.refusal.reason } }) });
            }
            if (page.next === undefined) break;
            afterId = page.next;
          }
          return out;
        },
        agentWork: async (by) => {
          // The attempts running now come from the dispatcher (every host, the local one included; card U08d second review), not from a remote store record, which only a remote host keeps.
          const running = new Map<string, string>();
          if (dispatch !== undefined) {
            for (const { attemptId } of (await dispatch.dispatcher.liveAttempts(dispatch.principal)).slice(0, 500)) {
              const d = await dispatch.dispatcher.get(dispatch.principal, attemptId).catch(() => undefined);
              if (d !== undefined && d.state !== "finished" && !running.has(d.agentId)) running.set(d.agentId, attemptId);
            }
          }
          const out = []; let afterId: string | undefined;
          for (let i = 0; i < 4; i++) {
            const page = await agents.list(by, { state: "active", limit: 50, ...(afterId === undefined ? {} : { afterId }) });
            for (const a of page.items) {
              // The dispatcher and the remote store name an agent by its principal ID (`agent:<id>`); the agent record's ID has no prefix.
              const key = a.id.startsWith("agent:") ? a.id : `agent:${a.id}`;
              const store = dispatch?.remote === undefined ? undefined : await dispatch.remote.store(dispatch.principal, key).catch(() => undefined);
              const attemptId = running.get(key);
              running.delete(key);
              out.push({ agentId: a.id, name: a.friendlyName, ...(store === undefined ? {} : { hostId: store.ownerHostId }), ...(attemptId === undefined ? {} : { attemptId }) });
            }
            if (page.next === undefined) break;
            afterId = page.next;
          }
          // A running attempt whose agent is not among the active agent records read above (an enrolled name with no record, or past the pages read) is still interrupted by a restart.
          for (const [agentId, attemptId] of running) out.push({ agentId, attemptId });
          return out;
        },
        migration: async (by) => { const m = await migrationGuardRef!.status(by); return { schemaVersion: m.schemaVersion, latestKnown: m.latestKnown, migrations: m.migrations }; },
      },
    });
    // Records made before the kept-secret rule that still name a kept secret (task T4b): found for the owner's status answer and told once at start. The grant service is made further down, so it is read when asked.
    let networkGrantsLive: NetworkGrantService | undefined;
    const keptSecretUses = new KeptSecretUseCheck({ kept: keptSecretNames, grants: () => networkGrantsLive, ...(backupConfig === undefined ? {} : { backupConfig }), wip: wipBackup });
    const status = StatusService.withEpoch(storage, epoch, { observations, lessons, experiments, adoptions, admin: adminViews, keptSecretUses, releaseWindows: async (by) => releaseWindowsLive?.list(by), backups: { config: async (by) => (backupSystemRef === undefined || backupConfig === undefined ? undefined : ({ revision: (await backupConfig.get(by)).revision, ...(await backupSystemRef.status()), ...(backupScope === undefined ? {} : { scope: await backupScope.get(by) }) } as Record<string, unknown>)), list: async () => (backupsLive === undefined ? undefined : { items: (await backupsLive.list()).map((b) => backupItem(b.manifest)), status: (await backupsLive.status()) as unknown as Record<string, unknown> }) }, chatBudget: { view: (by) => chatSpend.view(by) }, meetingInquiries: async (v, n) => (floorLive === undefined ? { items: [], truncated: false } : floorLive.openInquiries(v, n)), meetingProcedure: async (v, motionId) => (procedureLive === undefined ? undefined : procedureLive.status(v, motionId)), meetingWaiting: async (v, recordId) => { const w = floorLive === undefined ? undefined : await floorLive.waiting(v, recordId); return w === undefined ? undefined : { waiting: w as unknown as Record<string, unknown> }; }, wipBackup, deskReads: MeetingDeskReadService.withEpoch(storage, epoch), wakes: async () => (wakeHost === undefined || options.meetingWake !== undefined ? undefined : wakeHost.list()), approvals, agents: { list: (by, q) => agents.list(by, q), coordinator: async (owner) => coordinator?.get(owner) }, critical: { holdsUp: () => critical.holdsUp(), list: (by) => critical.list(by) }, webAccess: () => webAccessPort, setup: setupReadiness, landing: () => configuration.installationSettings(Object.values(LANDING_SETTING_KEYS)), landingProjects: async () => { const lands = await branchSettings.landings(); const found = await configuration.projectSettings(Object.values(LANDING_SETTING_KEYS), lands.map((l) => l.projectId)); return { projects: found.projects.map((p) => { const branch = lands.find((l) => l.projectId === p.projectId)?.branch; return { ...p, ...(branch === undefined ? {} : { branch }) }; }), truncated: found.truncated }; }, environments, agentAccess: async (by, agentId) => ({ ...(accessLive.sites === undefined ? {} : { sites: await accessLive.sites.list(by, agentId) }), ...(accessLive.mounts === undefined ? {} : { mounts: (await accessLive.mounts.list(by, agentId)).map((m) => ({ resource: m.resource, mountPath: m.mountPath, requestId: m.requestId })) }) }), maintenance: { list: (by, q) => (maintenanceLive ?? unavailableMaintenance()).list(by, q), get: (by, id) => (maintenanceLive ?? unavailableMaintenance()).get(by, id) }, ...(recoveryWatermark === undefined ? {} : { recoveryWatermark: { status: () => recoveryWatermark.status() } }), controllerAuthority: { get: () => readControllerAuthority(storage) }, workersHold: { get: () => readWorkersHold(storage) }, ...(options.transfer === undefined || transferTargets.length === 0 || stateDirectory === undefined ? {} : { databaseTransfer: { status: async () => (transferLive ?? ((): never => { throw new DomainError("unavailable", "the database transfer is not running"); })()).status(), settings: async () => (transferLive ?? ((): never => { throw new DomainError("unavailable", "the database transfer is not running"); })()).settings() } }), startSizes, jobs, assignments, waits, blockers: BlockerService.withEpoch(storage, epoch), contracts, pauses, revocations: { list: (by, query) => catalogService.revocations(by, query) }, reconnect: { get: (by) => reconnect.get(by), pending: (by, page) => reconnect.pending(by, page) }, catalogPolicy: { get: (by) => catalogPolicy.get(by) }, toolbox: { list: (by) => catalogService.toolbox(by), forks: (by, name) => catalogService.forks(by, name), consumers: (by, name) => catalogService.consumers(by, name), proposals: (by, query) => toolboxProposals.list(by, query), maintainers: (by, query) => toolboxMaintainers(by, { agents, principals, grants, catalog: catalogService, proposals: toolboxProposals }, query) }, routes: { controls: () => cutoverNow().controls(), report: (by, q) => cutoverNow().report(by, q), healthStates: (limit) => cutoverNow().healthStates(limit), budgets: async () => Promise.all(Object.entries((await routing.get())?.routes ?? {}).map(async ([route, e]) => { const kind = options.dispatch?.cache?.endpoints[route]?.config.kind ?? await providerKind(storage, route).catch(() => undefined); return { route, ...(e.maxTokens === undefined ? {} : { maxTokens: e.maxTokens }), ...(e.reasoningTokens === undefined ? {} : { reasoningTokens: e.reasoningTokens }), ...(typeof kind === "string" ? { kind } : {}) }; })).then((all) => all.sort((x, y) => (x.route < y.route ? -1 : x.route > y.route ? 1 : 0))) }, retention: { status: (by) => retention.status(by), check: (by, ref) => retention.check(by, ref), settings: async (by) => { const g = await retentionSettings.get(by); return { revision: g.revision, settings: { ...g.settings }, effective: { ...g.effective } }; } }, stall, watch: watchService, eventSources: { get: (by) => eventSourceSettings.get(by) }, release: { gate: (by, candidateId) => releaseNow().gate(by, candidateId), attempts: (by, candidateId) => releaseNow().attempts(by, candidateId), gateAndAttempts: (by, candidateId) => releaseNow().gateAndAttempts(by, candidateId), candidates: (by, page) => releaseNow().candidates(by, page), status: async (by) => { if (activationLive === undefined) throw new DomainError("unavailable", "release staging is not set up on this controller"); return activationLive.status(by); } }, capacity: { limits: { get: (by) => capacityLimits.get(by) }, quotas: { quotas: (by) => capacityAdmission.quotas(by) }, swarm: { get: (by) => swarmLimits.get(by) }, balance: { balance: (by) => capacityAdmission.balance(by) } }, reviews, ownerQuestions: messages, agenda: meetings, meetings, standups: { recent: async (by, projectId, page) => (dispatch?.standups === undefined ? undefined : dispatch.standups.recent(by, projectId, page)), overview: async (by, projectId, page) => (dispatch?.standups === undefined ? undefined : dispatch.standups.overview(by, projectId, page)), briefs: async (by, occurrenceId) => (dispatch?.standups === undefined ? [] : dispatch.standups.briefs(by, occurrenceId)), ownerQuestions: async (by, projectId) => { if (dispatch?.standups === undefined) throw new DomainError("unavailable", "stand-ups are not running"); return dispatch.standups.ownerQuestions(by, projectId); } }, meetingDecisions: async (by, limit) => (recordsLive === undefined ? { items: [], truncated: false } : recordsLive.ownerPending(by, limit)), disputes: async (by, limit) => decisions.openDisputes(by, limit), meetingQuestions: async (by, limit) => { const r = await meetings.openOwnerQuestions(by, limit); return { truncated: r.truncated, items: r.items.map((q) => ({ id: q.id, revision: q.revision, projectId: q.projectId, topic: q.topic, question: q.question, askedAt: q.askedAt })) }; }, heldResumes: async (by, limit) => (resumesLive === undefined ? { items: [], truncated: false } : resumesLive.held(by, limit)), decisionPatterns: async (by, query) => { if (recordsLive === undefined) throw new DomainError("unavailable", "meeting records are not running"); return recordsLive.learnedPatterns(by, query); }, decisionLog: async (by, query) => { if (recordsLive === undefined) throw new DomainError("unavailable", "meeting records are not running"); return recordsLive.decisionLog(by, query); }, shutdown: { readiness: async (by) => { if (stopsLive === undefined) throw new DomainError("unavailable", "stop is not ready"); return stopsLive.readiness(by, { kind: "installation", id: "installation" }); } }, handoffs: { forTask: (by, taskId) => handoffs.forTask(by, taskId), marks: (by, q) => handoffs.marks(by, q), cutsForTask: (by, taskId) => handoffs.cutsForTask(by, taskId), archive: (by, q) => handoffs.archive(by, q) }, stops: { cleanupSpend: async (by, scope) => { if (stopsLive === undefined) throw new DomainError("unavailable", "stop is not ready"); return stopsLive.cleanupSpend(by, scope); } }, activity, replay, deliverables: { contractStale: (by, taskId) => acceptance.contractStale(by, taskId), artifactsReplaced: (by, taskId, replaced) => acceptance.artifactsReplaced(by, taskId, replaced) }, defects: { forTask: (by, taskId) => defects.forTask(by, taskId), unresolved: (by, query) => defects.unresolved(by, query) }, qaReview: { get: (by, projectId) => qaReview!.get(by, projectId), requests: (by, projectId, page) => qaReview!.requests(by, projectId, page) }, qa: { list: (by, taskId) => qaEvidence.list(by, taskId), gate: (by, submissionId) => qaEvidence.gate(by, submissionId), project: (by, projectId) => qaEvidence.project(by, projectId) }, landingCapacity: (projectId, branch, frontTaskId) => integratorCapacity.of(projectId, branch, frontTaskId), landingQueue: { list: (by, query) => landingQueueOps.list(by, query) }, landingChecks: { landings: (scope, after, limit) => workspaceOps.landings(scope, after, limit) }, simulations: simulation, integration: { get: (by, id) => integration.get(by, id) }, docs: { list: (by, projectId) => docObligations.list(by, projectId), capabilities: (by, projectId) => docObligations.capabilities(by, projectId) }, docSubmissions: { documents: (by, projectId, q) => submissions.documents(by, projectId, q) }, submissions: { list: (by, taskId, q) => submissions.list(by, taskId, q), approvalOf: (id) => submissions.approvalOf(id), waiting: (by, projectId) => submissions.waiting(by, projectId) }, submissionRelease: { commit: (id) => workspaceOps.submissionCommit(id), open: (taskId) => workspaceOps.openFor(taskId), automatic: (id, review) => workspaceOps.automaticRelease(id, review) }, ...(checked === undefined ? {} : { verifyArtifact: async (id: string) => ({ ok: (await checked.verify(id)).ok }) }) });
    const branchSettings = ProtectedBranchService.withEpoch(storage, epoch);
    // Typed commands (card T09b): the `nimblenewt.` names are the state-API operations, `toolbox.` and `a_<id>.` names come from the catalog.
    // ONE catalogue for the whole controller: its revocation listeners live on the instance, so the revoke path and the tool bridge must share it.
    const catalogService = CatalogService.withEpoch(storage, epoch, desks, { adoptionGate: (q) => adoptions.withdrawnTool(q.projectId, q.name, q.version, q.digest) });
    // Toolbox proposals (card T08): a decision is told to the author in its toolbox inbox, and also on the task the proposal names (a controller notice) when the author may be told about that task.
    const toolboxProposals = ToolboxProposalService.withEpoch(storage, epoch, catalogService, desks, {}, (n) => messages.noticeFromController(n));
    // The standing answer for running calls when a revoke names none (card T02c); an operator-given `tools.revocationPolicy` wins over it.
    const operatorPolicy = options.tools?.revocationPolicy;
    const catalogPolicy = CatalogPolicyService.withEpoch(storage, epoch, "finish", {}, operatorPolicy);
    const catalogRevocation: CatalogRevocationPort = { revoke: (owner, command) => catalogService.revoke(owner, command), revocations: (owner, query) => catalogService.revocations(owner, query), running: async (_owner, name, version) => (toolsLive === undefined ? { calls: [], total: 0 } : toolsLive.runningEverywhere(name, version)) };
    const commands = CommandService.withEpoch(storage, epoch, BUILTIN_COMMANDS.source(catalogSource(catalogService)));
    const integration = IntegrationPolicyService.withEpoch(storage, epoch);
    const mainPromotion = MainPromotionService.withEpoch(storage, epoch, integration, {
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "needs-you", ref: { kind: "main-promotion", id: n.promotionId }, projectId: n.projectId, detail: n.detail }); },
    });
    const externalPrActor = { id: "service:external-pr", kind: "service", name: "external-pr", grants: [] } as unknown as Principal;
    const externalPrs = ExternalPrService.withEpoch(storage, epoch, {
      onEffect: async (e) => { await activity.record(externalPrActor, { commandId: e.commandId, taskId: e.taskId, kind: "lifecycle", summary: `External ${e.effect.operation} to ${e.effect.remote}/${e.effect.branch} (${e.effect.commitRef.slice(0, 12)})`, manifest: { refs: [{ kind: "external-pr", id: e.prId }] }, outcome: "confirmed" } as never); },
    });
    const changeSets = MultiRepoChangeSetService.withEpoch(storage, epoch);
    const notes = WorkingNoteService.withEpoch(storage, epoch);
    // The agent's ending (card H12n). The submission is bound to the submission service through the optional `stage` (and the landing check to `landing`) of the start options: without them a submit is refused as unavailable and nothing is submitted.
    const submissions = SubmissionService.withEpoch(storage, epoch, (_id, scope, by) => agents.rolesOfPrincipalIn(by, scope.projectId, new Date().toISOString()), { reviewersAvailableIn: (projectId, workerId) => agents.reviewersAvailableIn(projectId, workerId, new Date().toISOString()), refreshRounds: (taskId) => workspaceOps.refreshRounds(taskId), citationRule: async (projectId, taskId) => (qaReview === undefined ? "rejections" : qaReview.citationRule(projectId, taskId)), attemptOf: attemptOfAgents(assignments), onRecorded: async (e) => {
      // Card U09b: a submission is a step of its task, so a replay can link to the diff (a code submission) or the comment (a review, a QA report, a sign-off). A code submission is only proposed for landing; the others are decisions that were made.
      const words = e.kind === "code" ? "submitted code for review and landing" : e.kind === "review" ? `reviewed a submission${e.verdict === undefined ? "" : ` (${e.verdict})`}` : e.kind === "qa" ? "reported a QA result" : e.kind === "signoff" ? `${e.decision === "decline" ? "declined" : "signed off"} a submission` : "submitted a document";
      // Card P10: an approval puts the submission in its landing branch's queue, and a review that takes an approval back takes it out (both best effort; the owner, an integrator or the author can still add it).
      // A code submission that needs no review (no other agent could review it) is approved as it is recorded.
      try {
        if (e.kind === "code") await landingQueueOps.queueApproved(e.submissionId, e.submissionId);
        else if (e.kind === "review") {
          const subject = ((await storage.getAggregate({ kind: "submission", id: e.submissionId }))?.body as { subject?: unknown } | undefined)?.subject;
          if (typeof subject === "string") { if (e.verdict === "approve") await landingQueueOps.queueApproved(subject, e.submissionId); else await landingQueueOps.withdrawUnapproved(subject, e.submissionId); }
        }
      } catch { /* best effort: the queue is still reachable through landing.queue.add */ }
      // Card H12o: a reviewer's approval of a code submission is committed by the platform in the task's own checkout at once as a review-gate permit commit, so reviewed work can land. Only a reviewer's
      // approval: a code submission that needs no review (one-agent project) is never committed automatically (its plain commit could not land under the default permit rule and would stay in the checkout as an
      // unpermitted commit in front of later reviewed work); the owner's own release still does it. Best effort: a task with a live attempt, a remote host or a refusal leaves it to the owner's `workspace.request` release.
      try {
        if (e.kind === "review" && e.verdict === "approve") {
          const subject = ((await storage.getAggregate({ kind: "submission", id: e.submissionId }))?.body as { subject?: unknown } | undefined)?.subject;
          if (typeof subject === "string") await workspaceOps.releaseApproved(subject, e.submissionId);
        }
      } catch { /* best effort */ }
      // Card B02: a review that asked for changes or rejected the work is a failed review, observed once per review submission.
      if (e.kind === "review" && (e.verdict === "changes" || e.verdict === "reject")) await observe({ commandId: `obs-review:${e.submissionId}`, kind: "failed-review", summary: `${e.submittedBy} ${e.verdict === "reject" ? "rejected" : "asked for changes to"} the work submitted on task ${e.taskId}.`, sources: [{ kind: "submission", id: e.submissionId }] });
      // Card Q02 follow-up: a newer tree of the task settles the QA re-checks still pending on its older code (best effort; the next QA evidence on the newer tree catches a missed one).
      if (e.kind === "code") { try { await qaEvidence.submitted(e.submissionId); } catch { /* best effort */ } }
      await activity.record({ id: "service:submissions", kind: "service", name: "submissions", grants: [] } as Principal, { commandId: `sbm-act:${e.submissionId}`, taskId: e.taskId, kind: "submission", summary: `${e.submittedBy} (${e.role}) ${words}.`, manifest: { refs: [{ kind: "submission", id: e.submissionId }] }, outcome: e.kind === "code" ? "proposed" : "confirmed" } as never);
    } });
    // Operations on services (card P03): the effect ledger, the fence of the agent's current attempt, and the target. An operational outcome is accepted only if the ledger confirms and verified it.
    const serviceOps = ServiceOperations.withEpoch(storage, epoch, {
      effects: EffectService.withEpoch(storage, epoch, assignments, { holder: "service-ops" }),
      ...(options.serviceTarget === undefined ? {} : { target: options.serviceTarget }),
      fenceOf: async (taskId, agentId) => {
        const asg = await assignments.getAssignment(taskId);
        if (asg === undefined || asg.activeAttemptId === undefined) return undefined;
        const attempt = await assignments.getAttempt(asg.activeAttemptId);
        if (attempt === undefined || (attempt.owner.id !== agentId && `agent:${attempt.owner.id}` !== agentId)) return undefined;
        return { generation: attempt.generation, attemptId: attempt.id };
      },
    });
    // Versioned deliverables and their acceptance (card Q01): roles as for submissions, the task contract version from the contract record, artifacts verified against their bytes (absent without an artifact directory: a deliverable that names artifacts is then refused, not trusted).
    const acceptance = AcceptanceService.withEpoch(storage, epoch, {
      rolesOf: (_id, scope, by) => agents.rolesOfPrincipalIn(by, scope.projectId, new Date().toISOString()),
      contractVersion: async (taskId) => ((await contracts.runner.get("task-contract", taskId))?.body as unknown as { version?: number } | undefined)?.version ?? 0,
      reviewersAvailableIn: (projectId, workerId) => agents.decidersAvailableIn(projectId, workerId, new Date().toISOString()),
      verifyOutcome: (taskId, outcome) => serviceOps.checkOutcome(taskId, outcome),
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "notice", ref: { kind: "deliverable", id: n.deliverableId }, detail: n.text }); },
      ...(checked === undefined ? {} : { verifyArtifact: async (artifactId: string) => { const r = await checked.verify(artifactId); return { ok: r.ok, problems: r.problems.length }; } }),
    });
    // Defects, repair and review cycles and owner overrides (card Q04): read rights are the acceptance service's own, the cycle limit is the `review.repairCycles` setting as it applies to the project, an escalation reaches the owner as a needs-you notice.
    const defects = DefectService.withEpoch(storage, epoch, {
      rolesOf: (_id, scope, by) => agents.rolesOfPrincipalIn(by, scope.projectId, new Date().toISOString()),
      mayReadDeliverable: async (by, id) => (await acceptance.get(by, id)) !== undefined,
      cycleLimit: async (projectId) => { const v = (await configuration.projectValues([DEFECT_CYCLE_SETTING], projectId))[DEFECT_CYCLE_SETTING]; return typeof v === "number" ? v : DEFECT_CYCLE_DEFAULT; },
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "needs-you", ref: { kind: "defect", id: n.defectId }, projectId: n.projectId, detail: n.text.slice(0, 200) }); },
    });
    // QA evidence bound to the exact tree, criteria and decisions (card Q02): roles as for deliverables; an invalidation tells the owner (best effort).
    // Recorded or invalidated evidence runs the documentation impact check of its task by itself (card Q03); one that cannot run is told to the owner as a needs-you notice (the evidence stays recorded).
    const docCheckFailed = async (commandId: string, ref: { kind: string; id: string }, projectId: string, what: string, error: unknown): Promise<void> => {
      await notifications.emitFromController({ commandId, kind: "maintenance", level: "needs-you", ref, projectId, detail: `The documentation check after ${what} could not run (${error instanceof DomainError ? error.code : "error"}): ask for it again (doc.impact.check).`.slice(0, 200) }).catch(() => undefined);
    };
    const qaEvidence = QaEvidenceService.withEpoch(storage, epoch, {
      rolesOf: (_id, scope, by) => agents.rolesOfPrincipalIn(by, scope.projectId, new Date().toISOString()),
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "notice", ref: { kind: "qa-recheck", id: n.recheckId }, detail: n.text, projectId: n.projectId }); },
      recorded: async (e) => { try { await docObligations.afterQaEvidence(e); } catch (error) { await docCheckFailed(`doc-impact-failed:${e.evidenceId}`, { kind: "qa-evidence", id: e.evidenceId }, e.projectId, `QA evidence ${e.evidenceId} of task ${e.taskId}`, error); } },
      invalidated: async (e) => { try { await docObligations.afterQaInvalidation(e); } catch (error) { await docCheckFailed(`doc-lost-failed:${e.evidence[0]!.evidenceId}`, { kind: "qa-evidence", id: e.evidence[0]!.evidenceId }, e.projectId, `QA evidence of task ${e.taskId} was invalidated`, error); } },
      // Card Q02 (review policy): the checks and the number of independent original sources the project's policy asks of a task; and the original each cited desk record stands on (`DeskService.independence`).
      policy: async (projectId, taskId) => qaReview?.gateTerms(projectId, taskId),
      carriedFrom: (submissionId) => submissions.carriedFrom(submissionId),
      deskOrigins: async (reader, ids) => { const r = await desks.independence(reader, ids); return { origins: new Map(r.groups.flatMap((g) => g.records.map((id) => [id, g.origin] as const))), unavailable: r.unavailable }; },
    });
    qaForDecisions = qaEvidence;
    // Card Q02 (review policy): the scheduler's reviews go to reviewer agents that did not work on the task; the notice reaches the assignee (or the owner when nobody is eligible) and never a contributor.
    qaReview = QaReviewService.withEpoch(storage, epoch, qaEvidence, {
      reviewers: (projectId, workerId) => agents.reviewersAvailableIn(projectId, workerId, new Date().toISOString()),
      notice: async (n) => {
        if (n.to === "owner") { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "needs-you", ref: { kind: "qa-review-request", id: n.requestId }, detail: n.text.slice(0, 200), projectId: n.projectId }); return; }
        await messages.noticeFromController({ commandId: n.commandId, taskId: n.taskId, to: n.to.startsWith("agent:") ? n.to : `agent:${n.to}`, purpose: "you are asked to review a task's code independently", text: n.text });
      },
      // Card Q02 ("invalidation schedules revalidation"): each round asks for a re-review of code whose approval stopped counting, and looks at QA evidence against the tasks' recorded dependencies.
      approvalOf: (submissionId) => submissions.approvalOf(submissionId),
      dependenciesChanged: (taskId) => qaEvidence.dependenciesChanged(taskId),
    });
    // Documentation obligations (card Q03): verified against code whose QA gate passes (read as the caller), the newest independently checked code of a task found in its QA evidence; update tasks are ordinary tasks, created ready and assigned to the document's owner.
    const docObligations = DocObligationService.withEpoch(storage, epoch, {
      rolesOf: (_id, scope, by) => agents.rolesOfPrincipalIn(by, scope.projectId, new Date().toISOString()),
      gate: async (by, submissionId) => { const { gate, reads } = await qaEvidence.gateBound(by, submissionId); return { ...gate, reads }; },
      newestChecked: async (by, taskId) => (await qaEvidence.list(by, taskId)).items.find((e) => e.source === "independent")?.submissionId,
      projects, assignments,
      // Verified documents that went stale on a check the owner did not run (the automatic checks, a docs or director agent's check): a notice, not a needs-you item (the keepers have the update tasks).
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "notice", ref: { kind: "doc-obligation", id: n.obligationId }, detail: n.text, projectId: n.projectId }); },
      // The document change's text, for the claim check (card Q03): read from the artifact store when this controller has one.
      ...(checked === undefined ? {} : { readDocument: artifactDocumentReader({ get: (id) => checked.get(id), readFile: (id, path, o) => checked.readFile(id, path, o) }) }),
    });
    const cleanupSettings = CleanupSettingsService.withEpoch(storage, epoch, options.cleanupDefault, { warn: async (d) => { await notifications.emitFromController({ commandId: `cleanup-settings-damaged:${d.revision}`, kind: "maintenance", level: "needs-you", ref: { kind: "cleanup-settings", id: "main" }, detail: d.detail }); } });
    // The leftovers of a finished attempt (installed or still running, never removed by the controller) go to the agent's boss as a needs-you message; with no boss, or one who cannot be told about the task, to the owner.
    let workEndLate: WorkEndService | undefined;
    const scratchCleanup = scratchCleanupLive = ScratchCleanupService.withEpoch(storage, epoch, {
      mode: async () => (await cleanupSettings.effective()).scratch,
      patienceHours: async () => (await cleanupSettings.effective()).awaitStopHours,
      before: async (a) => workEndLate?.droppedReason(a.attemptId),
      decide: async (attemptId) => workEndLate?.scratchDecision(attemptId),
      workerStopped: async (a, signal) => (dispatch === undefined ? false : dispatch.dispatcher.confirmStopped(dispatch.principal, a.attemptId, signal)),
      unresolved: async (a, reason, key) => { await notifications.emitFromController({ commandId: key, kind: "maintenance", level: "needs-you", ref: { kind: "scratch-cleanup", id: `${scratchRecordId(a.attemptId)}-unresolved` }, ...(a.projectId === "" ? {} : { projectId: a.projectId }), detail: `Scratch of attempt ${a.attemptId} is kept and its cleanup was closed without a decision: ${reason}. Nothing was removed; check it by hand.`.slice(0, 200) }); },
      stuck: async (a, hours, key) => { await notifications.emitFromController({ commandId: key, kind: "maintenance", level: "needs-you", ref: { kind: "scratch-cleanup", id: `${scratchRecordId(a.attemptId)}-stuck` }, projectId: a.projectId, detail: `Scratch of attempt ${a.attemptId} is kept: its worker never confirmed it stopped within ${hours} hour(s), so nothing was removed. Check the host; the cleanup goes on by itself once the stop is confirmed.`.slice(0, 200) }); },
      ...(options.scratchHost === undefined ? {} : { order: options.scratchHost.remove }),
      report: async (a, leftovers, _key) => {
        // To the supervisor AGENT: the host's words framed as quoted untrusted data (see `supervisorNotice`). With no boss, or one who cannot be told about the task, to the owner in notices that fit the notification's detail limit.
        const own = a.agentId.startsWith("agent:") ? a.agentId.slice("agent:".length) : a.agentId;
        const boss = ((await storage.getAggregate({ kind: "agent", id: own }))?.body as unknown as { supervisorId?: string } | undefined)?.supervisorId;
        if (boss !== undefined) {
          const note = supervisorNotice(a, leftovers);
          try { await messages.noticeFromController({ commandId: `scl-left:${a.attemptId}`, taskId: a.taskId, to: `agent:${boss}`, purpose: note.purpose, text: note.text }); return; } catch (error) {
            if (!(error instanceof DomainError && (error.code === "forbidden" || error.code === "not_found"))) throw error;
          }
        }
        for (const [i, detail] of ownerNotices(a, leftovers).entries()) await notifications.emitFromController({ commandId: `scl-left:${a.attemptId}:${i + 1}`, kind: "maintenance", level: "needs-you", ref: { kind: "scratch-cleanup", id: `${scratchRecordId(a.attemptId)}-${i + 1}` }, projectId: a.projectId, detail });
      },
    });
    const dispatchHandle = () => (dispatch === undefined ? undefined : { dispatcher: dispatch.dispatcher, principal: dispatch.principal });
    // Card H12n: a submit is checked and staged on the host that holds the attempt's checkout (through the dispatcher), unless the composer gives its own `landing`/`stage`; a composer that gives either keeps the old binding.
    const viaHost = options.landing === undefined && options.stage === undefined;
    const stage = options.stage ?? (viaHost ? dispatcherStage(dispatchHandle) : undefined);
    const endingPrincipal = async (agentId: string): Promise<Principal | undefined> => { const p = await principals.get(agentId.startsWith("agent:") ? agentId : `agent:${agentId}`); return p === undefined || p.state !== "active" ? undefined : ((await grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString())) as Principal); };
    const landingPort = options.landing !== undefined ? (taskId: string) => options.landing!(taskId) : viaHost ? dispatcherLanding(dispatchHandle) : async () => undefined;
    const workEnd = WorkEndService.withEpoch(storage, epoch, { attempts: dispatcherEndingPorts(dispatchHandle), landing: landingPort, ...(stage === undefined ? {} : { submit: stagedSubmit({ stage, landing: landingPort, submissions, refreshRounds: async (attempt) => workspaceOps.refreshRounds(attempt.taskId), principalOf: endingPrincipal }), recorded: recordedSubmission({ submissions, principalOf: endingPrincipal }) }), blockers: BlockerService.withEpoch(storage, epoch), paused: (taskId) => pauses.isPaused(taskId), scratch: { cleanup: scratchCleanup, checkpointRecorded: async (a) => {
      if (dispatch === undefined) return false;
      const attempt = await dispatch.dispatcher.get(dispatch.principal, a.attemptId).catch(() => undefined);
      return attempt === undefined ? false : checkpointVerdict(await continuations.latest(dispatch.principal, a.taskId).catch(() => undefined), attempt);
    } } });
    workEndLate = workEnd;
    const stopMayControl = async (by: Principal, taskId: string): Promise<boolean> => {
      if (by.kind === "owner") return true;
      const parent = ((await storage.getAggregate({ kind: "swarm-link", id: taskId }))?.body as unknown as { parentTaskId?: string } | undefined)?.parentTaskId;
      if (parent !== undefined && await budgets.canManage(by, parent).catch(() => false)) return true;
      return pauses.authorizeControl(by, { kind: "task", id: taskId }).then(() => true, () => false);
    };
    const stops = stopsLive = StopService.withEpoch(storage, epoch, pauses, dispatchStopPorts(() => (dispatch === undefined ? undefined : { dispatcher: dispatch.dispatcher, principal: dispatch.principal }), () => (options.dispatch === undefined ? "none" : "pending"), (scope) => agentsUnder(storage, scope), (_by, taskId) => jobs.unfinishedOf(taskId), options.localWork ?? hostLocalWork(() => (dispatch === undefined ? undefined : { dispatcher: dispatch.dispatcher, principal: dispatch.principal })), { dropEnding: (id, why, reason) => workEnd.drop(id, why, reason) }, {
      descendants: (taskId) => swarmDescendantsInfo(storage, taskId),
      // A Stop of an agent, a team or the installation walks the children of every task it covers, the links read once for the lot (card L02e).
      descendantsOf: (taskIds) => swarmDescendantsOf(storage, taskIds),
      // Like `swarm.cancel`: the owner, or whoever holds the budget of the child's parent; or whoever may control the child's own scope.
      mayControl: stopMayControl,
      agentJobs: async (_by) => {
        // Paged to the end (up to 50 pages of 1,000), so a large installation does not make every agent Stop recovery-required; only a really huge list is reported as cut.
        const all: Awaited<ReturnType<typeof jobs.unfinishedAll>>["jobs"][number][] = [];
        let after: string | undefined;
        for (let page = 0; page < 50; page++) {
          const got = await jobs.unfinishedAll(1000, after);
          all.push(...got.jobs);
          if (!got.truncated || got.next === undefined) return { jobs: all, truncated: false };
          after = got.next;
        }
        return { jobs: all, truncated: true };
      },
      cancelJob: (by, jobId, o) => jobs.requestCancel(by, { commandId: `stopjob-${jobId}-${o.force ? "force" : "ask"}`, jobId, reason: o.reason, ...(o.force ? { force: true } : {}) }),
      // A landing task's cleanup is paid from the queued work's own task, as the rest of its costs are (card P10b). The task is fixed at the charge's first try, so a pending charge tried again names the same one.
      charge: async (by, c) => budgets.charge(by, { commandId: c.commandId, activity: "stop-cleanup", taskId: await integratorWake.chargeTaskFor(c.commandId, c.taskId), ...(c.agentId === undefined ? {} : { agentId: c.agentId }), ...(c.costMicros > 0 ? { costMicros: c.costMicros } : {}), ...(c.computeMs > 0 ? { computeMs: c.computeMs } : {}) }),
    }), { mayHold: async (requestedBy, taskId) => { const p = await principals.get(requestedBy); return p !== undefined && p.state === "active" && stopMayControl((await grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString())) as Principal, taskId); }, onSettled: async (by, e) => { /* The controller writes the note under its own name at the owner's level, never as whoever settled the request (an agent may advance its own stop). */ /* A note that cannot be written does not cost a stopped task its lifecycle entry (T3 second review): the entry is written, then the note's failure is raised. */ let noteFailure: unknown; try { await noteSuspendedResponsibilities(responsibilities, { id: "service:stop-notes", kind: "owner", name: "stop-notes", grants: [] } as Principal, e, { teamAgents: (teamId) => agentsUnder(storage, { kind: "team", id: teamId }), taskResponsibilities: (taskId) => responsibilityChecks.responsibilitiesOfTask({ id: "service:stop-notes", kind: "owner", name: "stop-notes", grants: [] } as unknown as Principal, taskId) }); } catch (error) { noteFailure = error; /* #settle keeps the report best effort and swallows this, so the operator log is where a lost note shows (T3 third check). */ print(`A ${e.mode === "suspend" ? "Suspend" : "Stop"} finished (${e.intentId}), but its note on the affected responsibilities could not all be written (${error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200)}), so some of them may not say that their agent or check task was ${e.outcome.state}.`); } if (e.scope.kind === "task") await activity.record(by, { commandId: `${e.intentId}-act`, taskId: e.scope.id, kind: "lifecycle", summary: `${e.mode === "suspend" ? "Suspension" : "Stop"} ${e.outcome.state}${e.outcome.graceful ? "" : " (not graceful)"}${e.outcome.unresolved.length > 0 ? `; unresolved: ${e.outcome.unresolved.slice(0, 5).join(", ")}` : ""}.`, manifest: { refs: [{ kind: "stop-intent", id: e.intentId }] }, outcome: e.outcome.graceful && e.outcome.unresolved.length === 0 ? "confirmed" : "uncertain" } as never); if (noteFailure !== undefined) throw noteFailure; } });

    // Provider drain and cutover (card R04b): the owner's controls gate every route choice made through the fallback service, which the cutover cancels running calls on.
    // The same list rules as the routing table's (card R04c): a topology that would leave a model-using role without a valid fallback list is refused too, so neither change can break the lists.
    const cutover = cutoverLive = CutoverService.withEpoch(storage, epoch, routing, {}, {});
    const fallback = FallbackService.withEpoch(storage, epoch, routing, {}, cutover.gate());
    cutover.bind(fallback);
    wakeHost = MeetingWakeHost.withEpoch(storage, epoch, { rest: (agentId) => stops.agentRest(agentId), holds: (agentId) => pauses.agentHolds(agentId) });
    const handoffs = HandoffService.withEpoch(storage, epoch, { leases: integratorLeaseHandover(integratorLeases), asker: async (principalId) => { const p = await principals.get(principalId); return p === undefined || p.state !== "active" ? undefined : grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); }, onReturnGivenUp: async (by, e) => { await activity.record(by, { commandId: `${e.handoffId}-ret-${createHash("sha256").update(e.reason).digest("hex").slice(0, 12)}`, taskId: e.taskId, kind: "ownership", summary: `The temporary reassignment was not returned: ${e.reason}.`, manifest: { refs: [{ kind: "handoff", id: e.handoffId }] }, outcome: "confirmed" } as never); }, onTransferred: async (by, e) => { await activity.record(by, { commandId: `${e.handoffId}-act`, taskId: e.taskId, kind: "ownership", summary: `Handed over from ${e.from.kind} ${e.from.id} to ${e.to.kind} ${e.to.id}.${describeReassigned(e.reassigned)}${describeLeases(e.leases)}`, manifest: { refs: [{ kind: "handoff", id: e.handoffId }] }, outcome: "confirmed" } as never); }, pauses, stops, assignments, responsibilities: responsibilityHandover({
        responsibilities, projectOf: async (taskId) => (await projects.getTask(taskId))?.projectId,
        activeAgent: async (to) => { const p = await principals.get(`agent:${to.id}`); return p !== undefined && p.kind === "agent" && p.state === "active"; },
        // A duty moved at once; a new holder without the rights for it is reported to the owner, naming what is missing (owner decision 2026-10-30). Provisional set: read and write the duty, and work in the project.
        missingRights: async (agentPrincipalId, projectId) => { const p = await principals.get(agentPrincipalId); if (p === undefined) return ["responsibility.read", "responsibility.write", "attempt.work"]; const eff = await grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); return ["responsibility.read", "responsibility.write", "attempt.work"].filter((a) => !allows(eff as never, a, projectId)); },
        warn: async (w) => { await notifications.emitFromController({ commandId: `hnd-rwarn-${createHash("sha256").update(`${w.handoffId}\0${w.responsibilityId}`).digest("hex").slice(0, 24)}`, kind: "maintenance", level: "needs-you", ref: { kind: "responsibility", id: w.responsibilityId }, projectId: w.projectId, detail: `${w.agent} now answers for responsibility ${w.responsibilityId} after a hand-off but lacks ${w.missing.join(", ")}. Grant the right or reassign it.`.slice(0, 200) }); },
      }), sources: controllerHandoffSources({ getTask: (id) => projects.getTask(id), contracts,
      // The sender's own shared drafts and the responsibilities it answers for travel with the task (card L03g), read as the sender.
      drafts: async ({ taskId, projectId, from }) => { const p = await principals.get(`agent:${from.id}`); if (p === undefined) return []; const eff = await grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); const all: Awaited<ReturnType<typeof desks.list>>["items"] = []; for (let after: string | undefined, i = 0; i < 20; i++) { const page = await desks.list(eff as never, { ownerId: p.id, projectId, limit: 200, ...(after === undefined ? {} : { afterId: after }) }); all.push(...page.items); after = page.next; if (after === undefined) break; } return all.filter((r) => r.taskId === taskId && r.status === "draft" && r.visibility === "shared").map((r) => ({ id: r.id, title: r.title, body: r.body, updatedAt: r.updatedAt })); },
      responsibilities: async ({ projectId, from }) => { const p = await principals.get(`agent:${from.id}`); if (p === undefined) return []; const eff = await grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); return ((await responsibilities.list(eff as never, projectId, { state: "active" })) ?? []).filter((r) => r.ownerId === p.id).map((r) => ({ id: r.id, title: r.title, desiredCondition: r.desiredCondition, state: r.state, updatedAt: r.updatedAt })); },
      // Every kind of hold the controller keeps (card L03j): the checkout's workspace operation and any freeze it could not lift, the sender's integrator leases for the task, and the claims of the sender's responsibilities.
      locks: async ({ taskId, projectId, from, to }) => {
        const p = await principals.get(`agent:${from.id}`); if (p === undefined) return [];
        const out: string[] = [];
        const rightsOf = async (x: { id: string; kind: never; name: string; grants: never }) => grants.effective(x as never, new Date().toISOString());
        // What the recipient may see in detail (card L03j): its rights are read once for every kind of hold below. A recipient that is not an enrolled, active agent sees no details (a disabled principal cannot pass the doors either).
        // Rights that could not be read give no details (fail closed), and do not take the lines below with them.
        let teff: Awaited<ReturnType<typeof rightsOf>> | undefined;
        try { const tp = await principals.get(`agent:${to.id}`); teff = tp === undefined || tp.kind !== "agent" || tp.state !== "active" ? undefined : await rightsOf(tp as never); } catch { teff = undefined; }
        // The sender's integrator leases for this task, a freeze left by an ended workspace request, and the operation open on the checkout (whoever started it). Each failing read is a gap, said so.
        // Only the request itself (through the recovery loop) lifts a freeze, and the operation ends itself: the hand-off names them and never ends, lifts or takes over either.
        const read = async <T,>(run: () => Promise<T>): Promise<T | typeof UNREADABLE> => { try { return await run(); } catch { return UNREADABLE; } };
        out.push(...holdLines({
          taskId, sender: from.id, senderPrincipal: p.id,
          leases: await read(async () => (await integratorLeases.forTask(taskId)).filter((x) => x.holder === from.id)),
          frozen: await read(() => workspaceOps.heldFor(taskId)),
          open: await read(() => workspaceOps.openFor(taskId)),
        }, recipientSees(teff as never, projectId, taskId)));
        // Resource claims held by the responsibilities the sender answers for: the claim belongs to the responsibility, so it stays with the sender until that is reassigned. A failing read here is its own gap line and keeps the lines above.
        try {
          const eff = await rightsOf(p as never);
          const mine = await responsibilities.list(eff as never, projectId, { state: "active" });
          // The sender being unable to read responsibilities is a gap in what is known, not the absence of claims: say so rather than show only the checkout line as if complete.
          if (mine === undefined) { out.push("resource claims: not known; the sender may not read the project's responsibilities, so claims it holds are missing from this section, not absent"); return out; }
          const claims: { resourceId: string; responsibilityId: string }[] = [];
          let unchecked = 0;
          for (const r of mine) {
            if (r.ownerId !== p.id) continue;
            for (const resourceId of r.managed) { try { const c = await resources.heldClaim(resourceId); if (c !== undefined && c.responsibilityId === r.id) claims.push({ resourceId, responsibilityId: r.id }); } catch { unchecked++; } }
          }
          if (unchecked > 0) out.push(`resource claims: ${unchecked} managed ${unchecked === 1 ? "entry" : "entries"} of the sender's responsibilities could not be checked and ${unchecked === 1 ? "is" : "are"} missing from this section`);
          // Only what the recipient may see by name: it needs resource.read and to be able to read the responsibility; the rest is given as a count and kinds.
          const seeResources = teff !== undefined && allows(teff as never, "resource.read", projectId);
          const theirs = teff === undefined ? undefined : await responsibilities.list(teff as never, projectId, { state: "active" });
          const seeable = new Set((theirs ?? []).map((r) => r.id));
          const kinds = new Map<string, number>(); let hidden = 0;
          for (const c of claims) {
            if (seeResources && seeable.has(c.responsibilityId)) { out.push(`resource ${c.resourceId}: claimed by responsibility ${c.responsibilityId}; the claim stays with ${c.responsibilityId} until it is reassigned`); continue; }
            hidden++;
            const kind = (await resources.kindOf(c.resourceId).catch(() => undefined)) ?? "unknown";
            kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
          }
          if (hidden > 0) out.push(`resource claims: ${hidden} held by the sender's responsibilities (${[...kinds].map(([k, n]) => `${k} x${n}`).join(", ")}); details withheld, the recipient may not read them`);
        } catch { out.push("resource claims: could not be read just now, so any the sender's responsibilities hold are missing from this section, not absent"); return out; }
        // Every kind of hold was read: none is a known answer, not a gap.
        return out.length === 0 ? [LOCKS_NONE] : out;
      },
      agentState: async (id) => ((await storage.getAggregate({ kind: "agent", id }))?.body as unknown as { state?: "active" | "retired" } | undefined)?.state, canWork: async (agentId, projectId) => { const p = await principals.get(`agent:${agentId}`); if (p === undefined || p.state !== "active") return false; const eff = await grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); return allows(eff as never, "attempt.work", projectId); } }) });
    const continuations = ContinuationService.withEpoch(storage, epoch);
    const resumeSettings = ResumeSettingsService.withEpoch(storage, epoch, undefined, { warn: async (d) => { await notifications.emitFromController({ commandId: `resume-settings-damaged:${d.revision}`, kind: "maintenance", level: "needs-you", ref: { kind: "resume-settings", id: "main" }, detail: d.detail }); } });
    // What happens when a host stops reporting while it holds work: warn, then (unless the owner turned it off) re-place after the grace period. The owner's setting over the start-up defaults (12 hours, on).
    const quietHostSettings = QuietHostSettingsService.withEpoch(storage, epoch, undefined, { warn: async (d) => { await notifications.emitFromController({ commandId: `quiet-host-settings-damaged:${d.revision}`, kind: "maintenance", level: "needs-you", ref: { kind: "quiet-host-settings", id: "main" }, detail: d.detail }); } });
    // A recorded search of the task's own project is made again by the controller with its recorder's current rights (card L04d), against the project's event stream for its position.
    const searchEvents = EventService.withEpoch(storage, epoch);
    // Card Q02: a dependency recorded again looks at the task's QA evidence at once (evidence judged against the old observation is invalidated and its re-check scheduled); best effort, the scheduler's round looks again.
    const contextDependencies = DependencyService.withEpoch(storage, epoch, { recorded: async (taskId) => { await qaEvidence.dependenciesChanged(taskId); }, searches: {
      reader: (id) => principals.current(id),
      digest: async (reader, projectId, query) => (await retrieval.searchDigest(reader, { projectId, query })).hash,
      position: async (projectId) => { const at = await searchEvents.since(`project:${projectId}`, Number.MAX_SAFE_INTEGER, 1); return { next: at.head, floor: at.floor }; },
    } });
    // Hosts capture continuations and the agent records what its work relied on through the state API (card L04c). A host captures only for a live attempt it runs or is pinned to; with no dispatcher, none.
    let dependencyNotes: DependencyNotes | undefined;
    const continuationOps: ContinuationOps = {
      capture: (by, command) => continuations.capture(by, command), latest: (by, taskId) => continuations.latest(by, taskId), history: (by, taskId, page) => continuations.history(by, taskId, page),
      record: (by, command) => contextDependencies.record(by, command), manifest: (by, taskId) => contextDependencies.get(by, taskId), searchDependency: (by, query) => contextDependencies.searchDependency(by, query),
      // Card L04g: the agent names what it relied on and the controller looks and fills in (set below, once the look and the reader exist).
      note: (by, command) => dependencyNotes!.note(by, command),
      hostHolds: async (hostId, taskId) => {
        if (dispatch === undefined) return false;
        for (const id of await dispatch.dispatcher.liveAttemptsOf(dispatch.principal, { taskId })) {
          const d = await dispatch.dispatcher.get(dispatch.principal, id);
          if (d !== undefined && d.taskId === taskId && (d.hostId === hostId || d.pinnedHost === hostId)) return true;
        }
        return false;
      },
    };
    // The two ports of a checked resume that were only stand-ins (card L04d): what the recorded files and directories look like here
    // now, read from the checkout the task's repository is bound at before the attempt it checks starts, and a reviewer agent's reasoned verdict on each
    // change. Whatever the host supplies outright for either port is used instead of these.
    const RESUME_READER: Principal = { id: "service:resume-check", kind: "service", name: "resume-check", grants: [] };
    const remoteHostIds: ReadonlySet<string> = new Set((options.dispatch?.remote?.hosts ?? []).map((h) => h.hostId));
    // What the recorded files and directories look like now (card L04e): a task placed on a remote host is looked at by that host on its own disk, one placed here is read from the checkout its worker works in (`resumeCheckout`), else the folder its
    // repository is bound at; the project's paths apply to either. Whatever cannot be looked at stays unobserved, so the check says `unknown`.
    const resumeProbeOn = resumeProbeEnabled(options.resumeProbe, remoteHostIds.size) && options.resume?.observe === undefined;
    // Card L04g: the texts this process's checks and notes read (a file hashed here, an external or MCP resource read), for the reviewer's view of what changed. Bounded and short-lived; content a remote host looked at never comes here.
    const recentTexts = new RecentTexts();
    const keepText = (taskId: string, entryId: string, bytes: Uint8Array): void => { recentTexts.set(taskId, entryId, keptText(bytes), createHash("sha256").update(bytes).digest("hex")); };
    const lookDeps = {
      manifest: async (taskId: string) => await contextDependencies.get(RESUME_READER, taskId),
      placedHostOf: async (taskId: string) => {
        const placed = (await storage.getAggregate({ kind: "task-placement", id: taskId }))?.body as { hostId?: unknown } | undefined;
        return typeof placed?.hostId === "string" ? placed.hostId : undefined;
      },
      remoteHostIds,
      binding: async (taskId: string) => await resources.checkoutLocation(taskId),
      ...(options.resumeCheckout === undefined ? {} : { workerCheckout: options.resumeCheckout }),
      remote: () => (dispatch?.remote === undefined ? undefined : { remote: dispatch.remote, by: dispatch.principal }),
      ...(typeof options.resumeProbe === "object" ? { limits: options.resumeProbe, ...(options.resumeProbe.remoteWaitMs === undefined ? {} : { remoteWaitMs: Math.max(1, Math.min(60_000, Math.floor(options.resumeProbe.remoteWaitMs))) }) } : {}),
      onFault: (detail: string) => { options.onInternalError?.(new Error(`the resume dependency probe: ${detail}`)); },
      keep: keepText,
    };
    // Card L04g: external and MCP resources a task recorded are read again only where the owner allowed it (resume.externalReads, then the task's own network grant or an approved remote MCP server that lists the resource).
    // One bounded request per resource, through the web tool's guarded reader or the MCP connector's checked connection; whatever is not read is unknown with the reason.
    let resumeMcpClient: RemoteMcpClient | undefined;
    const readResources = resourceReader({
      allowed: async () => (await configuration.installationValue("resume.externalReads")) === true,
      get external(): ExternalRead | undefined { return dispatch?.network?.web; },
      get mcp(): McpRead | undefined {
        const parts = dispatch?.mcp;
        if (parts === undefined) return undefined;
        resumeMcpClient ??= new RemoteMcpClient(parts.connector, { ...(options.dispatch?.mcp?.transport ?? {}), maxBytes: RESOURCE_READ_LIMITS.bytes, timeoutMs: RESOURCE_READ_LIMITS.ms });
        const client = resumeMcpClient;
        return { readable: (read) => parts.service.resumeReadable(RESUME_READER, read), read: (serverId, uri) => client.readResource(serverId, uri) };
      },
      onFault: (detail) => { options.onInternalError?.(new Error(`the resume resource read: ${detail}`)); },
    });
    dependencyNotes = new DependencyNotes({
      dependencies: contextDependencies,
      ...(resumeProbeOn ? { look: entriesLook(lookDeps), textAt: (taskId: string, entryId: string, hash: string) => recentTexts.at(taskId, entryId, hash) } : {}),
      resources: async (manifest, attemptId, mode) => await readResources(manifest, attemptId, mode),
    });
    const resumeObserve = !resumeProbeOn ? undefined : resumeObserver(lookDeps);
    // What a check observes (card L04g): the files and directories (this machine's probe, a remote host's look, or the host's own `resume.observe`, which wins for what it reports), and the external and MCP resources read again
    // where the owner allowed it. The texts of the resources read are kept for the reviewer's view.
    const filesObserve = options.resume?.observe ?? resumeObserve;
    const observeAll = resumeObservation({ files: filesObserve, manifest: async (taskId) => await contextDependencies.get(RESUME_READER, taskId), read: readResources, recent: recentTexts });
    // The reviewer's view of each change (card L04g): a diff of the text kept at recording and the text read now, unless the owner turned it off (resume.reviewerSeesChanges).
    const views = changeViews({ manifest: async (taskId) => await contextDependencies.get(RESUME_READER, taskId), textOf: (taskId, entry) => contextDependencies.textOf(taskId, entry), recent: recentTexts });
    const changeView = async (taskId: string, change: DeltaItem): Promise<{ readonly diff: string } | { readonly none: string } | undefined> => {
      let on: unknown;
      try { on = await configuration.installationValue("resume.reviewerSeesChanges"); } catch { return undefined; }
      return on === false ? undefined : await views(taskId, change);
    };
    // One bounded client over the host's raw reviewer client (card W10 wiring), shared by the resume reviewer and the second agent of a done, so the two share its slots.
    const boundedReviewer = options.reviewerModel === undefined ? undefined : new BoundedReviewerModel(options.reviewerModel);
    const resumeTask = async (taskId: string): Promise<{ title?: string; nextStep?: string } | undefined> => {
      const task = await projects.getTask(taskId);
      const latest = await continuations.latest(RESUME_READER, taskId).catch(() => undefined);
      return task === undefined && latest === undefined ? undefined : { ...(task === undefined ? {} : { title: task.title }), ...(latest === undefined ? {} : { nextStep: latest.continuation.nextStep }) };
    };
    // The reviewer's calls go through the controller's routed client (failures classified, blocked routes skipped) and are counted against the daily cap on the controller's own model calls (card L04d).
    const reviewModel = options.resumeReview === undefined ? undefined : new GuardedModelCall(options.resumeReview.model, { spend: ChatSpendService.withEpoch(storage, epoch), onSpendFailure: (error) => options.onInternalError?.(error) });
    const reviewer = options.resumeReview === undefined || reviewModel === undefined || options.resume?.review !== undefined ? undefined : new ResumeReviewer(reviewModel, {
      routes: options.resumeReview.routes ?? chatRoutes(routing, { role: options.resumeReview.role ?? "safety-supervisor" }),
      ...(options.resumeReview.tellTask === false ? {} : { task: resumeTask }),
      onFailure: (route, detail) => { options.onInternalError?.(new Error(`the resume reviewer on ${route}: ${detail}`)); },
      change: changeView,
    });
    // The shipped resume reviewer (card L04d wiring): with no explicit `resumeReview` or `resume.review`, the host's raw client (`reviewerModel`, what the launcher passes) is bounded, put behind the same routed,
    // metered client and asked only on the route the owner set (`resume.reviewerRoute`, read at every review). It fails closed: when it cannot run (no route, an unusable route, the cap, a model that does not
    // answer on any route) the check records the review as NOT RUN with why and every change waits for the owner, as with no reviewer at all; it never blocks a resume the old rule would let the owner decide.
    const shippedResumeRoutes = reviewerRoute({ setting: () => configuration.installationValue(RESUME_REVIEWER_ROUTE_SETTING), routing, purpose: "resume" });
    const shippedReviewer = reviewer !== undefined || options.resumeReview !== undefined || options.resume?.review !== undefined || boundedReviewer === undefined ? undefined
      : new ResumeReviewer(new GuardedModelCall(boundedReviewer, { spend: ChatSpendService.withEpoch(storage, epoch), onSpendFailure: (error) => options.onInternalError?.(error) }), {
        routes: shippedResumeRoutes, task: resumeTask,
        onFailure: (route, detail) => { options.onInternalError?.(new Error(`the resume reviewer on ${route}: ${detail}`)); },
        change: changeView,
      });
    const shippedReview = shippedReviewer === undefined ? undefined : async (request: Parameters<ResumePorts["review"]>[0]): Promise<Awaited<ReturnType<ResumePorts["review"]>>> => {
      // The route is read first so an unset or unusable one is said as such, before anything is put together for a model.
      try { await shippedResumeRoutes(); } catch (error) { throw new ReviewNotRun(error instanceof Error ? error.message : String(error)); }
      try { return await shippedReviewer.review(request); } catch (error) { throw new ReviewNotRun(`the resume reviewer gave no verdict: ${error instanceof Error ? error.message : String(error)}`); }
    };
    // Card W10: the second agent's calls go through the same routed, metered client as the reviewer's, under the same daily cap.
    // The shipped composition (card W10 wiring): the host's raw client (`reviewerModel`) is bounded, put behind the same routed, metered client, and asked only on the route the owner set (`report.reviewerRoute`, read at every questioning).
    // With no route set the questioning is recorded as not run, never as passed. An explicit `reportInterrogation` of the host is used as it is, as before.
    const reviewerClient = options.reportInterrogation !== undefined ? undefined : boundedReviewer;
    const interrogator = options.reportInterrogation === undefined && reviewerClient === undefined ? undefined : new ReportInterrogator(new GuardedModelCall(options.reportInterrogation?.model ?? reviewerClient!, { spend: ChatSpendService.withEpoch(storage, epoch), onSpendFailure: (error) => options.onInternalError?.(error) }), {
      routes: options.reportInterrogation !== undefined ? (options.reportInterrogation.routes ?? chatRoutes(routing, { role: options.reportInterrogation.role ?? "safety-supervisor" })) : reviewerRoute({ setting: () => configuration.installationValue(REVIEWER_ROUTE_SETTING), routing }),
      onFailure: (route, detail) => { options.onInternalError?.(new Error(`the report interrogator on ${route}: ${detail}`)); },
      // W09 fixes: the shipped client bounds each call itself (`reviewerCallLimits`, at most `hardTimeoutMs`, after at most `waitMs` for a slot), so the interrogator's own limit is only the backstop above both; at 120 s it would
      // give up on a reasoning route the client still allows.
      ...(options.reportInterrogation === undefined ? { callTimeoutMs: REVIEWER_CALL_LIMITS.hardTimeoutMs + REVIEWER_LIMITS.waitMs + 15_000 } : {}),
    });
    const resumePorts: Partial<ResumePorts> = {
      ...(reviewer === undefined ? {} : { review: (request) => reviewer.review(request) }),
      ...(shippedReview === undefined ? {} : { review: shippedReview }),
      ...options.resume,
      // The files part of `observeAll` is the host's own `resume.observe` when it gave one (card L04d), so the host's port still wins for what it reports.
      observe: observeAll,
    };
    const resumes = ResumeCheckService.withEpoch(storage, epoch, { continuations, dependencies: contextDependencies, blockers: BlockerService.withEpoch(storage, epoch), ports: controllerResumePorts(storage, resumePorts),
      // The owner's decline releases the task while the held attempt is still its active one, and closes the dispatcher's notice that it is held (card L04c).
      release: async (by, taskId, attemptId) => {
        const a = await assignments.getAssignment(taskId);
        if (a === undefined || a.state !== "assigned" || a.activeAttemptId !== attemptId) return;
        await assignments.releaseTask({ commandId: `rck-decline-release:${attemptId}`, actor: by.id, taskId, expectedRevision: a.revision, reason: "the owner declined to resume it on inputs that changed" });
      },
      settle: async (checkId, projectId) => { await notifications.settleFromController({ commandId: `dpa-ntf-done:resume-review:${checkId}`, kind: "maintenance", ref: { kind: "resume-check", id: checkId }, projectId }); },
    }, { rounds: () => resumeSettings.effective() });
    resumesLive = resumes;
    // The identity that carries out what a meeting decided and was allowed: a service with no grants of its own (the carrying agent's rights are checked separately).
    const meetingController = { id: "service:meeting-records", kind: "service", name: "meeting-records", grants: [] } as Principal;
    const reassignApplier = taskReassignApplier(assignments, projects, principals,
        // The rights the work needs, checked the way the services check them (the agent's own effective grants): the ones it lacks.
        async (agentId, projectId, taskId) => { const p = await principals.get(agentId); if (p === undefined || p.state !== "active") return ["task.read", "attempt.work"]; const eff = await grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); return ["attempt.work", "task.read"].filter((a) => !allows(eff as never, a, projectId, { resource: { kind: "task", id: taskId } })); },
        // Owner decision 2026-10-30: a reassignment is made at once; a new holder without the rights is reported to the owner (and the chair), once per change (the notification's command ID comes from the change's).
        reassignWarningSink({ notifications, storage, messages }));
    const records = MeetingRecordService.withEpoch(storage, epoch, { meetings, decisions }, {
      // Card M06: quorum and adoption threshold are configurable per installation and pinned when each vote opens (never changing mid-vote).
      voteRules: async () => {
        const v = await configuration.installationValues(["meeting.vote.quorum", "meeting.vote.threshold"]);
        const q = v["meeting.vote.quorum"];
        const t = v["meeting.vote.threshold"];
        return {
          ...(q === "majority" || q === "two-thirds" || q === "unanimous" ? { quorum: q } : {}),
          ...(t === "majority" || t === "two-thirds" || t === "unanimous" ? { threshold: t } : {}),
        };
      },
      // A cited record may be shown to a meeting's readers only when it is a project-visible kind and exists; desks, scratch and unknown kinds stay private (card M02e).
      shareable: shareableCite(storage),
      // A meeting may retitle or reword a task; the change is made by the project service as the agent that holds the right, and only once (card M02c).
      appliers: { "task.update": taskUpdateApplier(projects), "task.reassign": reassignApplier, "budget.raise": budgetRaiseApplier(budgets, meetingController, projects), "grant.add": grantApplier(grants, meetingController, projects) },
      // Changes that widen rights or spend (a budget raise and a grant are both registered) are carried out without the owner only when the approval policy lets their class through: the profile, with a specific setting overriding it (owner decision 2026-10-29).
      widening: async (cls, projectId) => {
        const cell = await PolicyService.withEpoch(storage, epoch, grants, { roles: (id) => agents.rolesOfPrincipal(id) }).classMode(projectId, cls);
        // The engine keeps a change of rights a decision for the owner whatever the profile says, so a vote widens rights without the owner only where the owner set that cell by hand (a specific setting overrides the profile).
        return wideningDecision(cell, cls);
      },
      // At most this many widening changes per decision on the policy's leave alone (card M02g); the owner turns the limit off with meeting.decision.limitPolicyWidening.
      policyWideningLimit: async () => { const v = await configuration.installationValues(["meeting.decision.limitPolicyWidening", "meeting.decision.maxPolicyWidening"]); return v["meeting.decision.limitPolicyWidening"] === false ? undefined : typeof v["meeting.decision.maxPolicyWidening"] === "number" ? v["meeting.decision.maxPolicyWidening"] : 3; },
      // A change that was carried out, or refused, is a step in the task it names (card C09f); the step is written by the controller itself (a service identity with no grants, which the activity service accepts as a service).
      onChange: async (e) => {
        if (e.target.kind !== "task") return;
        // Only a task of the decision's own project: the target and the words are an agent's, and this identity may write to any task.
        if ((await projects.getTask(e.target.id))?.projectId !== e.projectId) return;
        await activity.record({ id: "service:meeting-records", kind: "service", name: "meeting-records", grants: [] } as Principal, { commandId: `mdn-act:${e.decisionId}:${e.index}:${e.state}`, taskId: e.target.id, kind: "meeting-decision", summary: `A meeting decision ${e.state === "applied" ? "changed" : "could not change"} this task: ${e.summary}${e.reason === undefined ? "" : ` (${e.reason})`}.`, manifest: { refs: [{ kind: "meeting-decision", id: e.decisionId }] }, outcome: e.state === "applied" ? "confirmed" : "failed" } as never);
      },
      authority: async (principalId) => { const p = await principals.get(principalId); return p === undefined || p.state !== "active" ? undefined : grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); },
      // The cap across decisions on the same leave, per project (card M02h); switched off with the same setting as the per-decision limit.
      policyWideningCap: async () => { const v = await configuration.installationValues(["meeting.decision.limitPolicyWidening", "meeting.decision.maxPolicyWideningPerDay"]); return v["meeting.decision.limitPolicyWidening"] === false ? undefined : { max: typeof v["meeting.decision.maxPolicyWideningPerDay"] === "number" ? v["meeting.decision.maxPolicyWideningPerDay"] : 10, windowMinutes: 1440 }; },
      holdExpiryMinutes: async () => { const v = await configuration.installationValues(["meeting.decision.holdExpiryDays"]); const days = typeof v["meeting.decision.holdExpiryDays"] === "number" ? v["meeting.decision.holdExpiryDays"] : 14; return days * 1440; },
      ...(options.meetingRecords?.narrate === undefined ? {} : { narrate: options.meetingRecords.narrate }),
      ...(options.meetingRecords?.steward === undefined ? {} : {
        steward: options.meetingRecords.steward,
        // The switch counts only while the steward can answer (card M02h, review): with no usable model route the vote puts the change to the owner at once, as with the switch off, instead of leaving it unasked until an apply
        // finds the steward unable to answer. A check that fails counts as unable.
        stewardEnabled: async (cls: "access-change" | "spend") => {
          const v = await configuration.installationValues(["meeting.decision.steward", "meeting.decision.stewardRights"]);
          if (v["meeting.decision.steward"] !== true || (cls !== "spend" && v["meeting.decision.stewardRights"] !== true)) return false;
          const unavailable = options.meetingRecords?.stewardUnavailable;
          return unavailable === undefined ? true : (await unavailable().catch(() => "unchecked")) === undefined;
        },
      }),
      ...(options.meetingRecords?.autoReturnMinutes === undefined ? {} : { autoReturnMinutes: options.meetingRecords.autoReturnMinutes }),
    });
    recordsLive = records;
    // The meeting floor (card M05): the facilitator over the record. Its defaults are the meeting.floor.* settings; it never holds a tool.
    // Settings kept under a retired meeting.floor.* name move to the procedure's key once, so an owner's choice is not lost.
    await configuration.migrateSettings(FLOOR_RETIRED_SETTINGS);
    const floor = MeetingFloorService.withEpoch(storage, epoch, {
      records, deskReads: MeetingDeskReadService.withEpoch(storage, epoch), meetings, service: { id: "service:meeting-floor", kind: "service", name: "meeting-floor", asOf: "2026-01-01T00:00:00.000Z", grants: [{ action: "meeting.manage", project: "*" }, { action: "meeting.read", project: "*" }] } as Principal,
      runner: options.meetingFloor?.runner ?? { turn: async () => { throw new DomainError("unavailable", "no model route is set up for meetings on this controller"); } },
      principalOf: async (agentId) => { const p = await principals.get(agentId); return p === undefined || p.state !== "active" ? undefined : grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); },
      // The floor's own settings (meeting.floor.*); the rounds, objection reruns, tabling and revision limit are the procedure's (meeting.rounds and the like), one choice for the owner.
      settings: async () => floorSettingsFrom(await configuration.installationSettings(FLOOR_SETTINGS.map((d) => d.key))),
      procedure: () => procedureLive,
      settleOwner: async (n) => { for (const k of n.kinds) await notifications.settleFromController({ commandId: `meeting-${k}-settled-${n.recordId}-${Date.now().toString(36)}`, kind: "maintenance", ref: { kind: `meeting-${k}`.slice(0, 40), id: n.recordId }, projectId: n.projectId }); },
      notifyOwner: async (n) => { await notifications.emitFromController({ commandId: `meeting-${n.kind}-${n.recordId}${n.key === undefined ? "" : `-${n.key}`}`.slice(0, 120), kind: "maintenance", level: "needs-you", ref: { kind: `meeting-${n.kind}`.slice(0, 40), id: n.recordId }, projectId: n.projectId, detail: n.text.slice(0, 200) }); },
      // A follow-up the meeting left open is given to the agent that owns it (best effort: the task stays open and names its owner when that cannot be done); a cited source is checked only in the meeting's own project.
      followUps: floorFollowUps({ createTask: async (c) => projects.createTask(c as never), assignTask: async (c) => assignments.assignTask(c), actor: meetingController.id }),
      sourceRevision: floorSourceRevision(storage),
      ...(options.meetingFloor?.checkpointOf === undefined ? {} : { checkpointOf: options.meetingFloor.checkpointOf }),
      ...(options.meetingFloor?.persona === undefined ? {} : { persona: options.meetingFloor.persona }),
      ...(options.meetingFloor?.deskNotes === undefined ? {} : { deskNotes: options.meetingFloor.deskNotes }),
      ...(options.meetingFloor?.budget === undefined ? {} : { budget: options.meetingFloor.budget }),
    }, options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock });
    // The meeting procedure (card M06): the owner's settings are read from the installation layer each time a procedure begins; a follow-up for tabled research is an ordinary task owned by the member who asked for time.
    const procedureService = MeetingProcedureService.withEpoch(storage, epoch, records, {
      ...(options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock }),
      settings: async () => { const v = await configuration.installationValues([...PROCEDURE_SETTING_KEYS]); return { ...(typeof v["meeting.rounds"] === "number" ? { rounds: v["meeting.rounds"] } : {}), ...(typeof v["meeting.objection.reruns"] === "number" ? { objectionReruns: v["meeting.objection.reruns"] } : {}), ...(typeof v["meeting.vote.maxRevisions"] === "number" ? { maxRevisions: v["meeting.vote.maxRevisions"] } : {}), ...(typeof v["meeting.tabling"] === "boolean" ? { tabling: v["meeting.tabling"] } : {}), ...(typeof v["meeting.echoFlag"] === "boolean" ? { echoFlag: v["meeting.echoFlag"] } : {}), ...(v["meeting.seating"] === "diverse" || v["meeting.seating"] === "listed" ? { seating: v["meeting.seating"] as "diverse" | "listed" } : {}) }; },
      // With a model route the floor is the members and the chair of every motion; a host's own port (tests) still wins.
      ...(options.meetingFloor?.runner === undefined ? {} : { floor: floor.asMembers(), chair: floor.asChair(), actAs: async (agentId: string) => { const p = await principals.get(agentId); return p === undefined || p.state !== "active" ? undefined : grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants }, new Date().toISOString()); } }),
      ...(options.meetingProcedure ?? {}),
      followUp: async (t) => {
        const made = await projects.createTask({ commandId: t.commandId, actor: meetingController.id, projectId: t.projectId, title: t.title, description: t.description });
        // The task belongs to the member who asked for time to research; an assignment that cannot be made leaves the task open and findable by its title.
        try { await assignments.assignTask({ commandId: `${t.commandId}:own`, actor: meetingController.id, taskId: made.id, owner: { kind: "agent", id: t.agent } } as never); } catch { /* the task stays unassigned */ }
        return { taskId: made.id };
      },
    });
    procedureLive = procedureService;
    floorLive = floor;
    // The attendance service lives with the dispatcher (it needs the budget and the pause service it was composed with), which starts after the API: calls reach it when it is there.
    const attendance = new Proxy({}, { get: (_t, method: string) => (...args: unknown[]) => { const live = dispatch?.attendance as unknown as Record<string, (...x: unknown[]) => unknown> | undefined; if (live === undefined) throw new DomainError("unavailable", "meeting attendance is not running: the dispatcher is not"); return live[method]!(...args); } }) as NonNullable<ConstructorParameters<typeof StateApi>[0]["attendance"]>;
    const standups = new Proxy({}, { get: (_t, method: string) => (...args: unknown[]) => { const live = dispatch?.standups as unknown as Record<string, (...x: unknown[]) => unknown> | undefined; if (live === undefined) throw new DomainError("unavailable", "stand-ups are not running: the dispatcher is not"); return live[method]!(...args); } }) as NonNullable<ConstructorParameters<typeof StateApi>[0]["standups"]>;
    // A watch is dispatched only by the principal that set it up, so the owner's request is carried out as the dispatcher, which runs the dispatching (card H13b).
    const asDispatcher = (owner: Principal): { watches: NonNullable<typeof dispatch>["watches"]; by: Principal } => {
      if (owner.kind !== "owner") throw new DomainError("forbidden", `${owner.id} may not set up watches`);
      if (dispatch === undefined) throw new DomainError("unavailable", "event watching is not running: the dispatcher is not");
      return { watches: dispatch.watches, by: dispatch.principal };
    };
    const watchControl = {
      create: async (owner: Principal, command: { commandId: string; stream: string; taskId: string; kinds?: readonly string[]; cooldownSeconds?: number; batch?: number }) => { const w = asDispatcher(owner); return w.watches.watch(w.by, command); },
      cancel: async (owner: Principal, command: { commandId: string; watchId: string }) => { const w = asDispatcher(owner); await w.watches.cancelWatch(w.by, command); },
      list: async (owner: Principal) => { const w = asDispatcher(owner); return w.watches.activeOf(w.by); },
      describe: async (owner: Principal) => { const w = asDispatcher(owner); return w.watches.describeActive(w.by); },
    };
    // Forwarding goes through the policy-edit service, which exists only when chat is configured and after the API (it uses the API).
    let policyEditsLive: PolicyEditService | undefined;
    const policyForward = { forward: async (by: Principal, request: { commandId: string; threadId: string; seq: number }) => { if (policyEditsLive === undefined) throw new DomainError("unavailable", "forwarding owner messages needs chat to be configured"); return policyEditsLive.forward(by, request); } };
    const backups = backupsLive = options.backup === undefined ? undefined : new BackupService(storage, { root: options.backup.directory, version: options.backup.version ?? "0.0.0", ...(options.backup.everyMs === undefined ? {} : { everyMs: options.backup.everyMs }), ...(options.backup.retention === undefined ? {} : { retention: options.backup.retention }), retentionSource: async () => { const v = await retentionSettings.effective(); const need = await preUpgradeNeed(); return { daily: v.backupDaily, weekly: v.backupWeekly, maxAgeDays: v.backupMaxAgeDays, preRestoreKept: v.preRestoreKept, preRestoreMaxAgeDays: v.preRestoreMaxAgeDays, ...(need === undefined ? {} : { preUpgrade: need }) }; }, ...(options.backup.now === undefined ? {} : { now: options.backup.now }), ...(blobStore === undefined ? {} : { blobs: blobStore }), ...(backupEncryption === undefined ? {} : { encryptionSource: async () => { const set = await backupEncryptionSetting!.effective(); return sealsBackups(set) ? { keyring: backupEncryption.keyring, scope: set.scope } : undefined; } }), ...(backupSecrets === undefined ? {} : { secrets: backupSecrets.source }), ...(piState === undefined ? {} : { piState }), ...(backupSigning === undefined ? {} : { signer: backupSigning }), scopeSource: () => backupScope!.effective(), scheduleSource: async () => { const c = await backupConfig!.effective(); return c.changedBy === "" ? undefined : { everyMs: c.everyHours * 3_600_000, hourUtc: c.hourUtc }; }, verifiedSource: async () => backupSystemRef?.verifiedNames() ?? new Set<string>(), afterBackup: async (made) => { await backupSystemRef?.afterBackup(made); } });
    // The configurable backup system (card K01c): copies to the owner's targets, their own retention, purge, test restore, key generations and the notices.
    const backupSystem: BackupSystem | undefined = backupSystemRef = options.backup === undefined ? undefined : new BackupSystem({ service: backups!, config: backupConfig!, root: options.backup.directory, notifications, retention: async () => { const v = await retentionSettings.effective(); const need = await preUpgradeNeed(); return { daily: v.backupDaily, weekly: v.backupWeekly, maxAgeDays: v.backupMaxAgeDays, preRestoreKept: v.preRestoreKept, preRestoreMaxAgeDays: v.preRestoreMaxAgeDays, ...(need === undefined ? {} : { preUpgrade: need }) }; }, ...(options.backup.now === undefined ? {} : { now: options.backup.now }), ...((options.backup.secrets?.store ?? options.backup.signing?.store) === undefined ? {} : { resolveSecret: (name: string) => { const why = keptSecretRefusal(name, keptSecretNames(), "a backup target"); if (why !== undefined) return Promise.reject(new Error(`the secret name "${name.slice(0, 80)}" cannot be a backup target's credential: ${why}; name another secret`)); return (options.backup!.secrets?.store ?? options.backup!.signing!.store).resolve(name); } }), ...(backupEncryption === undefined ? {} : { unlock: async () => { for (const m of ["passcode", "recovery"] as const) { try { return await backupEncryption!.unlock(m); } catch { /* the next method */ } } return undefined; } }), ...(options.backup.encryption === undefined ? {} : { keyringFile: options.backup.encryption.keyringFile }) });
    // The maintenance barrier (card K01h): while a restore is prepared, the stores below stop writing. Added in the order they are held.
    const barrier = new MaintenanceBarrier();
    if (backups !== undefined) barrier.add({ name: "backups", hold: async () => backups.hold() });
    barrier.add({ name: "dispatcher", hold: async () => { await dispatch?.driver.settle(); const live = dispatch === undefined ? [] : (await dispatch.dispatcher.liveAttempts(dispatch.principal)).filter((x) => x.state === "running"); if (live.length > 0) throw new Error(`${live.length} agent attempt(s) are still running: stop or pause the work first`); return () => undefined; } });
    // The remaining writers, each its OWN participant (card K01i): they used to be held only in effect (the dispatcher's tick is paused and commands are refused while the barrier is up). Each is wrapped where it is started, so a held one
    // does not start and the barrier waits for the run in flight.
    const work = new NamedWork();
    barrier.add(work.participant("retention-runner", ["retention.sweep"]));
    barrier.add(work.participant("meeting-drive-sweeps", ["meetings.drive"]));
    barrier.add(work.participant("notification-sweeps", ["notifications.run", "urgent.watch", "release.start-notices", "backup.proof-reminder"]));
    barrier.add(work.participant("handoff-and-resume-sweeps", ["handoffs.sweep", "resumes.sweep", "workend.complete", "scratch.recover", "landing.queue.bounds", "qa.review.schedule", "owncode.stop"]));
    barrier.add(work.participant("maintenance-loop", ["maintenance.tick"]));
    barrier.add(work.participant("release-window-loop", ["release.windows"]));
    const databaseTransfer = options.transfer === undefined || transferTargets.length === 0 || stateDirectory === undefined ? undefined : new DatabaseTransferService({
      storage, source: sourcePlace, targets: () => transferTargets, stateDirectory, barrier, epoch, enabled: async () => (await configuration.installationValue("database.transfer.enabled")) !== false,
      references: { ...(options.transfer.references?.checkpoints === undefined ? {} : { checkpoints: options.transfer.references.checkpoints }), ...(blobStore === undefined ? {} : { artifacts: async (digests: readonly string[]) => { const missing: string[] = []; for (const d of digests) if (!(await blobStore.has(d))) missing.push(d); return missing; } }) },
      ...(options.transfer.inject === undefined ? {} : { inject: options.transfer.inject }), ...(options.transfer.onSwitched === undefined ? {} : { onSwitched: () => options.transfer!.onSwitched!() }),
      ...(options.onInternalError === undefined ? {} : { onError: options.onInternalError }),
      ...(options.transfer.restart === undefined ? {} : { restart: options.transfer.restart, restartEnabled: async () => (await configuration.installationValue("database.transfer.restart")) !== false }),
      settings: {
        // The two switches live in the installation settings layer, so its revision is the one a change quotes (card F04m, third slice): a chat proposal pins the revision it was planned at and is
        // refused when anything changed the layer since, rather than applied over a change the owner did not see.
        get: async (by) => {
          const values = { enabled: (await configuration.installationValue("database.transfer.enabled")) !== false, restart: (await configuration.installationValue("database.transfer.restart")) !== false };
          if (by === undefined) return values;
          return { ...values, revision: (await configuration.layer(by as Parameters<typeof configuration.layer>[0], "installation", undefined))?.revision ?? 0 };
        },
        set: async (by, patch) => {
          const who = by as Parameters<typeof configuration.layer>[0];
          const set: Record<string, boolean> = { ...(patch.enabled === undefined ? {} : { "database.transfer.enabled": patch.enabled }), ...(patch.restart === undefined ? {} : { "database.transfer.restart": patch.restart }) };
          // One write that sets the switches and puts them into force together (review of card F04m, third slice): a stop cannot leave a switch staged, and nothing staged in the installation layer
          // (by anyone) goes into force with it, so a draft neither blocks the switches nor rides along. The caller's revision (0: nothing set yet) when given, else the layer as it is when written.
          try {
            return await configuration.change(who, { commandId: `${patch.commandId}-ch`, layer: "installation", ...(patch.expectedRevision === undefined ? {} : { expectedRevision: patch.expectedRevision }), set } as never);
          } catch (error) {
            if (error instanceof DomainError && error.code === "invalid_command" && error.message.startsWith("the configuration check refused it: ")) throw new DomainError("invalid_command", `the installation settings refused the change: ${error.message.slice("the configuration check refused it: ".length) || "no reason given"}`);
            throw error;
          }
        },
      },
    });
    transferLive = databaseTransfer;
    const pgStorage = options.storage.kind === "postgres" ? options.storage : undefined;
    // On PostgreSQL the restore is staged in a new schema of the same database, opened with the same server options as the live one (card K01i).
    const restoreDatabase = options.storage.kind === "sqlite" ? { sqlitePath: resolve(options.storage.path) } : { postgres: { url: pgStorage!.url, schema: pgStorage!.schema ?? "nimblenewt", openStaged: (schema: string) => PostgresStorage.open({ connectionString: pgStorage!.url, schema, allowUnsupportedServer: override, ...(pgStorage!.minimumServerVersionNum === undefined ? {} : { minimumServerVersionNum: pgStorage!.minimumServerVersionNum }) }) } };
    // The stores a restore left for remote hosts are delivered by this (card K01i); never while a restore is being prepared.
    const remotePiRestore = piTransfers === undefined || dataDirectory === undefined ? undefined : new RemotePiRestore({
      dataDirectory, transfers: piTransfers, held: () => barrier.held,
      ask: async (hostId, operation, requestId, transferId, waitMs) => dispatch!.remote!.askPiState(dispatch!.principal, hostId, operation, requestId, transferId, { waitMs }),
    });
    const stagedRestore = backups === undefined || dataDirectory === undefined ? undefined : new StagedRestore({ backups, root: options.backup!.directory, barrier, epoch,
      liveAttempts: async () => (dispatch === undefined ? 0 : (await dispatch.dispatcher.liveAttempts(dispatch.principal)).filter((x) => x.state === "running").length),
      stopAttempts: async (by, reason) => { if (dispatch === undefined || stopsLive === undefined) return; const d = dispatch; await stopAllWork({ stops: stopsLive, by, commandId: `restore-stop-${randomUUID()}`, reason, settle: { settled: async () => (await d.dispatcher.liveAttempts(d.principal)).every((x) => x.state !== "running"), step: () => d.driver.runOnce() } }); },
      ...(remotePiRestore === undefined ? {} : { remotePiState: async () => { const st = await remotePiRestore.state(); return st.waiting.length === 0 && st.delivered === 0 ? undefined : { ...st, note: "A restore puts each remote host's conversation stores back on this controller first; each is delivered to its host once the host is connected and its agent is not running (the controller asks again every half minute). Delivered stores are kept in restored-pi-state-delivered in the data directory." }; } }), ...restoreDatabase, dataDirectory, storage, ...(blobStore === undefined ? {} : { blobs: blobStore }), ...(piFinal === undefined ? {} : { piFinal }), piStateConfigured: piState !== undefined, ...(dataLock === undefined ? {} : { lock: dataLock }), confirmMinutes: async () => (await retentionSettings.effective()).restoreConfirmMinutes, changeMargin: async () => (await retentionSettings.effective()).restoreChangeMargin, ...(backupEncryption === undefined ? {} : { unlock: (m) => backupEncryption!.unlock(m) }), ...(backupSecrets === undefined ? {} : { secrets: backupSecrets.sink }), deletions: () => new DeletionLedger(join(options.backup!.directory, LEDGER_FILE)).read(), ...(backupSigning === undefined ? {} : { signatureTrust: () => backupSigning.trust() }), ...(options.backup!.restore?.onStaged === undefined ? {} : { onStaged: options.backup!.restore.onStaged }), ...(options.backup!.restore?.restart === undefined ? {} : { restart: options.backup!.restore.restart }), ...(options.backup!.now === undefined ? {} : { now: options.backup!.now }) });
    // The controller's own Urgent triggers (card U11c): no good backup in time, a silent host, repeated policy denials; swept by the dispatcher and told through the notification service.
    const urgentClock = options.notifications?.clock;
    const urgentWatch = new UrgentWatch({ notifications, critical: { holdsUp: () => critical.holdsUp() }, work: workSource({ tasks: projects, blockers: BlockerService.withEpoch(storage, epoch), assignments }), ...(backups === undefined ? {} : { backups }), hosts: HostService.withEpoch(storage, epoch, assignments, urgentClock === undefined ? {} : { clock: urgentClock }), ...(options.watchdog === undefined ? {} : { watchdog: watchdogSource(options.watchdog.file) }), ...(urgentClock === undefined ? {} : { clock: urgentClock }) });
    // The controller's security detectors (card U11d): a sign seen in the controller or reported by a worker's hook is told to the Urgent watch in the background, bounded and deduped.
    // The detectors count a subject's hour by the same clock as the Urgent watch they report to (the notifications clock when one is given), so the two never disagree about which hour a burst is in (a clock that fails or says no time falls back to the system's).
    const securityDetectors = new SecurityDetectors({ ...(urgentClock === undefined ? {} : { now: () => { try { const t = Date.parse(urgentClock()); return Number.isFinite(t) ? t : Date.now(); } catch { return Date.now(); } } }), report: (by, e) => urgentWatch.reportSecurityFrom(by, e), enabled: async () => (await notifications.controllerSettings()).securityDetectors !== false, onError: (error) => options.onInternalError?.(error) });
    // The quarterly proof of a backup unlock method is a notification with an escalation (card K01b3), and a change to backup encryption or the signing key is announced to the owner's inbox.
    const proofReminder = new BackupProofReminder({ notifications, source: { due: () => backupEncryption?.proofDue() ?? false, since: () => backupEncryption?.proofSince(), everyDays: backupEncryption?.proofEveryDays ?? 92 }, ...(options.backup?.now === undefined ? {} : { now: options.backup.now }) });
    backupConfig?.onChanged(async (change) => { await notifications.emitFromController({ commandId: `bcfg:${change.what}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, kind: "maintenance", ref: { kind: "backup-config", id: change.what }, level: "notice" as const, label: change.what === "target-added" ? "A backup target was added" : change.what === "target-removed" ? "A backup target was removed" : "The backup schedule changed", detail: change.text.slice(0, 190) }); });
    backupScope?.onChanged(async (change, by) => { await notifications.emitFromController({ commandId: `bsc:${JSON.stringify(change.after)}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, kind: "maintenance", ref: { kind: "backup-scope", id: "setting" }, ...(change.wider ? {} : { level: "notice" as const }), label: change.wider ? "Backups now leave out more" : "Backups now leave out less", detail: `${backupScope.text(change.after)} (set by ${by})`.slice(0, 190) }); });
    backupEncryptionSetting?.onChanged(async (change, by) => { await notifications.emitFromController({ commandId: `bes:${change.after.enabled}:${change.after.scope}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, kind: "maintenance", ref: { kind: "backup-encryption", id: "setting" }, ...(change.weaker ? {} : { level: "notice" as const }), label: change.weaker ? "Backup encryption was made weaker" : "Backup encryption was strengthened", detail: `${backupEncryptionSetting.text(change.after)} (set by ${by})`.slice(0, 190) }); });
    // Replacing the backup key is announced both when the owner approves it and when the new key takes over at the start (card K01b): approval is the owner's word, the switch is when later backups are sealed for it.
    backupKeyPin?.onApproval(async (c) => { await notifications.emitFromController({ commandId: `bka:${c.approved === null ? "withdrawn" : c.approved.slice(0, 16)}:${c.revision}`, kind: "maintenance", ref: { kind: "backup-encryption", id: "key-approval" }, ...(c.approved === null ? { level: "notice" as const } : {}), label: c.approved === null ? "A new backup key was no longer approved" : "A new backup key was approved", detail: (c.approved === null ? `The approval of a new backup key was withdrawn (by ${c.by}); the key in use stays ${c.pinned.slice(0, 16)}.` : `Fingerprint ${c.approved.slice(0, 16)} was approved by ${c.by} to replace the backup key ${c.pinned.slice(0, 16)} at the next start. Backups already made stay readable only with the old key's passcode or recovery file.`).slice(0, 190) }); });
    await backupKeyPin?.announceReplacement(async (r) => { await notifications.emitFromController({ commandId: `bks:${r.fingerprint.slice(0, 16)}:${r.revision}`, kind: "maintenance", ref: { kind: "backup-encryption", id: "key-switch" }, label: "The backup key was replaced", detail: `New backups are now sealed for the key with fingerprint ${r.fingerprint.slice(0, 16)}, which the owner approved. Backups made before stay readable only with the old key's passcode or recovery file.`.slice(0, 190) }); }).catch((error: unknown) => print(`The owner could not be told about the backup key switch yet (tried again at the next start): ${error instanceof Error ? error.message : String(error)}`));
    backupSigning?.onRotated(async (entry, by) => { await notifications.emitFromController({ commandId: `bsr:${entry.keyId.slice(0, 16)}`, kind: "maintenance", ref: { kind: "backup-signing", id: entry.keyId.slice(0, 16) }, level: "notice", label: "A new backup signing key was made", detail: `Generation ${entry.generation} (key ${entry.keyId.slice(0, 16)}) set by ${by}. Save its public key off this machine (backup.signing.status).`.slice(0, 190) }); });
    const improvements = ImprovementService.withEpoch(storage, epoch, { meetings });
    // Which of the event sources the owner has turned off (card H13f); the list is the host's, or the built-in one.
    // The built-in ones are task completion and (card H13f) model availability from the router's health record, told to every active project.
    const eventSourceList = options.eventSources ?? defaultEventSources(projects, Date.now, { health: () => cutover.healthStates(), projects: () => activeProjectIds(projects) });
    // The sources the owner defines in settings (card H13f: timers, files and folders, git repositories, service health) are added to the host's list at every tick, so they need no restart.
    const eventSourceSettings = EventSourceSettingsService.withEpoch(storage, epoch, () => eventSourceList, { ...(options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock }), streams: async (projectId, taskId) => {
      const project = await projects.getProject(projectId);
      if (project === undefined) throw new DomainError("not_found", `projectId: no project ${projectId}`);
      if (taskId !== undefined && (await projects.getTask(taskId))?.projectId !== projectId) throw new DomainError("not_found", `taskId: no task ${taskId} in that project`);
    } });
    // What one local agent may use: the owner's setting over the start-up figures (card H12k).
    const workerLimits = WorkerLimitsSettingsService.withEpoch(storage, epoch, checkLocalWorkerLimits(options.dispatch?.local?.limits));
    // How long an attempt may run and how many attempts are admitted: off unless the owner (or a start-up option) turns them on.
    const dispatchLimits = DispatchLimitsSettingsService.withEpoch(storage, epoch, { ...(options.dispatch?.dispatcher?.attemptMs === undefined ? {} : { attemptMs: options.dispatch.dispatcher.attemptMs }), ...(options.dispatch?.dispatcher?.maxAttempts === undefined ? {} : { maxAttempts: options.dispatch.dispatcher.maxAttempts }) });
    // Optional caps on attempts per project, per agent and on fan-in: off unless the owner turns them on (card H10b). A change lets waiting work in at once through an admission sweep.
    const capacityAdmission = AdmissionService.withEpoch(storage, epoch);
    allocationChanged = async (revision) => { await capacityAdmission.sweep({ commandId: `pc-sweep:${revision}`, actor: "dispatcher" }); };
    const capacityLimits = CapacityLimitsService.withEpoch(storage, epoch, { onChanged: async (revision) => { await capacityAdmission.sweep({ commandId: `cap-sweep:${revision}`, actor: "dispatcher" }); } });
    // The host and global quotas go through the same admission record (card H10); the owner's limits on spawning child tasks are read at every spawn.
    // Card U11d: the dispatcher (resume at launch) and the environment applier (activate) meet an `integrity` failure outside any API operation; both are told to the detectors like the API door does.
    const environmentsWatched = watchIntegrity(environments, "environments", ["resume", "activate"], (source, e) => securityDetectors.signal(source, e));
    const swarmLimits = watchIntegrity(SwarmLimitsService.withEpoch(storage, epoch), "swarm-limits", ["effective"], (source, e) => securityDetectors.signal(source, e));
    const streamSettings = StreamSettingsService.withEpoch(storage, epoch);
    const contextRouteSettings = watchIntegrity(ContextRouteSettingsService.withEpoch(storage, epoch), "context-route-settings", ["effective"], (source, e) => securityDetectors.signal(source, e));
    recoveryRun = {
      // The existing services do the work as the caller, so their own rights checks apply; each is keyed by the step (`ctx.key`, made from concern, rung and episode), so a repeat of the step does it once.
      // The agent is the one the concern is about (pinned when it was opened). Pause and stop act on the concern's TASK, not on the agent's other work; the services have no scope of one agent's work on one task, so every agent working on that task is paused or stopped
      // (nudge, rebrief and pause come before reassign on the ladder, so they meet the stalled agent, not the new holder).
      run: async (action, ctx) => {
        const asg = await assignments.getAssignment(ctx.taskId);
        const holder = asg?.state === "assigned" && asg.owner?.kind === "agent" ? asg.owner.id : undefined;
        const agent = ctx.agent ?? holder;
        const scope = { kind: "task" as const, id: ctx.taskId };
        if (action === "nudge" || action === "rebrief") {
          if (agent === undefined) throw new DomainError("invalid_transition", "the task has no agent working on it");
          await messages.noticeFromController({ commandId: ctx.key, taskId: ctx.taskId, to: `agent:${agent}`, purpose: action === "nudge" ? "A nudge from your supervisor" : "A new brief from your supervisor", text: ctx.text });
          return {};
        }
        if (action === "pause") { await pauses.pause(ctx.by, { commandId: ctx.key, scope, reason: ctx.text }); return {}; }
        if (action === "stop") { await stops.request(ctx.by, { commandId: ctx.key, scope, mode: "stop", reason: ctx.text }); return {}; }
        // Reassign: the caller was found fit to decide the concern and the ladder allows the rung, so no further right is asked of them. A task with a running attempt moves by a prepared hand-off (the attempt is suspended first and the package collected),
        // which finishes when the hand-off is completed; otherwise the meeting path's rules apply (moved at once; rights the new holder lacks are warned about).
        const to = ctx.to!;
        if (asg !== undefined && asg.activeAttemptId !== undefined) {
          await handoffs.prepare(ctx.by, { commandId: ctx.key, taskId: ctx.taskId, to: { kind: "agent", id: to.slice("agent:".length) }, reason: ctx.text });
          return { warnings: [`${to} takes the task by a hand-off: the running attempt is being suspended and the task moves when the hand-off is completed`] };
        }
        await reassignApplier.apply({ commandId: ctx.key, actor: ctx.by.id, target: { kind: "task", id: ctx.taskId }, expectedRevision: 0, patch: { toAgent: to, from: holder === undefined ? null : `agent:${holder}`, via: "recovery", ...(asg === undefined ? {} : { generation: asg.generation, revision: asg.revision }) } as never, agreedBy: ctx.by.id } as never);
        const target = await principals.get(to);
        const eff = target === undefined || target.state !== "active" ? undefined : await grants.effective({ id: target.id, kind: target.kind, name: target.name, grants: target.grants }, new Date().toISOString());
        const missing = eff === undefined ? ["task.read", "attempt.work"] : ["attempt.work", "task.read"].filter((x) => !allows(eff as never, x, ctx.projectId, { resource: { kind: "task", id: ctx.taskId } }));
        return missing.length === 0 ? {} : { warnings: [`${to} lacks ${missing.join(" and ")} for this task; the work waits until the owner grants it`] };
      },
      // Whether the actor can take the rung at all; a rung they cannot take is passed on the ladder, with the reason.
      unavailable: async (action, ctx) => {
        if (action === "nudge" || action === "rebrief") return ctx.agent === undefined && (await assignments.getAssignment(ctx.taskId))?.owner?.kind !== "agent" ? "the task has no agent working on it" : undefined;
        if (action === "reassign") {
          // The target must be an active agent; a task with a running attempt moves by a prepared hand-off, which needs the right to control the task.
          if (ctx.to !== undefined) { const t = await principals.get(ctx.to); if (t === undefined || t.state !== "active" || t.kind !== "agent") return `${ctx.to} is not an active agent`; }
          if ((await assignments.getAssignment(ctx.taskId))?.activeAttemptId === undefined) return undefined;
          try { await pauses.authorizeControl(ctx.by, { kind: "task", id: ctx.taskId }); return undefined; } catch (error) { return error instanceof DomainError ? `${ctx.by.id} may not hand the running task over: ${error.message}`.slice(0, 200) : undefined; }
        }
        try { await pauses.authorizeControl(ctx.by, { kind: "task", id: ctx.taskId }); return undefined; } catch (error) { return error instanceof DomainError ? `${ctx.by.id} may not ${action} the task: ${error.message}`.slice(0, 200) : undefined; }
      },
    };
    const releaseService = ReleaseService.withEpoch(storage, epoch, { ...(options.dispatch?.clock === undefined ? {} : { clock: options.dispatch.clock }) });
    releaseLive = releaseService;
    // The model's own copy of its thinking sits in the conversation store of each attempt (card K06c): cleaned where the host composition gave the Pi adapter's removal (this machine), and on every remote host that can be asked.
    const localPi = options.dispatch?.local?.piState;
    // A host that keeps conversation stores but gave no way to clean them cannot be said to have none, so the stores are not reached at all then (the controller's own copy is still removed).
    const thinkingStores = localPi !== undefined && localPi.purge === undefined ? undefined : combineThinkingStores(
      localPi?.purge === undefined ? undefined : localThinkingStores({ source: localPi.source, purge: localPi.purge }),
      options.dispatch?.remote === undefined ? undefined : new RemoteThinkingStores({
        hosts: async () => (dispatch?.remote === undefined ? { ask: [], unreachable: [] } : dispatch.remote.piStateHosts(dispatch.principal)),
        ask: async (hostId, requestId, attemptIds, waitMs) => dispatch!.remote!.askThinkingPurge(dispatch!.principal, hostId, requestId, attemptIds, { waitMs }),
      }),
    );
    const retention = RetentionService.withEpoch(storage, epoch, {
      settings: retentionSettings, catalog: catalogService, ...(thinkingStores === undefined ? {} : { thinkingStores }), ...(backups === undefined ? {} : { backups }), preUpgradeDays: async () => (await preUpgradeNeed())?.periodDays ?? null, backupTargets: async () => (await backupSystem?.stays()) ?? [], incidents, projects: () => projectIds(projects),
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "needs-you", ref: n.ref, detail: n.text }); },
      meter: quotaMeter, ...(options.backup === undefined ? {} : { ledger: new DeletionLedger(join(options.backup.directory, LEDGER_FILE)) }), ...(reserve === undefined ? {} : { reserve }), ...(dataDirectory === undefined ? {} : { dataDirectory }), ...(options.retention?.autoEveryMs === undefined ? {} : { autoEveryMs: options.retention.autoEveryMs }),
    });
    // Retirement of agents and archiving of projects (card P06): owner-confirmed, ledgered, through the same services every other change goes through.
    const retirement = RetirementService.withEpoch(storage, epoch, { agents, projects, duties: responsibilities, resources, leases, integrator: integratorLeases, grants, principals });
    // Reviewed environment changes (card A09): a request is recorded at once, decided per the installation profile, applied through the applier port and logged. A new request that a person must decide files one notice for the owner.
    const environmentApplier = options.maintenance?.applier === undefined && options.maintenance?.environmentRuntime !== undefined
      ? new EnvironmentChangeApplier({ environments: environmentsWatched, pauses, stops, runtime: options.maintenance.environmentRuntime, journal: new StorageJournal(storage, epoch, {}), ...(options.maintenance.suspendMs === undefined ? {} : { suspendMs: options.maintenance.suspendMs }) }) : undefined;
    // Network sites and mounts an approved request gives an agent (card A09): the relay reads the site allowance at every connection (so it needs the relay, which exists when `dispatch.network` was given) and the dispatcher reads the mounts when an
    // attempt starts (so it needs a host resource store). An applier given in the options carries every kind itself and is not wrapped.
    const agentSites = options.dispatch?.network === undefined ? undefined : AgentSiteAllowances.withEpoch(storage, epoch, MAINTENANCE_PRINCIPAL, { denied: async (host, port) => maintenanceLive === undefined ? true : maintenanceLive.siteDenied(host, port) });
    const agentMounts = options.maintenance?.mountResources === undefined ? undefined : AgentMounts.withEpoch(storage, epoch, MAINTENANCE_PRINCIPAL);
    const accessApplier = options.maintenance?.applier === undefined && (agentSites !== undefined || agentMounts !== undefined)
      ? new AccessChangeApplier({ inner: environmentApplier ?? noApplier, ...(agentSites === undefined ? {} : { sites: agentSites }), ...(agentMounts === undefined || options.maintenance?.mountResources === undefined ? {} : { mounts: agentMounts, resources: options.maintenance.mountResources }) }) : undefined;
    const maintenance = maintenanceToStop = MaintenanceService.withEpoch(storage, epoch, { ...(options.maintenance?.applier === undefined ? (accessApplier !== undefined ? { applier: accessApplier } : environmentApplier === undefined ? {} : { applier: environmentApplier }) : { applier: options.maintenance.applier }), ...(options.maintenance?.heartbeatMs === undefined ? {} : { heartbeatMs: options.maintenance.heartbeatMs }), held: async (agentId) => (await pauses.agentHolds(agentId)).length > 0, fence: (agentId) => pauses.agentFence(agentId), anchor: async (administratorId) => administratorProject(await principals.get(administratorId), async (p) => grants.effective({ id: p.id, kind: p.kind, name: p.name, grants: p.grants as never } as never, new Date().toISOString())), closed: async (maintenanceId) => { await notifications.settleRefsFromController({ kind: "maintenance", refKind: ADMIN_NOTICE_REF, idPrefix: maintenanceId }); }, ...(options.maintenance?.environmentRuntime?.inspect === undefined ? {} : { inspector: (artifact, signal) => options.maintenance!.environmentRuntime!.inspect!(artifact, signal) }), notify: async (n) => {
      // An administrator's notice is an item of its own only when it is anchored in a project (card A09 follow-up T6b): the inbox keeps one item per kind, project and record, and an item without a project would fold into the owner's
      // item for the request. Its record ID is the request's with a short code of the administrator, so each administrator has its own item, and it is closed when the request is decided or revoked. One without a project (the
      // administrator works in none) stays only on the owner's item, and finds the request with maintenance.list.
      if (n.to === "administrator") {
        if (n.projectId === undefined || n.administratorId === undefined) return;
        await notifications.emitFromController({ commandId: `mnt-adm-${n.maintenanceId}-${adminCode(n.administratorId)}`, kind: "maintenance", level: "notice", ref: { kind: ADMIN_NOTICE_REF, id: `${n.maintenanceId}-${adminCode(n.administratorId)}` }, projectId: n.projectId, detail: maintenanceAdminDetail(n) });
        return;
      }
      if (n.to === "owner") await notifications.emitFromController({ commandId: `mnt-req-${n.maintenanceId}`, kind: "maintenance", level: "needs-you", ref: { kind: "maintenance", id: n.maintenanceId }, detail: maintenanceOwnerDetail(n) });
      // The supervisor who may decide it is named to the owner at the lower level (an agent has no inbox outside a task; it reads its reports' requests with maintenance.list), so the owner knows who was asked.
      else await notifications.emitFromController({ commandId: `mnt-req-${n.maintenanceId}`, kind: "maintenance", level: "notice", ref: { kind: "maintenance", id: n.maintenanceId }, detail: `${n.agentId} asked for an environment change (${n.kind}); its supervisor ${n.supervisorId ?? ""} may decide it (maintenance.list shows it to them). You can decide it too.`.slice(0, NOTIFICATION_LIMITS.detail) }); } });
    // Card K03: the migration guard (upgrades, tested pairs, the rollback period, destructive migrations waiting for the owner, the rollout policy). The schema version is read from a snapshot, as K02d does.
    const schemaNow = options.releases?.schemaVersion ?? (async () => { const snap = await storage.snapshot(); try { return snap.schemaVersion; } finally { await snap.close(); } });
    const migrationGuard = migrationGuardRef = MigrationGuardService.withEpoch(storage, epoch, {
      migrations: options.storage.kind === "postgres" ? POSTGRES_MIGRATIONS : SQLITE_MIGRATIONS, schemaVersion: schemaNow,
      ...(dataDirectory === undefined ? {} : { gateFile: join(dataDirectory, GATE_FILE) }),
      ...(options.releases?.runningRelease === undefined ? {} : { runningRelease: options.releases.runningRelease }),
      snapshots: options.backup !== undefined,
      onPolicy: async (policy) => { await activationLive?.syncLauncherPolicy(policy); },
    });
    const activation = options.releases === undefined ? undefined : ReleaseActivationService.withEpoch(storage, epoch, { ...options.releases, migrationSummary: options.releases.migrationSummary ?? (() => migrationGuard.summary()), rollbackGuard: options.releases.rollbackGuard ?? ((id) => migrationGuard.rollbackVerdict(id)), safeBack: options.releases.safeBack ?? (() => migrationGuard.safeBack()), notices: options.releases.notices ?? notificationSink(notifications), compat: options.releases.compat ?? { workers: WORKER_PROTOCOL, required: true }, schemaVersion: options.releases.schemaVersion ?? (async () => { const snap = await storage.snapshot(); try { return snap.schemaVersion; } finally { await snap.close(); } }) });
    activationLive = activation;
    // Maintenance windows for release updates (card K07): the dispatcher's `release.windows` sweep prepares and activates a window's release while no agent attempt runs, and tells the owner each outcome once.
    const releaseWindows = activation === undefined || options.releases === undefined ? undefined : ReleaseWindowService.withEpoch(storage, epoch, {
      activation, root: options.releases.root,
      // The bound (K07): a window whose release this process does not run when the window closes has its switch undone, so it never starts at a later, unrelated time. Not started from a release: null.
      runningRelease: options.releases.runningRelease ?? null,
      liveAttempts: async () => (dispatch === undefined ? 0 : (await dispatch.dispatcher.liveAttempts(dispatch.principal)).filter((x) => x.state === "running").length),
      // Quiesce and checkpoint (card K07): running attempts are suspended with the dispatcher's own Suspend and new work is held by the installation pause; the checkpoint is a verified backup.
      // `dispatch` is built later: until then there is nothing running to suspend.
      quiesce: {
        pauses,
        attempts: async () => { if (dispatch === undefined) return []; const out: { attemptId: string; state: string; frozen: boolean; frozenReason?: string }[] = []; for (const a of await dispatch.dispatcher.liveAttempts(dispatch.principal)) { const f = (await dispatch.dispatcher.get(dispatch.principal, a.attemptId))?.frozen; out.push({ ...a, frozen: f !== undefined, ...(f === undefined ? {} : { frozenReason: f.reason }) }); } return out; },
        freeze: async (attemptId: string, reason: string) => { await dispatch?.dispatcher.quiesce(dispatch.principal, attemptId, reason.slice(0, 300), { strictMs: 10_000 }); },
        release: async (attemptId: string) => { await dispatch?.dispatcher.release(dispatch.principal, attemptId); },
      },
      ...(backups === undefined ? {} : { checkpoint: async () => checkpointOf(await backups.backUpFresh("manual")) }),
      notify: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: n.level, label: n.label, ref: { kind: "release-window", id: n.windowId }, detail: n.detail }); },
    });
    releaseWindowsLive = releaseWindows;
    // What the schema did since the last start is recorded before the launcher's copy of it is written (so the safe-back line sees a new upgrade), and a destructive migration the owner allowed that has now run clears its approval.
    { const noted = await migrationGuard.noteStart(); if (noted.upgrade !== undefined) (options.print ?? ((l: string) => process.stderr.write(`${l}\n`)))(`The database schema went from ${noted.upgrade.from} to ${noted.upgrade.to}${noted.upgrade.additiveOnly ? " (every migration additive: the release before this one can still come back during the rollback period)" : " (a destructive migration was among them: the release before this one cannot come back; restore the pre-upgrade snapshot to go back)"}.`); }
    // How far the database schema has gone is on the launcher's record before anything else can fail (K02d): a fall-back to a release that does not understand it is then refused.
    if (activation !== undefined) await activation.noteDatabase();
    // An interrupted switch is resolved before anything is served: to the old release or the new, from what the launcher's pointer says.
    if (activation !== undefined) { try { const r = await activation.recover(); if (r.resolved === "unresolved") (options.print ?? ((l: string) => process.stderr.write(`${l}\n`)))("release activation: an interrupted switch could not be resolved (the pointer names neither release); see release.status"); } catch (error) { (options.print ?? ((l: string) => process.stderr.write(`${l}\n`)))(`release activation: recovery failed: ${redactText(String((error as Error)?.message ?? error)).slice(0, 160)}`); } }
    maintenanceLive = maintenance;
    accessLive = { ...(agentSites === undefined ? {} : { sites: agentSites }), ...(agentMounts === undefined ? {} : { mounts: agentMounts }) };
    // Network grants for tasks (card H12i): the default is none; a worker's request is judged by the approval policy (tool open-network, class access change), and only the owner or a standing approval grant that names it makes one.
    const networkGrants = NetworkGrantService.withEpoch(storage, epoch, { judge: approvalPolicy, kept: keptSecretNames, ...(agentSites === undefined ? {} : { agentSites }) });
    networkGrantsLive = networkGrants;
    const api = new StateApi({ admin: adminViews, chatSpend, migrationGuard, networkGrants, agentAccess: { ...(agentSites === undefined ? {} : { sites: agentSites }), ...(agentMounts === undefined ? {} : { mounts: agentMounts }) }, retirement, approvals, critical, needsYouAnswers: { reviews, blockers: BlockerService.withEpoch(storage, epoch) }, onDenied: (d) => urgentWatch.reportDenial(d.agentId, d.projectId), coordinator: () => coordinator, webAccess: () => webAccessPort, environments, jobs, ...(stagedRestore === undefined ? {} : { backupRestore: stagedRestore }), ...(databaseTransfer === undefined ? {} : { databaseTransfer }), maintenanceHeld: () => (barrier.held ? (barrier.state().reason ?? "starting") : undefined), streamSettings, contextRouteSettings, startSizes, ...(activation === undefined ? {} : { activation }), ...(releaseWindows === undefined ? {} : { releaseWindows }), maintenance, serviceOps, simulation, ...(checked === undefined ? {} : { taskArtifacts: TaskArtifactPublisher.withEpoch(storage, epoch, checked) }), retention, retentionSettings, acceptance, defects, qaEvidence, ...(qaReview === undefined ? {} : { qaReview }), docObligations, reconnect, coverage, coverageSettings, coverageGaps, checkSettings, checkProbes, leases, quietHostSettings, catalogPolicy, toolbox: catalogService, toolboxProposals, quietHosts: { moveWork: async (owner, command) => { const hosts = dispatch?.quietHosts; if (hosts === undefined) throw new DomainError("unavailable", "this controller runs without remote hosts"); return hosts.moveWork(owner, command); } }, catalogRevocation, setup: setupReadiness, setupProviders, credentialAdmin: principals, localHost, security: { report: (by, e) => urgentWatch.reportSecurityFrom(by, e) }, detect: (source, e) => securityDetectors.signal(source, e), eventSourceSettings, resumeSettings, workerLimits, capacityLimits, agreedLimits, escalationLadder, recoveryLadder, recoveryStep: stall, dispatchLimits, cleanupSettings, workEnd, submissions, deliverables: DeliverableService.withEpoch(storage, epoch), release: releaseService, responsibilityChecks, incidents, swarm: SwarmService.withEpoch(storage, epoch, { projects, contracts, budgets, stops, settings: swarmLimits, spawnGate: (projectId) => ownCode.checkSpawn(projectId) }), swarmLimits, capacityQuotas: capacityAdmission, status, branchSettings, wipBackup: wipBackupApi, improvements, observations, lessons, experiments, adoptions, ownCode, ownCodeLaunch, ...(backups === undefined ? {} : { backups }), ...(backupEncryption === undefined ? {} : { backupEncryption }), ...(backupKeyPin === undefined ? {} : { backupKeyPin }), ...(backupEncryptionSetting === undefined ? {} : { backupEncryptionSetting }), ...(backupScope === undefined ? {} : { backupScope }), ...(backupSigning === undefined ? {} : { backupSigning }), ...(backupSystem === undefined || backupConfig === undefined ? {} : { backupSystem, backupConfig }), policyForward, watchControl, standups, attendance, records, floor, procedure: procedureService, deskReads: MeetingDeskReadService.withEpoch(storage, epoch), policyContext: PolicyService.withEpoch(storage, epoch, grants, { roles: (id) => agents.rolesOfPrincipal(id) }), activity, replay, replaySimulation, replayLimits, thinkingStore, resumes, continuations: continuationOps, handoffs, cutover, routeBudgets: routing, modelBudget: fallback, commands, integration, notes, stops, pauses, workspaceOps, integratorLeases: integratorLeaseOps, integratorPool, landingQueue: landingQueueOps, mainPromotion, externalPrs, changeSets, branches, meetings, invitations: invitationInbox, grants, placement, spill: { readSpill: async (by, id, index, size) => dispatch?.readSpill(by, id, index, size), readRouteArchive: async (by, taskId, digest) => dispatch?.readRouteArchive(by, taskId, digest), readNoteArchive: async (by, taskId, digest) => dispatch?.readNoteArchive(by, taskId, digest) }, handoffNotes: { read: async (by, noteId) => dispatch?.readHandoffNote(by, noteId) }, watches: watchService, events: EventService.withEpoch(storage, epoch, { held: async (stream) => (/^task:task-[a-z2-7]{20}$/.test(stream) ? pauses.isPaused(stream.slice("task:".length)) : false) }), notifications, budgets, difficulty: DifficultyService.withEpoch(storage, epoch, routing, contracts), decisions, ownerQuestions: messages, messages, principals, taskCredentials, projects, assignments, retrieval, inquiries, agents, contracts, graph, resources, plans, responsibilities, ...(options.onInternalError === undefined ? {} : { onInternalError: options.onInternalError }) });
    let chat: ChatService | undefined;
    let coordinator: CoordinatorService | undefined;
    // The web chat listener opens after the API; the owner's sign-out and settings reads reach it through this (card U07b).
    let webAccessPort: WebAccessPort | undefined;
    if (options.chat !== undefined) {
      const o = options.chat;
      // The approval profile (A07), status explanations (U05) and conversational policy edits (U04) are composed from the services built above.
      const policy = PolicyService.withEpoch(storage, epoch, grants, { roles: (id) => agents.rolesOfPrincipal(id) });
      const policyEdits = PolicyEditService.withEpoch(storage, epoch, { policy, reviews, grants, configuration, conversations, interpreter: o.interpreter, settingNotes: async (key, value) => {
        if ((key !== "meeting.decision.steward" && key !== "meeting.decision.stewardRights") || value !== true) return [];
        // The rights switch does nothing while the steward switch itself is off (card M02h, review): said, rather than accepted silently.
        if (key === "meeting.decision.stewardRights" && (await configuration.installationValues(["meeting.decision.steward"]))["meeting.decision.steward"] !== true) return ["Heads up: this has no effect for now, because meeting.decision.steward is off; the steward may allow a grant of rights only while it is switched on as well."];
        const why =options.meetingRecords?.steward === undefined ? "no steward agent is configured on this installation" : await options.meetingRecords.stewardUnavailable?.().catch(() => "its model could not be checked");
        return why === undefined ? [] : [`Heads up: this has no effect for now, because ${why}. Meeting decisions the approval policy leaves to you still come to you; the setting works once a model is available for the steward.`];
      } });
      policyEditsLive = policyEdits;
      chat = ChatService.withEpoch(storage, epoch, { principals, api, interpreter: o.interpreter, policy, status, policyEdits, coordinator: () => coordinator, waiting: async (owner) => (await messages.ownerQuestions(owner, { limit: 50 })).items.length, needing: (owner) => status.needsYouCount(owner), approvedCode: approvedCodeLookup({ submissions, commit: (id) => workspaceOps.submissionCommit(id) }), ...(o.coordinator === undefined ? {} : { coordinatorToken: o.coordinator.token }) });
      if (o.coordinator !== undefined) {
        const c = o.coordinator;
        coordinator = CoordinatorService.withEpoch(storage, epoch, {
          chat, retrieval, inquiries, projects, assignments, api, token: c.token, model: c.model, ...(c.routes === undefined ? {} : { routes: c.routes }),
          agents: async () => { const who = await principals.authenticate((await c.token())!); return (await agents.list(who, { state: "active", limit: 100 })).items.map((a) => ({ id: a.id, name: a.friendlyName, roles: a.roles })); },
          // Authentication already returns the principal with its grant records and restrictions as of now, so a revoked right stops counting at the coordinator's next use, as for any agent.
          principal: async () => { const t = await c.token(); if (t === undefined) throw new DomainError("unavailable", "the coordinator has no credential"); return principals.authenticate(t); },
          // A coordinator that is an agent record is paused, stopped and started through the same pause gates and Stop as any agent (card U03c).
          lifecycle: agentLifecycle({ agents, pauses, stops }),
          // A hosted coordinator's routes follow its agent's profile unless the owner stated routes, and its model calls are usage of that agent (card U03d): recorded, never refused.
          profileRoutes: c.profileRoutes ?? ((profile) => chatRoutes(routing, { role: "coordinator", profile })()),
          // Routes the owner states are judged against the routing table like the role's own (local data, no paid route, not disabled or excluded, a configured route), each alone, as dispatch judges a route; no table: none.
          eligibleRoutes: async (stated) => {
            const table = await routing.get();
            if (table === undefined) return [];
            const picked = selectRoute({ ...table, profiles: { ...table.profiles, "coordinator-stated": [...stated] } }, { role: "coordinator", profile: "coordinator-stated", contextTokens: 8000, needs: [], data: "local-only", paidAuthorized: false });
            return picked.candidates.filter((x) => x.eligible).map((x) => x.route);
          },
          attribute: async (by, agentPrincipal, use) => { await budgets.charge(by, { commandId: `coord-use-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`.slice(0, 120), activity: "model-call", sharedOverheadRule: "the coordinator's own model calls (hosted agent)", agentId: agentPrincipal, computeMs: use.computeMs, ...(use.projectId === undefined ? {} : { projectId: use.projectId }) }); },
          ...(options.onInternalError === undefined ? {} : { onAttributionFailure: options.onInternalError }),
        });
      }
    }
    // The first start on a database a transfer moved to notes its counters now: the epoch is taken and the start-up records are written, and no loop has run yet (card F04e).
    // An unrecorded first start only disables a rollback; it must never keep the controller from starting.
    const noteFirstStart = async (): Promise<void> => { if (stateDirectory !== undefined) { try { await withStateLock(stateDirectory, () => recordFirstStart(stateDirectory, sourcePlace, storage), { wait: true }); } catch (error) { print(`database transfer: the first start on this database could not be recorded (${error instanceof Error ? error.message.slice(0, 160) : "failed"}); a rollback of the transfer is not available`); } } };
    // The reconciler (card L01b) holds an inbox message for a paused task. No effect bridge is built yet, and the assignment events are delivered only when the start asks for it (`admitAssigned`, card U14e), so otherwise it repairs, admits, recovers and settles waits only.
    const autoAdmit = options.admitAssigned === true && (options.harnesses ?? []).length === 1;
    const assignInbox = InboxService.withEpoch(storage, epoch, assignments, autoAdmit ? { harness: options.harnesses![0]!.harness } : {});
    const reconciler = new Reconciler(storage, epoch, { projects, inbox: assignInbox, effects: EffectService.withEpoch(storage, epoch, assignments), blockers: BlockerService.withEpoch(storage, epoch), waits, pauses, destinations: autoAdmit ? [{ name: ASSIGNMENT_EVENTS, handler: assignInbox.handler("controller") }] : [], bridges: {}, simulated: (id, body) => simulation.bridgeFor(id, body) }, { claimant: "controller" });
    let dispatchProblem: string | undefined;
    if (options.dispatch !== undefined) {
      // The tool execution service is built over the dispatcher (below), so the dispatcher and the local host reach it late (card T06b): the local worker processes' bridge requests are answered by it, and the dispatcher asks it whether a
      // catalogue call may be run again after a restart. A request that arrives before it exists (the driver may tick in between) is refused as unavailable, and no call is taken as replay-safe then.
      const toolBridge = {
        handle: async (token: string, gateway: BoundGateway, request: BridgeRequest): Promise<BridgeResponse> => toolsLive === undefined ? { ok: false, code: "unavailable", message: "the tool bridge is not running" } : toolsLive.handle(token, gateway, request),
        replaySafe: async (...a: Parameters<ToolExecutionService["replaySafe"]>): Promise<boolean> => toolsLive === undefined ? false : toolsLive.replaySafe(...a),
      };
      try {
        dispatch = await composeDispatch({ landingOf: (taskId: string) => integratorWake.landingOf(taskId), chargeTaskOf: (taskId: string) => integratorWake.chargeTaskOf(taskId), chargeTaskFor: (commandId: string, taskId: string) => integratorWake.chargeTaskFor(commandId, taskId), decisionTaskReached: qaDecisionHook, startGate: async (taskId: string) => (await workersHold.startReason()) ?? ownCode.checkAttempt(taskId), adoptGate: (attempt) => workersHold.adoptReason(attempt), recoveryHeld: (attemptId: string) => workersHold.heldForReaccept(attemptId), newestCodeOf: (projectId, taskId, agentId) => submissions.newestCodeOf(projectId, taskId, agentId), networkGrants, networkKept: keptSecretNames, ...(agentMounts === undefined ? {} : { agentReach: (agentId: string) => agentMounts.reachNames(agentId) }), continuations, ...(options.targetVersions === false ? {} : { targetVersion: createTargetVersions({ storage, location: (taskId) => resources.checkoutLocation(taskId), ...(options.targetVersions === undefined ? {} : { options: options.targetVersions }) }) }), ...(options.tools === undefined ? {} : { toolBridge }), beforeLoops: noteFirstStart, hold: () => barrier.held, ...(remotePiRestore === undefined ? {} : { restoreWaits: (hostId: string, attemptId: string) => remotePiRestore.waits(hostId, attemptId) }), installationSettings: (keys) => configuration.installationSettings(keys), streamSettings, contextRouteSettings, retention: { sweep: work.wrap("retention.sweep", (by: Principal) => retention.sweep(by)), restoreReserve: async () => { await reserve?.restore(); } }, release: releaseService, quietHosts: { settings: quietHostSettings, ...(options.dispatch?.quietHosts === undefined ? {} : { options: options.dispatch.quietHosts }) }, notifyAggregate, storage, epoch, workspaceOps, bindWorkspacePort: (f) => { workspacePort = f; }, stops, records, responsibilities: { checks: responsibilityChecks, incidents, run: { events: eventChecks, runner: checkRun }, leaseExpiry: { service: leases, notify: async (x) => { await notifications.emitFromController({ commandId: `lease-exp-${x.leaseId}-${x.generation}`, kind: "maintenance", level: "needs-you", ref: { kind: "maintenance-lease", id: x.leaseId }, projectId: x.projectId, detail: `A maintenance lease on a managed resource (${x.resourceId}) ran out with nobody releasing it${x.blockedCount > 0 ? `; ${x.blockedCount} other attempt${x.blockedCount === 1 ? "" : "s"} met it` : ""}. Another agent may take it over, or release it by force. See lease.list.`.slice(0, 200) }); }, notifyWaiting: async (x) => { await notifications.emitFromController({ commandId: `lease-wait-${x.leaseId}-${x.generation}`, kind: "maintenance", level: "needs-you", ref: { kind: "maintenance-lease-wait", id: x.leaseId }, projectId: x.projectId, detail: `A maintenance lease on a managed resource (${x.resourceId}) held by ${x.holderId} has kept ${x.blockedCount} other attempt${x.blockedCount === 1 ? "" : "s"} waiting since ${x.waitingSince.slice(0, 16).replace("T", " ")}. It is still in time (until ${x.expiresAt.slice(0, 16).replace("T", " ")}); the owner may release it by force. See lease.list.`.slice(0, 200) }); }, closing: { open: async () => ({ expiry: await notifications.openRefIds("maintenance-lease"), waiting: await notifications.openRefIds("maintenance-lease-wait") }), close: async (which, leaseId, projectId) => { await notifications.settleFromController({ commandId: `lease-${which}-over-${leaseId}`, kind: "maintenance", ref: { kind: which === "expiry" ? "maintenance-lease" : "maintenance-lease-wait", id: leaseId }, projectId }); } } }, gaps: { service: coverageGaps, providers: () => cutover.healthStates() }, coverage: { service: coverage, notify: async (g) => { const more = (n: number): string => `; and ${n} more`; let list = ""; let shown = 0; for (const x of g.items) { const next = `${list}${shown === 0 ? "" : "; "}${x.title.slice(0, 30)}`; if (next.length > 110) break; list = next; shown++; } await notifications.emitFromController({ commandId: g.alertId, kind: "maintenance", level: "needs-you", ref: { kind: "responsibility", id: g.items[0]!.responsibilityId }, projectId: g.projectId, detail: `${g.count} responsibilit${g.count === 1 ? "y is" : "ies are"} without coverage: ${list}${g.count > shown ? more(g.count - shown) : ""}. See responsibility.coverage.`.slice(0, 200) }); } }, notify: async (e) => {
          // The text must not change between ticks (no alert count): the command ids are fixed, so a retry after a failed markNotified must carry the same payload.
          const detail = `An incident on a responsibility (${e.signature}) is still open past its escalation time.`;
          if (e.escalatedTo === "owner") await notifications.emitFromController({ commandId: `inc-esc-${e.id}`, kind: "maintenance", level: "needs-you", ref: { kind: "responsibility-incident", id: e.id }, projectId: e.projectId, detail });
          // An agent is told through its inbox, as a budget holder is: the notice is filed about a task the agent holds in the project (an incident has none), and with none it is retried each tick.
          else if (e.escalatedTo?.startsWith("agent:")) {
            const taskId = await assignedTaskIn(storage, e.projectId, e.escalatedTo);
            if (taskId === undefined) throw new DomainError("unavailable", `${e.escalatedTo} holds no task in the project to file the escalation notice against`);
            await messages.noticeFromController({ commandId: `inc-esc-${e.id}`, taskId, to: e.escalatedTo, purpose: "An incident was escalated to you", text: `${detail} Responsibility ${e.responsibilityId}; incident ${e.id}.` });
          }
        } }, onDenied: (d) => urgentWatch.reportDenial(d.agentId, d.projectId), securityReport: (by, e) => urgentWatch.reportSecurityFrom(by, e), detect: (source, e) => securityDetectors.signal(source, e), eventSources: async () => [...eventSourceList, ...(await eventSourceSettings.definedSources())], eventSourcesOff: () => eventSourceSettings.disabled(), workerLimits: () => workerLimits.effective(), environments: environmentsWatched, landingPolicy: landingPolicyFrom(configuration, (projectId) => branchSettings.landingOf(projectId)), workerPolicy: { bestEffortAllowed: () => workerLimits.bestEffortAllowed(), recordLaunch: (r) => workerLimits.recordLaunch(r) }, dispatchLimits: () => dispatchLimits.effective(), taskMinutes: async (taskId) => { const v = await configuration.taskValue("time.maxMinutes", taskId); return typeof v === "number" ? v : undefined; }, routes: { cutover, fallback }, ...(options.routeProbes === undefined ? {} : { probes: { cutover, probes: { enabled: () => options.routeProbes?.enabled === true, run: options.routeProbes.run, intervalMs: options.routeProbes.intervalMs ?? 60_000 } } }), ...(backups === undefined ? {} : { backups }), ...(options.wipBackup === undefined ? {} : { wipBackup: { sweep: (by: Principal) => wipBackup.sweep(by, { port: wipPort!, tasks: wipTasks, report: async (r) => { await notifications.emitFromController({ commandId: `wip-${r.kind}-${r.taskId}-${Date.now().toString(36)}`, kind: "maintenance", level: "notice", ref: { kind: "task", id: r.taskId }, projectId: r.projectId, detail: r.text }); } }) } }), resumes, handoffs, sweeps: [{ name: "recovery.workers-hold", sweep: async () => workersHold.review() }, { name: "owncode.stop", sweep: work.wrap("owncode.stop", async (by: Principal) => {
          // Card B06 (second slice): work already running in the NimbleNewt development project that the gate would no longer let start is stopped through L02's Stop of its task. A bounded look per tick
          // (the dispatcher's live list from where the last look stopped); the owner is told once per attempt, with the gate's reason. A failure is the loop's, and the next tick asks again.
          const d = dispatch;
          if (d === undefined) return;
          const r = await ownCode.stopRefused(by, { stops, running: (from, limit) => d.dispatcher.runningAttempts(d.principal, { from, limit }),
            told: async (x) => { await notifications.emitFromController({ commandId: `owncode-stop-told:${x.attemptId}`, kind: "maintenance", level: "notice", ref: { kind: "task", id: x.taskId }, projectId: x.projectId, detail: ownCodeStopNotice(x) }); } });
          if (r.failed.length > 0) throw new Error(`could not stop ${r.failed.length} running attempt(s) in the NimbleNewt development project: ${r.failed.map((f) => `${f.attemptId}: ${f.error}`).join("; ")}`.slice(0, 600));
        }) }, { name: "handoffs.sweep", sweep: work.wrap("handoffs.sweep", (by: Principal) => handoffs.sweep(by)) }, { name: "adoptions.looks", sweep: work.wrap("adoptions.looks", async () => { await adoptions.sweepAffected(); }) }, { name: "resumes.sweep", apart: true, sweep: work.wrap("resumes.sweep", (by: Principal) => resumes.sweep(by)) }, { name: "workend.complete", sweep: work.wrap("workend.complete", () => workEnd.recover()) }, { name: "scratch.recover", sweep: work.wrap("scratch.recover", async () => { await scratchCleanup.recover(); }) }, { name: "qa.review.schedule", sweep: work.wrap("qa.review.schedule", async () => { await qaReview?.sweep({ throttled: true }); }) }, { name: "landing.queue.bounds", sweep: work.wrap("landing.queue.bounds", async () => { await landingQueueOps.sweepBounds({ throttled: true }); }) }, { name: "landing.integrator.wake", sweep: work.wrap("landing.integrator.wake", async () => { await integratorWake.round({ throttled: true }); }) }, { name: "urgent.watch", sweep: work.wrap("urgent.watch", (by: Principal) => urgentWatch.sweep(by, { throttled: true })) }, ...(activation === undefined ? [] : [{ name: "release.start-notices", sweep: work.wrap("release.start-notices", async () => { await activation.deliverStartNotices(); }) }]), ...(releaseWindows === undefined ? [] : [{ name: "release.windows", sweep: work.wrap("release.windows", async () => { await releaseWindows.tick(); }) }]), ...(backupEncryption === undefined ? [] : [{ name: "backup.proof-reminder", sweep: work.wrap("backup.proof-reminder", () => proofReminder.sweep({ throttled: true })) }]), ...(backupSystem === undefined ? [] : [{ name: "backup.system", sweep: work.wrap("backup.system", () => backupSystem.sweep({ throttled: true })) }]), ...(recoveryWatermark === undefined ? [] : [{ name: "recovery.manifest", apart: true, sweep: work.wrap("recovery.manifest", async () => { await recoveryWatermark.runDue(); }) }]), { name: "notifications.run", sweep: work.wrap("notifications.run", () => notifications.runDue({ throttled: true })) }, { name: "meetings.drive", apart: true, sweep: work.wrap("meetings.drive", async (by: Principal) => { await floor.tick(by); await procedureService.driveAll(by, { skip: (recordId) => floor.runs(recordId) }); }) }], leadMinutes: meetingLead, options: withPlacement(options.dispatch), safeLongRunning: safeLongRunningOf(jobs, { enabled: async () => (await configuration.installationValue(SAFE_LONG_RUNNING_SETTING)) !== false }), jobWaits: (taskId) => jobs.waitable(taskId), ...(interrogator === undefined ? {} : { interrogator }), ...(options.availability === undefined ? {} : { availability: options.availability }), ...(options.meetingWake === undefined ? { wakeHost: wakeHost! } : {}), meetingWake: options.meetingWake === undefined ? meetingWakeSink(wakeHost!) : meetingWakeSink(options.meetingWake, options.meetingWake.timeoutMs === undefined ? {} : { timeoutMs: options.meetingWake.timeoutMs }), ...(options.meetingWake !== undefined ? {} : { pausedAvailability: (p: string, o?: { readonly meetingWake?: boolean }) => wakeHost!.availability(p, o) }), recovery: { stall, reconciler }, principals, grants, taskCredentials, projects, assignments, waits, contracts, catalog, routing, inquiries, agents, histories, reviews, retrieval, branches, ...(options.onInternalError === undefined ? {} : { onError: options.onInternalError }) });
      } catch (error) {
        // A dispatcher the owner disabled, or a store that failed here, must not keep the rest of the controller from starting; the operator is told, and the reason stays on the controller.
        dispatchProblem = error instanceof Error ? error.message.slice(0, 300) : "the dispatcher could not be built";
        print(`The dispatcher is not running: ${dispatchProblem}`);
      }
    }
    // The files of remote hosts' conversation stores reach this controller through the worker channel (card K01i); delivering the ones a restore left for a host is tried now and then.
    if (dispatch?.remote !== undefined && piTransfers !== undefined) {
      dispatch.remote.attachPiTransfers(piTransfers);
      if (remotePiRestore !== undefined) {
        const sweepRemotePi = (): void => { void remotePiRestore.sweep().catch((error: unknown) => { options.onInternalError?.(error); }); };
        remotePiTimer = setInterval(sweepRemotePi, options.backup?.restore?.remotePiEveryMs ?? 30_000);
        remotePiTimer.unref();
        remotePiFirst = setTimeout(sweepRemotePi, 1000);
        remotePiFirst.unref();
      }
    }
    // Endings still open when the controller went down are completed once, from their first undone step (the tick's sweep does the same for what is left).
    // The dispatcher asks the ending before it ends an attempt for any reason: a stop drops it with its true reason, the turn completing after work.end completes it with the agent's result.
    dispatch?.dispatcher.onEnd((attemptId, how) => workEnd.resolveOnEnd(attemptId, how));
    dispatch?.dispatcher.onEnded((attemptId, how) => workEnd.cleanupAfterEnd(attemptId, how.signal));
    if (dispatch !== undefined) await workEnd.recover().catch((error: unknown) => { options.onInternalError?.(error); });
    // Card T07b: every job that was live when this controller started gets a decision by the rule for its class (decideAtStart), so none is left without one.
    let jobsAtStart: { decided: number; failed: number } | undefined;
    if (dispatch !== undefined) {
      const local = options.tools?.isLocalHost ?? ((): boolean => options.dispatch?.local !== undefined);
      try {
        const report = await decideAtStart(jobs, dispatch.principal, { epoch, before: startedAt, isLocal: local });
        jobsAtStart = { decided: report.decided.length, failed: report.failed.length };
        if (report.failed.length > 0) print(`${report.failed.length} job(s) live at the last shutdown could not be decided at start: ${report.failed.slice(0, 3).map((f) => `${f.jobId} (${f.error})`).join("; ")}`);
      } catch (error) { options.onInternalError?.(error); jobsAtStart = { decided: 0, failed: 1 }; }
      if (options.jobs !== undefined && options.tools !== undefined) {
        const host = dispatch.principal;
        // A job does not run on after its task: the runs stop the jobs whose task is done or cancelled (both final), or gone.
        const taskEnded = async (taskId: string): Promise<boolean> => { const t = await projects.getTask(taskId); return t === undefined || t.state === "done" || t.state === "cancelled"; };
        jobRuns = new LocalJobRuns({ jobs, principal: () => host, launcher: options.jobs.launcher, taskEnded, ...(options.onInternalError === undefined ? {} : { onError: options.onInternalError }), ...(options.jobs.limits === undefined ? {} : { limits: options.jobs.limits }) });
      }
    }
    const mcpParts = dispatch?.mcp;
    const mcpHost = dispatch?.principal;
    const mcpJobs = mcpParts === undefined || mcpHost === undefined ? undefined : { call: (by: Principal, call: McpJobCall) => callToolAsJob({ jobs, client: mcpParts.client, host: mcpHost }, by, call) };
    let tools: ToolExecutionService | undefined;
    if (options.tools !== undefined && dispatch !== undefined) {
      const ro = {};
      tools = toolsLive = new ToolExecutionService({
        principal: dispatch.principal, credentials: taskCredentials, dispatch: { get: (...a) => dispatch!.dispatcher.get(...a), toolOperation: (...a) => dispatch!.dispatcher.toolOperation(...a) }, assignments, catalog: catalogService, proposals: toolboxProposals,
        hosts: HostService.withEpoch(storage, epoch, assignments, ro), admission: AdmissionService.withEpoch(storage, epoch, ro), pauses, desks,
        // The task, artifact and message requests of the bridge go through the API and the message service every client uses (card C09h: without them a worker's output and messages never reached the task or its activity).
        // Card P04: the remote-action tool acts on a managed service on a host with no worker, under the maintenance lease and through the web tool's grant admission.
        ...(dispatch.network === undefined ? {} : { builtins: [dispatch.network.webTool, remoteActionTool({ leases, resources, duties: responsibilities, claimOf: async (id) => (await resources.heldClaim(id))?.responsibilityId, web: dispatch.network.web, reachable: (taskId, host, port, agentId) => networkGrants.check(taskId, host, port, agentId) })] }),
        state: api, recall: dispatch.recall, messages, activity: (step) => activity.record(dispatch!.principal, { commandId: step.commandId, taskId: step.taskId, kind: step.kind, summary: step.summary, manifest: { refs: step.refs }, ...(step.outcome === undefined ? {} : { outcome: step.outcome }) } as never), pauseTask: (owner, taskId, reason, commandId) => pauses.pause(owner, { commandId, scope: { kind: "task", id: taskId }, reason }), notice: async (n) => { await notifications.emitFromController({ commandId: n.commandId, kind: "maintenance", level: "needs-you", ref: { kind: "task", id: n.taskId }, detail: n.text }); },
        // Card T02d (remote script execution): a catalogue tool called from an attempt on a remote worker host runs on that host, ordered through the worker protocol (protocol 2).
        ...(dispatch.remote === undefined ? {} : { remoteRuns: { run: (call: { attemptId: string; callId: string; hostId: string }, launch: ScriptLaunch, signal: AbortSignal, onRevoke?: (tell: (choice: "finish" | "cancel" | "pause") => void) => void) => dispatch!.remote!.runScript(dispatch!.principal, call, launch, signal, onRevoke) } }), ...options.tools, generations: dispatch.generation, ...(jobRuns === undefined ? {} : { jobs, jobRuns }), ...(streamSettings === undefined ? {} : { callCheck: async () => { const v = await streamSettings.effective(); return { check: v.checkBridge, require: v.requireRecorded, bind: v.bindCall, admit: v.admitCall, requireStream: v.requireStream, record: v.record }; } }), revocationPolicy: () => catalogPolicy.effective(),
        // Card T02d: a revocation taken by another process pauses as the owner who revoked (read from the store, active principals only).
        // Card T02d close-out: each running call is also on the durable record, so another controller process on this store lists it and the owner's revoke question and choice reach it.
        runRecords: RunningCallStore.withEpoch(storage, epoch),
        // Card W09b: the agent's checkout tool runs on the host that holds the attempt (only this computer's worker host can), asked by the dispatcher from inside the tool path's record of the call.
        checkout: (call, request, signal) => dispatch!.dispatcher.checkoutTool(dispatch!.principal, call.attemptId, request, signal),
        // Card Q01b (bridge): a document change names an artifact of the attempt's task; the digest is the one recorded at publication, taken only while the files still match it. Without an artifact directory there is none.
        // The files are read (`intact`) only when the bridge asks, after it has found the artifact to be of the attempt's own task: another task's artifact is never read for an agent.
        ...(checked === undefined ? {} : { artifactOf: async (id: string) => { const a = await checked.get(id); return a === undefined ? undefined : { ...(a.taskId === undefined ? {} : { taskId: a.taskId }), manifestDigest: a.manifestDigest, intact: async () => (await checked.verify(id)).ok }; } }),
        revocationOwner: async (id) => { const p = await principals.get(id); return p === undefined || p.kind !== "owner" || p.state !== "active" ? undefined : { id: p.id, kind: p.kind, name: p.name, grants: p.grants }; },
      });
    }
    // Records of runs a stopped (or fenced) controller could not remove are cleared once they can no longer be running. Best effort (never throws; one bounded look), waited for so it never races the close.
    if (tools !== undefined) await tools.sweepRunRecords().catch(() => 0);
    await noteFirstStart(); // without a dispatcher: still before the maintenance loop and the transport
    const transport = transportLive = options.conversationTransport === undefined ? undefined : await ConversationTransport.listen({ mcpEnabled: async () => (await configuration.installationValue(MCP_ENABLED_SETTING)) !== false, ...options.conversationTransport, conversations, principals });
    let webChat: WebChatDoor | undefined;
    // A web chat that cannot open (no owner chat, a refused binding, a port in use) must not leave the conversation transport listening behind a failed start: the start's failure path (`stopAll`) closes it.
    if (options.webChat !== undefined) {
      const owned = chat;
      if (owned === undefined) throw new DomainError("invalid_command", "the web chat needs the owner chat (the chat option)", { field: "webChat" });
      webChat = await WebChatDoor.listen({ ...options.webChat, backend: {
        authenticate: (token) => principals.authenticate(token),
        // The web page keeps what it receives in the browser (its outbox), so it is never given a credential shown once: those operations are refused here and done in the terminal chat.
        // Whatever the web listener passes (its `stillAllowed` check), the secrets flag is set here and cannot be overridden by it.
        submit: (token, message, options) => owned.submit(token, message, { ...options, secrets: false }),
        decide: (token, message, options) => owned.submit(token, { messageId: message.messageId, text: message.text }, { ...options, secrets: false, fixedIntents: message.intents }),
        applyProposal: (token, request, options) => owned.applyProposal(token, request, { ...options, secrets: false }),
        discardProposal: (token, request, options) => owned.discardProposal(token, request, options),
        history: (token, request) => owned.history(token, request),
        // The Secrets form of the page (card U08): the value goes to the host's secret store and nowhere else, and only the owner's own session may write. A name the installation depends on (its own credential) is never overwritten from here.
        // The backup signing key is always reserved (the backup's own restore of secrets refuses it too), whether or not backups are on now.
        ...(options.adminSecrets === undefined ? {} : { putSecret: secretWriter((token) => principals.authenticate(token), options.adminSecrets.store, [...(options.adminSecrets.reserved ?? []), SIGNING_SECRET_NAME, ...(options.backup?.signing?.secretName === undefined ? [] : [options.backup.signing.secretName])]) }),
        query: async (token, op, args, commandId) => {
          const r = await api.handle(token, { v: 1, op, ...(commandId === undefined ? {} : { commandId }), args });
          return r.ok ? { ok: true, result: r.result } : { ok: false, error: { code: r.error.code, message: r.error.message } };
        },
      } });
      webChatLive = webChat;
      const door = webChat;
      webAccessPort = { settings: () => door.settings(), browsers: (ownerId) => door.browsers(ownerId), revoke: (ownerId, want, commandId) => door.revokeBrowsers(ownerId, want, undefined, commandId) };
    }
    // A change that was approved but not finished when the last controller ended is picked up again (bounded; the applier is idempotent by request ID).
    maintenance.background(maintenance.ensureSettings().then(() => maintenance.resume()));
    // The maintenance loop: settings changes and lease expiries are looked at here, a bounded number per round, never inside the settings write.
    // The loop period is the owner's setting (maintenance.settings.set tickSeconds), read before each round; a start option overrides it for tests.
    const maintenanceTick = work.wrap("maintenance.tick", () => maintenance.tick());
    const maintenanceRound = (): void => {
      if (maintenanceStopped) return;
      maintenance.background(maintenanceTick().then(() => undefined));
      void (options.maintenance?.tickMs !== undefined ? Promise.resolve(options.maintenance.tickMs) : maintenance.tickMs()).catch(() => 30_000).then((ms) => { if (!maintenanceStopped) { maintenanceTimer = setTimeout(maintenanceRound, ms); maintenanceTimer.unref(); } });
    };
    void maintenance.tickMs().catch(() => 30_000).then((first) => { if (!maintenanceStopped) { maintenanceTimer = setTimeout(maintenanceRound, options.maintenance?.tickMs ?? first); maintenanceTimer.unref(); } });
    // Liveness heartbeat (card K02): under the launcher, a timer beats into the file the launcher named, so it can tell a hung controller from a working one. Before the confirmation below, so the first beat precedes it. Never stops the start.
    const heartbeatFile = options.heartbeat === false ? undefined : options.heartbeat?.file ?? options.env[HEARTBEAT_ENV.file];
    if (heartbeatFile !== undefined && heartbeatFile !== "") {
      const hbSay = options.print ?? ((l: string) => process.stderr.write(`${l}\n`));
      const token = options.heartbeat === false ? undefined : options.heartbeat?.token ?? options.env[HEARTBEAT_ENV.token];
      const requested = options.heartbeat === false ? undefined : options.heartbeat?.intervalMs ?? Number(options.env[HEARTBEAT_ENV.intervalMs] ?? "");
      try { heartbeat = await HeartbeatWriter.start({ file: heartbeatFile, token: token ?? "", ...(requested === undefined || !Number.isFinite(requested) ? {} : { intervalMs: requested }), onProblem: hbSay }); } catch (error) { hbSay(`liveness heartbeat is off: ${(error as Error).message.slice(0, 160)}`); }
    }
    // Everything is up: a controller started by the launcher from the release the record names as current says so, and that release becomes the last known good (card K02). A failure here never stops the controller.
    if (activation !== undefined) {
      const say = options.print ?? ((l: string) => process.stderr.write(`${l}\n`));
      // The owner's startup window goes into the launcher's own file (it cannot read the database); then the start is confirmed; then the owner is told what the launcher wrote while no controller could (a fall-back, a failed start).
      try { await activation.syncLauncherWindow(); } catch (error) { say(`release activation: copying the startup window to the launcher failed: ${(error as Error).message.slice(0, 160)}`); }
      try { const confirmed = await activation.confirmStartup(); if (confirmed.confirmed && options.releases?.runningRelease !== undefined) await migrationGuard.notePair(options.releases.runningRelease); } catch (error) { say(`release activation: confirming the start failed: ${(error as Error).message.slice(0, 160)}`); }
      try { await activation.deliverStartNotices(); } catch (error) { say(`release activation: telling the owner about the launcher's notices failed (they stay pending): ${(error as Error).message.slice(0, 160)}`); }
    }
    // Records made before the kept-secret rule are told to the owner (task T4b); each is already refused where it is used. A failure here never stops the controller.
    await reportKeptSecretUses(keptSecretUses, notifications, (m) => options.onInternalError?.(new Error(m)));
    return {
      api, storage, epoch, check, filesystems, prerequisites, services: { integratorLeases, integratorWake, landingQueue: landingQueueOps, wipBackup, maintenance, ...(agentSites === undefined ? {} : { agentSites }), ...(agentMounts === undefined ? {} : { agentMounts }), setupProviders, localHost, ownCodeLaunch, mainPromotion, externalPrs, changeSets, environments: environmentsWatched, retention, retirement, retentionSettings, barrierWork: work, ...(backups === undefined ? {} : { backups }), acceptance, catalog: catalogService, workEnd, scratchCleanup, records, activity, continuations, resumes, handoffs, cutover, fallback, principals, taskCredentials, grants, projects, assignments, waits, stall, desks, histories, retrieval, inquiries, agents, harnesses: catalog, contracts, graph, resources, plans, responsibilities, reviews, conversations, configuration, routing, pauses, branches, jobs },
      ...(chat === undefined ? {} : { chat }), ...(coordinator === undefined ? {} : { coordinator }),
      ...(dispatch === undefined ? {} : { dispatch }), ...(tools === undefined ? {} : { tools }), ...(jobRuns === undefined ? {} : { jobRuns }), ...(jobsAtStart === undefined ? {} : { jobsAtStart }), ...(mcpJobs === undefined ? {} : { mcpJobs }), ...(dispatchProblem === undefined ? {} : { dispatchProblem }),
      ...(transport === undefined ? {} : { conversationUrl: transport.url }), ...(webChat === undefined ? {} : { webChat }),
      // The heartbeat stops last: a clean stop that takes a while (a backup finishing, workers closing, the database shutting down) keeps beating, so the launcher never takes it for a hang and kills it.
      close: () => stopAll(true),
    };
  } catch (error) {
    // Everything started so far is stopped as the controller's close() would (the scratch cleanup before the storage), errors set aside, and the start-up error is the one raised.
    await stopAll(false);
    throw error;
  }
}
