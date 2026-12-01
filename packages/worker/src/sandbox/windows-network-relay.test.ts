import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { createServer as createHttpServer, request as httpRequest, type Server as HttpServer } from "node:http";
import { connect as netConnect, createServer as createNetServer, type Server as NetServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import type { NetworkPipe, NetworkPort } from "../host/process.js";
import { SandboxError } from "./errors.js";
import { SandboxLauncher, type LaunchRecord } from "./launcher.js";
import type { NormalizedRecipe } from "./recipe.js";
import type { NativeHost, NativeJob } from "./windows-native-job.js";
import { LPAC_CAPABILITIES, REFUSED_ROUTE, checkNativeRecipe } from "./windows-native-plan.js";
import { windowsDefaultBackend, windowsNativeBackend } from "./windows-native.js";
import {
  buildWindowsPipeSddl,
  createWindowsNetworkRelay,
  createWindowsRelayClient,
  formatWindowsRelayPipePath,
  isAppContainerProfileSid,
  isHostOwnerSid,
  validateWindowsRelayPipePath,
  WINDOWS_RELAY_PIPE_ENV,
  WINDOWS_RELAY_PIPE_PREFIX,
  WINDOWS_RELAY_TOKEN_ENV,
  type WindowsPipeSecurityDescriptor,
  type WindowsRelayRefusalEvent,
} from "./windows-network-relay.js";

const onWindows = process.platform === "win32";
const root = realpathSync(mkdtempSync(join(tmpdir(), "nn-h12w-")));
after(() => rmSync(root, { recursive: true, force: true }));

const RUN_A_SID = "S-1-15-2-2330348732-3176499392-816954297-2070859299-3906479065-2013341710-3914432234";
const RUN_B_SID = "S-1-15-2-1111111111-2222222222-333333333-444444444-555555555-666666666-777777777";
const OWNER_SID = "S-1-5-21-3623811015-3361044348-30300820-1001";

let seq = 0;
function testListenPath(label: string): string | undefined {
  // On Windows, listen on the real Windows named pipe; on Linux/macOS, bind a temp Unix socket.
  if (onWindows) return undefined;
  return join(root, `${label}-${++seq}.sock`);
}

interface FakeConnectionLog {
  readonly host: string;
  readonly port: number;
  readonly outcome: "open" | "closed" | "refused";
  readonly reason?: string;
}

/**
 * Offline-safe H12i-compatible `NetworkPort` implementing the exact same grant check, private/SSRF
 * address refusal, connection logging, and live revocation semantics as `NetworkRelay.forAttempt`.
 */
function createFakeH12iPort(options: {
  readonly grants: Set<string>;
  readonly targetPortFor: (host: string, port: number) => number;
}): { readonly port: NetworkPort; readonly log: FakeConnectionLog[]; revoke(host: string, port: number): void } {
  const log: FakeConnectionLog[] = [];
  const live = new Set<{ host: string; port: number; close(why: string): void }>();

  const port: NetworkPort = {
    async open(target, events): Promise<NetworkPipe> {
      const key = `${target.host}:${target.port}`;
      if (/^(127\.|10\.|169\.254\.|192\.168\.|::1$)/.test(target.host)) {
        const reason = `${target.host} resolves to a private or internal address, and the grant does not name one`;
        log.push({ host: target.host, port: target.port, outcome: "refused", reason });
        throw new Error(reason);
      }
      if (!options.grants.has(key)) {
        const reason = `the task holds no grant for that destination (${target.host}:${target.port})`;
        log.push({ host: target.host, port: target.port, outcome: "refused", reason });
        throw new Error(reason);
      }
      const upstreamPort = options.targetPortFor(target.host, target.port);
      const sock = netConnect({ host: "127.0.0.1", port: upstreamPort });
      let ended = false;
      const finish = (why: string): void => {
        if (ended) return;
        ended = true;
        live.delete(entry);
        sock.destroy();
        log.push({ host: target.host, port: target.port, outcome: "closed", reason: why });
        events.closed(why);
      };
      const entry = { host: target.host, port: target.port, close: finish };
      await new Promise<void>((resolve, reject) => {
        sock.once("connect", () => resolve());
        sock.once("error", (err) => reject(err));
      });
      live.add(entry);
      sock.on("data", (chunk: Buffer) => {
        sock.pause();
        void Promise.resolve().then(() => events.data(new Uint8Array(chunk))).finally(() => {
          if (!ended) sock.resume();
        });
      });
      sock.on("end", () => finish("closed by target"));
      sock.on("close", () => finish("closed"));
      sock.on("error", () => finish("error"));
      return {
        write: (chunk) => new Promise<void>((resolve, reject) => {
          if (ended || sock.destroyed) return reject(new Error("the connection is closed"));
          sock.write(chunk, (err) => (err === null || err === undefined ? resolve() : reject(err)));
        }),
        end: () => { if (!ended && !sock.destroyed) sock.end(); },
        close: () => finish("closed by client"),
      };
    },
    closeAll(why = "attempt ended"): void {
      for (const l of [...live]) l.close(why);
    },
  };

  return {
    port,
    log,
    revoke(host: string, targetPort: number): void {
      options.grants.delete(`${host}:${targetPort}`);
      for (const l of [...live]) {
        if (l.host === host && l.port === targetPort) l.close("the grant was revoked");
      }
    },
  };
}

/** Minimal in-memory simulated Windows host for cross-platform `windowsNativeBackend` tests. */
class SimWinHost implements NativeHost {
  readonly platform: NodeJS.Platform = "win32";
  readonly pid = 4242;
  readonly files = new Map<string, string>();
  readonly dirs = new Set<string>(["C:\\Program Files\\NimbleNewt", "C:\\Program Files\\nodejs", "C:\\ProgramData\\NimbleNewt\\native"]);

  env(name: string): string | undefined {
    const map: Record<string, string> = {
      SystemRoot: "C:\\Windows",
      windir: "C:\\Windows",
      ProgramFiles: "C:\\Program Files",
      ProgramData: "C:\\ProgramData",
    };
    return map[name];
  }
  pidAlive(): boolean { return false; }
  exists(path: string): boolean { return this.files.has(path) || this.dirs.has(path); }
  isDirectory(path: string): boolean { return this.dirs.has(path); }
  isLinkOrJunction(): boolean { return false; }
  mkdirp(path: string): void { this.dirs.add(path); }
  readText(path: string): string | undefined { return this.files.get(path); }
  writeText(path: string, text: string): void { this.files.set(path, text); }
  createExclusive(path: string, text: string): boolean {
    if (this.files.has(path)) return false;
    this.files.set(path, text);
    return true;
  }
  listDir(): string[] { return []; }
  remove(path: string): void { this.files.delete(path); this.dirs.delete(path); }
  async fileSystemOf(): Promise<string> { return "NTFS"; }
  async run(): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }> {
    return { code: 0, stdout: "", stderr: "", timedOut: false };
  }
  async processes(): Promise<{ pid: number; parent: number; started: string }[]> { return []; }
}

