import { execFile } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, lstatSync, rmSync } from "node:fs";
import { Agent as HttpAgent, createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { Duplex } from "node:stream";
import { safeText } from "@nimblenewt/contracts";
import type { NetworkPipe, NetworkPort } from "../host/process.js";
import { SandboxError } from "./errors.js";

/**
 * Per-run SID-restricted Windows named-pipe network relay for native Windows AppContainer / LPAC
 * sandboxes (card H12w, Decision 3c = Option B for v1).
 *
 * The Windows AppContainer has zero network capability and zero loopback exemption. Instead of
 * exposing any TCP/loopback port, the host creates a per-run Windows named pipe
 * (`\\.\pipe\nimblenewt-relay-<runId>-<random>`) with a protected DACL granting read/write ONLY
 * to that specific run's AppContainer SID (plus full control to the host worker owner) and a
 * Low-integrity mandatory label (`S:(ML;;NW;;;LW)`), and requires a per-run 256-bit random bearer
 * token passed only in the container's environment (defense-in-depth against same-user processes
 * outside the container). Every authenticated request is forwarded through the exact same H12i
 * `NetworkPort` (`NetworkRelay.forAttempt`) used on Linux and macOS.
 */

export const WINDOWS_RELAY_PIPE_ENV = "NIMBLENEWT_RELAY_PIPE";
export const WINDOWS_RELAY_TOKEN_ENV = "NIMBLENEWT_RELAY_TOKEN";
export const WINDOWS_RELAY_PIPE_PREFIX = "\\\\.\\pipe\\nimblenewt-relay-";
/** Windows named-pipe names are limited to 256 characters including `\\.\pipe\`. */
export const WINDOWS_RELAY_PIPE_MAX_CHARS = 256;
export const WINDOWS_RELAY_DEFAULTS = { maxOpen: 16, requestTimeoutMs: 30_000 } as const;

const PIPE_SUFFIX = /^[A-Za-z0-9._-]{1,180}$/;
const TOKEN_CHARS = /^[^\r\n\0\s]{8,512}$/;
const HOP_BY_HOP = new Set([
  "connection",
  "proxy-connection",
  "proxy-authorization",
  "keep-alive",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
]);

/** Broad Windows SIDs that must NEVER be granted access to a per-run relay pipe. */
const BROAD_SIDS = new Set([
  "S-1-1-0",     // Everyone
  "S-1-5-2",     // Network
  "S-1-5-4",     // Interactive
  "S-1-5-7",     // Anonymous Logon
  "S-1-5-11",    // Authenticated Users
  "S-1-5-32-545",// BUILTIN\Users
  "S-1-5-32-546",// BUILTIN\Guests
  "S-1-15-2-1",  // ALL APPLICATION PACKAGES
  "S-1-15-2-2",  // ALL RESTRICTED APPLICATION PACKAGES
]);

const UINT32_MAX = 0xffff_ffff;

function isUint32Decimal(part: string): boolean {
  if (!/^(?:0|[1-9][0-9]{0,9})$/.test(part)) return false;
  const n = Number(part);
  return Number.isSafeInteger(n) && n >= 0 && n <= UINT32_MAX;
}

/**
 * Validates a specific per-run Windows AppContainer profile SID:
 * `S-1-15-2-<u32>-<u32>-<u32>-<u32>-<u32>-<u32>-<u32>` (7 uint32 sub-authorities).
 * Rejects broad SIDs such as `S-1-15-2-1` (ALL APPLICATION PACKAGES), `S-1-15-2-2`
 * (ALL RESTRICTED APPLICATION PACKAGES), capability SIDs (`S-1-15-3-...`), and non-AppContainer SIDs.
 */
export function isAppContainerProfileSid(sid: unknown): sid is string {
  if (typeof sid !== "string" || !sid.startsWith("S-1-15-2-")) return false;
  if (BROAD_SIDS.has(sid)) return false;
  const parts = sid.slice("S-1-15-2-".length).split("-");
  if (parts.length !== 7) return false;
  return parts.every(isUint32Decimal);
}

/**
 * Validates a specific Windows host owner SID (domain/local user `S-1-5-21-...`, service SID
 * `S-1-5-80-...`, or built-in service account `S-1-5-18`/`S-1-5-19`/`S-1-5-20`).
 * Explicitly rejects broad groups (`Everyone`, `Authenticated Users`, `Users`, `ALL APPLICATION PACKAGES`, etc.).
 */
export function isHostOwnerSid(sid: unknown): sid is string {
  if (typeof sid !== "string" || sid.length === 0 || sid.length > 184) return false;
  if (BROAD_SIDS.has(sid)) return false;
  if (sid === "S-1-5-18" || sid === "S-1-5-19" || sid === "S-1-5-20") return true;
  if (sid.startsWith("S-1-5-21-")) {
    const parts = sid.slice("S-1-5-21-".length).split("-");
    return parts.length >= 4 && parts.length <= 12 && parts.every(isUint32Decimal);
  }
  if (sid.startsWith("S-1-5-80-")) {
    const parts = sid.slice("S-1-5-80-".length).split("-");
    return parts.length === 5 && parts.every(isUint32Decimal);
  }
  return false;
}

/** Validates a Windows named-pipe path for the H12w relay (`\\.\pipe\nimblenewt-relay-<suffix>`). */
export function validateWindowsRelayPipePath(pipePath: unknown): string {
  if (typeof pipePath !== "string" || pipePath.length === 0 || pipePath.includes("\0")) {
    throw new SandboxError("invalid_recipe", "networkRelay.pipePath: must be a non-empty Windows named-pipe path");
  }
  if (pipePath.length > WINDOWS_RELAY_PIPE_MAX_CHARS) {
    throw new SandboxError("invalid_recipe", `networkRelay.pipePath: exceeds Windows named-pipe limit (${WINDOWS_RELAY_PIPE_MAX_CHARS} characters)`);
  }
  if (!pipePath.startsWith(WINDOWS_RELAY_PIPE_PREFIX)) {
    throw new SandboxError("invalid_recipe", `networkRelay.pipePath: must start with ${WINDOWS_RELAY_PIPE_PREFIX}`);
  }
  const suffix = pipePath.slice(WINDOWS_RELAY_PIPE_PREFIX.length);
  if (!PIPE_SUFFIX.test(suffix) || suffix.includes("..")) {
    throw new SandboxError("invalid_recipe", `networkRelay.pipePath: suffix must contain only [A-Za-z0-9._-] without "..": ${pipePath}`);
  }
  return pipePath;
}

/** Builds a validated per-run Windows named-pipe path `\\.\pipe\nimblenewt-relay-<runId>-<random>`. */
export function formatWindowsRelayPipePath(runId: string, randomHex?: string): string {
  const cleanRunId = runId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  if (cleanRunId.length === 0) {
    throw new SandboxError("invalid_recipe", "runId: must contain at least one alphanumeric character");
  }
  const rand = randomHex ?? randomBytes(8).toString("hex");
  if (!/^[0-9a-f]{8,32}$/i.test(rand)) {
    throw new SandboxError("invalid_recipe", "randomHex: must be 8..32 hex characters");
  }
  return validateWindowsRelayPipePath(`${WINDOWS_RELAY_PIPE_PREFIX}${cleanRunId}-${rand}`);
}

export interface WindowsPipeSecurityDescriptor {
  /** Full Windows SDDL string applied to the named pipe. */
  readonly sddl: string;
  /** The specific per-run AppContainer SID granted GRGW (Generic Read + Generic Write). */
  readonly appContainerSid: string;
  /** Host owner SID granted GA (Generic All), or `"OW"` (Owner Rights) when omitted. */
  readonly ownerSid: string;
  /** Protected DACL portion (`D:P(...)`). */
  readonly dacl: string;
  /** Mandatory Integrity Label portion (`S:(ML;;NW;;;LW)`). */
  readonly sacl: string;
}

/**
 * Builds the protected Windows SDDL security descriptor for a per-run H12w named pipe:
 * - `D:P` (Protected DACL: no inherited ACEs, no Everyone / Users / ALL APPLICATION PACKAGES)
 * - `(A;;GA;;;<ownerSid>)` (Generic All for the host worker/controller process owner, or `OW`)
 * - `(A;;GRGW;;;<appContainerSid>)` (Generic Read + Generic Write ONLY for that run's AppContainer SID)
 * - `S:(ML;;NW;;;LW)` (Low-integrity mandatory label with NO_WRITE_UP so the Low-IL AppContainer
 *   process matching `<appContainerSid>` can open the pipe for read/write while every other
 *   AppContainer SID is blocked by the DACL).
 */
export function buildWindowsPipeSddl(options: {
  readonly appContainerSid: string;
  readonly ownerSid?: string;
}): WindowsPipeSecurityDescriptor {
  if (!isAppContainerProfileSid(options.appContainerSid)) {
    throw new SandboxError("invalid_recipe", `appContainerSid: must be a specific per-run AppContainer SID (S-1-15-2-<a>-<b>-<c>-<d>-<e>-<f>-<g>), not ${String(options.appContainerSid)}`);
  }
  let ownerTrustee = "OW";
  if (options.ownerSid !== undefined) {
    if (!isHostOwnerSid(options.ownerSid)) {
      throw new SandboxError("invalid_recipe", `ownerSid: must be a specific Windows user or service SID (never a broad group), not ${String(options.ownerSid)}`);
    }
    ownerTrustee = options.ownerSid;
  }
  const dacl = `D:P(A;;GA;;;${ownerTrustee})(A;;GRGW;;;${options.appContainerSid})`;
  const sacl = "S:(ML;;NW;;;LW)";
  return {
    sddl: `${dacl}${sacl}`,
    appContainerSid: options.appContainerSid,
    ownerSid: ownerTrustee,
    dacl,
    sacl,
  };
}

/**
 * PowerShell/.NET script that applies a validated SDDL security descriptor to a listening Windows
 * named pipe using Win32 `ConvertStringSecurityDescriptorToSecurityDescriptorW` +
 * `CreateFileW(pipePath, WRITE_DAC | WRITE_OWNER, ...)` +
 * `SetSecurityInfo(handle, SE_KERNEL_OBJECT, DACL | PROTECTED_DACL | LABEL, ...)`.
 * Opening the pipe handle directly avoids `SetNamedSecurityInfoW`'s `ERROR_INVALID_PARAMETER` (87)
 * on `\\.\pipe\...` device paths.
 * Both `pipePath` and `sddl` are passed via environment variables (never interpolated into code).
 */
export const APPLY_PIPE_SDDL_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$pipePath = $env:NN_PIPE_PATH",
  "$sddl = $env:NN_PIPE_SDDL",
  "if ([string]::IsNullOrWhiteSpace($pipePath) -or [string]::IsNullOrWhiteSpace($sddl)) { throw 'missing pipe path or SDDL' }",
  "$code = @'",
  "using System;",
  "using System.Runtime.InteropServices;",
  "public static class NnPipeAcl {",
  "  const uint SDDL_REVISION_1 = 1;",
  "  const uint SE_KERNEL_OBJECT = 6;",
  "  const uint WRITE_DAC = 0x00040000;",
  "  const uint WRITE_OWNER = 0x00080000;",
  "  const uint FILE_SHARE_READ = 1;",
  "  const uint FILE_SHARE_WRITE = 2;",
  "  const uint OPEN_EXISTING = 3;",
  "  const uint DACL_SECURITY_INFORMATION = 0x00000004;",
  "  const uint LABEL_SECURITY_INFORMATION = 0x00000010;",
  "  const uint PROTECTED_DACL_SECURITY_INFORMATION = 0x80000000;",
  "  static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);",
  "  [DllImport(\"advapi32.dll\", CharSet = CharSet.Unicode, SetLastError = true)]",
  "  static extern bool ConvertStringSecurityDescriptorToSecurityDescriptor(string sddl, uint rev, out IntPtr sd, out uint size);",
  "  [DllImport(\"advapi32.dll\", SetLastError = true)]",
  "  static extern bool GetSecurityDescriptorDacl(IntPtr sd, out bool present, out IntPtr dacl, out bool defaulted);",
  "  [DllImport(\"advapi32.dll\", SetLastError = true)]",
  "  static extern bool GetSecurityDescriptorSacl(IntPtr sd, out bool present, out IntPtr sacl, out bool defaulted);",
  "  [DllImport(\"advapi32.dll\")]",
  "  static extern uint SetSecurityInfo(IntPtr handle, uint type, uint info, IntPtr owner, IntPtr group, IntPtr dacl, IntPtr sacl);",
  "  [DllImport(\"kernel32.dll\", CharSet = CharSet.Unicode, SetLastError = true)]",
  "  static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tmpl);",
  "  [DllImport(\"kernel32.dll\", SetLastError = true)]",
  "  static extern bool CloseHandle(IntPtr handle);",
  "  [DllImport(\"kernel32.dll\")]",
  "  static extern IntPtr LocalFree(IntPtr hMem);",
  "  public static void Apply(string pipePath, string sddl) {",
  "    IntPtr sd; uint size;",
  "    if (!ConvertStringSecurityDescriptorToSecurityDescriptor(sddl, SDDL_REVISION_1, out sd, out size))",
  "      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), \"ConvertStringSecurityDescriptorToSecurityDescriptor failed\");",
  "    try {",
  "      bool dp, dd, sp, sd2; IntPtr dacl; IntPtr sacl;",
  "      if (!GetSecurityDescriptorDacl(sd, out dp, out dacl, out dd) || !dp)",
  "        throw new InvalidOperationException(\"SDDL has no DACL\");",
  "      if (!GetSecurityDescriptorSacl(sd, out sp, out sacl, out sd2))",
  "        throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), \"GetSecurityDescriptorSacl failed\");",
  "      uint access = WRITE_DAC | (sp ? WRITE_OWNER : 0u);",
  "      IntPtr h = CreateFile(pipePath, access, FILE_SHARE_READ | FILE_SHARE_WRITE, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);",
  "      if (h == INVALID_HANDLE_VALUE)",
  "        throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), \"CreateFile on pipe failed\");",
  "      try {",
  "        uint info = DACL_SECURITY_INFORMATION | PROTECTED_DACL_SECURITY_INFORMATION | (sp ? LABEL_SECURITY_INFORMATION : 0u);",
  "        uint rc = SetSecurityInfo(h, SE_KERNEL_OBJECT, info, IntPtr.Zero, IntPtr.Zero, dacl, sp ? sacl : IntPtr.Zero);",
  "        if (rc != 0) throw new System.ComponentModel.Win32Exception((int)rc, \"SetSecurityInfo failed: \" + rc);",
  "      } finally { CloseHandle(h); }",
  "    } finally { LocalFree(sd); }",
  "  }",
  "}",
  "'@",
  "Add-Type -TypeDefinition $code -Language CSharp",
  "[NnPipeAcl]::Apply($pipePath, $sddl)",
].join("\n");

