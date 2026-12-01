import { execFile } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { BackendHealth, GuestView, SandboxBackend, SpawnPlan } from "./backend.js";
import { SandboxError } from "./errors.js";
import { cachedLibraryReads } from "./libraries.js";
import { MACOS_RELAY_SOCKET_ENV, MACOS_RELAY_TOKEN_ENV, validateMacOsRelaySocketPath } from "./macos-network-relay.js";
import { normalizeRecipe, type NormalizedRecipe } from "./recipe.js";

const run = promisify(execFile);
const SYSTEM_PATH = "/usr/bin:/bin:/usr/sbin:/sbin";

/**
 * Card H12i: Seatbelt confines a program on the host's own loopback, so a proxy served there for a task's route would be open to every other process on the Mac. This release gives macOS agents no route; a routed task is refused in these
 * words (the launcher uses them) and waits for a Linux host. A macOS route design is a later card.
 */
export const SEATBELT_REFUSED_ROUTE = "route: the macOS (Seatbelt) backend gives an agent no route out in this release (the sandbox shares this machine's loopback, so a proxy there would be open to other processes); a task that needs the web or a local server waits for a Linux host";

export interface SeatbeltNetworkRelayConfig {
  /** Absolute path to the per-run Unix domain socket inside the agent's run directory (card H12v). */
  readonly socketPath: string;
  /** Optional per-run secret bearer token passed only in the sandboxed process environment. */
  readonly token?: string;
}

export interface SeatbeltOptions {
  /** The program, as an absolute path. Default: `/usr/bin/sandbox-exec`. */
  readonly executable?: string;
  /** Finds the files outside the system that the confined program loads (default on macOS: `otool`, cached; elsewhere none). Given the program and the paths already readable. */
  readonly libraryReads?: (program: string, alreadyReadable: readonly string[], writable: readonly string[]) => string[];
  /** Extra prefixes (beyond Homebrew's and the program's own install root) a dependent library may live under. Used by the default `libraryReads`. */
  readonly libraryPrefixes?: readonly string[];
  /**
   * Card H12v: Explicit per-run Unix-socket network relay configuration.
   * When absent, routed recipes are refused with `SEATBELT_REFUSED_ROUTE` (preserving H12i).
   * When present, routed recipes allow outbound connections ONLY to this exact Unix-socket path
   * while keeping all other network denied.
   */
  readonly networkRelay?: SeatbeltNetworkRelayConfig;
}

/**
 * The deny-by-default profile. Paths are never written into it: they are passed as parameters (`-D`) and read with `(param ...)`, so no path can alter the profile. Reading the system
 * (programs, libraries, the dynamic linker's cache) is allowed; reading and writing the user's files is allowed only in the agent's own directories; network is denied (except, when a
 * routed recipe has an explicit H12v Unix-socket relay configured, outbound connections to that exact literal Unix socket); the agent's protected names are read-only on top of its
 * checkout. Looking at a file's existence and size (file-read-metadata) is allowed everywhere, because path lookup needs it: denied paths are therefore visible but unreadable, one of
 * the stated differences from Linux.
 */
