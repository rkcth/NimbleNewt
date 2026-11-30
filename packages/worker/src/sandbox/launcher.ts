import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { safeText } from "@nimblenewt/contracts";
import type { GuestView, SandboxBackend, SpawnPlan } from "./backend.js";
import { bubblewrapBackend } from "./linux.js";
import { seatbeltBackend } from "./seatbelt.js";
import type { MacOsReleaseGate } from "./macos-release-gate.js";
import { windowsDefaultBackend } from "./windows-native.js";
import { SandboxError } from "./errors.js";
import { ResourceWatch, measureDirs, psSampler, type LimitExceeded, type UsageSampler, type WatchLimits } from "./resource-watch.js";
import { DEFAULT_HEADROOM, checkHeadroom, checkLimits, detectLimitCapabilities, limitedPlan, nextCoreOffset, type Headroom, type LimitCapabilities, type LimitEnforcement, type ResourceLimits } from "./limits.js";
import { canonical, normalizeRecipe, protectedPathsFor, sha256, type NormalizedRecipe, type SandboxMode, type SandboxRecipe } from "./recipe.js";
import { linuxProcessTree, linuxStillRunning, MAX_RUN_PROCESSES, type RunProcess } from "./proc.js";

/** What is written to the audit trail before every launch (card A03: the mode is visible there). */
export interface LaunchRecord {
  readonly at: string;
  readonly runId: string;
  readonly mode: SandboxMode;
  readonly backend: string;
  readonly recipeRevision: string;
  /** Digest of the command line (the line itself may carry secrets, so it is not recorded). */
  readonly commandDigest: string;
  /** In trusted-host mode, the authority the owner configured for it. */
  readonly authority?: string;
  /** Protected names that did not exist in the workdir and so could not be bound read-only. */
  readonly unprotectedSubpaths: readonly string[];
  /** How each limit asked for was handled (card A08b): enforced fully, partly or not at all, and by what. A limit is never absent from this list without being absent from the request. */
  readonly limits: readonly LimitEnforcement[];
  /** The controlled route the recipe gave the sandbox (card H12i): the loopback port of the proxy the worker process serves. Absent: the sandbox had no route. */
  readonly route?: { readonly proxyPort: number };
  /** What the backend says about itself (card A03b: the Windows backend's mode and its dependence on the signed-in session). Absent for backends with nothing to add. */
  readonly backendDetails?: Readonly<Record<string, string>>;
}

export interface Capacity {
  readonly available: boolean;
  readonly backend?: string;
  readonly version?: string;
  /** When not available: why. */
  readonly reason?: string;
  /** Facts to show with the capacity, such as "session-dependent". */
  readonly notes?: readonly string[];
  readonly checkedAt: string;
}

export interface LauncherConfig {
  /** The confinement mechanism. Default: the one for this OS (bubblewrap on Linux); an OS without one has no capacity. */
  readonly backend?: SandboxBackend;
  /** Paths no mount may reach into or contain: this program's own files, the controller's data and anything holding secrets. The service user's credential directories are always protected. */
  readonly protectedPaths: readonly string[];
  /** Allows `trusted-host` launches, which run unconfined as the service user. Absent means they are refused. */
  readonly trustedHost?: { readonly authority: string };
  /** Records a launch. If it throws, the launch does not happen. */
  readonly audit: (record: LaunchRecord) => void | Promise<void>;
  readonly clock?: () => string;
  readonly platform?: NodeJS.Platform;
  /** What is kept back for the controller and the host out of the machine; agents' limits may not exceed the rest. Default 1 core and 1 GiB. */
  readonly headroom?: Headroom;
  /** What this host can enforce. Default: found by trying (at creation and on `recheck`). */
  readonly limitCapabilities?: LimitCapabilities;
  /** How the sampling monitor looks at a run's process tree (card A08c; default: `ps`). Injectable for tests. */
  readonly usageSampler?: UsageSampler;
  /** How often the sampling monitor looks at the process tree and at the directories (defaults: 250 ms and 5 s). */
  readonly sampling?: { readonly intervalMs?: number; readonly diskEveryMs?: number };
  /** K07 / G01: requires G05 macOS containment cases to re-run whenever the macOS OS release changes before advertising capacity. */
  readonly macOsReleaseGate?: MacOsReleaseGate;
}

