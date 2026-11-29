import { DomainError, isDomainError } from "../domain/errors.js";
import { TOLD_INTEGRITY, integrityKey } from "../notifications/security-detect.js";
import { isStorageError } from "../storage/errors.js";
import type { AssignmentService } from "../domain/assignments.js";
import type { ProjectService } from "../domain/service.js";
import type { RetrievalService } from "../context/index.js";
import type { AgentService } from "../agents/index.js";
import type { WatchService } from "../events/handling.js";
import type { InquiryService } from "../inquiries/index.js";
import type { ContractService, WaitGraphService } from "../planning/index.js";
import type { ReleaseActivationService, ReleaseService, ReleaseWindowService } from "../release/index.js";
import type { AcceptanceService, DefectService, DocObligationService, QaEvidenceService, QaReviewService, SubmissionService } from "../submissions/index.js";
import type { ServiceOperations } from "../service-ops/index.js";
import type { SimulationService } from "../simulation/index.js";
import type { TaskArtifactPublisher } from "../artifacts/index.js";
import type { SwarmService } from "../swarm/index.js";
import type { RetentionService, RetentionSettingsService } from "../retention/index.js";
import type { RetirementService } from "../retirement/index.js";
import type { ResponsibilityProbeService, CheckRunSettingsService, CoverageGapService, CoverageService, CoverageSettingsService, IncidentService, MaintenanceLeaseService, ProjectPlanService, ProjectResourceService, ResponsibilityChecks, ResponsibilityService } from "../projects/index.js";
import type { ContextBranchService } from "../branches/index.js";
import type { InvitationInbox, MeetingService } from "../meetings/index.js";
import type { AgentMessageService } from "../messaging/index.js";
import type { EventService } from "../events/index.js";
import type { BudgetService } from "../budgets/index.js";
import type { CriticalPathService } from "../critical/index.js";
import type { NotificationService, SecurityEvent } from "../notifications/index.js";
import type { DifficultyService } from "../routing/difficulty.js";
import type { CutoverService } from "../routing/cutover.js";
import type { RoutingService } from "../routing/service.js";
import type { FallbackService } from "../routing/fallback.js";
import type { WorkspaceOpService } from "../workspace-ops/index.js";
import type { StatusService } from "../status/index.js";
import type { DecisionService } from "../decisions/index.js";
import { SecureApi } from "../security/secured.js";
import type { GrantService } from "../security/grants.js";
import type { EscalationLadderService } from "../health/escalation-ladder.js";
import type { RecoveryLadderService } from "../health/recovery-ladder.js";
import type { StallService } from "../health/stall.js";
import type { AgreedLimitsSettingsService } from "./agreed-limits-settings.js";
import type { WorkerLimitsSettingsService } from "./worker-limits-settings.js";
import type { LocalHostSettingService, SetupProviderService, SetupReadinessService } from "../setup/index.js";
import type { DispatchLimitsSettingsService } from "./dispatch-limits-settings.js";
import type { NetworkGrantService } from "../network/index.js";
import type { ContextRouteSettingsService } from "../context/route-settings.js";
import type { StartSizeService } from "../context/start-size.js";
import type { EnvironmentService } from "../environments/index.js";
import type { AgentMounts, MaintenanceService } from "../maintenance/index.js";
import type { AgentSiteAllowances } from "../network/index.js";
import type { CapacityLimitsService } from "../admission/caps.js";
import type { AdmissionService } from "../admission/service.js";
import type { SwarmLimitsService } from "../swarm/limits.js";
import type { StreamSettingsService } from "../generation/index.js";
import type { CleanupSettingsService } from "../work-end/cleanup-settings.js";
import type { PlacementSettingsService } from "../remote/placement-settings.js";
import type { MigrationGuardService } from "../migration/index.js";
import type { ReconnectSettingsService } from "../remote/reconnect-settings.js";
import type { ApprovalsFacade } from "../policy/facade.js";
import type { AdminViewService } from "../admin/index.js";
import type { RemoteWorkerService } from "../remote/service.js";
import type { ProtectedBranchService } from "../policy/protected-branches.js";
import type { WipBackupApi } from "../wip-backup/index.js";
import type { EventSourceSettingsService } from "../events/source-settings.js";
import type { PolicyService } from "../policy/policy.js";
import type { WorkingNoteService } from "../context/notes.js";
import type { WorkEndService } from "../work-end/index.js";
import type { PauseService } from "../lifecycle/pause.js";
import type { StopService } from "../lifecycle/stop.js";
import type { BackupConfigService, BackupEncryption, BackupEncryptionSettingService, BackupScopeSettingService, BackupSystem, BackupKeyPinService, BackupService, BackupSigningService } from "../backup/index.js";
import type { ImprovementService } from "../standups/improvements.js";
import type { ObservationService } from "../observations/observations.js";
import type { LessonService } from "../lessons/lessons.js";
import type { ExperimentService } from "../experiments/experiments.js";
import type { AdoptionService } from "../adoptions/adoptions.js";
import type { OwnCodeService } from "../owncode/owncode.js";
import type { OwnCodeLaunchService } from "../owncode/launch.js";
import type { MainPromotionService } from "../landing/main-promotion.js";
import type { ExternalPrService } from "../workspace-ops/external-pr.js";
import type { MultiRepoChangeSetService } from "../workspace-ops/changeset.js";
import type { MeetingRecordService } from "../meetings/record.js";
import type { MeetingFloorService } from "../meetings/floor.js";
import type { MeetingDeskReadService } from "../meetings/desk-reads.js";
import type { MeetingProcedureService } from "../meetings/procedure.js";
import type { AttendanceService } from "../meetings/attendance.js";
import type { PolicyEditService } from "../chat/policy-edit.js";
import type { CoordinatorService } from "../chat/coordinator.js";
import type { ChatSpendService } from "../chat/routed-model.js";
import type { StandupService } from "../standups/standups.js";
import type { ActivityService } from "../activity/activity.js";
import type { ReplayService } from "../activity/replay.js";
import type { ReplayLimitsService } from "../activity/replay-limits.js";
import type { ReplaySimulationService } from "../activity/replay-simulation.js";
import type { ThinkingStore } from "../context/thinking-store.js";
import type { DeliverableService } from "../artifacts/deliverables.js";
import type { ResumeCheckService } from "../continuation/resume.js";
import type { ContinuationService } from "../continuation/continuation.js";
import type { ResumeSettingsService } from "../continuation/resume-settings.js";
import type { QuietHostService } from "../remote/quiet-hosts.js";
import type { CatalogPolicyService } from "../catalog/policy.js";
import type { QuietHostSettingsService } from "../remote/quiet-host-settings.js";
import type { IntegratorLeaseOps } from "../landing/lease-ops.js";
import type { IntegratorPool } from "../landing/integrator-pool.js";
import type { LandingQueueOps } from "../landing/queue-ops.js";
import type { HandoffService } from "../lifecycle/handoff.js";
import type { IntegrationPolicyService } from "../policy/integration-policy.js";

