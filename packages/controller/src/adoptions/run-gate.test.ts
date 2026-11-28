import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { startController } from "../api/index.js";
import { CatalogService, runAction } from "../catalog/index.js";
import { DeskService } from "../context/index.js";
import { ManualTimer } from "../dispatch/testing/timer.js";
import { PI } from "../dispatch/testing/world.js";
import { DomainError, type DomainErrorCode } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import type { EnvironmentFacts, FilesystemDetector } from "../environment/index.js";
import { EnvironmentService } from "../environments/index.js";
import { ExperimentService } from "../experiments/index.js";
import { PrincipalService, type Grant, type Principal } from "../security/index.js";
import { AdoptionService } from "./index.js";

// Card B05, run-gate slice: withdrawing an adopted shared tool version (by monitoring regression or by decision)
// stops future use in that project via `CatalogService.authorizeRun`, while a task that already ran that exact
// version before withdrawal keeps running it (paused dependencies resume), other projects are unaffected, and
// re-adopting the version restores future use. Verified across all backends and through `startController`.

after(stopServer);

const now = Date.parse("2026-11-28T12:00:00.000Z");
const options = { clock: () => new Date(now).toISOString(), pause: async () => undefined };
let n = 0;
const cid = (label: string): string => `rg-${label}-${n++}`;
const refuses = async (code: DomainErrorCode, run: () => Promise<unknown>, match?: RegExp): Promise<void> => {
  await assert.rejects(run, (error: unknown) => {
    assert.ok(error instanceof DomainError, String(error));
    assert.equal(error.code, code, error.message);
    if (match !== undefined) assert.match(error.message, match);
    return true;
  });
};
const hex = (c: string): string => c.repeat(64);
const PROPOSAL = { problem: "checks miss edge cases", affectedWork: "handler checks", change: "use toolbox.lint 1.0.0", effort: "1 hour", runningCost: "low", benefit: "fewer defects", evaluation: "5 tasks", stoppingCondition: "2 runs" };
const CRITERIA = {
  baseline: { label: "v0", ref: "commit abc123", digest: hex("a") },
  evaluator: { label: "rubric", ref: "rubric 1", digest: hex("b") },
  cases: [{ id: "c1", text: "missing field" }],
  baselinePassing: ["c1"],
  baselineMetrics: { timeToAcceptedSeconds: 100, reworkCount: 4 },
  budget: { maxRuns: 3, maxCost: 30 },
  minRuns: 2,
  minImprovementPct: 5,
  maxRegressionPct: 0,
};
const GOOD = { timeToAcceptedSeconds: 80, reworkCount: 3 };
const WORSE = { timeToAcceptedSeconds: 130, reworkCount: 3 };
const GUARD = `sha256:${hex("9")}`;
const ENV_MANIFEST = { base: { name: "nimblenewt-base", version: "1.0.0", digest: `sha256:${hex("1")}` }, packages: [], skills: [], capabilities: ["desk.read"], configuration: { installation: 1 }, limits: { cpus: 1, memoryMb: 512, diskMb: 1024, processes: 64 }, protectedExtensions: [{ name: "nimblenewt.guard", digest: GUARD }] };
const TOOL_MANIFEST = { purpose: "lint handler code", input: { type: "object" }, output: { type: "object" }, entryPoint: "index.js", interpreter: { name: "node", version: "22.19.0" }, os: ["linux", "darwin"], arch: ["x64", "arm64"], dependencies: [], requestedAccess: [], limits: { cpus: 1, memoryMb: 256, seconds: 60 }, cancellation: "cooperative", recovery: "restart" };
const HOST = { os: "linux" as const, arch: "x64" as const, interpreters: { node: "22.19.0" }, packages: {}, cpus: 4, memoryMb: 4096 };
const TOOL_NAME = "toolbox.lint";
const TOOL_TARGET = { kind: "tool", name: TOOL_NAME, version: "1.0.0" };

