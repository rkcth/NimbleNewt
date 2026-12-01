export { SandboxError, type SandboxErrorCode } from "./errors.js";
export { attemptSandbox, type AttemptSandboxPlan } from "./attempt.js";
export { GUEST, normalizeRecipe, protectedPathsFor, type NormalizedRecipe, type ReadOnlyMount, type SandboxMode, type SandboxRecipe } from "./recipe.js";
export type { BackendHealth, GuestView, SandboxBackend, SpawnPlan } from "./backend.js";
export { seatbeltBackend, profileFor, SEATBELT_REFUSED_ROUTE, type SeatbeltNetworkRelayConfig, type SeatbeltOptions } from "./seatbelt.js";
export {
  createMacOsNetworkRelay,
  createMacOsRelayClient,
  createProcessTreeAuthorizer,
  validateMacOsRelaySocketPath,
  MACOS_RELAY_DEFAULTS,
  MACOS_RELAY_SOCKET_ENV,
  MACOS_RELAY_TOKEN_ENV,
  MACOS_UNIX_SOCKET_MAX_BYTES,
  type MacOsNetworkRelay,
  type MacOsNetworkRelayOptions,
  type MacOsRelayClient,
  type MacOsRelayClientOptions,
  type MacOsRelayConnectResult,
  type MacOsRelayHttpResponse,
  type MacOsRelayRefusalEvent,
  type PeerAuthorizer,
} from "./macos-network-relay.js";
export { MacOsReleaseGate, type MacOsQualificationRecord, type MacOsReleaseCheckResult, type MacOsReleaseGateOptions } from "./macos-release-gate.js";
export { bubblewrapBackend, type BubblewrapOptions } from "./linux.js";
export { SandboxLauncher, type Capacity, type LaunchRecord, type LaunchRequest, type LauncherConfig, type RunResult, type SandboxRun } from "./launcher.js";
export { listQuarantined, quarantine, readQuarantined, type QuarantineHooks, type QuarantineRecord } from "./quarantine.js";
export { DEFAULT_HEADROOM, LIMIT_BOUNDS, checkHeadroom, checkLimits, detectLimitCapabilities, limitedPlan, type Headroom, type LimitCapabilities, type LimitEnforcement, type LimitName, type LimitedPlan, type ResourceLimits } from "./limits.js";
export { windowsNativeBackend, windowsDefaultBackend, unavailableNative, PROBE_SCRIPT, type WindowsNativeOptions } from "./windows-native.js";
export {
  createWindowsNetworkRelay,
  createWindowsRelayClient,
  buildWindowsPipeSddl,
  applyWindowsPipeSecurity,
  formatWindowsRelayPipePath,
  validateWindowsRelayPipePath,
  isAppContainerProfileSid,
  isHostOwnerSid,
  APPLY_PIPE_SDDL_SCRIPT,
  WINDOWS_RELAY_DEFAULTS,
  WINDOWS_RELAY_PIPE_ENV,
  WINDOWS_RELAY_PIPE_MAX_CHARS,
  WINDOWS_RELAY_PIPE_PREFIX,
  WINDOWS_RELAY_TOKEN_ENV,
  type WindowsNativeNetworkRelayConfig,
  type WindowsNetworkRelay,
  type WindowsNetworkRelayOptions,
  type WindowsPeerAuthorizer,
  type WindowsPipeSecurityApplier,
  type WindowsPipeSecurityDescriptor,
  type WindowsRelayClient,
  type WindowsRelayClientOptions,
  type WindowsRelayConnectResult,
  type WindowsRelayHttpResponse,
  type WindowsRelayRefusalEvent,
} from "./windows-network-relay.js";
export { NATIVE_BACKEND_NAME, NATIVE_MODE, NODE_PRESERVE_OPTIONS, LPAC_CAPABILITIES, REFUSED_ROUTE, FAILURE_PREFIX, checkNativeRecipe, grantsFor, launcherArgs, nativeEnv, programPath, quoteWindowsArg, commandLine, parseLauncherLine, WINDOW_STATION_MODES, isWindowStationMode, type WindowStationMode, type NativeFailure, type NativeGrant, type NativeSettings, type ContainerKind } from "./windows-native-plan.js";
export { runNativeJob, sweepLeftovers, sweepLeftoversLocked, revokeAndReadBack, readRecord, type NativeHost, type NativeJob, type RunRecord } from "./windows-native-job.js";
export { nativeRealHost } from "./windows-native-real.js";
export { HOLD_SCHEMA, HOLD_SCRIPT, MAX_HOLD_MINUTES, afterSignIn, holdFiles, startHold, type AfterSignInResult, type HoldOptions, type HoldResult, type HoldState } from "./windows-native-signout.js";
export { scriptRunner, type InterpreterInstall, type ScriptResult, type ScriptRun, type ScriptRunnerOptions } from "./script.js";
export { jobLauncher, linuxOrphans, type JobEnd, type JobLauncherOptions, type JobRun } from "./job.js";
export { linuxProcessTree, linuxStillRunning, splitRunTree, MAX_RUN_PROCESSES, type RunProcess } from "./proc.js";
export { hostScriptRunner, hostScriptBase, ownNodeInstall, type HostInterpreter, type HostScriptFacts, type HostScriptRunner, type HostScriptRunnerOptions } from "./host-runner.js";
export { AFTER_SIGNOUT_REQUIRED, CONTAINMENT_SCHEMA, MAX_REPORT_AGE_MS, MAX_REPORT_BYTES, REQUIRED_CASE_IDS, REQUIRED_PLATFORMS, afterSignOutProblems, assessRelease, isAfterSignOutEvidence, isLinkRightInconclusive, isNativeWindowsEvidence, parseReport, produceReport, reportDigest, runContainmentSuite, runOutcome, type CaseResult, type ContainmentReport, type GateOptions, type ReportProvenance, type GateResult, type PlatformName, type SuiteOptions, type NativeWindowsEvidence, type AfterSignOutEvidence, type TrustedHostException, type Verdict, type WindowsEvidence } from "./containment.js";
export { AFTER_SIGNOUT_SCHEMA, LAUNCHER_RECORD_SCHEMA, PACKAGED_CONTROLLER_EXISTS, attachNativeWindowsEvidence, parseAfterSignOut, collectNativeEvidence, grantsReadBackOf, nativeWindowsEvidence, type NativeEvidenceInput, type NativeEvidenceSources } from "./containment-windows-native-evidence.js";
export { WINDOWS_CASES, WINDOWS_CASE_RUNNER, judgeWindowsCase, parseRunnerResults, type CaseVerdict } from "./containment-windows-cases.js";
export { unavailableBackend, windowsEvidenceBackend } from "./containment-windows.js";
export { windowsConsoleUser } from "./windows-console.js";
export { MAX_WORKDIR_CHECK_BYTES, parseWorkdirCheck, redactReport } from "./containment-windows-evidence.js";
export { redact, redactAndCut, scrub, scrubDeep, WITHHELD, type RedactionNames } from "./windows-redact.js";
export { CPU_BURST_SECONDS, ResourceWatch, judge, measureDirs, parseCpuTime, parsePsUsage, psSampler, type LimitExceeded, type UsageSample, type UsageSampler, type WatchLimits } from "./resource-watch.js";