export interface LaunchRequest {
  readonly recipe: SandboxRecipe;
  /** The program and its arguments, as the sandbox sees paths. */
  readonly command: readonly string[];
  /** The run is killed after this long. 1 ms to 24 hours. */
  readonly timeoutMs: number;
  /** Each of stdout and stderr is cut at this many bytes (1 to 64 MiB). */
  readonly maxOutputBytes: number;
  /** Written to the process's standard input, which is then closed: data for the program, never part of its command line. Absent: standard input is closed at once. At most 1 MiB. */
  readonly stdin?: string;
  /**
   * A long-lived program that talks to its caller (card H12b: the worker process): standard output is handed to `onStdout` as it arrives instead of being collected (`maxOutputBytes` then bounds only standard error), standard
   * input stays open for `SandboxRun.write` until `endInput` or the run ends. Not combined with `stdin`.
   */
  readonly stream?: { readonly onStdout: (chunk: Buffer) => void };
  /** Resource limits for this run. */
  readonly limits?: ResourceLimits;
  /** Refuse the launch unless every limit asked for is enforced in full. Without it a limit the host cannot enforce is reported in the launch record and the run goes ahead. */
  readonly requireEnforced?: boolean;
}

export interface RunResult {
  readonly exitCode: number | null;
  readonly signal: string | null;
  readonly timedOut: boolean;
  /** True when `kill` was called (or the launcher was stopped) before the process ended. */
  readonly killed: boolean;
  readonly stdout: string;
  readonly stderr: string;
  /** True when stdout or stderr was cut at the limit. */
  readonly truncated: boolean;
  /** Which stream was cut: `truncated` is true when either was. */
  readonly stdoutTruncated: boolean;
  readonly durationMs: number;
  /** Set when the sampling monitor (card A08c) ended the run because it passed a memory, process-count or disk limit: which limit, its value and what was seen. Numbers only. */
  readonly limitExceeded?: LimitExceeded;
  /** How many times the sampling monitor paused the run to hold its CPU share. Absent when no CPU limit was watched. */
  readonly cpuPauses?: number;
  /** Set when the backend could not clean up after the run (for the Windows backend: a sandbox, an access-list change or a job folder left behind). The owner must act on it. */
  readonly releaseProblem?: string;
}

export interface SandboxRun {
  readonly runId: string;
  readonly mode: SandboxMode;
  readonly recipeRevision: string;
  /** Where the agent finds its checkout, home, scratch, temporary directory and inputs. */
  readonly guest: GuestView;
  /** How each limit asked for was applied (the same figures the launch record holds); empty when none was asked for. Absent on a run that does not report it. */
  readonly enforcement?: readonly LimitEnforcement[];
  /** Ends the process and everything it started. Safe to call more than once; after the run has ended it ends what outlived it (a process seen by `processes` that still runs, same start time). */
  kill(): void;
  /**
   * The processes of this run alive now (card L02d): the launched process and everything below it, parents first. Once the run has ended: only what outlived it (a process seen by an earlier look that is still the same process).
   * `undefined` where this system cannot list them (no /proc and no backend that finds descendants). Optional: a run that cannot say leaves it out.
   */
  processes?(): Promise<{ readonly processes: readonly RunProcess[]; readonly truncated: boolean } | undefined>;
  /** Writes to the standard input of a run started with `stream`; resolves when the text has been handed to the program. Rejects for any other run, and once the program has gone. */
  write(text: string): Promise<void>;
  /** Closes the standard input of a run started with `stream` (the program reads end-of-file). */
  endInput(): void;
  readonly result: Promise<RunResult>;
}

/** Drops one trailing path separator, either kind (Windows paths end in a backslash). */
export const stripTrailingSeparator = (path: string): string => path.replace(/[\\/]$/, "");
const SUPERVISOR_ROOT = stripTrailingSeparator(fileURLToPath(new URL("../../", import.meta.url)));
const EXIT_DRAIN_MS = 2000;