export type WindowsPipeSecurityApplier = (pipePath: string, descriptor: WindowsPipeSecurityDescriptor) => void | Promise<void>;

/**
 * Applies a validated `WindowsPipeSecurityDescriptor` to a listening Windows named pipe via
 * PowerShell/.NET Win32 `SetNamedSecurityInfoW`. Fails closed if PowerShell returns non-zero.
 */
export async function applyWindowsPipeSecurity(
  pipePath: string,
  descriptor: WindowsPipeSecurityDescriptor,
  options: { readonly timeoutMs?: number } = {},
): Promise<void> {
  validateWindowsRelayPipePath(pipePath);
  if (process.platform !== "win32") {
    throw new SandboxError("unavailable", "applyWindowsPipeSecurity is only supported on Windows");
  }
  const ps = `${process.env["SystemRoot"] ?? "C:\\Windows"}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
  await new Promise<void>((resolve, reject) => {
    execFile(
      ps,
      ["-NoProfile", "-NonInteractive", "-Command", APPLY_PIPE_SDDL_SCRIPT],
      {
        env: { ...process.env, NN_PIPE_PATH: pipePath, NN_PIPE_SDDL: descriptor.sddl },
        timeout: options.timeoutMs ?? 15_000,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      },
      (error, _stdout, stderr) => {
        if (error !== null) {
          reject(new SandboxError("unavailable", `failed to apply SID-restricted DACL to named pipe ${pipePath}: ${String(stderr || error.message).trim()}`, { cause: error }));
          return;
        }
        resolve();
      },
    );
  });
}

export interface WindowsRelayRefusalEvent {
  readonly reason: "missing_token" | "invalid_token" | "peer_rejected" | "too_many_connections" | "bad_request" | "relay_closed";
  readonly detail: string;
  readonly target?: string;
}

/** Optional peer verification hook (e.g. verifying connecting AppContainer SID or client PID via `GetNamedPipeClientProcessId`). */
export type WindowsPeerAuthorizer = (socket: Socket) => boolean | Promise<boolean>;

export interface WindowsNetworkRelayOptions {
  /** Unique run identifier used to construct the named-pipe path `\\.\pipe\nimblenewt-relay-<runId>-<random>`. */
  readonly runId: string;
  /** The specific per-run AppContainer profile SID (`S-1-15-2-...`) allowed to open the pipe. */
  readonly appContainerSid: string;
  /** Optional host worker/controller owner SID (`S-1-5-...`) granted full control on the pipe (default: `OW`). */
  readonly ownerSid?: string;
  /** Optional explicit Windows named-pipe path (`\\.\pipe\nimblenewt-relay-...`). Default: auto-generated from `runId`. */
  readonly pipePath?: string;
  /**
   * Optional local IPC listen path override for cross-platform offline tests (e.g. a Unix domain
   * socket path on Linux/macOS). When omitted, listens directly on `pipePath`.
   */
  readonly listenPath?: string;
  /** The H12i `NetworkPort` (such as `NetworkRelay.forAttempt(ctx)`) enforcing grants, DNS pinning, SSRF refusals, logging, and live revocation. */
  readonly network: NetworkPort;
  /** Per-run secret bearer token (default: 256-bit cryptographically random base64url token). */
  readonly token?: string;
  /** Optional peer check hook (e.g. checking client PID / AppContainer SID). */
  readonly authorizePeer?: WindowsPeerAuthorizer;
  /**
   * Hook that applies the Windows pipe DACL/SDDL after the listener binds.
   * On `win32` (when `listenPath` is not overridden), defaults to `applyWindowsPipeSecurity`.
   */
  readonly applyPipeSecurity?: WindowsPipeSecurityApplier;
  /** Maximum concurrent open connections through this relay (default: 16). */
  readonly maxOpen?: number;
  /** Optional observer for requests refused by the relay before reaching `network.open`. */
  readonly onRefusal?: (event: WindowsRelayRefusalEvent) => void;
}

export interface WindowsNativeNetworkRelayConfig {
  /** Windows named-pipe path (`\\.\pipe\nimblenewt-relay-...`) restricted to this run's AppContainer SID (card H12w). */
  readonly pipePath: string;
  /** Per-run secret bearer token passed only in the container's environment. */
  readonly token?: string;
  /** Optional per-run AppContainer SID that the pipe DACL restricts access to. */
  readonly appContainerSid?: string;
  /** Optional close callback invoked by `windowsNativeBackend().release()` when the run ends or is stopped. */
  readonly close?: (why?: string) => Promise<void> | void;
}

export interface WindowsNetworkRelay {
  /** Windows named-pipe path (`\\.\pipe\nimblenewt-relay-<runId>-<random>`). */
  readonly pipePath: string;
  /** Actual bound transport path (`listenPath` in cross-platform tests, `pipePath` on Windows). */
  readonly transportPath: string;
  /** Per-run secret bearer token required on every request. */
  readonly token: string;
  /** The specific per-run AppContainer SID granted access in the pipe DACL. */
  readonly appContainerSid: string;
  /** The protected SDDL security descriptor built for this pipe. */
  readonly securityDescriptor: WindowsPipeSecurityDescriptor;
  /** Configuration object ready to pass to `windowsNativeBackend({ ..., networkRelay: relay.windowsConfig })`. */
  readonly windowsConfig: WindowsNativeNetworkRelayConfig;
  /** Environment variables to pass to the AppContainer process. */
  readonly env: Readonly<Record<string, string>>;
  /** Number of currently open upstream connections. */
  readonly openConnections: number;
  /** True once `close()` has been initiated. */
  readonly closed: boolean;
  /** Closes all active connections and shuts down the named-pipe server. Idempotent. */
  close(why?: string): Promise<void>;
}

function connectTarget(text: string | undefined): { host: string; port: number } | undefined {
  if (text === undefined || text.length > 300) return undefined;
  const m = /^(?:\[([0-9a-fA-F:.]+)\]|([^:\[\]\s/]+)):(\d{1,5})$/.exec(text);
  if (m === null) return undefined;
  const port = Number(m[3]);
  return port >= 1 && port <= 65535 ? { host: (m[1] ?? m[2])!, port } : undefined;
}

function constantTimeEquals(candidate: string, expected: Buffer): boolean {
  const buf = Buffer.from(candidate, "utf8");
  if (buf.length !== expected.length) return false;
  return timingSafeEqual(buf, expected);
}

function extractPresentedToken(header: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  const bearer = /^Bearer\s+(\S+)$/i.exec(trimmed);
  if (bearer !== null) return bearer[1];
  const basic = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (basic !== null) {
    const decoded = Buffer.from(basic[1]!, "base64").toString("utf8");
    const colon = decoded.indexOf(":");
    return colon === -1 ? decoded : decoded.slice(colon + 1);
  }
  return undefined;
}

function replyRaw(socket: Socket, status: string, text: string, extraHeaders: readonly string[] = []): void {
  if (socket.destroyed) return;
  const body = safeText(text, 500);
  const headers = [
    `HTTP/1.1 ${status}`,
    "Content-Type: text/plain; charset=utf-8",
    `Content-Length: ${Buffer.byteLength(body)}`,
    "Connection: close",
    ...extraHeaders,
  ];
  socket.end(`${headers.join("\r\n")}\r\n\r\n${body}`);
}

/** Wraps an H12i `NetworkPipe` as a Node `Duplex` stream so `http.request` can pipe plain HTTP requests over it. */
class PipeDuplex extends Duplex {
  readonly #pipe: NetworkPipe;
  #remoteClosed = false;

  constructor(pipe: NetworkPipe) {
    super({ allowHalfOpen: true });
    this.#pipe = pipe;
  }

  pushData(chunk: Uint8Array): Promise<void> | void {
    if (this.#remoteClosed || this.destroyed) return;
    if (this.push(Buffer.from(chunk))) return;
    return new Promise<void>((resolve) => {
      const done = (): void => {
        this.off("close", done);
        this.off("drain-read", done);
        resolve();
      };
      this.once("close", done);
      this.once("drain-read", done);
    });
  }

  onRemoteClosed(): void {
    if (this.#remoteClosed) return;
    this.#remoteClosed = true;
    this.emit("drain-read");
    this.push(null);
  }

  override _read(): void {
    this.emit("drain-read");
  }

  override _write(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    void this.#pipe.write(new Uint8Array(chunk)).then(() => callback(), (err: unknown) => callback(err instanceof Error ? err : new Error("write failed")));
  }

  override _final(callback: (error?: Error | null) => void): void {
    try { this.#pipe.end(); } catch { /* already closed */ }
    callback();
  }

  override _destroy(error: Error | null, callback: (error?: Error | null) => void): void {
    this.emit("drain-read");
    try { this.#pipe.close(); } catch { /* already closed */ }
    callback(error);
  }
}

/**
 * Starts a per-run SID-restricted Windows named-pipe network relay backed by the H12i `NetworkPort`.
 * Every request must present the per-run bearer token (and pass the optional peer authorizer)
 * before it is forwarded to `options.network.open`.
 */
export async function createWindowsNetworkRelay(options: WindowsNetworkRelayOptions): Promise<WindowsNetworkRelay> {
  const pipePath = options.pipePath !== undefined
    ? validateWindowsRelayPipePath(options.pipePath)
    : formatWindowsRelayPipePath(options.runId);
  const securityDescriptor = buildWindowsPipeSddl({
    appContainerSid: options.appContainerSid,
    ...(options.ownerSid === undefined ? {} : { ownerSid: options.ownerSid }),
  });

  const token = options.token ?? randomBytes(32).toString("base64url");
  if (!TOKEN_CHARS.test(token)) {
    throw new SandboxError("invalid_recipe", "relay token must be 8..512 non-whitespace printable characters");
  }
  const expectedToken = Buffer.from(token, "utf8");
  const maxOpen = options.maxOpen ?? WINDOWS_RELAY_DEFAULTS.maxOpen;

  const isCustomListenPath = options.listenPath !== undefined;
  const transportPath = options.listenPath ?? pipePath;

  if (isCustomListenPath && !transportPath.startsWith("\\\\.\\pipe\\")) {
    // Clean up a stale Unix socket in cross-platform tests, refusing symlinks and non-sockets.
    try {
      const existing = lstatSync(transportPath);
      if (existing.isSymbolicLink()) {
        throw new SandboxError("invalid_recipe", "relay listenPath must not be a symbolic link");
      }
      if (!existing.isSocket()) {
        throw new SandboxError("invalid_recipe", `relay listenPath ${transportPath} already exists and is not a socket`);
      }
      rmSync(transportPath, { force: true });
    } catch (error) {
      if (error instanceof SandboxError) throw error;
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw new SandboxError("invalid_recipe", "relay listenPath could not be prepared", { cause: error });
      }
    }
  }

  const sockets = new Set<Socket>();
  const activePipes = new Set<NetworkPipe>();
  let pendingOpens = 0;
  let closed = false;
  let closePromise: Promise<void> | undefined;

  const noteRefusal = (event: WindowsRelayRefusalEvent): void => {
    try { options.onRefusal?.(event); } catch { /* observer must not break relay */ }
  };

  const checkAuth = async (socket: Socket, header: string | string[] | undefined, target?: string): Promise<{ ok: true } | { ok: false; status: number; statusText: string; detail: string; extraHeaders?: string[] }> => {
    if (closed) {
      const detail = "the network relay for this run has closed";
      noteRefusal({ reason: "relay_closed", detail, ...(target === undefined ? {} : { target }) });
      return { ok: false, status: 503, statusText: "Service Unavailable", detail };
    }
    if (options.authorizePeer !== undefined) {
      let allowed = false;
      try { allowed = Boolean(await options.authorizePeer(socket)); } catch { allowed = false; }
      if (!allowed) {
        const detail = "unauthorized: connecting process is not this run's AppContainer";
        noteRefusal({ reason: "peer_rejected", detail, ...(target === undefined ? {} : { target }) });
        return { ok: false, status: 403, statusText: "Forbidden", detail };
      }
    }
    const presented = extractPresentedToken(header);
    if (presented === undefined) {
      const detail = "unauthorized: missing per-run relay token";
      noteRefusal({ reason: "missing_token", detail, ...(target === undefined ? {} : { target }) });
      return { ok: false, status: 407, statusText: "Proxy Authentication Required", detail, extraHeaders: ['Proxy-Authenticate: Bearer realm="nimblenewt-relay"'] };
    }
    if (!constantTimeEquals(presented, expectedToken)) {
      const detail = "unauthorized: invalid per-run relay token";
      noteRefusal({ reason: "invalid_token", detail, ...(target === undefined ? {} : { target }) });
      return { ok: false, status: 407, statusText: "Proxy Authentication Required", detail, extraHeaders: ['Proxy-Authenticate: Bearer realm="nimblenewt-relay"'] };
    }
    return { ok: true };
  };

  const server: Server = createServer();
  server.on("connection", (socket: Socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => undefined);
  });

  server.on("connect", (req: IncomingMessage, client: Socket, head: Buffer) => {
    client.on("error", () => undefined);
    void (async () => {
      const auth = await checkAuth(client, req.headers["proxy-authorization"], req.url);
      if (!auth.ok) {
        replyRaw(client, `${auth.status} ${auth.statusText}`, auth.detail, auth.extraHeaders);
        return;
      }
      const target = connectTarget(req.url);
      if (target === undefined) {
        const detail = "CONNECT needs host:port";
        noteRefusal({ reason: "bad_request", detail, ...(req.url === undefined ? {} : { target: req.url }) });
        replyRaw(client, "400 Bad Request", detail);
        return;
      }
      if (activePipes.size + pendingOpens >= maxOpen) {
        const detail = "too many connections are open for this attempt";
        noteRefusal({ reason: "too_many_connections", detail, target: `${target.host}:${target.port}` });
        replyRaw(client, "503 Service Unavailable", detail);
        return;
      }
      pendingOpens++;
      let counted = true;
      const settle = (): void => { if (counted) { counted = false; pendingOpens--; } };
      let pipe: NetworkPipe | undefined;
      try {
        pipe = await options.network.open(target, {
          data: (chunk: Uint8Array) => {
            if (client.destroyed) return;
            if (client.write(Buffer.from(chunk))) return;
            return new Promise<void>((resolve) => {
              const done = (): void => {
                client.off("drain", done);
                client.off("close", done);
                resolve();
              };
              client.once("drain", done);
              client.once("close", done);
            });
          },
          closed: () => {
            if (pipe !== undefined) activePipes.delete(pipe);
            if (!client.destroyed) client.destroy();
          },
        });
      } catch (error) {
        settle();
        const detail = error instanceof Error ? error.message : "refused";
        replyRaw(client, "403 Forbidden", detail);
        return;
      }
      settle();
      if (closed || client.destroyed) {
        pipe.close();
        return;
      }
      activePipes.add(pipe);
      const livePipe = pipe;
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");

      let writeChain = Promise.resolve();
      const enqueue = (chunk: Buffer): void => {
        client.pause();
        writeChain = writeChain.then(
          () => livePipe.write(new Uint8Array(chunk)).then(() => { if (!client.destroyed) client.resume(); }),
          () => undefined,
        ).catch(() => {
          activePipes.delete(livePipe);
          livePipe.close();
          if (!client.destroyed) client.destroy();
        });
      };
      if (head.length > 0) enqueue(head);
      client.on("data", enqueue);
      client.on("end", () => {
        void writeChain.finally(() => { livePipe.end(); });
      });
      client.on("close", () => {
        activePipes.delete(livePipe);
        livePipe.close();
      });
    })();
  });

  server.on("request", (req: IncomingMessage, res: ServerResponse) => {
    const fail = (status: number, text: string, extraHeaders: Record<string, string> = {}): void => {
      if (!res.headersSent) {
        res.writeHead(status, { "content-type": "text/plain; charset=utf-8", connection: "close", ...extraHeaders });
      }
      res.end(safeText(text, 500));
    };
    void (async () => {
      const auth = await checkAuth(req.socket, req.headers["proxy-authorization"], req.url);
      if (!auth.ok) {
        const extra: Record<string, string> = auth.status === 407 ? { "proxy-authenticate": 'Bearer realm="nimblenewt-relay"' } : {};
        fail(auth.status, auth.detail, extra);
        return;
      }
      let url: URL;
      try { url = new URL(req.url ?? ""); } catch {
        const detail = "this is a proxy: send an absolute http:// address";
        noteRefusal({ reason: "bad_request", detail });
        fail(400, detail);
        return;
      }
      if (url.protocol !== "http:") {
        const detail = "this proxy takes plain http:// requests and CONNECT; https goes through CONNECT";
        noteRefusal({ reason: "bad_request", detail, ...(req.url === undefined ? {} : { target: req.url }) });
        fail(400, detail);
        return;
      }
      const host = url.hostname.replace(/^\[|\]$/g, "");
      const port = url.port === "" ? 80 : Number(url.port);
      if (activePipes.size + pendingOpens >= maxOpen) {
        const detail = "too many connections are open for this attempt";
        noteRefusal({ reason: "too_many_connections", detail, target: `${host}:${port}` });
        fail(503, detail);
        return;
      }
      pendingOpens++;
      let counted = true;
      const settle = (): void => { if (counted) { counted = false; pendingOpens--; } };
      let duplex: PipeDuplex | undefined;
      let pipe: NetworkPipe | undefined;
      try {
        pipe = await options.network.open({ host, port }, {
          data: (chunk: Uint8Array) => duplex?.pushData(chunk),
          closed: () => {
            if (pipe !== undefined) activePipes.delete(pipe);
            duplex?.onRemoteClosed();
          },
        });
      } catch (error) {
        settle();
        const detail = error instanceof Error ? error.message : "refused";
        fail(403, detail);
        return;
      }
      settle();
      if (closed || res.destroyed) {
        pipe.close();
        return;
      }
      activePipes.add(pipe);
      const livePipe = pipe;
      duplex = new PipeDuplex(livePipe);
      duplex.on("close", () => activePipes.delete(livePipe));
      duplex.on("error", () => activePipes.delete(livePipe));

      const headers: Record<string, string | string[]> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (!HOP_BY_HOP.has(k.toLowerCase()) && v !== undefined) headers[k] = v;
      }
      headers["host"] = url.host;
      headers["connection"] = "close";

      const upstreamReq = httpRequest({
        method: req.method ?? "GET",
        path: `${url.pathname}${url.search}`,
        headers,
        createConnection: () => duplex as unknown as Socket,
      });
      upstreamReq.on("response", (upstreamRes) => {
        const kept: Record<string, string | string[]> = {};
        for (const [k, v] of Object.entries(upstreamRes.headers)) {
          if (!HOP_BY_HOP.has(k.toLowerCase()) && v !== undefined) kept[k] = v;
        }
        res.writeHead(upstreamRes.statusCode ?? 502, kept);
        upstreamRes.pipe(res);
      });
      upstreamReq.on("error", (error: Error) => {
        fail(/grant|refus|no grant|task|destination|resolve/i.test(error.message) ? 403 : 502, error.message);
      });
      res.on("close", () => {
        if (!upstreamReq.destroyed) upstreamReq.destroy();
        activePipes.delete(livePipe);
        livePipe.close();
      });
      req.pipe(upstreamReq);
    })();
  });

  server.on("clientError", (_error, socket) => {
    try { socket.destroy(); } catch { /* already gone */ }
  });

  const applier: WindowsPipeSecurityApplier | undefined =
    options.applyPipeSecurity ??
    (process.platform === "win32" && !isCustomListenPath ? applyWindowsPipeSecurity : undefined);

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off("error", onError);
      void (async () => {
        try {
          if (isCustomListenPath && !transportPath.startsWith("\\\\.\\pipe\\") && process.platform !== "win32") {
            chmodSync(transportPath, 0o600);
          }
          if (applier !== undefined) {
            await applier(pipePath, securityDescriptor);
          }
          resolve();
        } catch (error) {
          server.close(() => {
            if (isCustomListenPath && !transportPath.startsWith("\\\\.\\pipe\\")) {
              try { rmSync(transportPath, { force: true }); } catch { /* best effort */ }
            }
            reject(error);
          });
        }
      })();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(transportPath);
  });

  const close = (why = "run ended"): Promise<void> => {
    if (closePromise !== undefined) return closePromise;
    closed = true;
    closePromise = (async () => {
      try { options.network.closeAll(why); } catch { /* best effort */ }
      for (const pipe of [...activePipes]) {
        activePipes.delete(pipe);
        try { pipe.close(); } catch { /* best effort */ }
      }
      for (const socket of [...sockets]) {
        try { socket.destroy(); } catch { /* best effort */ }
      }
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (isCustomListenPath && !transportPath.startsWith("\\\\.\\pipe\\")) {
        try { rmSync(transportPath, { force: true }); } catch { /* best effort */ }
      }
    })();
    return closePromise;
  };

  return {
    pipePath,
    transportPath,
    token,
    appContainerSid: options.appContainerSid,
    securityDescriptor,
    windowsConfig: {
      pipePath,
      token,
      appContainerSid: options.appContainerSid,
      close,
    },
    env: { [WINDOWS_RELAY_PIPE_ENV]: pipePath, [WINDOWS_RELAY_TOKEN_ENV]: token },
    get openConnections(): number { return activePipes.size; },
    get closed(): boolean { return closed; },
    close,
  };
}

export interface WindowsRelayClientOptions {
  /** Windows named-pipe path (default: `process.env.NIMBLENEWT_RELAY_PIPE`). */
  readonly pipePath?: string;
  /** Per-run bearer token (default: `process.env.NIMBLENEWT_RELAY_TOKEN`). */
  readonly token?: string;
}

export interface WindowsRelayHttpResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: Buffer;
  readonly text: string;
}

export interface WindowsRelayConnectResult {
  readonly status: number;
  readonly statusMessage: string;
  readonly socket?: Socket;
  readonly head?: Buffer;
  readonly body?: string;
}

export interface WindowsRelayClient {
  readonly pipePath: string;
  /** Sends a plain HTTP request through the named-pipe relay, attaching the per-run bearer token. */
  request(url: string, options?: { readonly method?: string; readonly headers?: Readonly<Record<string, string>>; readonly body?: string | Uint8Array; readonly timeoutMs?: number }): Promise<WindowsRelayHttpResponse>;
  /** Opens a CONNECT tunnel through the named-pipe relay, attaching the per-run bearer token. */
  connect(host: string, port: number, options?: { readonly timeoutMs?: number }): Promise<WindowsRelayConnectResult>;
  /** Returns a `node:http.Agent` wired to the named pipe for standard Node HTTP clients. */
  httpAgent(): HttpAgent;
}

/**
 * In-container client shim for programs running inside a native Windows AppContainer.
 * Connects directly to the per-run SID-restricted named pipe (requiring zero network capability
 * and zero loopback exemption) and attaches `Proxy-Authorization: Bearer <token>` automatically.
 */
export function createWindowsRelayClient(options: WindowsRelayClientOptions = {}): WindowsRelayClient {
  const pipePath = options.pipePath ?? process.env[WINDOWS_RELAY_PIPE_ENV];
  const token = options.token ?? process.env[WINDOWS_RELAY_TOKEN_ENV];
  if (typeof pipePath !== "string" || pipePath.length === 0) {
    throw new SandboxError("invalid_recipe", `missing relay pipe path (pass pipePath or set ${WINDOWS_RELAY_PIPE_ENV})`);
  }
  const authHeader = token !== undefined && token.length > 0 ? { "proxy-authorization": `Bearer ${token}` } : {};

  return {
    pipePath,
    request(url, reqOptions = {}): Promise<WindowsRelayHttpResponse> {
      return new Promise((resolve, reject) => {
        const parsed = new URL(url);
        const req = httpRequest({
          socketPath: pipePath,
          method: reqOptions.method ?? "GET",
          path: url,
          headers: {
            host: parsed.host,
            ...reqOptions.headers,
            ...authHeader,
          },
        }, (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => {
            const body = Buffer.concat(chunks);
            resolve({ status: res.statusCode ?? 0, headers: res.headers, body, text: body.toString("utf8") });
          });
        });
        req.setTimeout(reqOptions.timeoutMs ?? WINDOWS_RELAY_DEFAULTS.requestTimeoutMs, () => {
          req.destroy(new Error("relay request timed out"));
        });
        req.on("error", reject);
        if (reqOptions.body !== undefined) req.write(reqOptions.body);
        req.end();
      });
    },
    connect(host, port, connectOptions = {}): Promise<WindowsRelayConnectResult> {
      return new Promise((resolve, reject) => {
        const target = host.includes(":") ? `[${host}]:${port}` : `${host}:${port}`;
        const req = httpRequest({
          socketPath: pipePath,
          method: "CONNECT",
          path: target,
          headers: {
            host: target,
            ...authHeader,
          },
        });
        req.setTimeout(connectOptions.timeoutMs ?? WINDOWS_RELAY_DEFAULTS.requestTimeoutMs, () => {
          req.destroy(new Error("relay CONNECT timed out"));
        });
        req.on("connect", (res, socket, head) => {
          if (res.statusCode === 200) {
            resolve({ status: 200, statusMessage: res.statusMessage ?? "Connection Established", socket, head });
          } else {
            const chunks: Buffer[] = head.length > 0 ? [head] : [];
            socket.on("data", (c: Buffer) => chunks.push(c));
            socket.on("end", () => {
              resolve({ status: res.statusCode ?? 0, statusMessage: res.statusMessage ?? "", body: Buffer.concat(chunks).toString("utf8") });
            });
            socket.on("error", () => {
              resolve({ status: res.statusCode ?? 0, statusMessage: res.statusMessage ?? "", body: Buffer.concat(chunks).toString("utf8") });
            });
          }
        });
        req.on("response", (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer) => chunks.push(c));
          res.on("end", () => {
            resolve({ status: res.statusCode ?? 0, statusMessage: res.statusMessage ?? "", body: Buffer.concat(chunks).toString("utf8") });
          });
        });
        req.on("error", reject);
        req.end();
      });
    },
    httpAgent(): HttpAgent {
      const agent = new HttpAgent({ keepAlive: false });
      const origCreate = (agent as unknown as { createConnection(opts: Record<string, unknown>, cb?: (...args: unknown[]) => void): Socket }).createConnection.bind(agent);
      (agent as unknown as { createConnection(opts: Record<string, unknown>, cb?: (...args: unknown[]) => void): Socket }).createConnection = (opts, cb) => origCreate({ ...opts, path: pipePath }, cb);
      return agent;
    },
  };
}
