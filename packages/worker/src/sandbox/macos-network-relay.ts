import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, lstatSync, rmSync } from "node:fs";
import { Agent as HttpAgent, createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { isAbsolute, join, normalize } from "node:path";
import { Duplex } from "node:stream";
import { safeText } from "@nimblenewt/contracts";
import type { NetworkPipe, NetworkPort } from "../host/process.js";
import { SandboxError } from "./errors.js";

/**
 * Per-run Unix-socket network relay for macOS Seatbelt sandboxes (card H12v).
 *
 * On macOS, Seatbelt confines a process on the host's own loopback, so a loopback proxy would be
 * reachable by every other process on the Mac. Instead, the host creates a per-run Unix domain
 * socket inside the agent's own run directory (mode 0600, removed when the run ends), allows ONLY
 * that exact socket path in the Seatbelt profile while keeping all other network denied, and
 * requires a per-run random bearer token passed only in the sandboxed process's environment (plus
 * an optional peer-PID / process-tree authorizer). Every authenticated request is forwarded
 * through the exact same H12i `NetworkPort` (`NetworkRelay.forAttempt`) used on Linux, so grant
 * checks, DNS pinning, SSRF/private-IP refusals, connection logging, and live revocation apply
 * identically.
 */

export const MACOS_RELAY_SOCKET_ENV = "NIMBLENEWT_RELAY_SOCKET";
export const MACOS_RELAY_TOKEN_ENV = "NIMBLENEWT_RELAY_TOKEN";
/** macOS `struct sockaddr_un.sun_path` is 104 bytes including the trailing NUL byte. */
export const MACOS_UNIX_SOCKET_MAX_BYTES = 103;
export const MACOS_RELAY_DEFAULTS = { socketName: "relay.sock", maxOpen: 16, requestTimeoutMs: 30_000 } as const;

const SOCKET_NAME = /^[A-Za-z0-9._-]{1,64}$/;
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

export interface MacOsRelayRefusalEvent {
  readonly reason: "missing_token" | "invalid_token" | "peer_rejected" | "too_many_connections" | "bad_request" | "relay_closed";
  readonly detail: string;
  readonly target?: string;
}

/** Optional peer verification hook (for example macOS `LOCAL_PEERPID` + sandbox process-tree check). */
export type PeerAuthorizer = (socket: Socket) => boolean | Promise<boolean>;

export interface MacOsNetworkRelayOptions {
  /** Per-run directory (inside the agent's own run/scratch directory) where the socket is bound. Must be an existing plain directory, never a symlink. */
  readonly runDir: string;
  /** Filename for the Unix domain socket inside `runDir` (default: `"relay.sock"`). */
  readonly socketName?: string;
  /** The H12i `NetworkPort` (such as `NetworkRelay.forAttempt(ctx)`) enforcing grants, DNS pinning, SSRF refusals, logging, and live revocation. */
  readonly network: NetworkPort;
  /** Per-run secret bearer token (default: 256-bit cryptographically random base64url token). */
  readonly token?: string;
  /** Optional peer process check (e.g. `LOCAL_PEERPID` / process-tree membership). */
  readonly authorizePeer?: PeerAuthorizer;
  /** Maximum concurrent open connections through this relay (default: 16). */
  readonly maxOpen?: number;
  /** Optional observer for requests refused by the Unix-socket relay before reaching `network.open`. */
  readonly onRefusal?: (event: MacOsRelayRefusalEvent) => void;
}

export interface MacOsNetworkRelay {
  /** Absolute path to the bound Unix domain socket (mode 0600). */
  readonly socketPath: string;
  /** Per-run secret bearer token required on every request. */
  readonly token: string;
  /** Configuration object ready to pass to `seatbeltBackend({ networkRelay: relay.seatbeltConfig })`. */
  readonly seatbeltConfig: { readonly socketPath: string; readonly token: string };
  /** Environment variables to pass to the sandboxed process. */
  readonly env: Readonly<Record<string, string>>;
  /** Number of currently open upstream connections. */
  readonly openConnections: number;
  /** True once `close()` has been initiated. */
  readonly closed: boolean;
  /** Closes all active connections, shuts down the Unix-socket server, and unlinks the socket file. Idempotent. */
  close(why?: string): Promise<void>;
}

/** Validates an absolute Unix-socket path for macOS Seatbelt and `sockaddr_un` safety. */
export function validateMacOsRelaySocketPath(socketPath: unknown): string {
  if (typeof socketPath !== "string" || socketPath.length === 0 || socketPath.includes("\0")) {
    throw new SandboxError("invalid_recipe", "networkRelay.socketPath: must be a non-empty path");
  }
  if (!isAbsolute(socketPath) || normalize(socketPath) !== socketPath || socketPath.endsWith("/") || socketPath.endsWith("\\")) {
    throw new SandboxError("invalid_recipe", `networkRelay.socketPath: must be an absolute, normalised path: ${socketPath}`);
  }
  if (Buffer.byteLength(socketPath, "utf8") > MACOS_UNIX_SOCKET_MAX_BYTES) {
    throw new SandboxError("invalid_recipe", `networkRelay.socketPath: exceeds macOS Unix-socket path limit (${MACOS_UNIX_SOCKET_MAX_BYTES} bytes)`);
  }
  try {
    const st = lstatSync(socketPath);
    if (st.isSymbolicLink()) {
      throw new SandboxError("invalid_recipe", "networkRelay.socketPath: must not be a symbolic link");
    }
  } catch (error) {
    if (error instanceof SandboxError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new SandboxError("invalid_recipe", "networkRelay.socketPath: could not be examined", { cause: error });
    }
  }
  return socketPath;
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
 * Starts a per-run Unix-socket network relay inside `options.runDir` (mode 0600) backed by the
 * H12i `NetworkPort`. Every request must present the per-run bearer token (and pass the optional
 * peer authorizer) before it is forwarded to `options.network.open`.
 */
export async function createMacOsNetworkRelay(options: MacOsNetworkRelayOptions): Promise<MacOsNetworkRelay> {
  if (typeof options.runDir !== "string" || !isAbsolute(options.runDir) || normalize(options.runDir) !== options.runDir || options.runDir.includes("\0")) {
    throw new SandboxError("invalid_recipe", "runDir: must be an absolute, normalised directory path");
  }
  let dirStats;
  try { dirStats = lstatSync(options.runDir); } catch (error) {
    throw new SandboxError("invalid_recipe", `runDir: ${options.runDir} does not exist`, { cause: error });
  }
  if (dirStats.isSymbolicLink() || !dirStats.isDirectory()) {
    throw new SandboxError("invalid_recipe", `runDir: ${options.runDir} must be a plain directory, not a symbolic link`);
  }

  const socketName = options.socketName ?? MACOS_RELAY_DEFAULTS.socketName;
  if (!SOCKET_NAME.test(socketName) || socketName === "." || socketName === "..") {
    throw new SandboxError("invalid_recipe", `socketName: ${JSON.stringify(socketName)} must be a plain filename`);
  }
  const socketPath = validateMacOsRelaySocketPath(join(options.runDir, socketName));

  // Remove a stale socket left by an earlier crashed run, but never follow symlinks or remove non-sockets.
  try {
    const existing = lstatSync(socketPath);
    if (existing.isSymbolicLink()) {
      throw new SandboxError("invalid_recipe", "relay socket path must not be a symbolic link");
    }
    if (!existing.isSocket()) {
      throw new SandboxError("invalid_recipe", `relay socket path ${socketPath} already exists and is not a socket`);
    }
    rmSync(socketPath, { force: true });
  } catch (error) {
    if (error instanceof SandboxError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new SandboxError("invalid_recipe", "relay socket path could not be prepared", { cause: error });
    }
  }

  const token = options.token ?? randomBytes(32).toString("base64url");
  if (!TOKEN_CHARS.test(token)) {
    throw new SandboxError("invalid_recipe", "relay token must be 8..512 non-whitespace printable characters");
  }
  const expectedToken = Buffer.from(token, "utf8");
  const maxOpen = options.maxOpen ?? MACOS_RELAY_DEFAULTS.maxOpen;

  const sockets = new Set<Socket>();
  const activePipes = new Set<NetworkPipe>();
  let pendingOpens = 0;
  let closed = false;
  let closePromise: Promise<void> | undefined;

  const noteRefusal = (event: MacOsRelayRefusalEvent): void => {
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
        const detail = "unauthorized: connecting process is outside the sandbox";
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

      // Sequential write queue with backpressure from client to upstream NetworkPipe.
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

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off("error", onError);
      try {
        chmodSync(socketPath, 0o600);
        resolve();
      } catch (error) {
        server.close(() => {
          try { rmSync(socketPath, { force: true }); } catch { /* best effort */ }
          reject(error);
        });
      }
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(socketPath);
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
      try { rmSync(socketPath, { force: true }); } catch { /* best effort */ }
    })();
    return closePromise;
  };

  return {
    socketPath,
    token,
    seatbeltConfig: { socketPath, token },
    env: { [MACOS_RELAY_SOCKET_ENV]: socketPath, [MACOS_RELAY_TOKEN_ENV]: token },
    get openConnections(): number { return activePipes.size; },
    get closed(): boolean { return closed; },
    close,
  };
}

