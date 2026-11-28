import assert from "node:assert/strict";
import { after, test } from "node:test";
import { DomainError, type DomainErrorCode } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { EnvironmentService } from "../environments/index.js";
import { ExperimentService } from "../experiments/index.js";
import { PrincipalService, type Grant, type Principal } from "../security/index.js";
import { AdoptionService } from "./index.js";

// Card B05, practice-usage slice: tasks that apply an active practice adoption record their use via
// `recordPracticeUse`; withdrawing that practice adoption finds those tasks, tells unfinished (paused
// and open) ones once, leaves finished ones untouched, and notifies the owner with the counts.

after(stopServer);

const now = Date.parse("2026-11-28T12:40:00.000Z");
const options = { clock: () => new Date(now).toISOString(), pause: async () => undefined };
let n = 0;
const cid = (label: string): string => `pu-${label}-${n++}`;
const refuses = async (code: DomainErrorCode, run: () => Promise<unknown>, match?: RegExp): Promise<void> => {
  await assert.rejects(run, (error: unknown) => {
    assert.ok(error instanceof DomainError, String(error));
    assert.equal(error.code, code, error.message);
    if (match !== undefined) assert.match(error.message, match);
    return true;
  });
};
const hex = (c: string): string => c.repeat(64);
const PROPOSAL = { problem: "reviews miss error cases", affectedWork: "reviews", change: "checklist", effort: "1h", runningCost: "0", benefit: "less rework", evaluation: "5 tasks", stoppingCondition: "2 runs" };
const CRITERIA = {
  baseline: { label: "v1", ref: "abc", digest: hex("a") },
  evaluator: { label: "r", ref: "r1", digest: hex("b") },
  cases: [{ id: "c1", text: "case 1" }],
  baselinePassing: ["c1"],
  baselineMetrics: { timeToAcceptedSeconds: 100 },
  budget: { maxRuns: 3, maxCost: 30 },
  minRuns: 1,
  minImprovementPct: 5,
  maxRegressionPct: 0,
};
const GUARD = `sha256:${hex("9")}`;
const ENV_MANIFEST = { base: { name: "nimblenewt-base", version: "1.0.0", digest: `sha256:${hex("1")}` }, packages: [], skills: [], capabilities: ["desk.read"], configuration: { installation: 1 }, limits: { cpus: 1, memoryMb: 512, diskMb: 1024, processes: 64 }, protectedExtensions: [{ name: "nimblenewt.guard", digest: GUARD }] };