/** Whether some process holds this process ID now (a signal 0 reaches it, or exists but may not be signalled). */
const idTaken = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; } };

/**
 * Whether the launcher may kill the process group named by a run's launched process (review of L02d). Before Node has seen that process exit, always: it is the group's leader and holds the ID. After the exit (Node has
 * reaped it), only while no process holds the ID: a group whose members still run keeps its ID from reuse, so if the ID is taken the run's group is empty and a group of that ID belongs to another program.
 * `taken` is injectable for tests.
 */
export function groupKillSafe(pid: number, exited: boolean, taken: (pid: number) => boolean = idTaken): boolean {
  return !exited || !taken(pid);
}
const MAX_TIMEOUT_MS = 24 * 60 * 60 * 1000;
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const MAX_STDIN_BYTES = 1024 * 1024;

/** The longest wording of a route refusal a backend may give (card H12i); the native Windows and the Seatbelt wordings are under 300 characters. */
export const ROUTE_REFUSAL_MAX = 400;

/**
 * The words a refused route is told in (card H12i). The refusal itself never depends on them: the caller refuses whenever the backend's `privateNetwork` is not true. A backend's own `routeRefusal` is used only when it is a single line of
 * printable text of at most `ROUTE_REFUSAL_MAX` characters that the shared credential scanner leaves exactly as it is; anything else (not text, blank, too long, a line break or another control or format character, a credential shape, or a
 * property that throws when read) gets the launcher's generic reason, so a backend cannot put more than one bounded plain line into the task's and the owner's messages.
 */
export function routeRefusalFor(backend: SandboxBackend): string {
  const generic = `route: the ${safeText(backend.name, 64).replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ")} backend does not give the sandbox a network of its own, so a route (a proxy on the loopback) would be open to other processes on this machine; it is refused`;
  let wording: unknown;
  try { wording = backend.routeRefusal; } catch { return generic; }
  if (typeof wording !== "string" || wording.trim() === "" || wording.length > ROUTE_REFUSAL_MAX) return generic;
  if (/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(wording)) return generic;
  return safeText(wording, ROUTE_REFUSAL_MAX) === wording ? wording : generic;
}

function defaultBackend(platform: NodeJS.Platform): SandboxBackend | undefined {
  // Windows: the native launcher (card A03b); Windows Sandbox is no longer selected. Without the administrator's install step it has no capacity and says why; nothing runs unconfined instead.
  return platform === "linux" ? bubblewrapBackend() : platform === "darwin" ? seatbeltBackend() : platform === "win32" ? windowsDefaultBackend(process.env, platform) : undefined;
}

/**
 * Starts agent processes inside the confinement of the OS (card A03). It reports capacity only after the backend has proved itself with a
 * real confined start, refuses every launch while there is none (nothing ever runs unconfined as a fallback), records each launch before it
 * happens, keeps the supervisor's own files out of anything the agent can write, bounds time and output, and kills the whole process tree.
 */
export class SandboxLauncher {
  readonly #config: LauncherConfig;
  readonly #backend: SandboxBackend | undefined;
  readonly #protectedPaths: readonly string[];
  readonly #clock: () => string;
  #capacity: Capacity;
  #limitCaps: LimitCapabilities | undefined;
  readonly #live = new Set<SandboxRun>();
  #stopped = false;

  private constructor(config: LauncherConfig, backend: SandboxBackend | undefined, capacity: Capacity) {
    this.#config = config;
    this.#backend = backend;
    // The worker package holds the supervisor code: nothing the agent can write may contain or sit inside it.
    this.#protectedPaths = protectedPathsFor([...config.protectedPaths, SUPERVISOR_ROOT]);
    this.#clock = config.clock ?? (() => new Date().toISOString());
    this.#capacity = capacity;
  }