/**
 * Builds a `PeerAuthorizer` that verifies a connecting peer's PID (obtained via macOS `LOCAL_PEERPID`
 * or an injected lookup) is either `rootPid` or one of its current live descendants.
 */
export function createProcessTreeAuthorizer(options: {
  readonly rootPid: number;
  readonly getPeerPid: (socket: Socket) => number | undefined | Promise<number | undefined>;
  readonly descendants: (pid: number) => Promise<readonly { readonly pid: number }[]>;
}): PeerAuthorizer {
  return async (socket: Socket): Promise<boolean> => {
    const peerPid = await options.getPeerPid(socket);
    if (peerPid === undefined || !Number.isInteger(peerPid) || peerPid <= 0) return false;
    if (peerPid === options.rootPid) return true;
    const tree = await options.descendants(options.rootPid);
    return tree.some((entry) => entry.pid === peerPid);
  };
}

export interface MacOsRelayClientOptions {
  /** Path to the Unix domain socket (default: `process.env.NIMBLENEWT_RELAY_SOCKET`). */
  readonly socketPath?: string;
  /** Per-run bearer token (default: `process.env.NIMBLENEWT_RELAY_TOKEN`). */
  readonly token?: string;
}

export interface MacOsRelayHttpResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: Buffer;
  readonly text: string;
}