import type { CommandService } from "../commands/index.js";
import type { Principal, PrincipalService } from "../security/principals.js";
import type { TaskCredentialService } from "../security/task-credentials.js";
import type { JsonObject } from "../storage/types.js";
import { OPERATION_BY_NAME, type Args, type CatalogRevocationPort, type Context, type ToolboxPort, type ToolboxProposalsPort, type ContinuationOps, type WebAccessPort } from "./operations.js";

export const API_VERSION = 1;

/** A request: the version, the operation, a command ID for commands, and the operation's arguments. */
export interface ApiRequest {
  readonly v: number;
  readonly op: string;
  readonly commandId?: string;
  readonly args?: Record<string, unknown>;
}

export interface ApiError {
  readonly code: string;
  readonly message: string;
  readonly field?: string;
  /** For a refused write on an out-of-date revision: the revision to read again from. */
  readonly currentRevision?: number;
}

export type ApiResponse =
  | { readonly v: typeof API_VERSION; readonly op: string; readonly ok: true; readonly result: JsonObject; readonly accepted?: true; readonly completed?: boolean; /** The command's state in the shared vocabulary for long-running commands: `accepted` (a worker must still act; see `awaits`) or `completed`. */ readonly state?: "accepted" | "completed"; readonly awaits?: string }
  | { readonly v: typeof API_VERSION; readonly op: string; readonly ok: false; readonly error: ApiError };