for (const backend of backends) {
  test(`${backend.name}: recording practice usage lets withdrawal find and notify paused/open tasks while leaving finished tasks untouched`, async () => {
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
      const mgr = await enroll("mgr", [{ action: "meeting.manage", project: a }]);
      const dev = await enroll("dev", [{ action: "meeting.agenda", project: a }, { action: "history.read", project: a }]);
      const outsider = await enroll("out", [{ action: "meeting.read", project: b }]);
      const env = EnvironmentService.withEpoch(world.storage, epoch, { ...options, reservedDigest: async (nm) => (nm === "nimblenewt.guard" ? GUARD : undefined), skillUsable: async () => true });
      const exps = ExperimentService.withEpoch(world.storage, epoch, { ...options, environments: env });
      await env.change(owner, { commandId: cid("env"), agentId: dev.id, manifest: ENV_MANIFEST, reason: "init" });

      const exp = (await exps.propose(dev, { commandId: cid("xp"), projectId: a, title: "Checklist", proposal: PROPOSAL, affectedKey: "reviews" } as never)).id;
      await exps.pin(mgr, { commandId: cid("xpin"), experimentId: exp, expectedRevision: (await exps.get(owner, exp))!.revision, criteria: CRITERIA } as never);
      await exps.recordRun(dev, { commandId: cid("xr"), experimentId: exp, environment: { agentId: dev.id, revision: 1, observed: { "nimblenewt.guard": GUARD }, disposable: true }, cost: 1, metrics: { timeToAcceptedSeconds: 80 }, cases: [{ id: "c1", passed: true }] } as never);
      await exps.conclude(mgr, { commandId: cid("xc"), experimentId: exp, expectedRevision: (await exps.get(owner, exp))!.revision, finding: "improved" });

      const tOpen = (await projects.createTask({ commandId: cid("to"), actor: owner.id, projectId: a, title: "Open task" })).id;
      const tPaused = (await projects.createTask({ commandId: cid("tp"), actor: owner.id, projectId: a, title: "Paused task" })).id;
      const tDone = (await projects.createTask({ commandId: cid("td"), actor: owner.id, projectId: a, title: "Done task" })).id;
      const tOther = (await projects.createTask({ commandId: cid("tx"), actor: owner.id, projectId: b, title: "Other project task" })).id;
      await projects.transitionTask({ commandId: cid("tr1"), actor: owner.id, taskId: tDone, expectedRevision: 1, to: "cancelled" });

      const told: { taskId: string; summary: string }[] = [];
      const notices: string[] = [];
      const adoptions = AdoptionService.withEpoch(world.storage, epoch, {
        ...options,
        looks: {
          usage: async () => ({ items: [] }),
          paused: async (taskId) => taskId === tPaused,
          tell: async (taskId, _cmd, summary) => { told.push({ taskId, summary }); },
          notify: async (n) => { notices.push(n.detail); },
        },
      });

      const adp = (await adoptions.request(dev, { commandId: cid("ar"), experimentId: exp, target: { kind: "practice" }, reason: "adopt checklist" })).id;
      // Cannot record usage before approval.
      await refuses("invalid_command", () => adoptions.recordPracticeUse(dev, { commandId: cid("u0"), adoptionId: adp, taskId: tOpen }), /not an active practice adoption/);

      await adoptions.approve(owner, { commandId: cid("aa"), adoptionId: adp, expectedRevision: 1, review: "approved" });

      // Cross-project task is refused.
      await refuses("forbidden", () => adoptions.recordPracticeUse(dev, { commandId: cid("ux"), adoptionId: adp, taskId: tOther }), /does not belong/);

      // Record usage for open, paused, and finished tasks.
      const u1 = await adoptions.recordPracticeUse(dev, { commandId: cid("u1"), adoptionId: adp, taskId: tOpen });
      assert.equal(u1.replayed, false);
      await adoptions.recordPracticeUse(dev, { commandId: cid("u2"), adoptionId: adp, taskId: tPaused });
      await adoptions.recordPracticeUse(dev, { commandId: cid("u3"), adoptionId: adp, taskId: tDone });

      // Paged usage read works for owner/history.read and is forbidden for outsider.
      const listed = await adoptions.practiceUsage(dev, { projectId: a, adoptionId: adp });
      assert.equal(listed.items.length, 3);
      await refuses("forbidden", () => adoptions.practiceUsage(outsider, { projectId: a }));

      // Withdraw via regression -> look finds all 3 tasks, tells open + paused, leaves done untouched, notifies owner.
      await adoptions.monitor(mgr, { commandId: cid("am"), adoptionId: adp, metrics: { timeToAcceptedSeconds: 130 } });
      const look = (await adoptions.affected(owner, adp))!;
      assert.equal(look.state, "done");
      assert.equal(look.scope, "practice-runs");
      assert.equal(look.runs, 3);
      assert.deepEqual(look.counts, { paused: 1, open: 1, finished: 1, missing: 0 });
      assert.deepEqual(told.map((x) => x.taskId).sort(), [tOpen, tPaused].sort());
      assert.ok(told.every((x) => /applied that practice/.test(x.summary)));
      assert.equal(notices.length, 1);
      assert.match(notices[0]!, /3 task\(s\) applied it: 1 paused, 1 open \(told\), 1 finished/);

      // Cannot record new usage after withdrawal.
      await refuses("invalid_command", () => adoptions.recordPracticeUse(dev, { commandId: cid("u4"), adoptionId: adp, taskId: tOpen }), /not an active practice adoption/);
    } finally {
      await world.close();
    }
  });
}