for (const backend of backends) {
  test(`${backend.name}: regression withdrawal stops future tool runs in that project, keeps existing tasks able to resume, leaves other projects open, and re-adoption restores future use`, async () => {
    const world = await backend.open();
    try {
      const projects = await ProjectService.open(world.storage, { holder: "c1", ...options });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(world.storage, epoch, options);
      const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
      const enroll = async (nm: string, grants: Grant[]): Promise<Principal> => {
        await principals.enroll(owner, { commandId: cid("e"), kind: "agent", name: nm, grants });
        return principals.authenticate((await principals.issueCredential(owner, `agent:${nm}`)).token);
      };
      const a = (await projects.createProject({ commandId: cid("pa"), actor: owner.id, name: "A" })).id;
      const b = (await projects.createProject({ commandId: cid("pb"), actor: owner.id, name: "B" })).id;
      const reserved = new Map<string, string>([["nimblenewt.guard", GUARD]]);
      const env = EnvironmentService.withEpoch(world.storage, epoch, { ...options, reservedDigest: async (nm) => reserved.get(nm), skillUsable: async () => true });
      const exps = ExperimentService.withEpoch(world.storage, epoch, { ...options, environments: env });
      const desks = DeskService.withEpoch(world.storage, epoch, options);
      let adoptions!: AdoptionService;
      const cat = CatalogService.withEpoch(world.storage, epoch, desks, { ...options, adoptionGate: (q) => adoptions.withdrawnTool(q.projectId, q.name, q.version, q.digest) });
      adoptions = AdoptionService.withEpoch(world.storage, epoch, { ...options, tools: cat });

      const mgr = await enroll("mgr", [{ action: "meeting.manage", project: a }]);
      const dev = await enroll("dev", [{ action: "meeting.agenda", project: a }, { action: "catalog.read", project: "*" }, { action: runAction(TOOL_NAME), project: a }, { action: runAction(TOOL_NAME), project: b }]);
      const author = await enroll("author", [{ action: "desk.write", project: a }, { action: "desk.read", project: a }]);
      await env.change(owner, { commandId: cid("env"), agentId: dev.id, manifest: ENV_MANIFEST, reason: "init" });
      const inst = (await desks.write(author, { commandId: cid("wi"), projectId: a, kind: "note", title: "lint docs", body: "Run lint.", visibility: "shared", status: "accepted" } as never)).id;
      const exec = (await desks.write(author, { commandId: cid("we"), projectId: a, kind: "note", title: "lint code", body: "export default () => 0;", visibility: "shared", status: "accepted" } as never)).id;
      await cat.register(owner, { commandId: cid("reg"), name: TOOL_NAME, kind: "tool", version: "1.0.0", manifest: TOOL_MANIFEST, instructionsRecordId: inst, executableRecordId: exec } as never);

      const t1 = (await projects.createTask({ commandId: cid("t1"), actor: owner.id, projectId: a, title: "Existing task" })).id;
      const t2 = (await projects.createTask({ commandId: cid("t2"), actor: owner.id, projectId: a, title: "New task after withdrawal" })).id;
      const t3 = (await projects.createTask({ commandId: cid("t3"), actor: owner.id, projectId: a, title: "Task after re-adoption" })).id;
      const tb = (await projects.createTask({ commandId: cid("tb"), actor: owner.id, projectId: b, title: "Other project task" })).id;

      // 1. Before any adoption, tool runs normally.
      const before = await cat.authorizeRun(dev, { commandId: cid("run0"), name: TOOL_NAME, version: "1.0.0", taskId: t1, projectId: a, host: HOST });
      assert.equal(before.ready, true);

      // 2. Adopt toolbox.lint 1.0.0 in project A, then trigger a regression withdrawal.
      const exp = (await exps.propose(dev, { commandId: cid("xp"), projectId: a, title: "Adopt lint", proposal: PROPOSAL, affectedKey: "lint-checks" } as never)).id;
      await exps.pin(mgr, { commandId: cid("xpin"), experimentId: exp, expectedRevision: (await exps.get(owner, exp))!.revision, criteria: CRITERIA } as never);
      for (let i = 0; i < 2; i++) await exps.recordRun(dev, { commandId: cid("xr"), experimentId: exp, environment: { agentId: dev.id, revision: 1, observed: { "nimblenewt.guard": GUARD }, disposable: true }, cost: 1, metrics: GOOD, cases: [{ id: "c1", passed: true }] } as never);
      await exps.conclude(mgr, { commandId: cid("xc"), experimentId: exp, expectedRevision: (await exps.get(owner, exp))!.revision, finding: "improved" });
      const adp1 = (await adoptions.request(dev, { commandId: cid("ar1"), experimentId: exp, target: TOOL_TARGET, reason: "adopt lint" })).id;
      await adoptions.approve(owner, { commandId: cid("aa1"), adoptionId: adp1, expectedRevision: (await adoptions.get(owner, adp1))!.revision, review: "approved" });
      const regressed = await adoptions.monitor(mgr, { commandId: cid("am1"), adoptionId: adp1, metrics: WORSE });
      assert.equal(regressed.status, "withdrawn");

      // 3. Simulate controller restart (fresh services on the same storage).
      let adoptions2!: AdoptionService;
      const cat2 = CatalogService.withEpoch(world.storage, epoch, desks, { ...options, adoptionGate: (q) => adoptions2.withdrawnTool(q.projectId, q.name, q.version, q.digest) });
      adoptions2 = AdoptionService.withEpoch(world.storage, epoch, { ...options, tools: cat2 });

      // Future use in project A (t2, which never ran 1.0.0) is refused (both explicit and default version).
      await refuses("forbidden", () => cat2.authorizeRun(dev, { commandId: cid("run-t2-exp"), name: TOOL_NAME, version: "1.0.0", taskId: t2, projectId: a, host: HOST }), /withdrawn from adoption.*regression/);
      await refuses("forbidden", () => cat2.authorizeRun(dev, { commandId: cid("run-t2-def"), name: TOOL_NAME, taskId: t2, projectId: a, host: HOST }), /withdrawn from adoption.*regression/);

      // Existing task t1 (already ran 1.0.0 before withdrawal) keeps its version and can resume.
      const resumed = await cat2.authorizeRun(dev, { commandId: cid("run-t1-res"), name: TOOL_NAME, version: "1.0.0", taskId: t1, projectId: a, host: HOST });
      assert.equal(resumed.ready, true);

      // Other project B is unaffected.
      const otherProj = await cat2.authorizeRun(dev, { commandId: cid("run-tb"), name: TOOL_NAME, version: "1.0.0", taskId: tb, projectId: b, host: HOST });
      assert.equal(otherProj.ready, true);

      // 4. Asking to re-adopt (still requested) or declining that request does NOT lift the stop.
      const adp2 = (await adoptions2.request(dev, { commandId: cid("ar2"), experimentId: exp, target: TOOL_TARGET, reason: "try again" })).id;
      await refuses("forbidden", () => cat2.authorizeRun(dev, { commandId: cid("run-t2-req"), name: TOOL_NAME, version: "1.0.0", taskId: t2, projectId: a, host: HOST }), /withdrawn from adoption/);
      await adoptions2.decline(owner, { commandId: cid("ad2"), adoptionId: adp2, expectedRevision: (await adoptions2.get(owner, adp2))!.revision, reason: "not ready" });
      await refuses("forbidden", () => cat2.authorizeRun(dev, { commandId: cid("run-t2-dec"), name: TOOL_NAME, version: "1.0.0", taskId: t2, projectId: a, host: HOST }), /withdrawn from adoption/);

      // 5. Re-approving restores future use for new tasks (t3).
      const adp3 = (await adoptions2.request(dev, { commandId: cid("ar3"), experimentId: exp, target: TOOL_TARGET, reason: "fixed" })).id;
      await adoptions2.approve(owner, { commandId: cid("aa3"), adoptionId: adp3, expectedRevision: (await adoptions2.get(owner, adp3))!.revision, review: "approved again" });
      const restored = await cat2.authorizeRun(dev, { commandId: cid("run-t3"), name: TOOL_NAME, version: "1.0.0", taskId: t3, projectId: a, host: HOST });
      assert.equal(restored.ready, true);

      // 6. Manual withdrawal ("decision") also stops future use.
      await adoptions2.withdraw(owner, { commandId: cid("aw3"), adoptionId: adp3, expectedRevision: (await adoptions2.get(owner, adp3))!.revision, reason: "retiring" });
      await refuses("forbidden", () => cat2.authorizeRun(dev, { commandId: cid("run-t2-decw"), name: TOOL_NAME, version: "1.0.0", taskId: t2, projectId: a, host: HOST }), /withdrawn from adoption.*decision/);
    } finally {
      await world.close();
    }
  });
}