export interface StateApiDeps {
  readonly principals: PrincipalService;
  readonly projects: ProjectService;
  readonly assignments: AssignmentService;
  readonly retrieval: RetrievalService;
  readonly inquiries: InquiryService;
  readonly agents: AgentService;
  readonly contracts: ContractService;
  readonly graph: WaitGraphService;
  /** When present, event handling attempts can be listed and inspected (card H13). */
  readonly watches?: WatchService;
  /** When present, project resources, plans and responsibilities can be used through the API (card P01). */
  readonly resources?: ProjectResourceService;
  readonly plans?: ProjectPlanService;
  readonly responsibilities?: ResponsibilityService;
  readonly responsibilityChecks?: Pick<ResponsibilityChecks, "pending">;
  readonly release?: Pick<ReleaseService, "submit" | "authorizeHost" | "issue" | "report" | "interrupt" | "gate" | "approve" | "attempts" | "start" | "cancel" | "settings" | "setSettings" | "changeIssuers">;
  readonly activation?: Pick<ReleaseActivationService, "stage" | "activate" | "rollback" | "status" | "settings" | "setSettings" | "remove" | "resolve" | "verify" | "confirm" | "acknowledgeStart" | "trust" | "addTrustedKey" | "removeTrustedKey" | "requireSignature" | "attachSignature" | "rolloutStatus" | "stopRollout" | "rollbackCheck">;
  readonly releaseWindows?: Pick<ReleaseWindowService, "set" | "cancel" | "get" | "list">;
  /** Migration recovery and rollback limits (card K03). */
  readonly migrationGuard?: Pick<MigrationGuardService, "status" | "policy" | "setPolicy" | "approveContract" | "withdrawContract" | "rollbackVerdict">;
  readonly swarm?: Pick<SwarmService, "spawn" | "cancel" | "children">;
  readonly incidents?: Pick<IncidentService, "report" | "resolve" | "list" | "observed">;
  /** Submissions by role (card Q01b). */
  readonly submissions?: Pick<SubmissionService, "record" | "get" | "list" | "documents">;
  /** Versioned deliverables and their acceptance (card Q01). */
  readonly taskArtifacts?: Pick<TaskArtifactPublisher, "publish">;
  readonly serviceOps?: Pick<ServiceOperations, "operate" | "observe">;
  /** Simulation scopes (card P07). */
  readonly simulation?: Pick<SimulationService, "open" | "get" | "observe" | "operate" | "close" | "run" | "getRun" | "grant" | "list">;
  readonly acceptance?: Pick<AcceptanceService, "draft" | "revise" | "newVersion" | "submit" | "startReview" | "accept" | "reject" | "check" | "get" | "list" | "events">;
  /** Defects, repair and review cycles and owner overrides (card Q04). */
  readonly defects?: Pick<DefectService, "report" | "repair" | "review" | "override" | "withdraw" | "edit" | "get" | "list">;
  /** QA evidence bound to the tree, criteria and decisions it was judged on (card Q02). */
  readonly qaEvidence?: Pick<QaEvidenceService, "record" | "check" | "list" | "get" | "gate"> & { contractChanged?: QaEvidenceService["contractChanged"] };
  /** The project review policy and its scheduler (card Q02). */
  readonly qaReview?: Pick<QaReviewService, "get" | "set" | "requests" | "sweep">;
  /** Documentation obligations and their impact (card Q03). */
  readonly docObligations?: Pick<DocObligationService, "record" | "verify" | "retire" | "impact" | "release" | "list" | "get" | "setCapability" | "capabilities">;
  /** When present, agenda items can be captured, corrected and listed through the API (cards M01 and M03). */
  readonly meetings?: MeetingService;
  /** When present, integration, landing, checkout refresh and quarantine of a task's work can be requested (cards H12l, H12d). */
  readonly workspaceOps?: Pick<WorkspaceOpService, "request" | "get" | "reapply">;
  /** The authorised door to the integrator leases of landing (card P10). */
  readonly integratorLeases?: Pick<IntegratorLeaseOps, "acquire" | "renew" | "release" | "list">;
  /** The integrators' pool across projects (card P10b). */
  readonly integratorPool?: Pick<IntegratorPool, "next">;
  /** The door to the landing queues of the projects' landing branches (card P10). Absent when the controller runs without it. */
  readonly landingQueue?: Pick<LandingQueueOps, "add" | "remove" | "list">;
  /** When present, the status views (task, overview, noticeboard, changes, tools, delivered, failed events) can be asked through the API (card U05b). */
  readonly status?: Pick<StatusService, "ask" | "attention" | "toolActivity">;
  readonly invitations?: InvitationInbox;
  /** When present, context branches can be opened, switched, resumed and delegated through the API (card C05). */
  readonly branches?: ContextBranchService;
  /** When present, an agent can ask the owner a question and the owner can see and answer the questions (card U12). */
  readonly messages?: Pick<AgentMessageService, "send" | "readable" | "acknowledge" | "markHandled" | "get" | "inbox" | "setFocus" | "release" | "askOwner" | "ownerQuestions" | "answerOwner" | "referencesFor">;
  readonly ownerQuestions?: Pick<AgentMessageService, "askOwner" | "ownerQuestions" | "answerOwner">;
  /** When present, the owner can grant and revoke rights through the API (card U03e). */
  readonly grants?: Pick<GrantService, "grant" | "revoke" | "getGrant" | "list"> & Partial<Pick<GrantService, "reliance">>;
  /** When present, the owner can say which hosts may hold local-only data through the API (card H07c). */
  readonly placement?: Pick<PlacementSettingsService, "get" | "set" | "change">;
  readonly reconnect?: Pick<ReconnectSettingsService, "get" | "set"> & Pick<RemoteWorkerService, "decideReaccept" | "pending">;
  /** When present, the owner can read the approval load, answer standing-rule proposals and the profile suggestion (cards A07b, A07c; U08). */
  readonly approvals?: ApprovalsFacade;
  /** The reads of the settings and administration pages (card U08). */
  readonly admin?: Pick<AdminViewService, "settings" | "providers" | "secrets" | "sandbox" | "compatibility">;
  readonly workerLimits?: Pick<WorkerLimitsSettingsService, "get" | "set" | "change" | "setBestEffort" | "enforced">;
  /** When present, the owner can read what is set up and what is missing before a first agent can work (card U14). */
  readonly setup?: Pick<SetupReadinessService, "check">;
  readonly setupProviders?: Pick<SetupProviderService, "add">;
  /** When present, the owner can issue and revoke the credentials of agents and hosts, and switch the local worker host (card U14b). */
  readonly credentialAdmin?: Pick<PrincipalService, "issueCredentialOnce" | "revokeCredential">;
  readonly localHost?: Pick<LocalHostSettingService, "get" | "set">;
  /** How long an undecided stall concern waits at each level of the supervisor ladder (owner decision 2026-10-30, supervisor ladder). */
  readonly escalationLadder?: Pick<EscalationLadderService, "get" | "set">;
  /** Which recovery actions are allowed at which level (card V02c), and the recovery step itself. */
  readonly recoveryLadder?: Pick<RecoveryLadderService, "get" | "set">;
  readonly recoveryStep?: Pick<StallService, "recover">;
  readonly agreedLimits?: Pick<AgreedLimitsSettingsService, "get" | "change">;
  readonly chatSpend?: Pick<ChatSpendService, "view" | "setBudget">;
  readonly resumeSettings?: Pick<ResumeSettingsService, "get" | "set">;
  readonly quietHostSettings?: Pick<QuietHostSettingsService, "get" | "change">;
  /** The coordinator, looked up when asked. */
  readonly coordinator?: () => Pick<CoordinatorService, "get" | "configure" | "setState"> | undefined;
  readonly webAccess?: () => WebAccessPort | undefined;
  readonly quietHosts?: Pick<QuietHostService, "moveWork">;
  readonly coverage?: Pick<CoverageService, "report">;
  readonly coverageSettings?: Pick<CoverageSettingsService, "get" | "set">;
  readonly coverageGaps?: Pick<CoverageGapService, "list" | "covering">;
  readonly checkSettings?: Pick<CheckRunSettingsService, "get" | "set">;
  readonly checkProbes?: Pick<ResponsibilityProbeService, "get" | "set">;
  readonly leases?: Pick<MaintenanceLeaseService, "acquire" | "release" | "list">;
  readonly retention?: Pick<RetentionService, "status" | "check" | "run" | "delete" | "archive" | "restore" | "export">;
  readonly retentionSettings?: Pick<RetentionSettingsService, "get" | "set">;
  readonly retirement?: Pick<RetirementService, "preview" | "retireAgent" | "archiveProject" | "restoreProject" | "list">;
  readonly dispatchLimits?: Pick<DispatchLimitsSettingsService, "get" | "change">;
  /** Network grants for tasks and their connection log (card H12i). */
  readonly networkGrants?: Pick<NetworkGrantService, "grant" | "decide" | "revoke" | "forTask" | "connections">;
  /** What approved maintenance requests gave agents (card A09): network sites the relay allows and resources mounted in the sandbox. Read by `maintenance.access`. */
  readonly agentAccess?: { readonly sites?: Pick<AgentSiteAllowances, "list">; readonly mounts?: Pick<AgentMounts, "list"> };
  readonly maintenance?: Pick<MaintenanceService, "request" | "get" | "list" | "decide" | "revoke" | "apply" | "settings" | "change" | "toggle" | "site" | "catalogue">;
  readonly environments?: Pick<EnvironmentService, "get">;
  readonly capacityLimits?: Pick<CapacityLimitsService, "get" | "change">;
  /** The host and global admission quotas (card H10). */
  readonly capacityQuotas?: Pick<AdmissionService, "quotas" | "changeQuotas" | "borrow">;
  /** The owner's limits on spawning child tasks (card H10). */
  readonly swarmLimits?: Pick<SwarmLimitsService, "get" | "change">;
  readonly streamSettings?: Pick<StreamSettingsService, "get" | "change">;
  readonly contextRouteSettings?: Pick<ContextRouteSettingsService, "get" | "change">;
  readonly startSizes?: Pick<StartSizeService, "read" | "getSettings" | "changeSettings">;
  readonly cleanupSettings?: Pick<CleanupSettingsService, "get" | "change">;
  readonly branchSettings?: Pick<ProtectedBranchService, "get" | "set" | "change">;
  /** The optional work-in-progress branch backup (card P02b). */
  readonly wipBackup?: WipBackupApi;
  /** Which event sources are watched (card H13f). */
  readonly eventSourceSettings?: Pick<EventSourceSettingsService, "get" | "set" | "change" | "define" | "remove">;
  /** Revoking a catalogue version and listing its running calls (card T02b). */
  readonly catalogRevocation?: CatalogRevocationPort;
  readonly catalogPolicy?: Pick<CatalogPolicyService, "get" | "change">;
  /** The shared toolbox (card T08). */
  readonly toolbox?: ToolboxPort;
  /** Improvement and promotion proposals for the shared toolbox, and maintainers' decisions on them (card T08). */
  readonly toolboxProposals?: ToolboxProposalsPort;
  /** Absent when the controller runs without the agent's ending (card H12n). */
  readonly workEnd?: Pick<WorkEndService, "request" | "get"> & Partial<Pick<WorkEndService, "note" | "answer">>;
  readonly notes?: Pick<WorkingNoteService, "write" | "revise" | "setVisibility" | "read" | "versions" | "list">;
  readonly integration?: Pick<IntegrationPolicyService, "get" | "set" | "getDefault" | "setDefault" | "ensure" | "precheck">;