export function profileFor(recipe: NormalizedRecipe, libraryReads: readonly string[] = [], relaySocketPath?: string): string {
  const lines = [
    "(version 1)",
    "(deny default)",
    "(allow process-fork)",
    // Programs run from the system, the developer tools and the agent's own directories only, not from anywhere the user can read.
    '(allow process-exec* (subpath "/usr") (subpath "/bin") (subpath "/sbin") (subpath "/System") (subpath "/Library/Developer/CommandLineTools") (subpath (param "WORK")) (subpath (param "HOME")) (subpath (param "SCRATCH")))',
    "(allow signal (target self))",
    "(allow sysctl-read)",
    "(allow file-read-metadata)",
    // Every program reads the root directory itself when it starts (found by running the profile on a Mac: without this even /usr/bin/true is killed at launch).
    '(allow file-read-data (literal "/"))',
    '(allow file-read* (subpath "/usr") (subpath "/bin") (subpath "/sbin") (subpath "/System") (subpath "/Library/Frameworks") (subpath "/Library/Developer/CommandLineTools") (subpath "/Library/Preferences/Logging") (subpath "/private/etc") (subpath "/private/var/db/dyld") (subpath "/private/var/db/timezone") (subpath "/private/var/select"))',
    '(allow file-read* file-write* (literal "/dev/null") (literal "/dev/zero") (literal "/dev/dtracehelper") (literal "/dev/tty") (regex #"^/dev/fd/"))',
    '(allow file-read* (literal "/dev/random") (literal "/dev/urandom"))',
    '(allow file-read* file-write* (subpath (param "WORK")) (subpath (param "HOME")) (subpath (param "SCRATCH")))',
    '(allow mach-lookup (global-name "com.apple.system.logger") (global-name "com.apple.system.notification_center") (global-name "com.apple.system.opendirectoryd.libinfo") (global-name "com.apple.logd") (global-name "com.apple.diagnosticd") (global-name "com.apple.trustd.agent"))',
    '(allow ipc-posix-shm-read-data ipc-posix-shm-read-metadata (ipc-posix-name "apple.shm.notification_center"))',
    "(allow file-ioctl)",
  ];
  recipe.readOnly.forEach((_m, i) => lines.push(`(allow file-read* process-exec* (subpath (param "RO${i}")))`));
  // The program's own libraries outside the system (Homebrew's node links libuv, openssl, icu from /opt/homebrew/opt/<formula>, symbolic links into the Cellar): each exact file and link, read only (card H12b remainder).
  // The same list carries the OpenSSL configuration file that a linked Homebrew libcrypto reads at start (<OPENSSLDIR>/openssl.cnf), when there is one: also exact and read only.
  libraryReads.forEach((_p, i) => lines.push(`(allow file-read* (literal (param "LIB${i}")))`));
  recipe.protectedSubpaths.forEach((_n, i) => lines.push(`(deny file-write* (subpath (param "PROT${i}")))`));
  lines.push("(deny network*)");
  if (recipe.route !== undefined && relaySocketPath !== undefined) {
    // Card H12v: SBPL is last-match-wins, so this allows ONLY outbound connections to the exact per-run Unix socket while keeping all other network denied.
    lines.push('(allow network-outbound (remote unix-socket (path-literal (param "RELAY_SOCK"))))');
  }
  return lines.join("\n");
}

/** Everything the launcher parameterises: names to host paths. */
function parameters(recipe: NormalizedRecipe, tmp: string, libraryReads: readonly string[], relaySocketPath?: string): [string, string][] {
  return [
    ["WORK", recipe.workdir], ["HOME", recipe.home], ["SCRATCH", recipe.scratch], ["TMP", tmp],
    ...recipe.readOnly.map((m, i) => [`RO${i}`, m.host] as [string, string]),
    ...recipe.protectedSubpaths.map((name, i) => [`PROT${i}`, join(recipe.workdir, name)] as [string, string]),
    ...libraryReads.map((p, i) => [`LIB${i}`, p] as [string, string]),
    ...(recipe.route !== undefined && relaySocketPath !== undefined ? ([["RELAY_SOCK", relaySocketPath]] as [string, string][]) : []),
  ];
}

/**
 * The macOS backend (card A03, decision of 2026-10-21): Seatbelt profiles through `sandbox-exec`. It confines the process by what the kernel allows it to do, not by building a different
 * filesystem view, so the agent sees host paths for its checkout, home and scratch (`guestView` says which), and it is weaker than the Linux sandbox in the ways the decision record lists:
 * process-level confinement, denied paths visible but unreadable, and no private process list (the launcher finds and ends a run's descendants itself).
 */