export interface MacOsRelayConnectResult {
  readonly status: number;
  readonly statusMessage: string;
  readonly socket?: Socket;
  readonly head?: Buffer;
  readonly body?: string;
}

export interface MacOsRelayClient {
  readonly socketPath: string;
  /** Sends a plain HTTP request through the Unix-socket relay, attaching the per-run bearer token. */
  request(url: string, options?: { readonly method?: string; readonly headers?: Readonly<Record<string, string>>; readonly body?: string | Uint8Array; readonly timeoutMs?: number }): Promise<MacOsRelayHttpResponse>;
  /** Opens a CONNECT tunnel through the Unix-socket relay, attaching the per-run bearer token. */
  connect(host: string, port: number, options?: { readonly timeoutMs?: number }): Promise<MacOsRelayConnectResult>;
  /** Returns a `node:http.Agent` wired to the Unix-socket path for standard Node HTTP clients. */
  httpAgent(): HttpAgent;
}

/**
 * Client-side transport shim for programs running inside a macOS Seatbelt sandbox.
 * Connects directly to the per-run Unix domain socket (requiring no TCP or loopback access) and
 * attaches the per-run `Proxy-Authorization: Bearer <token>` header automatically.
 */
export function createMacOsRelayClient(options: MacOsRelayClientOptions = {}): MacOsRelayClient {
  const socketPath = options.socketPath ?? process.env[MACOS_RELAY_SOCKET_ENV];
  const token = options.token ?? process.env[MACOS_RELAY_TOKEN_ENV];
  if (typeof socketPath !== "string" || socketPath.length === 0) {
    throw new SandboxError("invalid_recipe", `missing relay socket path (pass socketPath or set ${MACOS_RELAY_SOCKET_ENV})`);
  }
  const authHeader = token !== undefined && token.length > 0 ? { "proxy-authorization": `Bearer ${token}` } : {};

  return {
    socketPath,
    request(url, reqOptions = {}): Promise<MacOsRelayHttpResponse> {
      return new Promise((resolve, reject) => {
        const parsed = new URL(url);
        const req = httpRequest({
          socketPath,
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
        req.setTimeout(reqOptions.timeoutMs ?? MACOS_RELAY_DEFAULTS.requestTimeoutMs, () => {
          req.destroy(new Error("relay request timed out"));
        });
        req.on("error", reject);
        if (reqOptions.body !== undefined) req.write(reqOptions.body);
        req.end();
      });
    },
    connect(host, port, connectOptions = {}): Promise<MacOsRelayConnectResult> {
      return new Promise((resolve, reject) => {
        const target = host.includes(":") ? `[${host}]:${port}` : `${host}:${port}`;
        const req = httpRequest({
          socketPath,
          method: "CONNECT",
          path: target,
          headers: {
            host: target,
            ...authHeader,
          },
        });
        req.setTimeout(connectOptions.timeoutMs ?? MACOS_RELAY_DEFAULTS.requestTimeoutMs, () => {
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
      (agent as unknown as { createConnection(opts: Record<string, unknown>, cb?: (...args: unknown[]) => void): Socket }).createConnection = (opts, cb) => origCreate({ ...opts, path: socketPath }, cb);
      return agent;
    },
  };
}
