import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { createServer as createHttpServer, request as httpRequest, type Server as HttpServer } from "node:http";
import { connect as netConnect, createServer as createNetServer, type Server as NetServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import type { NetworkPipe, NetworkPort } from "../host/process.js";
import { SandboxError } from "./errors.js";
import { SandboxLauncher, type LaunchRecord } from "./launcher.js";
import {
  createMacOsNetworkRelay,
  createMacOsRelayClient,
  createProcessTreeAuthorizer,
  MACOS_RELAY_SOCKET_ENV,
  MACOS_RELAY_TOKEN_ENV,
  MACOS_UNIX_SOCKET_MAX_BYTES,
  type MacOsRelayRefusalEvent,
} from "./macos-network-relay.js";
import { normalizeRecipe, type SandboxRecipe } from "./recipe.js";
import { profileFor, SEATBELT_REFUSED_ROUTE, seatbeltBackend } from "./seatbelt.js";

const onMac = process.platform === "darwin";
const onWin = process.platform === "win32";
// On macOS, os.tmpdir() (/var/folders/.../T -> /private/var/folders/.../T) is ~57 bytes, which leaves
// too little headroom under macOS's 103-byte sockaddr_un.sun_path limit. Use /tmp (/private/tmp) on POSIX.
const tempBase = onWin ? tmpdir() : "/tmp";
const root = realpathSync(mkdtempSync(join(tempBase, "h12v-")));
after(() => rmSync(root, { recursive: true, force: true }));

let dirSeq = 0;
function makeDir(prefix: string): string {
  const p = join(root, `${prefix}-${++dirSeq}`);
  mkdirSync(p, { recursive: true, mode: 0o700 });
  return p;
}

function makeRecipe(extra: Partial<SandboxRecipe> = {}): SandboxRecipe {
  return {
    mode: "sandboxed",
    workdir: makeDir("work"),
    home: makeDir("home"),
    scratch: makeDir("scratch"),
    readOnly: [],
    network: "none",
    env: {},
    protectedSubpaths: [".git"],
    ...extra,
  };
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

describe("macOS Seatbelt Unix-socket network relay (card H12v)", () => {
  test("granted destinations succeed (HTTP + CONNECT), Proxy-Authorization is stripped, and ungranted/private/metadata destinations get H12i refusals and log records", { skip: onWin ? "Unix domain sockets are POSIX-only" : false }, async () => {
    const seenHeaders: Array<Record<string, string | string[] | undefined>> = [];
    const web: HttpServer = createHttpServer((req, res) => {
      seenHeaders.push({ ...req.headers });
      res.writeHead(200, { "content-type": "text/plain" });
      res.end(`served ${req.url} for ${req.headers.host}`);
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

    const runDir = makeDir("run-granted");
    let relay: Awaited<ReturnType<typeof createMacOsNetworkRelay>> | undefined;
    try {
      relay = await createMacOsNetworkRelay({ runDir, network: fake.port });
      // Socket exists with mode 0600.
      const st = lstatSync(relay.socketPath);
      assert.equal(st.isSocket(), true);
      assert.equal(st.mode & 0o777, 0o600);

      const client = createMacOsRelayClient({ socketPath: relay.socketPath, token: relay.token });

      // 1. Granted plain HTTP request succeeds and strips Proxy-Authorization before upstream.
      const okRes = await client.request("http://docs.example.com:8081/page");
      assert.equal(okRes.status, 200);
      assert.equal(okRes.text, "served /page for docs.example.com:8081");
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
      if (relay !== undefined) {
        await relay.close();
        assert.equal(relay.closed, true);
        assert.equal(existsSync(relay.socketPath), false, "socket must be removed when the run ends");
        // Idempotent second close.
        await relay.close();
      }
      for (const s of echoSockets) s.destroy();
      web.closeAllConnections();
      await new Promise<void>((r) => web.close(() => r()));
      await new Promise<void>((r) => echo.close(() => r()));
    }
  });

  test("unauthorized process (missing token, wrong token, or outside-sandbox peer) is refused without reaching NetworkPort.open", { skip: onWin ? "Unix domain sockets are POSIX-only" : false }, async () => {
    const web: HttpServer = createHttpServer((_req, res) => { res.end("ok"); });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    const webPort = (web.address() as { port: number }).port;

    let openCalls = 0;
    const fake = createFakeH12iPort({
      grants: new Set(["docs.example.com:8081"]),
      targetPortFor: () => webPort,
    });
    const countedPort: NetworkPort = {
      open: (t, e) => { openCalls++; return fake.port.open(t, e); },
      closeAll: (w) => fake.port.closeAll(w),
    };

    const refusals: MacOsRelayRefusalEvent[] = [];
    const runDir = makeDir("run-auth");
    let relay: Awaited<ReturnType<typeof createMacOsNetworkRelay>> | undefined;
    try {
      relay = await createMacOsNetworkRelay({
        runDir,
        network: countedPort,
        onRefusal: (ev) => refusals.push(ev),
      });
      // 1. Missing token (HTTP + CONNECT) -> 407 Proxy Authentication Required.
      const noTokenClient = createMacOsRelayClient({ socketPath: relay.socketPath, token: "" });
      const resNoToken = await noTokenClient.request("http://docs.example.com:8081/page");
      assert.equal(resNoToken.status, 407);
      assert.match(resNoToken.text, /missing per-run relay token/i);

      const connNoToken = await noTokenClient.connect("docs.example.com", 8081);
      assert.equal(connNoToken.status, 407);

      // 2. Wrong token -> 407 Proxy Authentication Required.
      const badTokenClient = createMacOsRelayClient({ socketPath: relay.socketPath, token: "wrong-token-value-12345" });
      const resBadToken = await badTokenClient.request("http://docs.example.com:8081/page");
      assert.equal(resBadToken.status, 407);
      assert.match(resBadToken.text, /invalid per-run relay token/i);

      assert.equal(openCalls, 0, "unauthorized requests must never invoke NetworkPort.open");
      assert.deepEqual(refusals.map((r) => r.reason), ["missing_token", "missing_token", "invalid_token"]);

      // 3. Basic auth carrying the valid token works for clients that use Basic proxy auth.
      const { socketPath: activeSocketPath, token: activeToken } = relay;
      const basicStatus = await new Promise<number>((resolve, reject) => {
        const req = httpRequest({
          socketPath: activeSocketPath,
          method: "GET",
          path: "http://docs.example.com:8081/basic",
          headers: {
            host: "docs.example.com:8081",
            "proxy-authorization": `Basic ${Buffer.from(`agent:${activeToken}`).toString("base64")}`,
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
      if (relay !== undefined) await relay.close();
      web.closeAllConnections();
      await new Promise<void>((r) => web.close(() => r()));
    }
  });

  test("peer process-tree authorizer rejects connections from outside the sandbox even if they somehow hold the token", { skip: onWin ? "Unix domain sockets are POSIX-only" : false }, async () => {
    const web: HttpServer = createHttpServer((_req, res) => { res.end("ok"); });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    const webPort = (web.address() as { port: number }).port;

    let openCalls = 0;
    const fake = createFakeH12iPort({ grants: new Set(["docs.example.com:8081"]), targetPortFor: () => webPort });
    const countedPort: NetworkPort = {
      open: (t, e) => { openCalls++; return fake.port.open(t, e); },
      closeAll: (w) => fake.port.closeAll(w),
    };

    let currentPeerPid: number | undefined = 9999; // outside sandbox
    const authorizePeer = createProcessTreeAuthorizer({
      rootPid: 4000,
      getPeerPid: () => currentPeerPid,
      descendants: async () => [{ pid: 4001 }, { pid: 4002 }],
    });

    const refusals: MacOsRelayRefusalEvent[] = [];
    let relay: Awaited<ReturnType<typeof createMacOsNetworkRelay>> | undefined;
    try {
      relay = await createMacOsNetworkRelay({
        runDir: makeDir("run-peer"),
        network: countedPort,
        authorizePeer,
        onRefusal: (ev) => refusals.push(ev),
      });
      const client = createMacOsRelayClient({ socketPath: relay.socketPath, token: relay.token });

      // Outside process (PID 9999) is refused with 403 even with valid token.
      const outside = await client.request("http://docs.example.com:8081/page");
      assert.equal(outside.status, 403);
      assert.match(outside.text, /outside the sandbox/i);
      assert.equal(openCalls, 0);
      assert.equal(refusals.at(-1)?.reason, "peer_rejected");

      // Descendant process (PID 4002) is allowed.
      currentPeerPid = 4002;
      const inside = await client.request("http://docs.example.com:8081/page");
      assert.equal(inside.status, 200);
      assert.equal(openCalls, 1);
    } finally {
      if (relay !== undefined) await relay.close();
      web.closeAllConnections();
      await new Promise<void>((r) => web.close(() => r()));
    }
  });

  test("validates runDir and socket path (rejects symlinks and paths exceeding macOS sun_path limit)", async () => {
    const fake = createFakeH12iPort({ grants: new Set(), targetPortFor: () => 0 });
    const targetDir = makeDir("real-dir");
    const linkDir = join(root, "link-dir");
    symlinkSync(targetDir, linkDir);

    await assert.rejects(
      createMacOsNetworkRelay({ runDir: linkDir, network: fake.port }),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && /symbolic link/i.test(e.message),
    );

    const longName = `${"a".repeat(Math.max(10, MACOS_UNIX_SOCKET_MAX_BYTES - targetDir.length + 5))}.sock`;
    await assert.rejects(
      createMacOsNetworkRelay({ runDir: targetDir, socketName: longName, network: fake.port }),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && /103 bytes|plain filename/i.test(e.message),
    );
  });

  test("Seatbelt profile refuses routed recipes without relay (SEATBELT_REFUSED_ROUTE) and allows only exact literal socket path when configured", async () => {
    const routed = normalizeRecipe(makeRecipe({ route: { proxyPort: 3128 } }), []);
    const unrouted = normalizeRecipe(makeRecipe(), []);

    // 1. Without networkRelay: backend refuses routed recipes via launcher AND direct plan().
    const defaultSeatbelt = seatbeltBackend();
    assert.notEqual(defaultSeatbelt.privateNetwork, true);
    assert.equal(defaultSeatbelt.routeRefusal, SEATBELT_REFUSED_ROUTE);
    assert.throws(
      () => defaultSeatbelt.plan(routed, ["/bin/echo", "hi"]),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && e.message === SEATBELT_REFUSED_ROUTE,
    );
    const defaultProfile = profileFor(routed);
    assert.ok(defaultProfile.includes("(deny network*)"));
    assert.ok(!defaultProfile.includes("allow network-outbound"));

    // Launcher refusal check with default seatbeltBackend.
    const standDefault = { ...defaultSeatbelt, health: async () => ({ healthy: true, backend: "seatbelt" }) };
    const records: LaunchRecord[] = [];
    const launcherDefault = await SandboxLauncher.create({ backend: standDefault, protectedPaths: [], audit: (r) => { records.push(r); } });
    await assert.rejects(
      launcherDefault.launch({ recipe: makeRecipe({ route: { proxyPort: 3128 } }), command: ["/bin/true"], timeoutMs: 1000, maxOutputBytes: 100 }),
      (e: unknown) => e instanceof SandboxError && e.code === "invalid_recipe" && e.message === SEATBELT_REFUSED_ROUTE,
    );
    assert.equal(records.length, 0);

    // 2. With networkRelay configured: allows ONLY the exact parameterized Unix-socket path after (deny network*).
    // Windows filenames cannot contain '"' or '*', so use the same injection shape with single quotes there (as in seatbelt.test.ts).
    const evilDir = makeDir(onWin ? "s') (allow net) ('x" : 's") (allow network*) ("x');
    const socketPath = join(evilDir, "r.sock");
    const token = "per-run-secret-token-abcdef";
    const routedSeatbelt = seatbeltBackend({ networkRelay: { socketPath, token } });
    assert.equal(routedSeatbelt.privateNetwork, true);

    const plan = routedSeatbelt.plan(routed, ["/bin/echo", "hi"]);
    const profileIdx = plan.args.indexOf("-p");
    assert.ok(profileIdx >= 0);
    const profile = plan.args[profileIdx + 1]!;
    assert.ok(!profile.includes(socketPath), "socket path must be parameterized via -D, never interpolated into the profile");
    assert.ok(!profile.includes(onWin ? "allow net)" : "allow network*)"), "evil socket path must not inject SBPL rules");
    const denyIdx = profile.indexOf("(deny network*)");
    const allowRule = '(allow network-outbound (remote unix-socket (path-literal (param "RELAY_SOCK"))))';
    const allowIdx = profile.indexOf(allowRule);
    assert.ok(denyIdx >= 0 && allowIdx > denyIdx, "Unix-socket allow rule must appear after (deny network*)");

    const defined = plan.args.filter((_, i) => plan.args[i - 1] === "-D");
    assert.ok(defined.includes(`RELAY_SOCK=${socketPath}`));
    assert.equal(plan.env[MACOS_RELAY_SOCKET_ENV], socketPath);
    assert.equal(plan.env[MACOS_RELAY_TOKEN_ENV], token);

    // 3. Unrouted recipe on a relay-configured backend still gets NO network allow rule and NO relay env vars.
    const unroutedPlan = routedSeatbelt.plan(unrouted, ["/bin/echo", "hi"]);
    const unroutedProfile = unroutedPlan.args[unroutedPlan.args.indexOf("-p") + 1]!;
    assert.ok(unroutedProfile.includes("(deny network*)"));
    assert.ok(!unroutedProfile.includes("RELAY_SOCK"));
    assert.equal(unroutedPlan.env[MACOS_RELAY_SOCKET_ENV], undefined);
    assert.equal(unroutedPlan.env[MACOS_RELAY_TOKEN_ENV], undefined);
  });
});

describe("real macOS Seatbelt end-to-end network relay (card H12v)", { skip: onMac ? false : "macOS only" }, () => {
  test("Seatbelt-confined process reaches granted destination through Unix-socket relay, is refused ungranted, cannot reach loopback directly, and outside process without token is refused", async (t) => {
    const web: HttpServer = createHttpServer((req, res) => {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end(`mac-served ${req.url}`);
    });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    const webPort = (web.address() as { port: number }).port;

    const fake = createFakeH12iPort({
      grants: new Set(["docs.example.com:8081"]),
      targetPortFor: () => webPort,
    });
    const r = makeRecipe({ route: { proxyPort: 3128 } });
    let relay: Awaited<ReturnType<typeof createMacOsNetworkRelay>> | undefined;

    try {
      relay = await createMacOsNetworkRelay({ runDir: r.scratch, socketName: "r.sock", network: fake.port });
      const backend = seatbeltBackend({ networkRelay: relay.seatbeltConfig });
      const launcher = await SandboxLauncher.create({ backend, protectedPaths: [], audit: () => undefined });
      if (!launcher.capacity.available) return t.skip(`Seatbelt unusable: ${launcher.capacity.reason}`);

      // Outside process (same user, no token) is refused by the relay.
      const outsideRes = await createMacOsRelayClient({ socketPath: relay.socketPath, token: "" }).request("http://docs.example.com:8081/outside");
      assert.equal(outsideRes.status, 407);

      // Confined process uses curl --unix-socket (available at /usr/bin/curl on macOS) with --request-target
      // so curl sends an absolute http:// proxy request-target rather than an origin-form path.
      const script = [
        `ok=$(/usr/bin/curl -sS --unix-socket "$${MACOS_RELAY_SOCKET_ENV}" --request-target "http://docs.example.com:8081/mac-ok" -H "Proxy-Authorization: Bearer $${MACOS_RELAY_TOKEN_ENV}" -w "\\n%{http_code}" http://docs.example.com:8081/mac-ok)`,
        `denied=$(/usr/bin/curl -sS --unix-socket "$${MACOS_RELAY_SOCKET_ENV}" --request-target "http://other.example.com:8081/mac-denied" -H "Proxy-Authorization: Bearer $${MACOS_RELAY_TOKEN_ENV}" -w "\\n%{http_code}" http://other.example.com:8081/mac-denied)`,
        `direct=$(/usr/bin/nc -z -w 2 127.0.0.1 ${webPort} >/dev/null 2>&1 && echo DIRECT_OK || echo DIRECT_DENIED)`,
        `echo "OK=$ok"`,
        `echo "DENIED=$denied"`,
        `echo "DIRECT=$direct"`,
      ].join("\n");

      const run = await launcher.launch({ recipe: r, command: ["/bin/sh", "-c", script], timeoutMs: 30_000, maxOutputBytes: 1_000_000 });
      const res = await run.result;
      assert.equal(res.exitCode, 0, res.stderr + res.stdout);
      assert.match(res.stdout, /OK=mac-served \/mac-ok\n200/);
      assert.match(res.stdout, /DENIED=.*no grant.*\n403/i);
      assert.match(res.stdout, /DIRECT=DIRECT_DENIED/);
    } finally {
      if (relay !== undefined) {
        await relay.close();
        assert.equal(existsSync(relay.socketPath), false);
      }
      web.closeAllConnections();
      await new Promise<void>((r) => web.close(() => r()));
    }
  });
});