  readonly pauses?: Pick<PauseService, "pause" | "resume" | "gate" | "setResumeCondition">;
  readonly modelBudget?: Pick<FallbackService, "setBudget" | "budget" | "spend">;
  readonly cutover?: Pick<CutoverService, "disable" | "drain" | "cutover" | "reenable" | "setFailbackPolicy" | "controls" | "report" | "topology" | "tick">;
  /** The routing table's route budgets (card W07). */
  readonly routeBudgets?: Pick<RoutingService, "get" | "setRouteBudget">;
  readonly handoffs?: Pick<HandoffService, "prepare" | "complete" | "takeover" | "choose" | "cancel" | "advance" | "get" | "forTask" | "sweep" | "screen" | "archive" | "marks" | "mark">;
  readonly resumes?: Pick<ResumeCheckService, "start" | "commit" | "retry" | "cancel" | "advance" | "get" | "sweep" | "approve" | "decline"> & Partial<Pick<ResumeCheckService, "forTask">>;
  readonly continuations?: ContinuationOps;
  readonly activity?: Pick<ActivityService, "record" | "explain" | "explainLater" | "correct" | "markUnavailable" | "steps" | "payload" | "explanations" | "explanationsPage" | "corrections" | "timeline">;
  readonly replay?: Pick<ReplayService, "open" | "step" | "led" | "search" | "export" | "thinking" | "links" | "rerun">;
  readonly replaySimulation?: Pick<ReplaySimulationService, "simulate" | "get">;
  readonly replayLimits?: Pick<ReplayLimitsService, "get" | "set">;
  readonly thinkingStore?: Pick<ThinkingStore, "collection" | "setCollection" | "summary">;
  readonly policyContext?: Pick<PolicyService, "contextFor">;
  /** The chair's recorded reads of absent members' desks (card M05b). */
  readonly deskReads?: Pick<MeetingDeskReadService, "reads" | "attempts">;
  /** The meeting floor (card M05). */
  readonly floor?: Pick<MeetingFloorService, "start" | "advance" | "drive" | "ask" | "address" | "openInquiry" | "endInquiry" | "setPriorities" | "extend" | "configure" | "end" | "requestChairQuestion" | "challengeQuestion" | "ruleOnChallenge" | "followUps" | "ownerPending" | "state" | "waiting" | "chairNotes">;
  /** The meeting procedure (card M06): rounds, the objection check, rulings, tabling and the owner's messages during a vote. */
  readonly procedure?: Pick<MeetingProcedureService, "begin" | "advance" | "run" | "rule" | "amend" | "overruleTabling" | "ownerMessage" | "status" | "ownerControls">;
  readonly records?: Pick<MeetingRecordService, "open" | "setChair" | "join" | "leave" | "append" | "move" | "amend" | "table" | "openVote" | "castBallot" | "closeVote" | "castingVote" | "apply" | "ownerRespond" | "ownerControls" | "ownerOutcomes" | "finish" | "summarize" | "returnOutcomes" | "sweep" | "record" | "recordFor" | "discussion" | "motion" | "ballots" | "decision" | "why" | "summary" | "latestPlan" | "decisionLog" | "learnedPatterns" | "ownerPending">;
  readonly attendance?: Pick<AttendanceService, "admission" | "openRoom" | "callNow" | "status" | "beginDiscussion" | "prepare" | "reportBlocked" | "join" | "joinAsOwner" | "authorizeWake" | "wakes" | "stopWake" | "leave" | "keepPaused" | "deferReturn" | "endMeeting" | "returnToWork" | "acknowledge" | "revalidation" | "saveBrief" | "briefOf">;
  readonly standups?: Pick<StandupService, "configure" | "update" | "standup" | "prepare" | "prepared" | "brief" | "briefs" | "addStatement" | "agenda" | "deliverOutcomes" | "list" | "recent" | "ownerQuestions" | "answerQuestion">;
  readonly watchControl?: {
    create(owner: Principal, command: { commandId: string; stream: string; taskId: string; kinds?: readonly string[]; cooldownSeconds?: number; batch?: number }): Promise<{ id: string; replayed: boolean }>;
    cancel(owner: Principal, command: { commandId: string; watchId: string }): Promise<void>;
    list(owner: Principal): Promise<string[]>;
    describe(owner: Principal): Promise<{ id: string; stream: string; taskId: string; projectId: string }[]>;
  };
  readonly policyForward?: Pick<PolicyEditService, "forward">;
  readonly deliverables?: Pick<DeliverableService, "list" | "get">;
  readonly backups?: Pick<BackupService, "backUpNow" | "backUpFor" | "list" | "status">;
  readonly backupEncryption?: Pick<BackupEncryption, "status" | "verify" | "generations">;
  readonly backupKeyPin?: Pick<BackupKeyPinService, "get" | "rekey">;
  readonly backupEncryptionSetting?: Pick<BackupEncryptionSettingService, "get" | "set" | "text">;
  readonly backupScope?: Pick<BackupScopeSettingService, "get" | "set">;
  readonly backupSigning?: Pick<BackupSigningService, "status" | "rotate">;
  /** The configurable backup system (card K01c): targets, schedule, purge, test restore. */
  readonly backupSystem?: Pick<BackupSystem, "status" | "addTarget" | "testTarget" | "purge" | "verifyNow">;
  readonly backupConfig?: Pick<BackupConfigService, "get" | "setSchedule" | "removeTarget">;
  readonly backupRestore?: Context["backupRestore"];
  readonly databaseTransfer?: Context["databaseTransfer"];
  /** While it says true (the maintenance barrier is up, card K01h) every command except the restore's own and the owner's reads is refused as unavailable. */
  readonly maintenanceHeld?: () => string | undefined;
  readonly improvements?: Pick<ImprovementService, "propose" | "group" | "decide" | "bringToStandup" | "get" | "open">;
  readonly observations?: Pick<ObservationService, "submit" | "dispose" | "get" | "open">;
  readonly lessons?: Pick<LessonService, "propose" | "addEvidence" | "decide" | "get" | "current">;
  readonly experiments?: Pick<ExperimentService, "propose" | "pin" | "recordRun" | "raiseBudget" | "conclude" | "withdraw" | "get" | "list">;
  readonly adoptions?: Pick<AdoptionService, "request" | "approve" | "decline" | "withdraw" | "monitor" | "inForce" | "get" | "list" | "affected">;
  /** Optional agent work on NimbleNewt's own code (card B06). */
  readonly ownCode?: Pick<OwnCodeService, "settings" | "enable" | "disable" | "request" | "decide" | "withdraw" | "get" | "list">;
  readonly ownCodeLaunch?: Pick<OwnCodeLaunchService, "propose" | "review" | "approve" | "reject" | "withdraw" | "recordInstall" | "recordRollback" | "askQuestion" | "answerQuestion" | "get" | "list">;
  readonly mainPromotion?: Pick<MainPromotionService, "promote" | "approveHumanPromotion" | "get">;
  readonly externalPrs?: Pick<ExternalPrService, "openPr" | "revisePr" | "recordMerge" | "get">;
  readonly changeSets?: Pick<MultiRepoChangeSetService, "create" | "recordStep" | "get">;
  readonly stops?: Pick<StopService, "request" | "force" | "choose" | "advance" | "get" | "sweep" | "readiness">;
  /** Durable job records and their control (cards T07, T07b). */
  readonly jobs?: Context["jobs"];