  static async create(config: LauncherConfig): Promise<SandboxLauncher> {
    if (config === null || typeof config !== "object" || !Array.isArray(config.protectedPaths) || typeof config.audit !== "function") {
      throw new SandboxError("invalid_recipe", "a launcher needs protectedPaths and an audit sink");
    }
    const platform = config.platform ?? process.platform;
    const backend = config.backend ?? defaultBackend(platform);
    const launcher = new SandboxLauncher(config, backend, { available: false, reason: "not checked yet", checkedAt: (config.clock ?? (() => new Date().toISOString()))() });
    await launcher.recheck();
    launcher.#limitCaps = config.limitCapabilities ?? await detectLimitCapabilities(platform);
    return launcher;
  }

  /** What the host may advertise: available only while the last health check passed. */
  get capacity(): Capacity { return this.#capacity; }

  /** Runs the health check again (after an update, a reboot or a failure) and returns the new capacity. */
  async recheck(): Promise<Capacity> {
    const checkedAt = this.#clock();
    if (this.#backend === undefined) {
      this.#capacity = { available: false, reason: `there is no sandbox backend for ${this.#config.platform ?? process.platform} yet`, checkedAt };
      return this.#capacity;
    }
    try {
      const health = await this.#backend.health();
      if (health.healthy && (this.#config.platform ?? process.platform) === "darwin" && this.#config.macOsReleaseGate !== undefined) {
        const gate = await this.#config.macOsReleaseGate.check();
        if (!gate.qualified) {
          this.#capacity = { available: false, backend: health.backend, ...(health.version === undefined ? {} : { version: health.version }), reason: gate.reason, ...(health.notes === undefined ? {} : { notes: health.notes }), checkedAt };
          return this.#capacity;
        }
      }
      this.#capacity = health.healthy
        ? { available: true, backend: health.backend, ...(health.version === undefined ? {} : { version: health.version }), ...(health.notes === undefined ? {} : { notes: health.notes }), checkedAt }
        : { available: false, backend: health.backend, ...(health.version === undefined ? {} : { version: health.version }), reason: health.reason ?? "the health check failed", ...(health.notes === undefined ? {} : { notes: health.notes }), checkedAt };
    } catch (error) {
      this.#capacity = { available: false, backend: this.#backend.name, reason: `the health check failed: ${(error as Error).message}`, checkedAt };
    }
    return this.#capacity;
  }

  async launch(request: LaunchRequest): Promise<SandboxRun> {
    if (this.#stopped) throw new SandboxError("unavailable", "the launcher has been stopped");
    if (request === null || typeof request !== "object") throw new SandboxError("invalid_recipe", "a launch request is an object");
    const { timeoutMs, maxOutputBytes } = request;
    // A copy, read once: what is checked here is what is recorded and planned, even if the caller's list changes (or reads differently) while the audit is awaited.
    const command: readonly string[] = Array.isArray(request.command) ? Object.freeze([...(request.command as readonly unknown[])]) as readonly string[] : [];
    if (command.length === 0 || command.some((a) => typeof a !== "string" || a.includes("\0"))) throw new SandboxError("invalid_recipe", "command: a non-empty list of strings");
    // A trusted-host run is not confined, so its program is a host path; on a Windows host that is a drive path (C:\...). Every other run names its program as the sandbox sees it.
    // The mode is judged on the normalized recipe below, the same value that picks the trusted-host or the confined path, never on the raw request; here a drive path is only not refused yet on a Windows host.
    const program = command[0] as string;
    const hostProgram = !program.startsWith("/");
    if (hostProgram && !((this.#config.platform ?? process.platform) === "win32" && /^[A-Za-z]:\\/.test(program))) throw new SandboxError("invalid_recipe", "command: the program must be an absolute path as the sandbox sees it");
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) throw new SandboxError("invalid_recipe", "timeoutMs: a whole number from 1 ms to 24 hours");
    if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > MAX_OUTPUT_BYTES) throw new SandboxError("invalid_recipe", "maxOutputBytes: a whole number from 1 to 64 MiB");
    if (request.stream !== undefined && (request.stdin !== undefined || typeof request.stream.onStdout !== "function")) throw new SandboxError("invalid_recipe", "stream: needs onStdout and cannot be combined with stdin");
    if (request.stdin !== undefined && (typeof request.stdin !== "string" || Buffer.byteLength(request.stdin, "utf8") > MAX_STDIN_BYTES)) throw new SandboxError("invalid_recipe", "stdin: text of at most 1 MiB");
    const recipe = normalizeRecipe(request.recipe, this.#protectedPaths);
    if (hostProgram && recipe.mode !== "trusted-host") throw new SandboxError("invalid_recipe", "command: the program must be an absolute path as the sandbox sees it");
    const limits = request.limits === undefined ? {} : checkLimits(request.limits);
    checkHeadroom(limits, this.#config.headroom ?? DEFAULT_HEADROOM);

    const runId = randomUUID();
    let makePlan: () => SpawnPlan;
    let backendName: string;
    let authority: string | undefined;
    if (recipe.mode === "trusted-host") {
      authority = this.#config.trustedHost?.authority;
      if (authority === undefined || authority.trim() === "") throw new SandboxError("not_authorized", "trusted-host mode is not enabled: the owner has configured no authority for it");
      backendName = "trusted-host";
      makePlan = () => ({ file: command[0]!, args: command.slice(1), env: { ...recipe.env, HOME: recipe.home, PATH: "/usr/bin:/bin", TMPDIR: recipe.scratch }, cwd: recipe.workdir });
    } else {
      if (this.#backend === undefined || !this.#capacity.available) throw new SandboxError("unavailable", `no confined launch is possible: ${this.#capacity.reason ?? "no capacity"}`);
      backendName = this.#backend.name;
      const backend = this.#backend;
      if (request.stream !== undefined && backend.interactiveInput === false) throw new SandboxError("unavailable", `stream: the ${backend.name} backend cannot give a confined program the controller's pipes (a pipe made for a program inside the container hangs), so a program that talks over standard input and output is refused; use a request without \`stream\` (standard handles are files)`);
      // A backend that has its own words for the refusal (native Windows, macOS Seatbelt: a task that needs a route waits for a Linux host) is the one the task and the owner hear, when they are one plain bounded line; the generic reason
      // is for a backend that has none. The refusal is decided by `privateNetwork` alone.
      if (recipe.route !== undefined && backend.privateNetwork !== true) throw new SandboxError("invalid_recipe", routeRefusalFor(backend));
      makePlan = () => backend.plan(recipe, command, runId, { interactive: request.stream !== undefined });
    }

    const caps = this.#limitCaps ?? { platform: this.#config.platform ?? process.platform, cgroupScope: false, escapeDollar: false, prlimit: false, taskset: false, passEnv: {} };
    // One rotation step per launch, used by the recorded plan and the real one alike.
    const pin = { coreOffset: limits.cpus === undefined ? 0 : nextCoreOffset(limits.cpus) };
    const initialPlan = makePlan();
    const releaseInitial = async (): Promise<void> => {
      if (recipe.mode === "sandboxed") { try { await this.#backend?.release?.(initialPlan); } catch { /* best effort on aborted launch */ } }
    };
    const limited = limitedPlan(initialPlan, limits, caps, pin);
    if (request.requireEnforced === true) {
      const weak = limited.report.filter((r) => r.enforced !== "full");
      if (weak.length > 0) {
        await releaseInitial();
        throw new SandboxError("unavailable", `these limits cannot be fully enforced on this host: ${weak.map((r) => `${r.limit} (${r.detail})`).join("; ")}`, { limitFailures: weak.map((r) => ({ limit: r.limit, enforced: r.enforced as "partial" | "none", detail: r.detail })) });
      }
    }
    const record: LaunchRecord = {
      limits: limited.report,
      at: this.#clock(), runId, mode: recipe.mode, backend: backendName, recipeRevision: recipe.revision,
      commandDigest: sha256(canonical(command)), ...(authority === undefined ? {} : { authority }), unprotectedSubpaths: recipe.unprotectedSubpaths, ...(recipe.route === undefined ? {} : { route: recipe.route }),
      ...(recipe.mode === "sandboxed" && this.#backend?.auditDetails !== undefined ? { backendDetails: this.#backend.auditDetails() } : {}),
    };
    try { await this.#config.audit(record); } catch (error) {
      await releaseInitial();
      throw new SandboxError("audit_failed", `the launch could not be recorded, so it did not happen: ${(error as Error).message}`, { cause: error });
    }
    // Planned only now, after the record is written, so the checks the plan repeats run as close to the start as possible.
    // The disk figure the sampling monitor starts from, taken before the process exists so that nothing it writes is in it.
    const dirs = [recipe.workdir, recipe.home, recipe.scratch];
    const watch = limited.watch === undefined ? undefined : { limits: limited.watch, dirs, baselineBytes: limited.watch.diskMb === undefined ? 0 : (await measureDirs(dirs)).bytes };
    return this.#start(runId, recipe, limitedPlan(makePlan(), limits, caps, pin).plan, recipe.mode === "sandboxed" ? this.#backend : undefined, timeoutMs, maxOutputBytes, request.stdin, request.stream, limited.report, watch);
  }

  #start(runId: string, recipe: NormalizedRecipe, plan: SpawnPlan, backend: SandboxBackend | undefined, timeoutMs: number, maxOutputBytes: number, stdin: string | undefined, stream: LaunchRequest["stream"], enforcement: readonly LimitEnforcement[], watched?: { readonly limits: WatchLimits; readonly dirs: readonly string[]; readonly baselineBytes: number }): SandboxRun {
    const started = Date.now();
    const child = spawn(plan.file, [...plan.args], { env: { ...plan.env }, ...(plan.cwd === undefined ? {} : { cwd: plan.cwd }), stdio: ["pipe", "pipe", "pipe"], detached: true, windowsHide: true });
    // The program's input is the request's `stdin` (none: it reads end-of-file at once). A program that exits without reading it closes the pipe: that is its answer, not an error of the launcher.
    child.stdin.on("error", () => undefined);
    if (stream === undefined) child.stdin.end(stdin);
    const chunks = { out: [] as Buffer[], err: [] as Buffer[] };
    const sizes = { out: 0, err: 0 };
    const cut = { out: false, err: false };
    const take = (which: "out" | "err") => (data: Buffer): void => {
      const room = maxOutputBytes - sizes[which];
      if (data.length > room) cut[which] = true;
      if (room > 0) { chunks[which].push(data.subarray(0, room)); sizes[which] += Math.min(room, data.length); }
    };
    if (stream === undefined) child.stdout.on("data", take("out"));
    else child.stdout.on("data", (data: Buffer) => { try { stream.onStdout(data); } catch { /* the receiver's failure is its own; the run goes on until it stops it */ } });
    child.stderr.on("data", take("err"));
    let killed = false;
    let timedOut = false;
    let ended = false;
    const finalKill = (): void => {
      // The process group first (it holds the launcher's own children), then the child itself; a sandbox with a private process list ends with its first process.
      // Once Node has seen the launched process exit (the drain while a survivor holds the output pipes), its ID is free again: the group is killed only while no process holds that ID (review of L02d). While a member of
      // the run's group is alive the system cannot give the ID to a new process (POSIX keeps a process group's ID from reuse), so the group kill still reaches it; an ID that is taken means the old group is empty and
      // a group with that ID now is someone else's.
      if (child.pid !== undefined && groupKillSafe(child.pid, child.exitCode !== null || child.signalCode !== null)) { try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ } }
      try { child.kill("SIGKILL"); } catch { /* already gone */ }
    };
    // Without a private process list, every descendant seen while the run goes is remembered with its start time, so one whose parent has since exited (and was handed to launchd) is still
    // found at the end. A process id can be reused by an unrelated program, so a remembered process is ended only if it is still the one that was seen (same start time).
    const seen = new Map<number, string>();
    const track = async (): Promise<void> => {
      if (child.pid === undefined || backend?.descendants === undefined) return;
      for (const p of await backend.descendants(child.pid).catch(() => [] as readonly { pid: number; started: string }[])) seen.set(p.pid, p.started);
    };
    const sweep = async (): Promise<void> => {
      if (seen.size === 0 || backend?.startTimes === undefined) return;
      const now = await backend.startTimes([...seen.keys()]).catch(() => new Map<number, string>());
      for (const [p, started] of [...seen].reverse()) {
        if (now.get(p) === started) { try { process.kill(p, "SIGKILL"); } catch { /* already gone */ } }
      }
      seen.clear();
    };
    const poller = backend?.descendants === undefined ? undefined : setInterval(() => { void track(); }, 250);
    poller?.unref();
    const killTree = (): void => {
      if (ended) return;
      if (child.pid === undefined || backend?.descendants === undefined) { finalKill(); return; }
      void track().then(sweep).catch(() => undefined).finally(finalKill);
    };
    const timer = setTimeout(() => { timedOut = true; killTree(); }, timeoutMs);
    // Card A08c: where the host has no kernel limit, a sampling monitor ends a run past its memory, process or disk limit and paces one past its CPU share.
    let exceeded: LimitExceeded | undefined;
    const watch = watched === undefined || child.pid === undefined ? undefined : new ResourceWatch({
      limits: watched.limits, rootPid: child.pid, sample: this.#config.usageSampler ?? psSampler(),
      ...(watched.limits.diskMb === undefined ? {} : { disk: { dirs: watched.dirs, baselineBytes: watched.baselineBytes } }),
      ...(this.#config.sampling?.intervalMs === undefined ? {} : { intervalMs: this.#config.sampling.intervalMs }), ...(this.#config.sampling?.diskEveryMs === undefined ? {} : { diskEveryMs: this.#config.sampling.diskEveryMs }),
      onExceeded: (e) => { exceeded = e; killTree(); },
    });
    watch?.start();

    const result = new Promise<RunResult>((resolve) => {
      let settled = false;
      const finish = (exitCode: number | null, signal: string | null): void => {
        if (settled) return;
        settled = true;
        ended = true;
        clearTimeout(timer);
        watch?.stop();
        if (poller !== undefined) clearInterval(poller);
        // Nothing the run started is left running after it; the result is given once that is done.
        // A process that outlived the run may still hold the output pipes; closing our ends lets the launcher's own process exit instead of waiting on it for ever.
        child.stdout.destroy(); child.stderr.destroy(); child.stdin.destroy();
        let releaseProblem: string | undefined;
        void sweep().catch(() => undefined).then(async () => { try { await backend?.release?.(plan); } catch (error) { releaseProblem = (error as Error).message; } }).then(() => resolve({ exitCode, signal, timedOut, killed, stdout: Buffer.concat(chunks.out).toString("utf8"), stderr: Buffer.concat(chunks.err).toString("utf8"), truncated: cut.out || cut.err, stdoutTruncated: cut.out, durationMs: Date.now() - started, ...(exceeded === undefined ? {} : { limitExceeded: exceeded }), ...(watch === undefined || watched?.limits.cpus === undefined ? {} : { cpuPauses: watch.pauses }), ...(releaseProblem === undefined ? {} : { releaseProblem }) }));
      };
      child.once("close", finish);
      // A trusted-host child that started its own session can outlive its parent and keep the output pipes open; after a short drain the result is given anyway.
      child.once("exit", (code, signal) => { setTimeout(() => finish(code, signal), EXIT_DRAIN_MS).unref(); });
      child.once("error", (error) => { void Promise.resolve(backend?.release?.(plan)).catch(() => undefined); ended = true; clearTimeout(timer); watch?.stop(); if (poller !== undefined) clearInterval(poller); resolve({ exitCode: null, signal: null, timedOut, killed, stdout: "", stderr: `could not start: ${error.message}`, truncated: false, stdoutTruncated: false, durationMs: Date.now() - started }); });
    });
    const guest: GuestView = backend?.guestView(recipe) ?? { workdir: recipe.workdir, home: recipe.home, scratch: recipe.scratch, tmp: recipe.scratch, inputs: recipe.readOnly.map((m) => ({ host: m.host, guest: m.host })) };
    // Every process a look found (card L02d), so one that outlives the run is still found and can still be ended. Bounded: the oldest entries go first.
    const looked = new Map<number, RunProcess>();
    const note = (list: readonly RunProcess[]): void => { for (const p of list) { looked.delete(p.pid); looked.set(p.pid, p); } while (looked.size > 4 * MAX_RUN_PROCESSES) looked.delete(looked.keys().next().value!); };
    const linux = process.platform === "linux";
    const exited = (): boolean => child.exitCode !== null || child.signalCode !== null;
    const survivors = async (): Promise<RunProcess[]> => {
      if (looked.size === 0) return [];
      if (linux) return linuxStillRunning([...looked.values()]);
      if (backend?.startTimes === undefined) return [];
      const now = await backend.startTimes([...looked.keys()]);
      return [...looked.values()].filter((p) => now.get(p.pid) === p.started);
    };
    const processes = async (): Promise<{ processes: readonly RunProcess[]; truncated: boolean } | undefined> => {
      if (child.pid === undefined) return { processes: [], truncated: false };
      // Once Node has seen the launched process exit it has reaped it, and its process ID may already belong to an unrelated program: the tree is never walked from it again (review of L02d), only what an earlier look saw
      // is checked (same start time). Before that the ID cannot be reused (an exited, unreaped process keeps it), and the /proc walk below is synchronous, so nothing reaps it during the walk.
      if (ended || exited()) {
        // The tree ends with the run, but the kernel takes a moment to end the last of a private process list: what is still there after a short settle outlived it.
        let left = await survivors();
        for (let i = 0; i < 5 && left.length > 0; i++) { await new Promise((r) => setTimeout(r, 100)); left = await survivors(); }
        return { processes: left, truncated: false };
      }
      if (linux) { const tree = linuxProcessTree(child.pid); note(tree.processes); return tree; }
      if (backend?.descendants === undefined || backend.startTimes === undefined) return undefined;
      const below = await backend.descendants(child.pid);
      const rootStarted = (await backend.startTimes([child.pid])).get(child.pid);
      // The looks above wait: if the launched process exited (and was reaped) meanwhile, what they found may be another program's, so it is not taken (nor remembered for a later kill).
      if (exited()) return { processes: await survivors(), truncated: false };
      if (rootStarted === undefined) return { processes: [], truncated: false };
      const list: RunProcess[] = [{ pid: child.pid, parent: 0, name: "unknown", started: rootStarted }, ...below.slice(0, MAX_RUN_PROCESSES - 1).map((p) => ({ pid: p.pid, parent: 0, name: "unknown", started: p.started }))];
      note(list);
      return { processes: list, truncated: below.length > MAX_RUN_PROCESSES - 1 };
    };
    const endSurvivors = (): void => {
      void survivors().then((left) => { for (const p of left.reverse()) { try { process.kill(p.pid, "SIGKILL"); } catch { /* already gone */ } } }).catch(() => undefined);
    };
    const run: SandboxRun = { runId, mode: recipe.mode, recipeRevision: recipe.revision, guest, enforcement, // What an earlier look saw and still runs (same start time) is ended too, also while the run goes (review of L02d): a process that left the run's process group (a trusted-host run's `setsid`) is not reached by the
      // group kill, and in the moment between the launched process's exit and the run's end the group kill alone would leave it.
      kill: () => { killed = true; if (!ended) killTree(); endSurvivors(); }, processes,
      write: (text) => (stream === undefined || ended ? Promise.reject(new SandboxError("unavailable", "this run takes no input")) : new Promise<void>((resolve, reject) => { child.stdin.write(text, (error) => (error ? reject(error) : resolve())); })),
      endInput: () => { if (stream !== undefined) child.stdin.end(); }, result };
    this.#live.add(run);
    void result.then(() => this.#live.delete(run));
    return run;
  }

  /** Kills every run still going and refuses new launches. */
  async stop(): Promise<void> {
    this.#stopped = true;
    const live = [...this.#live];
    for (const run of live) run.kill();
    await Promise.all(live.map((r) => r.result));
  }
}
