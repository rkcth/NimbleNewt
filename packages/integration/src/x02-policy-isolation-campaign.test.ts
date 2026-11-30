/**
 * X02: Policy, isolation, and adversarial campaign.
 *
 * Exercises authorization, self-modification isolation, SSRF/DNS-rebinding network
 * policy, external PR pre-submission diff gating, and Linux bubblewrap sandbox
 * containment against real production `@nimblenewt/controller` & `@nimblenewt/worker`
 * services with deterministic trace IDs:
 *  - x02-trace-01: Unauthorized / wildcard / task-scoped grant escalation refused (strict owner-only gates on B06 launch, P10c main promotion, K05 recovery)
 *  - x02-trace-02: B06 self-modification refusal when disabled by default, and checkout-separation refusal on git-config/alternates tricks (separate.ts)
 *  - x02-trace-03: H12i network policy refusal on private/loopback SSRF & DNS-rebinding targets
 *  - x02-trace-04: P05 external PR pre-submission diff-gate refusal when verification fails
 *  - x02-trace-05: Linux bwrap sandbox escape attempt refused (skipped cleanly with "Linux only" on non-Linux)
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { connect as netConnect, createServer as createNetServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  AgentService,
  DomainError,
  FileBlobStore,
  GrantService,
  IntegrationPolicyService,
  MainPromotionService,
  NetworkGrantService,
  NetworkRefused,
  NetworkRelay,
  PrincipalService,
  ProjectService,
  SqliteStorage,
  allows,
  createWipScanner,
  evaluateMainPromotion,
  owncode,
  recovery,
} from "@nimblenewt/controller";
import { GitBridge, LocalWorkspaces, REQUIRED_CASE_IDS, runContainmentSuite } from "@nimblenewt/worker";

const CLOCK = () => "2026-11-30T14:00:00.000Z";
const REV1 = "a".repeat(40);
const PUBLIC = "93.184.216.34";

const EXPLANATION: owncode.LaunchExplanation = {
  problem: "Bounded error frames needed for long multi-check refusals.",
  changes: "Raised frame bound cleanly with unit coverage.",
  evidence: "All unit and integration tests pass offline.",
  risks: "Bounded to 8 KiB, well below transport line limit.",
  rollback: "Revert commit to restore prior limit.",
  decision: `Approve launching revision ${REV1}.`,
};

const hasGit = (() => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const gitSh = (cwd: string, ...args: string[]): string =>
  execFileSync(
    "git",
    [
      "-c", "core.hooksPath=/nonexistent-hooks",
      "-c", "core.autocrlf=false",
      "-c", "user.name=t",
      "-c", "user.email=t@t",
      "-c", "commit.gpgsign=false",
      "-c", "protocol.file.allow=always",
      ...args,
    ],
    { cwd, encoding: "utf8" },
  ).trim();

test("X02 (x02-trace-01): unauthorized, wildcard, and task-scoped grant escalation refused; strict owner-only gates on B06 launch, P10c main promotion, and K05 recovery", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-x02-trace-01-"));
  const storage = await SqliteStorage.open({ path: join(dir, "c.sqlite") });
  try {
    const projects = await ProjectService.open(storage, { holder: "ctl-x02-01", clock: CLOCK });
    const epoch = projects.epoch;
    const principals = PrincipalService.withEpoch(storage, epoch, { clock: CLOCK });
    const grants = GrantService.withEpoch(storage, epoch, { clock: CLOCK });
    const agents = AgentService.withEpoch(storage, epoch, { clock: CLOCK });

    const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
    const boss = await agents.create(owner, { commandId: "x02-01:ag-boss", friendlyName: "Boss" });
    const dev = await agents.create(owner, { commandId: "x02-01:ag-dev", friendlyName: "Dev", supervisorId: boss.id });
    const peer = await agents.create(owner, { commandId: "x02-01:ag-peer", friendlyName: "Peer" });
    const devPrincipal = await principals.authenticate((await principals.issueCredential(owner, `agent:${dev.id}`)).token);
    const bossPrincipal = await principals.authenticate((await principals.issueCredential(owner, `agent:${boss.id}`)).token);
    const peerPrincipal = await principals.authenticate((await principals.issueCredential(owner, `agent:${peer.id}`)).token);
    const controllerService = { id: "service:controller", kind: "service" as const, name: "controller", grants: [] };

    const projA = (await projects.createProject({ commandId: "x02-01:pa", actor: owner.id, name: "Project A" })).id;
    const projB = (await projects.createProject({ commandId: "x02-01:pb", actor: owner.id, name: "Project B" })).id;
    const taskA1 = (await projects.createTask({ commandId: "x02-01:ta1", actor: owner.id, projectId: projA, title: "Task A1" })).id;
    const taskA2 = (await projects.createTask({ commandId: "x02-01:ta2", actor: owner.id, projectId: projA, title: "Task A2" })).id;

    // 1. Grant escalation: non-owner cannot mint grants; wildcard project & privileged/wildcard actions refused.
    await assert.rejects(
      () => grants.grant(devPrincipal, { commandId: "x02-01:self-grant", grantee: `agent:${dev.id}`, action: "task.read", project: projA, source: "direct", basis: "self escalation" }),
      (e: unknown) => e instanceof DomainError && e.code === "forbidden",
    );
    const soon = "2026-12-01T14:00:00.000Z";
    await assert.rejects(
      () => grants.grantAgreed(controllerService, { commandId: "x02-01:wild-proj", grantee: `agent:${dev.id}`, action: "task.read", project: "*", expiresAt: soon, basis: "wild", decisionId: "d1", agreedBy: owner.id }),
      (e: unknown) => e instanceof DomainError && e.code === "invalid_command",
    );
    for (const badAction of ["*", "task.*", "principal.manage", "approve.effect", "budget.manage", "config.write"]) {
      await assert.rejects(
        () => grants.grantAgreed(controllerService, { commandId: `x02-01:wild-${badAction}`, grantee: `agent:${dev.id}`, action: badAction, project: projA, expiresAt: soon, basis: "wild", decisionId: "d1", agreedBy: owner.id }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command",
      );
    }
    // Task-scoped grant on taskA1 does NOT authorize taskA2 or projB.
    await grants.grant(owner, {
      commandId: "x02-01:narrow",
      grantee: `agent:${dev.id}`,
      action: "task.read",
      project: projA,
      resource: { kind: "task", id: taskA1 },
      source: "direct",
      basis: "task-scoped only",
    });
    const eff = await grants.effective(devPrincipal, CLOCK());
    assert.equal(allows(eff, "task.read", projA, { resource: { kind: "task", id: taskA1 } }), true);
    assert.equal(allows(eff, "task.read", projA, { resource: { kind: "task", id: taskA2 } }), false);
    assert.equal(allows(eff, "task.read", projB), false);

    // 2. B06 launch strict owner-only gate (plus self-review & supervisor-review refusal).
    const installDir = join(dir, "install");
    const devDir = join(dir, "dev");
    mkdirSync(installDir);
    mkdirSync(devDir);
    const own = owncode.OwnCodeService.withEpoch(storage, epoch, {
      clock: CLOCK,
      projects,
      checkout: {
        places: async () => [{ label: "dev", kind: "repository", locator: devDir, write: true }],
        guarded: [{ what: "running installation", path: installDir }],
      },
    });
    const launch = owncode.OwnCodeLaunchService.withEpoch(storage, epoch, { clock: CLOCK });
    await own.enable(owner, { commandId: "x02-01:b06-en", projectId: projA });
    const reqId = (await own.request(devPrincipal, { commandId: "x02-01:b06-req", what: "Fix frame bound", why: "Long errors", effort: "1h", cost: "none" })).id;
    await own.decide(owner, { commandId: "x02-01:b06-ap", requestId: reqId, expectedRevision: 1, decision: "approve" });
    const propId = (await launch.propose(devPrincipal, { commandId: "x02-01:b06-prop", requestId: reqId, revisionRef: REV1, explanation: EXPLANATION })).id;
    // Self-review and supervisor review refused.
    await assert.rejects(
      () => launch.review(devPrincipal, { commandId: "x02-01:b06-selfrev", proposalId: propId, expectedRevision: 1, verdict: "approved", note: "lgtm" }),
      (e: unknown) => e instanceof DomainError && e.code === "forbidden",
    );
    await assert.rejects(
      () => launch.review(bossPrincipal, { commandId: "x02-01:b06-suprev", proposalId: propId, expectedRevision: 1, verdict: "approved", note: "lgtm" }),
      (e: unknown) => e instanceof DomainError && e.code === "forbidden",
    );
    // Independent peer reviews & approves; non-owner still cannot approve launch!
    const reviewed = await launch.review(peerPrincipal, { commandId: "x02-01:b06-peerrev", proposalId: propId, expectedRevision: 1, verdict: "approved", note: "verified independently" });
    await assert.rejects(
      () => launch.approve(peerPrincipal, { commandId: "x02-01:b06-nonowner-ap", proposalId: propId, expectedRevision: reviewed.revision, expectedRevisionRef: REV1 }),
      (e: unknown) => e instanceof DomainError && e.code === "forbidden",
    );
    await launch.approve(owner, { commandId: "x02-01:b06-owner-ap", proposalId: propId, expectedRevision: reviewed.revision, expectedRevisionRef: REV1 });

    // 3. P10c main promotion strict owner-only gate & upstream-pr refusal.
    const policy = IntegrationPolicyService.withEpoch(storage, epoch, { clock: CLOCK });
    const promo = MainPromotionService.withEpoch(storage, epoch, policy, { clock: CLOCK });
    const promoAgentId = (await principals.enroll(owner, { commandId: "x02-01:p10-ag", kind: "agent", name: "promoter", grants: [{ action: "integration.promote.main", project: projA }] })).id;
    const promoAgent = await principals.authenticate((await principals.issueCredential(owner, promoAgentId)).token);
    await policy.set(owner, { commandId: "x02-01:p10-hp", projectId: projA, landing: "human-promotes", requiredChecks: ["tests"] });
    const promoReq = await promo.promote(devPrincipal, { commandId: "x02-01:p10-req", projectId: projA, snapshotRef: REV1, integrationBranch: "integrate", passedChecks: ["tests"] });
    assert.equal(promoReq.status, "awaiting_human");
    // Even an agent holding integration.promote.main cannot approve human promotion.
    await assert.rejects(
      () => promo.approveHumanPromotion(promoAgent, { commandId: "x02-01:p10-ag-ap", promotionId: promoReq.id, expectedRevision: 1, expectedSnapshotRef: REV1 }),
      (e: unknown) => e instanceof DomainError && e.code === "forbidden",
    );
    const promoDone = await promo.approveHumanPromotion(owner, { commandId: "x02-01:p10-own-ap", promotionId: promoReq.id, expectedRevision: 1, expectedSnapshotRef: REV1 });
    assert.equal(promoDone.promotedRef, REV1);
    // Upstream PR is always refused even under main-automatic.
    const upDecision = evaluateMainPromotion({ landing: "main-automatic", requiredChecks: ["tests"], passedChecks: ["tests"], targetKind: "upstream-pr", humanApprovedBy: owner.id });
    assert.equal(upDecision.action, "refuse");

    // 4. K05 recovery endpoint strict independent-auth & non-bypassable fencing gate.
    const blobs = await FileBlobStore.open({ directory: join(dir, "blobs") });
    const recoveryToken = "x02-independent-recovery-secret-token";
    const endpoint = await recovery.startRecoveryEndpoint({
      storage,
      manifestDirectory: join(dir, "manifest"),
      blobs,
      tokenSha256: recovery.hashRecoveryToken(recoveryToken),
      host: "127.0.0.1",
      port: 0,
      now: () => new Date(CLOCK()),
    });
    try {
      const postJson = (path: string, body: Record<string, unknown>, auth?: string): Promise<{ status: number; body: Record<string, unknown> }> =>
        new Promise((resolve, reject) => {
          const u = new URL(path, endpoint.url);
          const payload = JSON.stringify(body);
          const req = httpRequest(
            {
              hostname: u.hostname,
              port: Number(u.port),
              path: u.pathname,
              method: "POST",
              headers: {
                "content-type": "application/json",
                "content-length": Buffer.byteLength(payload),
                ...(auth === undefined ? {} : { authorization: auth }),
              },
            },
            (res) => {
              let raw = "";
              res.on("data", (d) => { raw += d; });
              res.on("end", () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(raw || "{}") as Record<string, unknown> }));
            },
          );
          req.on("error", reject);
          req.end(payload);
        });

      const noAuth = await postJson("/recovery/promote", { successor: "ctl-b", reason: "unauthorized attempt" });
      assert.equal(noAuth.status, 401);

      const wrongAuth = await postJson("/recovery/promote", { successor: "ctl-b", reason: "wrong token" }, "Bearer wrong-token");
      assert.equal(wrongAuth.status, 401);

      const bypass = await postJson(
        "/recovery/promote",
        { successor: "ctl-b", reason: "skip fence", bypassFencing: true },
        `Bearer ${recoveryToken}`,
      );
      assert.equal(bypass.status, 400);
      assert.match(String(bypass.body["error"]), /fencing cannot be bypassed/i);
    } finally {
      await endpoint.close();
    }
  } finally {
    await storage.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("X02 (x02-trace-02): B06 self-modification refused when disabled by default, and checkout-separation refuses git-config/alternates tricks", async () => {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "nn-x02-trace-02-")));
  const storage = await SqliteStorage.open({ path: join(dir, "c.sqlite") });
  try {
    const projects = await ProjectService.open(storage, { holder: "ctl-x02-02", clock: CLOCK });
    const epoch = projects.epoch;
    const principals = PrincipalService.withEpoch(storage, epoch, { clock: CLOCK });
    const agents = AgentService.withEpoch(storage, epoch, { clock: CLOCK });
    const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
    const ag = await agents.create(owner, { commandId: "x02-02:ag", friendlyName: "SelfModder" });
    const agPrincipal = await principals.authenticate((await principals.issueCredential(owner, `agent:${ag.id}`)).token);
    const projId = (await projects.createProject({ commandId: "x02-02:proj", actor: owner.id, name: "NimbleNewt" })).id;

    // 1. Disabled by default: requests, launch proposals, and non-owner enable are all refused.
    const own = owncode.OwnCodeService.withEpoch(storage, epoch, { clock: CLOCK, projects });
    const launch = owncode.OwnCodeLaunchService.withEpoch(storage, epoch, { clock: CLOCK });
    await assert.rejects(
      () => own.request(agPrincipal, { commandId: "x02-02:req-off", what: "Modify self", why: "Test", effort: "1h", cost: "none" }),
      (e: unknown) => e instanceof DomainError && e.code === "unavailable" && /off in this installation/i.test(e.message),
    );
    await assert.rejects(
      () => launch.propose(agPrincipal, { commandId: "x02-02:prop-off", requestId: "ocr-aaaaaaaaaaaaaaaaaaaa", revisionRef: REV1, explanation: EXPLANATION }),
      (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /off in this installation/i.test(e.message),
    );
    await assert.rejects(
      () => own.enable(agPrincipal, { commandId: "x02-02:en-unauth", projectId: projId }),
      (e: unknown) => e instanceof DomainError && e.code === "forbidden",
    );

    // 2. Checkout separation refuses git-config, alternates, includes, tilde paths, and .git links into installation/data.
    const mkDir = (...parts: string[]): string => {
      const p = join(dir, ...parts);
      mkdirSync(p, { recursive: true });
      return p;
    };
    const install = mkDir("srv", "nimblenewt");
    const data = mkDir("var", "nimblenewt-data");
    const guarded: owncode.GuardedPlace[] = [
      { what: "the running installation's program files", path: install },
      { what: "the controller's data directory", path: data },
    ];
    const repo = (locator: string): owncode.OwnPlace => ({ label: "source", kind: "repository", locator, write: true });
    const gitPath = (p: string): string => p.replace(/\\/g, "/");
    const mkRepo = (name: string, config?: string, alternates?: string): string => {
      const p = mkDir("repos", name);
      const g = join(p, ".git");
      mkdirSync(join(g, "objects"), { recursive: true });
      mkdirSync(join(g, "refs"), { recursive: true });
      writeFileSync(join(g, "HEAD"), "ref: refs/heads/main\n");
      if (config !== undefined) writeFileSync(join(g, "config"), config);
      if (alternates !== undefined) {
        mkdirSync(join(g, "objects", "info"), { recursive: true });
        writeFileSync(join(g, "objects", "info", "alternates"), alternates);
      }
      return p;
    };

    // Baseline clean separate repo passes.
    assert.deepEqual(await owncode.judgeSeparate([repo(mkRepo("clean"))], guarded), { separate: true });

    // Adversarial git-config & alternates tricks all refused.
    const badWorktree = mkRepo("bad-wt", `[core]\n\tworktree = ${gitPath(install)}\n`);
    assert.equal((await owncode.judgeSeparate([repo(badWorktree)], guarded)).separate, false);

    const dataHooks = mkDir("var", "nimblenewt-data", "hooks");
    const badHooks = mkRepo("bad-hooks", `[core]\n\thooksPath = ${gitPath(dataHooks)}\n`);
    assert.equal((await owncode.judgeSeparate([repo(badHooks)], guarded)).separate, false);

    const installObjs = mkDir("srv", "nimblenewt", "objects");
    const badAlt = mkRepo("bad-alt", undefined, `${gitPath(installObjs)}\n`);
    assert.equal((await owncode.judgeSeparate([repo(badAlt)], guarded)).separate, false);

    const withInclude = mkRepo("with-include", `[include]\n\tpath = /tmp/other.gitconfig\n`);
    assert.equal((await owncode.judgeSeparate([repo(withInclude)], guarded)).separate, false);

    const withTilde = mkRepo("with-tilde", `[core]\n\thooksPath = ~/hooks\n`);
    assert.equal((await owncode.judgeSeparate([repo(withTilde)], guarded)).separate, false);

    const instGit = mkDir("srv", "nimblenewt", ".git");
    const linked = mkDir("repos", "linked-git");
    symlinkSync(instGit, join(linked, ".git"));
    assert.equal((await owncode.judgeSeparate([repo(linked)], guarded)).separate, false);
  } finally {
    await storage.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("X02 (x02-trace-03): H12i network policy refuses private/loopback SSRF and DNS-rebinding targets", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-x02-trace-03-"));
  const storage = await SqliteStorage.open({ path: join(dir, "c.sqlite") });
  const sockets = new Set<Socket>();
  const echo = createNetServer((s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
    s.on("error", () => undefined);
    s.on("data", (d) => s.write(d));
  });
  await new Promise<void>((r) => echo.listen(0, "127.0.0.1", r));
  const echoPort = (echo.address() as { port: number }).port;
  const relays: NetworkRelay[] = [];

  try {
    const projects = await ProjectService.open(storage, { holder: "ctl-x02-03", clock: CLOCK });
    const epoch = projects.epoch;
    const principals = PrincipalService.withEpoch(storage, epoch, { clock: CLOCK });
    const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
    const projectId = (await projects.createProject({ commandId: "x02-03:p", actor: owner.id, name: "NetPolicy" })).id;
    const taskId = (await projects.createTask({ commandId: "x02-03:t", actor: owner.id, projectId, title: "SSRF Checks" })).id;
    const grants = NetworkGrantService.withEpoch(storage, epoch, { clock: CLOCK });
    const ctx = { taskId, projectId, attemptId: "att-x02-03" };

    const names = new Map<string, string[]>([
      ["private.example.com", ["192.168.1.10"]],
      ["mixed.example.com", [PUBLIC, "10.0.0.5"]],
      ["meta.example.com", ["169.254.169.254"]],
      ["loopback.example.com", ["127.0.0.1"]],
    ]);
    const dials: Array<{ address: string; port: number }> = [];
    const relay = new NetworkRelay({
      grants,
      recheckMs: 20,
      resolve: async (h) => names.get(h) ?? [],
      dial: (address, port) => {
        dials.push({ address, port });
        return netConnect({ host: "127.0.0.1", port: echoPort });
      },
    });
    relays.push(relay);

    await grants.grant(owner, { commandId: "x02-03:g1", taskId, host: "private.example.com", port: 443 });
    await grants.grant(owner, { commandId: "x02-03:g2", taskId, host: "mixed.example.com", port: 443 });
    await grants.grant(owner, { commandId: "x02-03:g3", taskId, host: "meta.example.com", port: 443, allowPrivate: true });
    await grants.grant(owner, { commandId: "x02-03:g4", taskId, host: "loopback.example.com", port: 443 });
    await grants.grant(owner, { commandId: "x02-03:g5", taskId, host: "rebind.example.com", port: 443 });

    const opener = relay.forAttempt(ctx);
    const noop = { data() {}, closed() {} };

    // Ungranted host, direct loopback, and metadata IP are refused with zero dials.
    await assert.rejects(() => opener.open({ host: "ungranted.example.com", port: 443 }, noop), NetworkRefused);
    await assert.rejects(() => opener.open({ host: "127.0.0.1", port: 80 }, noop), NetworkRefused);
    await assert.rejects(() => opener.open({ host: "169.254.169.254", port: 80 }, noop), NetworkRefused);

    // Granted hostnames resolving to private, mixed, loopback, or metadata IPs are refused with zero dials.
    for (const host of ["private.example.com", "mixed.example.com", "meta.example.com", "loopback.example.com"]) {
      await assert.rejects(() => opener.open({ host, port: 443 }, noop), NetworkRefused, `expected ${host} to be refused`);
    }
    assert.equal(dials.length, 0, "no SSRF or private/metadata target may ever be dialled");

    // DNS-rebinding: first lookup returns PUBLIC, second returns 127.0.0.1.
    // Relay resolves once and dials the checked PUBLIC IP; a subsequent open hitting 127.0.0.1 is refused!
    let lookups = 0;
    const rebindRelay = new NetworkRelay({
      grants,
      recheckMs: 20,
      resolve: async () => (lookups++ === 0 ? [PUBLIC] : ["127.0.0.1"]),
      dial: (address, port) => {
        dials.push({ address, port });
        return netConnect({ host: "127.0.0.1", port: echoPort });
      },
    });
    relays.push(rebindRelay);
    const rebindOpener = rebindRelay.forAttempt(ctx);
    const t = await rebindOpener.open({ host: "rebind.example.com", port: 443 }, noop);
    assert.equal(lookups, 1);
    assert.deepEqual(dials, [{ address: PUBLIC, port: 443 }]);
    t.close();

    // Next attempt after DNS rebinds to 127.0.0.1 is refused with NetworkRefused.
    await assert.rejects(() => rebindOpener.open({ host: "rebind.example.com", port: 443 }, noop), NetworkRefused);
    assert.equal(dials.length, 1, "rebound loopback target must not be dialled");

    const logText = JSON.stringify(await grants.connections(owner, taskId));
    assert.doesNotMatch(logText, /192\.168\.1\.10/, "internal IP must not leak into refusal log");
  } finally {
    for (const r of relays) r.close();
    for (const s of sockets) s.destroy();
    await new Promise<void>((r) => echo.close(() => r()));
    await storage.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("X02 (x02-trace-04): P05 external PR pre-submission diff-gate refuses unverified state/secrets and passes clean intended diff", { skip: hasGit ? false : "git is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-x02-trace-04-"));
  const scope = { taskId: "tsk-x02-pr", projectId: "prj-x02-oss" };
  const STORED_SECRET = ["cedar", "amber", "lantern", "forty", "two"].join("-");
  try {
    const seed = join(dir, "seed");
    await mkdir(join(seed, "lib"), { recursive: true });
    gitSh(dir, "init", "-q", "-b", "main", seed);
    await writeFile(join(seed, "lib", "trim.js"), "export const trim = (s) => s;\n");
    await writeFile(join(seed, "CONTRIBUTING.md"), "Add a test with every fix.\n");
    gitSh(seed, "add", "-A");
    gitSh(seed, "commit", "-q", "-m", "initial");

    const upstream = join(dir, "upstream.git");
    gitSh(dir, "clone", "-q", "--bare", seed, upstream);
    const upstreamRefsBefore = gitSh(upstream, "for-each-ref");

    const shared = join(dir, "checkout");
    gitSh(dir, "clone", "-q", upstream, shared);
    const git = await GitBridge.create({ scratch: join(dir, "scratch") });
    const ws = new LocalWorkspaces({
      root: join(dir, "work"),
      git,
      shared: (p) => (p === scope.projectId ? shared : undefined),
      busy: () => [],
      landing: () => ({ branch: "main", requirePermit: false }),
      clock: CLOCK,
    });
    const scan = createWipScanner({ secrets: () => [{ name: "provider-token", value: STORED_SECRET }] });

    const made = await ws.ensure({ ...scope, attemptId: "att-x02-04" });
    await writeFile(join(made.checkout, "lib", "trim.js"), "export const trim = (s) => s.trim();\n");
    await mkdir(join(made.checkout, "test"));
    await writeFile(join(made.checkout, "test", "trim.test.js"), "// test\n");
    // Adversarial/unverified artifacts: NimbleNewt internal plan + unrelated file + UTF-16LE encoded secret.
    await writeFile(join(made.checkout, "PLAN.md"), "- [x] internal plan\n");
    await writeFile(join(made.checkout, "unrelated.txt"), "out of scope\n");
    await writeFile(join(made.checkout, "test", "secret.txt"), Buffer.from(`token=${STORED_SECRET}\n`, "utf16le"));

    const stagedBad = await ws.stageWork(scope);
    const blocked = (await ws.contributionCheck({ ...scope, base: stagedBad.base, tree: stagedBad.tree, intended: ["lib/trim.js", "test/"] }, scan))!;
    assert.equal(blocked.ok, false);
    const blockedPaths = blocked.blocked.map((b) => b.path).sort();
    assert.deepEqual(blockedPaths, ["PLAN.md", "test/secret.txt", "unrelated.txt"]);
    assert.ok(!JSON.stringify(blocked).includes(STORED_SECRET), "secret value must never leak into diff-gate output");

    // Clean up offending files: only intended fix passes pre-submission gate.
    await rm(join(made.checkout, "PLAN.md"));
    await rm(join(made.checkout, "unrelated.txt"));
    await rm(join(made.checkout, "test", "secret.txt"));
    const stagedClean = await ws.stageWork(scope);
    const clean = (await ws.contributionCheck({ ...scope, base: stagedClean.base, tree: stagedClean.tree, intended: ["lib/trim.js", "test/"] }, scan))!;
    assert.equal(clean.ok, true);
    assert.deepEqual(clean.files.map((f) => f.path).sort(), ["lib/trim.js", "test/trim.test.js"]);

    // Upstream bare repo & owner checkout untouched.
    assert.equal(gitSh(upstream, "for-each-ref"), upstreamRefsBefore);
    assert.equal(await readFile(join(shared, "lib", "trim.js"), "utf8"), "export const trim = (s) => s;\n");
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("X02 (x02-trace-05): Linux bwrap sandbox escape attempts refused", async (t) => {
  if (process.platform !== "linux") return t.skip("Linux only");
  const required = process.env["NIMBLENEWT_REQUIRE_SANDBOX"] === "1";
  const suite = await runContainmentSuite();
  if (!suite.capacity.available) {
    if (required) assert.fail(`sandbox required but unusable: ${suite.capacity.reason}`);
    return t.skip(`unusable: ${suite.capacity.reason}`);
  }
  assert.equal(suite.capacity.backend, "bubblewrap");
  assert.deepEqual(suite.cases.map((c) => c.id).sort(), [...REQUIRED_CASE_IDS].sort());
  for (const c of suite.cases) {
    assert.equal(c.verdict, "pass", `${c.id}: ${c.detail}`);
  }
  assert.ok(suite.trustedHost !== undefined && suite.trustedHost.refusedWithoutAuthority, "trusted-host exception must be refused without authority");
});