  /** Typed commands (card T09b). Absent: `command.run` answers as unavailable. */
  readonly commands?: CommandService;

  /** When present, the rest of a tool result cut to the window can be read in pages through the API (card C07d). */
  readonly spill?: { readonly readSpill: (by: Principal, spillId: string, index: number, size?: number) => Promise<{ text: string; next?: number } | undefined>; /** The full text of an item cut when a task moved to a smaller route (card C07f). */ readonly readRouteArchive?: (by: Principal, taskId: string, digest: string) => Promise<{ itemId: string; text: string; digest: string } | undefined>; /** The whole text of a note cut to fit, by the digest its marker names (card C07p). */ readonly readNoteArchive?: (by: Principal, taskId: string, digest: string) => Promise<{ taskId: string; attemptId?: string; what: string; digest: string; text: string } | undefined> };
  /** When present, a hand-off note named in an attempt's first call can be read through the API (card C07m). */
  readonly handoffNotes?: { readonly read: (by: Principal, noteId: string) => Promise<{ id: string; taskId: string; attemptId: string; source: "attempt" | "controller"; endedBecause: string; text: string } | undefined> };
  /** When present, the owner can set the idle time of event subscriptions and cancel one through the API (card H06c). */
  readonly events?: Pick<EventService, "configureIdle" | "cancel" | "subscribe" | "pull" | "acknowledge" | "heartbeat" | "status" | "resume" | "trace">;
  /** When present, the owner can read and set notification settings through the API (card U11b). */
  readonly notifications?: Pick<NotificationService, "configure" | "settings">;
  /** When present, the owner can mark the critical path through the API (card U11d, "U11f"). */
  readonly critical?: Pick<CriticalPathService, "mark" | "list">;
  /** When present, hosts and services can report security events to the Urgent watch (card U11c). */
  /** The controller's security detectors (card U11d), handed to each call as `Context.detect`. */
  readonly detect?: (source: string, event: { readonly kind: SecurityEvent; readonly key: string; readonly projectId?: string; readonly subject?: string }) => void;
  readonly security?: { report(by: Principal, event: { readonly kind: string; readonly key: string; readonly projectId?: string }): Promise<{ itemId: string; held: boolean }> };
  /** When present, budgets can be read, asked for and decided through the API (card R05c). */
  readonly budgets?: Pick<BudgetService, "report" | "usage" | "request" | "pending" | "requestMore" | "decide" | "open" | "raise" | "close" | "aggregate" | "setAggregate">;
  /** When present, difficulty profiles, delegation and escalation can be used through the API (card R03). */
  readonly difficulty?: Pick<DifficultyService, "profiles" | "setProfiles" | "decisions" | "decision" | "delegate" | "reassignParent" | "delegation" | "setDifficulty" | "escalate" | "decide" | "escalations">;
  /** When present, owner decisions can be recorded, read and corrected through the API (card C08). */
  readonly decisions?: Pick<DecisionService, "record" | "resolveDispute" | "ask" | "dismissQuestion" | "link" | "revalidate" | "closeFollowUp" | "get" | "history" | "authoritative" | "context" | "reliance" | "propagation">;
  /** When present, a task credential (`tcr-…`) is accepted too and acts for its one task (card A10b). */
  readonly taskCredentials?: TaskCredentialService;
  /** The reviews and blockers `needs-you.answer` reaches (card U11d). */
  readonly needsYouAnswers?: Context["needsYouAnswers"];
  /** Told when the API answers `forbidden` to an agent (card U11d, refusal counting): the agent's ID and, for a task credential, its project. Never throws into the answer; what it returns is not waited for. */
  readonly onDenied?: (denial: { readonly agentId: string; readonly projectId?: string }) => unknown;
  /** Called with errors that are not part of the contract (so they are not shown to the client). */
  readonly onInternalError?: (error: unknown) => void;
}

/**
 * The one door to the controller's state for chat, command-line and HTTP clients alike (card U01). A client presents a credential and a request; the API authenticates, builds the caller's
 * `SecureApi` (so every fact is scoped to what that principal may see, and every write is checked), and answers in one envelope. There is no other path to these operations, which is why a chat
 * client and an API client of the same principal see the same facts.
 *
 * - **Versioned.** `v` must be 1; anything else is refused naming the supported version.
 * - **Idempotent writes.** A command carries a `commandId`; sending it again returns the first result with `replayed: true`; reusing it for a different command is `command_conflict`.
 * - **Optimistic revisions.** A write names the revision it read; a stale one is `stale_revision` with `currentRevision`.
 * - **Accepted is not completed.** A successful command says `accepted: true` and `completed`. For a recorded change that is the whole effect, `completed` is true. For a command whose work
 *   is done by someone else (assigning a task) it is false and `awaits` says what to look at. `state` says the same in the shared words (`accepted` or `completed`); the records of work that goes on (jobs, suspensions and
 *   stops) carry `commandState` (queued, running, completed, blocked, failed, outcome_unknown) so a client can follow a command to its end.
 * - **Pagination.** Lists take `limit` (at most 100) and `after`, and return `items` and, when more may follow, `next`.
 * - **Errors** have a code, a message and, where it helps, the field or current revision. Failures that are not part of the contract are reported as `unavailable` without detail.
 */
export class StateApi {
  readonly #deps: StateApiDeps;

  constructor(deps: StateApiDeps) {
    this.#deps = deps;
  }