const ext4: FilesystemDetector = async () => ({ type: "ext4", network: false });
const supported: EnvironmentFacts = { platform: "linux", arch: "x64", osRelease: "6.8.0-generic", nodeVersion: "22.19.0" };

test("startController wires the B05 adoption withdrawal gate into catalog.authorizeRun", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-b05-rg-"));
  const c = await startController({
    storage: { kind: "sqlite", path: join(dir, "c.sqlite") }, argv: [], env: {}, print: () => undefined, facts: supported, filesystem: ext4, features: [], harnesses: [PI],
    dispatch: { timer: new ManualTimer(), manual: true, route: async () => ({ route: "cloud/small", harness: "pi", role: "worker", request: { contextTokens: 1000, needs: [], data: "cloud-allowed", paidAuthorized: true } }) },
  });
  try {
    const s = c.services;
    const boot = await s.principals.bootstrapOwner({ name: "rob" });
    const owner = await s.principals.authenticate(boot.token);
    const call = async (token: string, op: string, args: Record<string, unknown>, commandId?: string) => (await c.api.handle(token, { v: 1, op, ...(commandId === undefined ? {} : { commandId }), args } as never)) as any;
    const a = (await s.projects.createProject({ commandId: cid("spa"), actor: owner.id, name: "A" })).id;
    await s.principals.enroll(owner, { commandId: cid("se"), kind: "agent", name: "dev", grants: [{ action: "meeting.agenda", project: a }, { action: "catalog.read", project: "*" }, { action: runAction(TOOL_NAME), project: a }] });
    const devTok = (await s.principals.issueCredential(owner, "agent:dev")).token;
    const dev = await s.principals.authenticate(devTok);
    await s.principals.enroll(owner, { commandId: cid("sa"), kind: "agent", name: "author", grants: [{ action: "desk.write", project: a }, { action: "desk.read", project: a }] });
    const author = await s.principals.authenticate((await s.principals.issueCredential(owner, "agent:author")).token);
    const simpleManifest = { base: { name: "nimblenewt-base", version: "1.0.0", digest: `sha256:${hex("1")}` }, packages: [], skills: [], capabilities: [], configuration: {}, limits: { cpus: 1, memoryMb: 512, diskMb: 1024, processes: 64 }, protectedExtensions: [] };
    await s.environments.change(owner, { commandId: cid("senv"), agentId: dev.id, manifest: simpleManifest, reason: "init" });
    const inst = (await s.desks.write(author, { commandId: cid("swi"), projectId: a, kind: "note", title: "lint docs", body: "Run lint.", visibility: "shared", status: "accepted" } as never)).id;
    const exec = (await s.desks.write(author, { commandId: cid("swe"), projectId: a, kind: "note", title: "lint code", body: "export default () => 0;", visibility: "shared", status: "accepted" } as never)).id;
    await s.catalog.register(owner, { commandId: cid("sreg"), name: TOOL_NAME, kind: "tool", version: "1.0.0", manifest: TOOL_MANIFEST, instructionsRecordId: inst, executableRecordId: exec } as never);
    const exp = (await call(devTok, "experiment.propose", { projectId: a, title: "Adopt lint", proposal: PROPOSAL, affectedKey: "start-lint" }, cid("sxp"))).result.id as string;
    assert.ok((await call(boot.token, "experiment.pin", { experimentId: exp, expectedRevision: 1, criteria: { ...CRITERIA, minRuns: 1 } }, cid("sxpin"))).ok);
    assert.ok((await call(devTok, "experiment.run", { experimentId: exp, environment: { agentId: dev.id, revision: 1, observed: {}, disposable: true }, cost: 1, metrics: GOOD, cases: [{ id: "c1", passed: true }] }, cid("sxr"))).ok);
    const expRow = (await call(boot.token, "experiment.get", { experimentId: exp })).result.item;
    assert.equal((await call(boot.token, "experiment.conclude", { experimentId: exp, expectedRevision: expRow.revision, finding: "improved" }, cid("sxc"))).result.verdict, "improved");
    const adp = (await call(devTok, "adoption.request", { experimentId: exp, target: TOOL_TARGET, reason: "adopt" }, cid("sar"))).result.id as string;
    assert.ok((await call(boot.token, "adoption.approve", { adoptionId: adp, expectedRevision: 1, review: "ok" }, cid("saa"))).ok);
    assert.ok((await call(boot.token, "adoption.withdraw", { adoptionId: adp, expectedRevision: 2, reason: "stop" }, cid("saw"))).ok);
    const tNew = (await s.projects.createTask({ commandId: cid("st"), actor: owner.id, projectId: a, title: "Fresh task" })).id;
    await refuses("forbidden", () => s.catalog.authorizeRun(dev, { commandId: cid("srun"), name: TOOL_NAME, version: "1.0.0", taskId: tNew, projectId: a, host: HOST }), /withdrawn from adoption/);
  } finally {
    await c.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