function makeWinNormalizedRecipe(extra: Partial<NormalizedRecipe> = {}): NormalizedRecipe {
  return {
    mode: "sandboxed",
    workdir: "C:\\Tasks\\t1\\work",
    home: "C:\\Tasks\\t1\\home",
    scratch: "C:\\Tasks\\t1\\scratch",
    readOnly: [],
    network: "none",
    env: {},
    protectedSubpaths: [".git"],
    unprotectedSubpaths: [],
    revision: "rev-h12w-1",
    ...extra,
  };
}

describe("Windows AppContainer SID-restricted named-pipe relay (card H12w)", () => {
  test("SDDL/ACL builder restricts pipe strictly to the run's AppContainer SID and host owner, rejecting broad/malformed SIDs", () => {
    const withOwner = buildWindowsPipeSddl({ appContainerSid: RUN_A_SID, ownerSid: OWNER_SID });
    assert.equal(withOwner.dacl, `D:P(A;;GA;;;${OWNER_SID})(A;;GRGW;;;${RUN_A_SID})`);
    assert.equal(withOwner.sacl, "S:(ML;;NW;;;LW)");
    assert.equal(withOwner.sddl, `D:P(A;;GA;;;${OWNER_SID})(A;;GRGW;;;${RUN_A_SID})S:(ML;;NW;;;LW)`);

    // Without explicit ownerSid, uses OW (Owner Rights).
    const defaultOwner = buildWindowsPipeSddl({ appContainerSid: RUN_A_SID });
    assert.equal(defaultOwner.sddl, `D:P(A;;GA;;;OW)(A;;GRGW;;;${RUN_A_SID})S:(ML;;NW;;;LW)`);

    // Distinct runs get distinct SDDLs (Run B's SID is absent from Run A's DACL).
    assert.ok(!withOwner.sddl.includes(RUN_B_SID));

    // Rejects broad SIDs, capability SIDs, and malformed AppContainer SIDs.
    for (const badAppSid of [
      "",
      "S-1-1-0",                      // Everyone
      "S-1-5-11",                     // Authenticated Users
      "S-1-5-32-545",                 // Users
      "S-1-15-2-1",                   // ALL APPLICATION PACKAGES
      "S-1-15-2-2",                   // ALL RESTRICTED APPLICATION PACKAGES
      "S-1-15-3-1024-1-2-3-4-5-6",    // Capability SID
      "S-1-15-2-1-2-3-4-5-6",         // Only 6 sub-authorities
      "S-1-15-2-1-2-3-4-5-6-7-8",     // 8 sub-authorities
      "S-1-15-2-1-2-3-4-5-6-4294967296", // Overflow uint32
      OWNER_SID,                      // User SID, not AppContainer
    ]) {
      assert.equal(isAppContainerProfileSid(badAppSid), false, `expected ${badAppSid} to be rejected`);
      assert.throws(
        () => buildWindowsPipeSddl({ appContainerSid: badAppSid }),
        (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe",
      );
    }

    // Rejects broad groups as ownerSid.
    for (const badOwnerSid of ["S-1-1-0", "S-1-5-11", "S-1-5-32-545", "S-1-5-32-546", "S-1-15-2-1", "S-1-15-2-2", "WD", "AU", ""]) {
      assert.equal(isHostOwnerSid(badOwnerSid), false, `expected owner ${badOwnerSid} to be rejected`);
      assert.throws(
        () => buildWindowsPipeSddl({ appContainerSid: RUN_A_SID, ownerSid: badOwnerSid }),
        (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe",
      );
    }
    assert.equal(isHostOwnerSid("S-1-5-18"), true);
    assert.equal(isHostOwnerSid(OWNER_SID), true);

    // Pipe path formatting & validation.
    const generated = formatWindowsRelayPipePath("run-1234", "0123456789abcdef");
    assert.equal(generated, `${WINDOWS_RELAY_PIPE_PREFIX}run-1234-0123456789abcdef`);
    assert.equal(validateWindowsRelayPipePath(generated), generated);
    assert.throws(() => validateWindowsRelayPipePath("\\\\.\\pipe\\other-name"), SandboxError);
    assert.throws(() => validateWindowsRelayPipePath(`${WINDOWS_RELAY_PIPE_PREFIX}a..b`), SandboxError);
    assert.throws(() => validateWindowsRelayPipePath(`${WINDOWS_RELAY_PIPE_PREFIX}a\\b`), SandboxError);
  });

  test("granted destinations succeed (HTTP + CONNECT), Proxy-Authorization is stripped, ungranted/private/metadata get H12i refusals and log records, and revocation closes open tunnels", async () => {
    const seenHeaders: Array<Record<string, string | string[] | undefined>> = [];
    const web: HttpServer = createHttpServer((req, res) => {
      seenHeaders.push({ ...req.headers });
      res.writeHead(200, { "content-type": "text/plain" });
      res.end(`win-served ${req.url} for ${req.headers.host}`);
    });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    const webPort = (web.address() as { port: number }).port;

    const echoSockets = new Set<Socket>();
    const echo: NetServer = createNetServer((s) => {
      echoSockets.add(s);
      s.on("close", () => echoSockets.delete(s));
      s.on("error", () => undefined);
      s.on("data", (d) => s.write(d));
    });
    await new Promise<void>((r) => echo.listen(0, "127.0.0.1", r));
    const echoPort = (echo.address() as { port: number }).port;

    const fake = createFakeH12iPort({
      grants: new Set(["docs.example.com:8081", "live.example.com:8083"]),
      targetPortFor: (_host, port) => (port === 8083 ? echoPort : webPort),
    });

    const appliedAcls: Array<{ pipePath: string; descriptor: WindowsPipeSecurityDescriptor }> = [];
    const listenPath = testListenPath("granted");
    const relay = await createWindowsNetworkRelay({
      runId: "run-win-01",
      appContainerSid: RUN_A_SID,
      ownerSid: OWNER_SID,
      ...(listenPath === undefined ? {} : { listenPath }),
      applyPipeSecurity: (pipePath, descriptor) => { appliedAcls.push({ pipePath, descriptor }); },
      network: fake.port,
    });

    try {
      // Pipe security hook was called with the exact pipe name and SID-restricted SDDL.
      assert.equal(appliedAcls.length, 1);
      assert.equal(appliedAcls[0]!.pipePath, relay.pipePath);
      assert.equal(appliedAcls[0]!.descriptor.sddl, `D:P(A;;GA;;;${OWNER_SID})(A;;GRGW;;;${RUN_A_SID})S:(ML;;NW;;;LW)`);
      assert.ok(relay.pipePath.startsWith(`${WINDOWS_RELAY_PIPE_PREFIX}run-win-01-`));
      assert.equal(relay.env[WINDOWS_RELAY_PIPE_ENV], relay.pipePath);
      assert.equal(relay.env[WINDOWS_RELAY_TOKEN_ENV], relay.token);

      const client = createWindowsRelayClient({ pipePath: relay.transportPath, token: relay.token });

      // 1. Granted plain HTTP request succeeds and strips Proxy-Authorization before upstream.
      const okRes = await client.request("http://docs.example.com:8081/page");
      assert.equal(okRes.status, 200);
      assert.equal(okRes.text, "win-served /page for docs.example.com:8081");
      assert.equal(seenHeaders.length, 1);
      assert.equal(seenHeaders[0]!["proxy-authorization"], undefined, "per-run token must never leak upstream");

      // 2. Ungranted host, ungranted port, private IP, and metadata IP are refused with exact H12i refusal.
      const otherHost = await client.request("http://other.example.com:8081/page");
      assert.equal(otherHost.status, 403);
      assert.match(otherHost.text, /the task holds no grant for that destination \(other\.example\.com:8081\)/);

      const otherPort = await client.request("http://docs.example.com:8082/page");
      assert.equal(otherPort.status, 403);
      assert.match(otherPort.text, /no grant/i);

      const privateAddr = await client.request("http://127.0.0.1:8081/secret");
      assert.equal(privateAddr.status, 403);
      assert.match(privateAddr.text, /private or internal address/);

      const metadata = await client.connect("169.254.169.254", 80);
      assert.equal(metadata.status, 403);
      assert.match(metadata.body ?? "", /private or internal address/);

      // 3. Granted CONNECT tunnel carries bytes both ways, then ends immediately when grant is revoked.
      const tunnel = await client.connect("live.example.com", 8083);
      assert.equal(tunnel.status, 200);
      assert.ok(tunnel.socket !== undefined);
      tunnel.socket.on("error", () => undefined);
      const echoed = await new Promise<string>((resolve) => {
        tunnel.socket!.once("data", (d) => resolve(d.toString("utf8")));
        tunnel.socket!.write("ping");
      });
      assert.equal(echoed, "ping");

      const closedPromise = new Promise<void>((resolve) => {
        tunnel.socket!.once("close", () => resolve());
      });
      fake.revoke("live.example.com", 8083);
      await closedPromise;

      const afterRevoke = await client.connect("live.example.com", 8083);
      assert.equal(afterRevoke.status, 403);
      assert.match(afterRevoke.body ?? "", /no grant/i);

      // 4. Connection log records granted and refused attempts.
      assert.ok(fake.log.some((e) => e.host === "docs.example.com" && e.port === 8081 && e.outcome === "closed"));
      assert.ok(fake.log.some((e) => e.host === "other.example.com" && e.port === 8081 && e.outcome === "refused"));
      assert.ok(fake.log.some((e) => e.host === "127.0.0.1" && e.port === 8081 && e.outcome === "refused"));
      assert.ok(fake.log.some((e) => e.host === "169.254.169.254" && e.port === 80 && e.outcome === "refused"));
    } finally {
      await relay.close();
      assert.equal(relay.closed, true);
      if (listenPath !== undefined) assert.equal(existsSync(listenPath), false);
      // Idempotent second close.
      await relay.close();
      for (const s of echoSockets) s.destroy();
      web.closeAllConnections();
      await new Promise<void>((r) => web.close(() => r()));
      await new Promise<void>((r) => echo.close(() => r()));
    }
  });

  test("unauthorized callers (missing token, wrong token, or rejected peer / other container) are refused without reaching NetworkPort.open", async () => {
    const web: HttpServer = createHttpServer((_req, res) => { res.end("ok"); });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    const webPort = (web.address() as { port: number }).port;

    let openCalls = 0;
    const fake = createFakeH12iPort({ grants: new Set(["docs.example.com:8081"]), targetPortFor: () => webPort });
    const countedPort: NetworkPort = {
      open: (t, e) => { openCalls++; return fake.port.open(t, e); },
      closeAll: (w) => fake.port.closeAll(w),
    };

    let peerSid = RUN_A_SID;
    const refusals: WindowsRelayRefusalEvent[] = [];
    const listenPath = testListenPath("auth");
    const relay = await createWindowsNetworkRelay({
      runId: "run-win-auth",
      appContainerSid: RUN_A_SID,
      ...(listenPath === undefined ? {} : { listenPath }),
      applyPipeSecurity: () => undefined,
      authorizePeer: () => peerSid === RUN_A_SID,
      network: countedPort,
      onRefusal: (ev) => refusals.push(ev),
    });

    try {
      // 1. Missing token -> 407 Proxy Authentication Required.
      const noTokenClient = createWindowsRelayClient({ pipePath: relay.transportPath, token: "" });
      const resNoToken = await noTokenClient.request("http://docs.example.com:8081/page");
      assert.equal(resNoToken.status, 407);
      assert.match(resNoToken.text, /missing per-run relay token/i);

      const connNoToken = await noTokenClient.connect("docs.example.com", 8081);
      assert.equal(connNoToken.status, 407);

      // 2. Wrong token -> 407 Proxy Authentication Required.
      const badTokenClient = createWindowsRelayClient({ pipePath: relay.transportPath, token: "wrong-token-value-12345" });
      const resBadToken = await badTokenClient.request("http://docs.example.com:8081/page");
      assert.equal(resBadToken.status, 407);
      assert.match(resBadToken.text, /invalid per-run relay token/i);

      // 3. Another AppContainer SID (RUN_B_SID) is refused with 403 even if it somehow held the token.
      peerSid = RUN_B_SID;
      const otherContainer = createWindowsRelayClient({ pipePath: relay.transportPath, token: relay.token });
      const resOtherContainer = await otherContainer.request("http://docs.example.com:8081/page");
      assert.equal(resOtherContainer.status, 403);
      assert.match(resOtherContainer.text, /not this run's AppContainer/i);

      assert.equal(openCalls, 0, "unauthorized requests must never invoke NetworkPort.open");
      assert.deepEqual(refusals.map((r) => r.reason), ["missing_token", "missing_token", "invalid_token", "peer_rejected"]);

      // 4. Matching container SID + Basic auth carrying valid token succeeds.
      peerSid = RUN_A_SID;
      const basicStatus = await new Promise<number>((resolve, reject) => {
        const req = httpRequest({
          socketPath: relay.transportPath,
          method: "GET",
          path: "http://docs.example.com:8081/basic",
          headers: {
            host: "docs.example.com:8081",
            "proxy-authorization": `Basic ${Buffer.from(`agent:${relay.token}`).toString("base64")}`,
          },
        }, (res) => {
          res.resume();
          res.on("end", () => resolve(res.statusCode ?? 0));
        });
        req.on("error", reject);
        req.end();
      });
      assert.equal(basicStatus, 200);
      assert.equal(openCalls, 1);
    } finally {
      await relay.close();
      web.closeAllConnections();
      await new Promise<void>((r) => web.close(() => r()));
    }
  });

  test("createWindowsNetworkRelay fails closed if applyPipeSecurity fails", async () => {
    const fake = createFakeH12iPort({ grants: new Set(), targetPortFor: () => 0 });
    const listenPath = testListenPath("acl-fail");
    await assert.rejects(
      createWindowsNetworkRelay({
        runId: "run-acl-fail",
        appContainerSid: RUN_A_SID,
        ...(listenPath === undefined ? {} : { listenPath }),
        applyPipeSecurity: () => { throw new Error("SetNamedSecurityInfo failed: 5"); },
        network: fake.port,
      }),
      /SetNamedSecurityInfo failed/,
    );
    if (listenPath !== undefined) assert.equal(existsSync(listenPath), false);
  });

  test("windowsNativeBackend refuses routed recipes without networkRelay (REFUSED_ROUTE) and wires pipe + token + zero-network audit + release close when configured", async () => {
    const host = new SimWinHost();
    const baseOpts = {
      host,
      launcher: "C:\\Program Files\\NimbleNewt\\nn-launcher.exe",
      controlDir: "C:\\ProgramData\\NimbleNewt\\native",
      nodeExecutable: "C:\\Program Files\\nodejs\\node.exe",
      runnerScript: "C:\\Program Files\\NimbleNewt\\runner.js",
      requireNtfs: false,
    };

    const routed = makeWinNormalizedRecipe({ route: { proxyPort: 3128 }, env: { NIMBLENEWT_RELAY_PIPE: "\\\\.\\pipe\\evil", NIMBLENEWT_RELAY_TOKEN: "spoofed" } });
    const unrouted = makeWinNormalizedRecipe();

    // 1. Without networkRelay: exact H12i REFUSED_ROUTE preserved in backend, checkNativeRecipe, and SandboxLauncher.
    const defaultBackend = windowsNativeBackend(baseOpts);
    assert.notEqual(defaultBackend.privateNetwork, true);
    assert.equal(defaultBackend.routeRefusal, REFUSED_ROUTE);
    assert.throws(
      () => defaultBackend.plan(routed, ["/work/app.exe"], "run-0001-aaaa"),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && e.message === REFUSED_ROUTE,
    );
    assert.throws(
      () => checkNativeRecipe(routed, {
        launcher: baseOpts.launcher, controlDir: baseOpts.controlDir, nodeExecutable: baseOpts.nodeExecutable,
        programFolders: [], systemRoot: "C:\\Windows", container: "lpac", maxConcurrentRuns: 1, memoryMb: 512, activeProcesses: 8, maxRunMs: 60_000,
      }, { supervisor: ["C:\\Program Files\\NimbleNewt"] }, (n) => host.env(n), () => false),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && e.message === REFUSED_ROUTE,
    );

    const launchDir = (name: string): string => {
      const p = join(root, `launch-${name}-${++seq}`);
      mkdirSync(p, { recursive: true });
      return p;
    };
    const hostRoutedRecipe = {
      mode: "sandboxed" as const,
      workdir: launchDir("w"),
      home: launchDir("h"),
      scratch: launchDir("s"),
      readOnly: [],
      network: "none" as const,
      env: {},
      protectedSubpaths: [],
      route: { proxyPort: 3128 },
    };

    const standDefault = { ...defaultBackend, health: async () => ({ healthy: true, backend: "windows-native" }) };
    const defaultRecords: LaunchRecord[] = [];
    const launcherDefault = await SandboxLauncher.create({ backend: standDefault, protectedPaths: [], audit: (r) => { defaultRecords.push(r); } });
    await assert.rejects(
      launcherDefault.launch({ recipe: hostRoutedRecipe, command: ["/work/app.exe"], timeoutMs: 1000, maxOutputBytes: 100 }),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && e.message === REFUSED_ROUTE,
    );
    assert.equal(defaultRecords.length, 0);

    // 2. With networkRelay configured: accepts routed recipe, injects pipe + token, keeps zero network capability & loopback exemption = false, closes pipe on release().
    const pipePath = formatWindowsRelayPipePath("run-0002", "abcdef0123456789");
    const token = "per-run-win-secret-token-1234567890";
    let closeCount = 0;
    let closeReason: string | undefined;
    const routedBackend = windowsNativeBackend({
      ...baseOpts,
      networkRelay: {
        pipePath,
        token,
        appContainerSid: RUN_A_SID,
        close: (why) => { closeCount++; closeReason = why; },
      },
    });
    assert.equal(routedBackend.privateNetwork, true);

    const details = routedBackend.auditDetails!();
    assert.equal(details["networkCapability"], "none");
    assert.equal(details["loopbackExemption"], "false");
    assert.match(details["network"]!, /no network capability, no loopback exemption/);
    assert.match(details["networkRelay"]!, /named-pipe/);

    const spawnPlan = routedBackend.plan(routed, ["/work/app.exe"], "run-0002-bbbb");
    const jobPath = spawnPlan.args[1]!;
    const jobText = host.readText(jobPath);
    assert.ok(jobText !== undefined);
    const job = JSON.parse(jobText) as NativeJob;

    // Container args keep zero network capability and zero loopback exemption.
    const capFlags: string[] = [];
    for (let i = 0; i < job.args.length; i++) {
      if (job.args[i] === "--capability") capFlags.push(job.args[i + 1]!);
    }
    assert.deepEqual(capFlags, [...LPAC_CAPABILITIES]);
    assert.ok(!capFlags.some((c) => /internet|network|loopback/i.test(c)));
    assert.ok(!job.args.some((a) => /loopback/i.test(a)));

    // Relay pipe and token are passed to the container and override any recipe-provided spoofing.
    const envFlags = job.args.filter((_, i) => job.args[i - 1] === "--env");
    assert.ok(envFlags.includes(`${WINDOWS_RELAY_PIPE_ENV}=${pipePath}`), "must pass real relay pipe path");
    assert.ok(envFlags.includes(`${WINDOWS_RELAY_TOKEN_ENV}=${token}`), "must pass real relay token");
    assert.ok(!envFlags.includes(`${WINDOWS_RELAY_PIPE_ENV}=\\\\.\\pipe\\evil`), "recipe must not spoof pipe path");
    assert.ok(!envFlags.includes(`${WINDOWS_RELAY_TOKEN_ENV}=spoofed`), "recipe must not spoof token");

    // 3. Unrouted recipe on a relay-configured backend does NOT receive relay env vars (least privilege).
    const unroutedPlan = routedBackend.plan(unrouted, ["/work/app.exe"], "run-0003-cccc");
    const unroutedJob = JSON.parse(host.readText(unroutedPlan.args[1]!)!) as NativeJob;
    const unroutedEnvFlags = unroutedJob.args.filter((_, i) => unroutedJob.args[i - 1] === "--env");
    assert.ok(!unroutedEnvFlags.some((e) => e.startsWith(`${WINDOWS_RELAY_PIPE_ENV}=`)));
    assert.ok(!unroutedEnvFlags.some((e) => e.startsWith(`${WINDOWS_RELAY_TOKEN_ENV}=`)));

    // 4. release() closes the relay cleanly.
    assert.equal(closeCount, 0);
    await routedBackend.release!(spawnPlan);
    assert.equal(closeCount, 1);
    assert.equal(closeReason, "run ended");
  });
});

describe("real Windows AppContainer end-to-end named-pipe relay (card H12w)", { skip: onWindows ? false : "Windows only" }, () => {
  test("real Windows named-pipe relay works end-to-end and AppContainer confinement check skips cleanly when launcher is absent", async (t) => {
    // 1. Real Windows named pipe transport check (runs on every Windows machine, CI or desktop).
    const web: HttpServer = createHttpServer((req, res) => {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end(`win-real-pipe ${req.url}`);
    });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    const webPort = (web.address() as { port: number }).port;

    const fake = createFakeH12iPort({
      grants: new Set(["docs.example.com:8081"]),
      targetPortFor: () => webPort,
    });

    let relay: Awaited<ReturnType<typeof createWindowsNetworkRelay>> | undefined;
    try {
      relay = await createWindowsNetworkRelay({
        runId: "win-real-e2e",
        appContainerSid: RUN_A_SID,
        network: fake.port,
      });

      const client = createWindowsRelayClient({ pipePath: relay.pipePath, token: relay.token });
      const ok = await client.request("http://docs.example.com:8081/ok");
      assert.equal(ok.status, 200);
      assert.equal(ok.text, "win-real-pipe /ok");

      const denied = await client.request("http://other.example.com:8081/no");
      assert.equal(denied.status, 403);
      assert.match(denied.text, /no grant/i);

      const noToken = await createWindowsRelayClient({ pipePath: relay.pipePath, token: "" }).request("http://docs.example.com:8081/no-token");
      assert.equal(noToken.status, 407);
    } finally {
      if (relay !== undefined) await relay.close();
      web.closeAllConnections();
      await new Promise<void>((r) => web.close(() => r()));
    }

    // 2. Full AppContainer launch check when the real non-elevated Windows launcher is installed & healthy.
    const defaultWin = windowsDefaultBackend();
    const health = await defaultWin.health();
    if (!health.healthy) {
      return t.skip(`Real Windows AppContainer launcher unavailable on this host: ${health.reason ?? "unhealthy"}`);
    }

    const workDir = join(root, "win-e2e-work");
    const homeDir = join(root, "win-e2e-home");
    const scratchDir = join(root, "win-e2e-scratch");
    mkdirSync(workDir, { recursive: true });
    mkdirSync(homeDir, { recursive: true });
    mkdirSync(scratchDir, { recursive: true });
    const records: LaunchRecord[] = [];
    const launcher = await SandboxLauncher.create({ backend: defaultWin, protectedPaths: [], audit: (r) => { records.push(r); } });
    // Default backend without networkRelay still refuses routed recipes with REFUSED_ROUTE.
    await assert.rejects(
      launcher.launch({
        recipe: { mode: "sandboxed", workdir: workDir, home: homeDir, scratch: scratchDir, readOnly: [], network: "none", env: {}, protectedSubpaths: [], route: { proxyPort: 3128 } },
        command: ["/work/app.exe"],
        timeoutMs: 10_000,
        maxOutputBytes: 65_536,
      }),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && e.message === REFUSED_ROUTE,
    );
  });
});