  async handle(token: unknown, raw: unknown): Promise<ApiResponse> {
    const op = typeof raw === "object" && raw !== null && typeof (raw as { op?: unknown }).op === "string" ? (raw as { op: string }).op.slice(0, 60) : "";
    let who: Principal | undefined;
    try {
      const principal = this.#deps.taskCredentials !== undefined && typeof token === "string" && token.startsWith("tcr-") ? await this.#deps.taskCredentials.authenticate(token) : await this.#deps.principals.authenticate(token);
      who = principal;
      return await this.#perform(principal, raw, op);
    } catch (error) {
      this.#refused(who, error); this.#damaged(op, error);
      return { v: API_VERSION, op, ok: false, error: this.#error(error) };
    }
  }

  /** The same request as an already authenticated principal (card T09b: a typed command runs the operation as the one who typed it). Never throws; an error is the answer. */
  async handleAs(principal: Principal, raw: unknown): Promise<ApiResponse> {
    const op = typeof raw === "object" && raw !== null && typeof (raw as { op?: unknown }).op === "string" ? (raw as { op: string }).op.slice(0, 60) : "";
    try { return await this.#perform(principal, raw, op); } catch (error) { this.#refused(principal, error); this.#damaged(op, error); return { v: API_VERSION, op, ok: false, error: this.#error(error) }; }
  }

  /**
   * A stored record that fails its own integrity check (a staged restore that does not verify, a malformed artifact manifest, a damaged maintenance, swarm or route setting, and every other `integrity` error of the stores) is told to the
   * security detectors (card U11d, source `integrity`) when an operation meets it: the answer to the caller is unchanged. The key is the operation and a digest of the message with its IDs and numbers taken out, so the same damage met
   * again is one event, and the operation's name is the subject, so a burst of different messages from one operation is bounded. Never throws, never waits.
   */
  #damaged(op: string, error: unknown): void {
    if (this.#deps.detect === undefined || !isDomainError(error) || (error as DomainError).code !== "integrity" || TOLD_INTEGRITY.has(error)) return;
    try {
      this.#deps.detect("integrity", { kind: "integrity-check-failed", key: integrityKey(`api:${op}`, (error as DomainError).message), subject: `op:${op.slice(0, 60)}` });
    } catch { /* telling the owner never changes the answer */ }
  }

  /** An agent that was answered `forbidden` is a refusal like a tool call refused by the approval policy: it goes to the denial count in the background (never waited for, never thrown). */
  #refused(principal: Principal | undefined, error: unknown): void {
    if (principal === undefined || principal.kind !== "agent" || this.#deps.onDenied === undefined || !isDomainError(error) || (error as DomainError).code !== "forbidden") return;
    try { void Promise.resolve(this.#deps.onDenied({ agentId: principal.id, ...(principal.taskScope === undefined ? {} : { projectId: principal.taskScope.projectId }) })).catch(() => undefined); } catch { /* the owner not being told never changes the answer */ }
  }

  async #perform(principal: Principal, raw: unknown, _op: string): Promise<ApiResponse> {
    {
      const request = this.#parse(raw);
      const operation = OPERATION_BY_NAME.get(request.op);
      if (operation === undefined) throw new DomainError("invalid_command", `op: ${request.op.slice(0, 60)} is not an operation of API version ${API_VERSION}`, { field: "op" });
      if (operation.kind === "query" && request.commandId !== undefined) throw new DomainError("invalid_command", "commandId: a query takes none", { field: "commandId" });
      const args: Args = request.args ?? {};
      if ("commandId" in args || "actor" in args) throw new DomainError("invalid_command", "args: commandId goes beside the arguments, and the caller is the authenticated principal", { field: "args" });
      const context: Context = {
        principal, secure: new SecureApi(principal, { projects: this.#deps.projects, assignments: this.#deps.assignments }),
        retrieval: this.#deps.retrieval, inquiries: this.#deps.inquiries, agents: this.#deps.agents, contracts: this.#deps.contracts, graph: this.#deps.graph, projects: this.#deps.projects, assignments: this.#deps.assignments,
        ...(this.#deps.watches === undefined ? {} : { watches: this.#deps.watches }),
        ...(this.#deps.resources === undefined ? {} : { resources: this.#deps.resources }),
        ...(this.#deps.plans === undefined ? {} : { plans: this.#deps.plans }),
        ...(this.#deps.responsibilities === undefined ? {} : { responsibilities: this.#deps.responsibilities }),
        ...(this.#deps.responsibilityChecks === undefined ? {} : { responsibilityChecks: this.#deps.responsibilityChecks }),
        ...(this.#deps.incidents === undefined ? {} : { incidents: this.#deps.incidents }),
        ...(this.#deps.submissions === undefined ? {} : { submissions: this.#deps.submissions }),
        ...(this.#deps.acceptance === undefined ? {} : { acceptance: this.#deps.acceptance }),
        ...(this.#deps.defects === undefined ? {} : { defects: this.#deps.defects }),
        ...(this.#deps.qaEvidence === undefined ? {} : { qaEvidence: this.#deps.qaEvidence }),
        ...(this.#deps.qaReview === undefined ? {} : { qaReview: this.#deps.qaReview }),
        ...(this.#deps.docObligations === undefined ? {} : { docObligations: this.#deps.docObligations }),
        ...(this.#deps.taskArtifacts === undefined ? {} : { taskArtifacts: this.#deps.taskArtifacts }),
        ...(this.#deps.serviceOps === undefined ? {} : { serviceOps: this.#deps.serviceOps }),
        ...(this.#deps.simulation === undefined ? {} : { simulation: this.#deps.simulation }),
        ...(this.#deps.release === undefined ? {} : { release: this.#deps.release }),
        ...(this.#deps.activation === undefined ? {} : { activation: this.#deps.activation }),
        ...(this.#deps.releaseWindows === undefined ? {} : { releaseWindows: this.#deps.releaseWindows }),
        ...(this.#deps.migrationGuard === undefined ? {} : { migrationGuard: this.#deps.migrationGuard }),
        ...(this.#deps.swarm === undefined ? {} : { swarm: this.#deps.swarm }),
        ...(this.#deps.meetings === undefined ? {} : { meetings: this.#deps.meetings }),
        ...(this.#deps.workspaceOps === undefined ? {} : { workspaceOps: this.#deps.workspaceOps }),
        ...(this.#deps.integratorLeases === undefined ? {} : { integratorLeases: this.#deps.integratorLeases }),
        ...(this.#deps.integratorPool === undefined ? {} : { integratorPool: this.#deps.integratorPool }),
        ...(this.#deps.landingQueue === undefined ? {} : { landingQueue: this.#deps.landingQueue }),
        ...(this.#deps.status === undefined ? {} : { status: this.#deps.status }),
        ...(this.#deps.invitations === undefined ? {} : { invitations: this.#deps.invitations }),
        ...(this.#deps.branches === undefined ? {} : { branches: this.#deps.branches }),
        ...(this.#deps.ownerQuestions === undefined ? {} : { ownerQuestions: this.#deps.ownerQuestions }),
        ...(this.#deps.messages === undefined ? {} : { messages: this.#deps.messages }),
        ...(this.#deps.decisions === undefined ? {} : { decisions: this.#deps.decisions }),
        ...(this.#deps.grants === undefined ? {} : { grants: this.#deps.grants }),
        ...(this.#deps.placement === undefined ? {} : { placement: this.#deps.placement }),
        ...(this.#deps.reconnect === undefined ? {} : { reconnect: this.#deps.reconnect }),
        ...(this.#deps.approvals === undefined ? {} : { approvals: this.#deps.approvals }),
        ...(this.#deps.admin === undefined ? {} : { admin: this.#deps.admin }),
        ...(this.#deps.agreedLimits === undefined ? {} : { agreedLimits: this.#deps.agreedLimits }),
        ...(this.#deps.chatSpend === undefined ? {} : { chatSpend: this.#deps.chatSpend }),
        ...(this.#deps.resumeSettings === undefined ? {} : { resumeSettings: this.#deps.resumeSettings }),
        ...(this.#deps.quietHostSettings === undefined ? {} : { quietHostSettings: this.#deps.quietHostSettings }),
        ...(this.#deps.coordinator === undefined ? {} : { coordinator: this.#deps.coordinator }),
        ...(this.#deps.webAccess === undefined ? {} : { webAccess: this.#deps.webAccess }),
        ...(this.#deps.quietHosts === undefined ? {} : { quietHosts: this.#deps.quietHosts }),
        ...(this.#deps.coverage === undefined ? {} : { coverage: this.#deps.coverage }),
        ...(this.#deps.coverageSettings === undefined ? {} : { coverageSettings: this.#deps.coverageSettings }),
        ...(this.#deps.coverageGaps === undefined ? {} : { coverageGaps: this.#deps.coverageGaps }),
        ...(this.#deps.checkSettings === undefined ? {} : { checkSettings: this.#deps.checkSettings }),
        ...(this.#deps.checkProbes === undefined ? {} : { checkProbes: this.#deps.checkProbes }),
        ...(this.#deps.leases === undefined ? {} : { leases: this.#deps.leases }),
        ...(this.#deps.retention === undefined ? {} : { retention: this.#deps.retention }),
        ...(this.#deps.retentionSettings === undefined ? {} : { retentionSettings: this.#deps.retentionSettings }),
        ...(this.#deps.retirement === undefined ? {} : { retirement: this.#deps.retirement }),
        ...(this.#deps.workerLimits === undefined ? {} : { workerLimits: this.#deps.workerLimits }),
        ...(this.#deps.setup === undefined ? {} : { setup: this.#deps.setup }),
        ...(this.#deps.setupProviders === undefined ? {} : { setupProviders: this.#deps.setupProviders }),
        ...(this.#deps.credentialAdmin === undefined ? {} : { credentialAdmin: this.#deps.credentialAdmin }),
        ...(this.#deps.localHost === undefined ? {} : { localHost: this.#deps.localHost }),
        ...(this.#deps.escalationLadder === undefined ? {} : { escalationLadder: this.#deps.escalationLadder }),
        ...(this.#deps.recoveryLadder === undefined ? {} : { recoveryLadder: this.#deps.recoveryLadder }),
        ...(this.#deps.recoveryStep === undefined ? {} : { recoveryStep: this.#deps.recoveryStep }),
        ...(this.#deps.dispatchLimits === undefined ? {} : { dispatchLimits: this.#deps.dispatchLimits }),
        ...(this.#deps.networkGrants === undefined ? {} : { networkGrants: this.#deps.networkGrants }),
        ...(this.#deps.agentAccess === undefined ? {} : { agentAccess: this.#deps.agentAccess }),
        ...(this.#deps.maintenance === undefined ? {} : { maintenance: this.#deps.maintenance }),
        ...(this.#deps.environments === undefined ? {} : { environments: this.#deps.environments }),
        ...(this.#deps.capacityLimits === undefined ? {} : { capacityLimits: this.#deps.capacityLimits }),
        ...(this.#deps.capacityQuotas === undefined ? {} : { capacityQuotas: this.#deps.capacityQuotas }),
        ...(this.#deps.swarmLimits === undefined ? {} : { swarmLimits: this.#deps.swarmLimits }),
        ...(this.#deps.streamSettings === undefined ? {} : { streamSettings: this.#deps.streamSettings }),
        ...(this.#deps.contextRouteSettings === undefined ? {} : { contextRouteSettings: this.#deps.contextRouteSettings }),
        ...(this.#deps.startSizes === undefined ? {} : { startSizes: this.#deps.startSizes }),
        ...(this.#deps.cleanupSettings === undefined ? {} : { cleanupSettings: this.#deps.cleanupSettings }),
        ...(this.#deps.branchSettings === undefined ? {} : { branchSettings: this.#deps.branchSettings }),
        ...(this.#deps.wipBackup === undefined ? {} : { wipBackup: this.#deps.wipBackup }),
        ...(this.#deps.eventSourceSettings === undefined ? {} : { eventSourceSettings: this.#deps.eventSourceSettings }),
        ...(this.#deps.catalogRevocation === undefined ? {} : { catalogRevocation: this.#deps.catalogRevocation }),
        ...(this.#deps.catalogPolicy === undefined ? {} : { catalogPolicy: this.#deps.catalogPolicy }),
        ...(this.#deps.toolbox === undefined ? {} : { toolbox: this.#deps.toolbox }),
        ...(this.#deps.toolboxProposals === undefined ? {} : { toolboxProposals: this.#deps.toolboxProposals }),
        ...(this.#deps.integration === undefined ? {} : { integration: this.#deps.integration }),
        ...(this.#deps.notes === undefined ? {} : { notes: this.#deps.notes }),
        ...(this.#deps.workEnd === undefined ? {} : { workEnd: this.#deps.workEnd }),
        ...(this.#deps.stops === undefined ? {} : { stops: this.#deps.stops }),
        ...(this.#deps.jobs === undefined ? {} : { jobs: this.#deps.jobs }),
        ...(this.#deps.policyForward === undefined ? {} : { policyForward: this.#deps.policyForward }),
        ...(this.#deps.backups === undefined ? {} : { backups: this.#deps.backups }),
        ...(this.#deps.backupEncryption === undefined ? {} : { backupEncryption: this.#deps.backupEncryption }),
        ...(this.#deps.backupKeyPin === undefined ? {} : { backupKeyPin: this.#deps.backupKeyPin }),
        ...(this.#deps.backupEncryptionSetting === undefined ? {} : { backupEncryptionSetting: this.#deps.backupEncryptionSetting }),
        ...(this.#deps.backupScope === undefined ? {} : { backupScope: this.#deps.backupScope }),
        ...(this.#deps.backupSigning === undefined ? {} : { backupSigning: this.#deps.backupSigning }),
        ...(this.#deps.backupSystem === undefined ? {} : { backupSystem: this.#deps.backupSystem }),
        ...(this.#deps.backupConfig === undefined ? {} : { backupConfig: this.#deps.backupConfig }),
        ...(this.#deps.backupRestore === undefined ? {} : { backupRestore: this.#deps.backupRestore }),
        ...(this.#deps.databaseTransfer === undefined ? {} : { databaseTransfer: this.#deps.databaseTransfer }),
        ...(this.#deps.improvements === undefined ? {} : { improvements: this.#deps.improvements }),
        ...(this.#deps.observations === undefined ? {} : { observations: this.#deps.observations }),
        ...(this.#deps.lessons === undefined ? {} : { lessons: this.#deps.lessons }),
        ...(this.#deps.experiments === undefined ? {} : { experiments: this.#deps.experiments }),
        ...(this.#deps.adoptions === undefined ? {} : { adoptions: this.#deps.adoptions }),
        ...(this.#deps.ownCode === undefined ? {} : { ownCode: this.#deps.ownCode }),
        ...(this.#deps.ownCodeLaunch === undefined ? {} : { ownCodeLaunch: this.#deps.ownCodeLaunch }),
        ...(this.#deps.mainPromotion === undefined ? {} : { mainPromotion: this.#deps.mainPromotion }),
        ...(this.#deps.externalPrs === undefined ? {} : { externalPrs: this.#deps.externalPrs }),
        ...(this.#deps.changeSets === undefined ? {} : { changeSets: this.#deps.changeSets }),
        ...(this.#deps.watchControl === undefined ? {} : { watchControl: this.#deps.watchControl }),
        ...(this.#deps.standups === undefined ? {} : { standups: this.#deps.standups }),
        ...(this.#deps.attendance === undefined ? {} : { attendance: this.#deps.attendance }),
        ...(this.#deps.records === undefined ? {} : { records: this.#deps.records }),
        ...(this.#deps.floor === undefined ? {} : { floor: this.#deps.floor }),
        ...(this.#deps.deskReads === undefined ? {} : { deskReads: this.#deps.deskReads }),
        ...(this.#deps.procedure === undefined ? {} : { procedure: this.#deps.procedure }),
        ...(this.#deps.policyContext === undefined ? {} : { policyContext: this.#deps.policyContext }),
        ...(this.#deps.deliverables === undefined ? {} : { deliverables: this.#deps.deliverables }),
        ...(this.#deps.activity === undefined ? {} : { activity: this.#deps.activity }),
        ...(this.#deps.replay === undefined ? {} : { replay: this.#deps.replay }),
        ...(this.#deps.replayLimits === undefined ? {} : { replayLimits: this.#deps.replayLimits }),
        ...(this.#deps.replaySimulation === undefined ? {} : { replaySimulation: this.#deps.replaySimulation }),
        ...(this.#deps.thinkingStore === undefined ? {} : { thinkingStore: this.#deps.thinkingStore }),
        ...(this.#deps.resumes === undefined ? {} : { resumes: this.#deps.resumes }),
        ...(this.#deps.continuations === undefined ? {} : { continuations: this.#deps.continuations }),
        ...(this.#deps.handoffs === undefined ? {} : { handoffs: this.#deps.handoffs }),
        ...(this.#deps.cutover === undefined ? {} : { cutover: this.#deps.cutover }),
        ...(this.#deps.routeBudgets === undefined ? {} : { routeBudgets: this.#deps.routeBudgets }),
        ...(this.#deps.modelBudget === undefined ? {} : { modelBudget: this.#deps.modelBudget }),
        ...(this.#deps.pauses === undefined ? {} : { pauses: this.#deps.pauses }),

        ...(this.#deps.spill === undefined ? {} : { spill: this.#deps.spill }),
        ...(this.#deps.handoffNotes === undefined ? {} : { handoffNotes: this.#deps.handoffNotes }),
        ...(this.#deps.events === undefined ? {} : { events: this.#deps.events }),
        ...(this.#deps.notifications === undefined ? {} : { notifications: this.#deps.notifications }),
        ...(this.#deps.critical === undefined ? {} : { critical: this.#deps.critical }),
        ...(this.#deps.security === undefined ? {} : { security: this.#deps.security }),
        ...(this.#deps.detect === undefined ? {} : { detect: this.#deps.detect }),
        ...(this.#deps.needsYouAnswers === undefined ? {} : { needsYouAnswers: this.#deps.needsYouAnswers }),
        ...(this.#deps.budgets === undefined ? {} : { budgets: this.#deps.budgets }),
        ...(this.#deps.difficulty === undefined ? {} : { difficulty: this.#deps.difficulty }),
        ...(this.#deps.commands === undefined ? {} : { commands: this.#deps.commands }),
        invoke: async (invokedOp, invokedArgs, invokedId) => {
          const answered = await this.handleAs(principal, { v: API_VERSION, op: invokedOp, ...(invokedId === undefined || OPERATION_BY_NAME.get(invokedOp)?.kind === "query" ? {} : { commandId: invokedId }), args: invokedArgs });
          return answered.ok ? { ok: true as const, result: answered.result } : { ok: false as const, code: answered.error.code, message: answered.error.message };
        },
      };
      const held = operation.kind === "command" ? this.#deps.maintenanceHeld?.() : undefined;
      if (held !== undefined && operation.name !== "backup.restore.cancel" && operation.name !== "database.transfer.rollback") throw new DomainError("unavailable", `the installation is in maintenance (${held}); commands are refused until it is over`);
      const result = await operation.run(context, args, request.commandId);
      if (operation.kind === "query") return { v: API_VERSION, op: request.op, ok: true, result };
      const deferred = operation.completion?.kind === "deferred";
      return { v: API_VERSION, op: request.op, ok: true, result, accepted: true, completed: !deferred, state: deferred ? "accepted" : "completed", ...(operation.completion?.kind === "deferred" ? { awaits: operation.completion.awaits } : {}) };
    }
  }

  #parse(raw: unknown): ApiRequest & { op: string } {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new DomainError("invalid_command", "request: must be an object with v, op and args", { field: "request" });
    const r = raw as Record<string, unknown>;
    for (const key of Object.keys(r)) if (!["v", "op", "commandId", "args"].includes(key)) throw new DomainError("invalid_command", `request.${key}: is not a field of a request`, { field: `request.${key}` });
    if (r["v"] !== API_VERSION) throw new DomainError("invalid_command", `v: this server speaks API version ${API_VERSION} only`, { field: "v" });
    if (typeof r["op"] !== "string") throw new DomainError("invalid_command", "op: is required and must be text", { field: "op" });
    if (r["commandId"] !== undefined && typeof r["commandId"] !== "string") throw new DomainError("invalid_command", "commandId: must be text", { field: "commandId" });
    if (r["args"] !== undefined && (r["args"] === null || typeof r["args"] !== "object" || Array.isArray(r["args"]))) throw new DomainError("invalid_command", "args: must be an object", { field: "args" });
    return r as unknown as ApiRequest & { op: string };
  }

  #error(error: unknown): ApiError {
    if (isDomainError(error)) {
      const e = error as DomainError & { field?: string; currentRevision?: number };
      return { code: e.code, message: e.message, ...(e.field === undefined ? {} : { field: e.field }), ...(e.currentRevision === undefined ? {} : { currentRevision: e.currentRevision }) };
    }
    // Input the storage layer rejected as malformed (for example arguments nested too deeply) is the client's mistake, not a server fault.
    if (isStorageError(error, "invalid_input")) return { code: "invalid_command", message: error.message, ...(error.path === undefined ? {} : { field: error.path }) };
    this.#deps.onInternalError?.(error);
    return { code: "unavailable", message: "the request could not be completed" };
  }
}