export function seatbeltBackend(options: SeatbeltOptions = {}): SandboxBackend {
  const executable = options.executable ?? "/usr/bin/sandbox-exec";
  const libraryReadsOf = options.libraryReads ?? (process.platform === "darwin" ? cachedLibraryReads(undefined, options.libraryPrefixes ?? []) : () => []);
  const relay = options.networkRelay;
  if (relay !== undefined) validateMacOsRelaySocketPath(relay.socketPath);
  const tmpOf = (recipe: NormalizedRecipe): string => join(recipe.scratch, ".tmp");

  const plan = (recipe: NormalizedRecipe, command: readonly string[]): SpawnPlan => {
    if (recipe.route !== undefined && relay === undefined) {
      throw new SandboxError("invalid_recipe", SEATBELT_REFUSED_ROUTE);
    }
    const relaySocketPath = recipe.route !== undefined && relay !== undefined ? validateMacOsRelaySocketPath(relay.socketPath) : undefined;
    const tmp = tmpOf(recipe);
    // Created here, outside the sandbox, as the service user: it must be a plain directory, never a link someone left in the agent's scratch.
    let existing;
    try { existing = lstatSync(tmp); } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new SandboxError("invalid_recipe", "the agent's temporary directory could not be examined", { cause: e });
      existing = undefined;
    }
    if (existing !== undefined && (existing.isSymbolicLink() || !existing.isDirectory())) throw new SandboxError("invalid_recipe", "the agent's temporary directory is not a plain directory; it must be");
    if (existing === undefined) {
      try { mkdirSync(tmp, { mode: 0o700 }); } catch (e) {
        // Someone made it between the look and now: acceptable only if it is a plain directory.
        let again;
        try { again = lstatSync(tmp); } catch { again = undefined; }
        if (again === undefined || again.isSymbolicLink() || !again.isDirectory()) throw new SandboxError("invalid_recipe", "the agent's temporary directory could not be created", { cause: e });
      }
    }
    // A program outside the system places (the worker's node from Homebrew, say) is given read access to exactly its dependent libraries; a failure refuses the launch.
    const program = command[0];
    const libs = program !== undefined && program.startsWith("/") ? libraryReadsOf(program, [recipe.workdir, recipe.home, recipe.scratch, ...recipe.readOnly.map((m) => m.host)], [recipe.workdir, recipe.home, recipe.scratch]) : [];
    const args: string[] = [];
    for (const [name, value] of parameters(recipe, tmp, libs, relaySocketPath)) args.push("-D", `${name}=${value}`);
    args.push("-p", profileFor(recipe, libs, relaySocketPath), ...command);
    const relayEnv: Record<string, string> = relaySocketPath !== undefined
      ? { [MACOS_RELAY_SOCKET_ENV]: relaySocketPath, ...(relay?.token !== undefined ? { [MACOS_RELAY_TOKEN_ENV]: relay.token } : {}) }
      : {};
    return { file: executable, args, env: { ...recipe.env, HOME: recipe.home, PATH: SYSTEM_PATH, TMPDIR: tmp, ...relayEnv }, cwd: recipe.workdir };
  };

  return {
    name: "seatbelt",
    ...(relay !== undefined ? { privateNetwork: true } : {}),
    routeRefusal: SEATBELT_REFUSED_ROUTE,
    plan,
    guestView: (recipe): GuestView => ({ workdir: recipe.workdir, home: recipe.home, scratch: recipe.scratch, tmp: tmpOf(recipe), inputs: recipe.readOnly.map((m) => ({ host: m.host, guest: m.host })) }),
    async descendants(pid: number): Promise<readonly { pid: number; started: string }[]> {
      try {
        const out = await run("/bin/ps", ["-A", "-o", "pid=,ppid=,lstart="], { timeout: 5000 });
        const children = new Map<number, { pid: number; started: string }[]>();
        for (const line of out.stdout.split("\n")) {
          const m = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
          if (m !== null) children.set(Number(m[2]), [...(children.get(Number(m[2])) ?? []), { pid: Number(m[1]), started: m[3]! }]);
        }
        const found: { pid: number; started: string }[] = [];
        for (let queue = [pid]; queue.length > 0;) { const next = queue.shift()!; for (const c of children.get(next) ?? []) { found.push(c); queue.push(c.pid); } }
        return found;
      } catch { return []; }
    },
    async startTimes(pids: readonly number[]): Promise<ReadonlyMap<number, string>> {
      const times = new Map<number, string>();
      if (pids.length === 0) return times;
      try {
        const out = await run("/bin/ps", ["-p", pids.join(","), "-o", "pid=,lstart="], { timeout: 5000 }).catch((e: { stdout?: string }) => ({ stdout: e.stdout ?? "" }));
        for (const line of out.stdout.split("\n")) { const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(line); if (m !== null) times.set(Number(m[1]), m[2]!); }
      } catch { /* nothing known: nothing will be ended */ }
      return times;
    },
    async health(): Promise<BackendHealth> {
      if (!existsSync(executable)) return { healthy: false, backend: "seatbelt", reason: `${executable} was not found; this system does not provide sandbox-exec` };
      let probe: string | undefined;
      try {
        probe = realpathSync(mkdtempSync(join(tmpdir(), "nimblenewt-probe-")));
        for (const d of ["work", "home", "scratch", "outside"]) mkdirSync(join(probe, d));
        writeFileSync(join(probe, "secret.txt"), "secret");
        const recipe = normalizeRecipe({ mode: "sandboxed", workdir: join(probe, "work"), home: join(probe, "home"), scratch: join(probe, "scratch"), readOnly: [], network: "none", env: { PROBE_OUT: join(probe, "outside"), PROBE_SECRET: join(probe, "secret.txt") }, protectedSubpaths: [] }, []);
        // A loopback listener to try to reach: an unconfined connection must work (so the check means something) and the confined one must not.
        const listener = createServer((socket) => socket.end());
        await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
        const port = (listener.address() as { port: number }).port;
        let out: { stdout: string };
        try {
          const control = await run("/usr/bin/nc", ["-z", "-w", "2", "127.0.0.1", String(port)], { timeout: 10_000 }).then(() => true, () => false);
          if (!control) return { healthy: false, backend: "seatbelt", reason: "the network check could not be made: /usr/bin/nc could not reach a loopback listener even without the sandbox" };
          const script = `/usr/bin/touch "$PWD/ok" && ! /usr/bin/touch "$PROBE_OUT/denied" 2>/dev/null && ! /bin/cat "$PROBE_SECRET" >/dev/null 2>&1 && ! /usr/bin/nc -z -w 2 127.0.0.1 ${port} >/dev/null 2>&1 && echo confined`;
          const spawnPlan = plan(recipe, ["/bin/sh", "-c", script]);
          out = await run(spawnPlan.file, [...spawnPlan.args], { timeout: 20_000, env: { ...spawnPlan.env }, cwd: spawnPlan.cwd });
        } finally { await new Promise<void>((resolve) => listener.close(() => resolve())); }
        if (out.stdout.trim() !== "confined") return { healthy: false, backend: "seatbelt", reason: "the confinement probe ran but did not show that writes, reads and network connections outside the agent's own directories were denied" };
        return { healthy: true, backend: "seatbelt" };
      } catch (error) {
        const e = error as NodeJS.ErrnoException & { stderr?: string };
        if (e.code === "ENOENT") return { healthy: false, backend: "seatbelt", reason: `${executable} was not found; this macOS does not provide sandbox-exec` };
        const extra = e as unknown as { stdout?: string; code?: number | string; signal?: string };
        const detail = [`exit ${String(extra.code ?? "?")}`, extra.signal === undefined || extra.signal === null ? "" : `signal ${extra.signal}`, (e.stderr ?? "").trim().split("\n").slice(-2).join(" "), (extra.stdout ?? "").trim().slice(0, 100)].filter((x) => x !== "").join("; ");
        return { healthy: false, backend: "seatbelt", reason: `sandbox-exec could not run a confined probe (${detail}). The tool is deprecated by Apple; a macOS update may have changed it` };
      } finally {
        if (probe !== undefined) rmSync(probe, { recursive: true, force: true });
      }
    },
  };
}
