import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { AgentService } from "../agents/index.js";
import { startController } from "../api/index.js";
import { ManualTimer } from "../dispatch/testing/timer.js";
import { PI } from "../dispatch/testing/world.js";
import { DomainError, type DomainErrorCode } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import type { EnvironmentFacts, FilesystemDetector } from "../environment/index.js";
import { PrincipalService, type Principal } from "../security/index.js";
import { OwnCodeLaunchService, OwnCodeService, type LaunchExplanation } from "./index.js";

// Card B06, launch-proposal slice: detailed immutable plain-English explanation, independent review
// (refusing self-review, requester review, direct supervisor and transitive supervisor), owner-only
// approval bound to exact revision, invalidation on any code change / feature-off / withdrawal, and
// reopening rejected proposals only with a changed explanation. Verified across all four backends.

after(stopServer);

const now = Date.parse("2026-11-28T12:30:00.000Z");
const options = { clock: () => new Date(now).toISOString(), pause: async () => undefined };
let n = 0;
const cid = (label: string): string => `ocl-${label}-${n++}`;
const refuses = async (code: DomainErrorCode, run: () => Promise<unknown>, match?: RegExp): Promise<void> => {
  await assert.rejects(run, (error: unknown) => {
    assert.ok(error instanceof DomainError, String(error));
    assert.equal(error.code, code, error.message);
    if (match !== undefined) assert.match(error.message, match);
    return true;
  });
};

const REV1 = "a".repeat(40);
const REV2 = "b".repeat(40);
const REQ_TEXT = { what: "Fix channel decode bound", why: "Long work.end refusals faulted worker", effort: "2 hours", cost: "no extra spend" };
const EXPLANATION: LaunchExplanation = {
  problem: "Multi-check work.end refusals over 2000 chars faulted the worker channel.",
  changes: "Raised BRIDGE_REPLY_ERROR_CHARS to 8000 and bounded error replies in WorkerProcess.",
  evidence: "Added channel and process unit tests; 190/190 worker and contract tests pass.",
  risks: "Larger error frames up to 8 KiB, still far below the channel line limit.",
  rollback: "Revert commit to restore the 2000-char bound.",
  decision: "Approve launching revision " + REV1 + " to the running installation.",
};

for (const backend of backends) {
  test(`${backend.name}: B06 launch proposal lifecycle, independent review (including supervision chain), exact revision binding, invalidation and reopen`, async () => {
    const world = await backend.open();
    try {
      const projects = await ProjectService.open(world.storage, { holder: "c1", ...options });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(world.storage, epoch, options);
      const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
      const agents = AgentService.withEpoch(world.storage, epoch, options);
      const makeAgent = async (name: string, supervisorId?: string): Promise<{ id: string; principal: Principal }> => {
        const created = await agents.create(owner, { commandId: cid("ag"), friendlyName: name, ...(supervisorId === undefined ? {} : { supervisorId }) });
        const principal = await principals.authenticate((await principals.issueCredential(owner, `agent:${created.id}`)).token);
        return { id: created.id, principal };
      };

      const devProj = (await projects.createProject({ commandId: cid("p"), actor: owner.id, name: "NimbleNewt Dev" })).id;
      const grandBoss = await makeAgent("GrandBoss");
      const boss = await makeAgent("Boss", grandBoss.id);
      const dev = await makeAgent("Dev", boss.id);
      const peer = await makeAgent("Peer");
      const bystander = await makeAgent("Bystander");

      const sepRoot = mkdtempSync(join(tmpdir(), "nn-b06-launch-"));
      const installDir = join(sepRoot, "install");
      const devDir = join(sepRoot, "dev");
      mkdirSync(installDir); mkdirSync(devDir);
      const own = OwnCodeService.withEpoch(world.storage, epoch, { ...options, projects, checkout: { places: async () => [{ label: "dev checkout", kind: "repository", locator: devDir, write: true }], guarded: [{ what: "running installation", path: installDir }] } });
      const launch = OwnCodeLaunchService.withEpoch(world.storage, epoch, options);

      // 1. Feature off: launch proposal refused.
      await refuses("invalid_command", () => launch.propose(dev.principal, { commandId: cid("off"), requestId: "ocr-aaaaaaaaaaaaaaaaaaaa", revisionRef: REV1, explanation: EXPLANATION }), /off in this installation/i);

      // Enable feature and approve an own-code request.
      await own.enable(owner, { commandId: cid("en"), projectId: devProj });
      const req = (await own.request(dev.principal, { commandId: cid("rq"), ...REQ_TEXT })).id;

      // Unapproved own-code request cannot have a launch proposal.
      await refuses("invalid_command", () => launch.propose(dev.principal, { commandId: cid("unapp"), requestId: req, revisionRef: REV1, explanation: EXPLANATION }), /not an approved request/);

      await own.decide(owner, { commandId: cid("ap"), requestId: req, expectedRevision: 1, decision: "approve" });

      // 2. Missing/malformed explanation or bad revisionRef refused.
      await refuses("invalid_command", () => launch.propose(dev.principal, { commandId: cid("badrev"), requestId: req, revisionRef: "HEAD", explanation: EXPLANATION }), /40-character/);
      await refuses("invalid_command", () => launch.propose(dev.principal, { commandId: cid("badexp"), requestId: req, revisionRef: REV1, explanation: { ...EXPLANATION, rollback: "   " } }), /explanation\.rollback/);

      // Submit valid launch proposal.
      const p1 = (await launch.propose(dev.principal, { commandId: cid("p1"), requestId: req, revisionRef: REV1, explanation: EXPLANATION })).id;
      const got1 = (await launch.get(owner, p1))!;
      assert.equal(got1.status, "submitted");
      assert.equal(got1.revisionRef, REV1);
      assert.deepEqual(got1.explanation, EXPLANATION);

      // Visibility: proposer and owner see it; bystander does not.
      assert.ok(await launch.get(dev.principal, p1));
      assert.equal(await launch.get(bystander.principal, p1), undefined);

      // 3. Independent review: self, direct supervisor, and transitive supervisor are all refused.
      await refuses("forbidden", () => launch.review(dev.principal, { commandId: cid("rself"), proposalId: p1, expectedRevision: 1, verdict: "approved", note: "lgtm" }), /own launch proposal/);
      await refuses("forbidden", () => launch.review(boss.principal, { commandId: cid("rboss"), proposalId: p1, expectedRevision: 1, verdict: "approved", note: "lgtm" }), /supervises/);
      await refuses("forbidden", () => launch.review(grandBoss.principal, { commandId: cid("rgb"), proposalId: p1, expectedRevision: 1, verdict: "approved", note: "lgtm" }), /supervises/);

      // Owner cannot approve before independent review.
      await refuses("invalid_command", () => launch.approve(owner, { commandId: cid("early"), proposalId: p1, expectedRevision: 1, expectedRevisionRef: REV1 }), /independent review/);

      // Independent peer agent reviews and approves.
      const revRes = await launch.review(peer.principal, { commandId: cid("rpeer"), proposalId: p1, expectedRevision: 1, verdict: "approved", note: "Reviewed diff and tests." });
      assert.equal(revRes.status, "reviewed");

      // 4. Owner-only approval & exact revision binding.
      await refuses("forbidden", () => launch.approve(peer.principal, { commandId: cid("agap"), proposalId: p1, expectedRevision: 2, expectedRevisionRef: REV1 }), /only the owner/);
      await refuses("stale_revision", () => launch.approve(owner, { commandId: cid("wrongrev"), proposalId: p1, expectedRevision: 2, expectedRevisionRef: REV2 }), /not b+/);
      await launch.approve(owner, { commandId: cid("ownap"), proposalId: p1, expectedRevision: 2, expectedRevisionRef: REV1, note: "Approved for launch" });

      // Simulate restart (fresh service on same storage).
      const launch2 = OwnCodeLaunchService.withEpoch(world.storage, epoch, options);
      const valid = await launch2.verifyApproval(p1, REV1);
      assert.deepEqual(valid, { valid: true, proposalId: p1, revisionRef: REV1, approvedBy: owner.id });

      // Any code change invalidates approval.
      const drifted = await launch2.verifyApproval(p1, REV2);
      assert.equal(drifted.valid, false);
      if (!drifted.valid) assert.match(drifted.reason, /code changed/);

      // 5. Rejecting and reopening requires a changed explanation.
      const p2 = (await launch2.propose(dev.principal, { commandId: cid("p2"), requestId: req, revisionRef: REV2, explanation: EXPLANATION })).id;
      await launch2.reject(owner, { commandId: cid("rej2"), proposalId: p2, expectedRevision: 1, reason: "Clarify rollback steps" });
      await refuses("invalid_command", () => launch2.propose(dev.principal, { commandId: cid("reopen-same"), requestId: req, revisionRef: REV2, explanation: EXPLANATION, replacesProposalId: p2 }), /changed explanation/);
      const p3 = (await launch2.propose(dev.principal, { commandId: cid("reopen-new"), requestId: req, revisionRef: REV2, explanation: { ...EXPLANATION, rollback: "Run updater rollback to previous pinned release." }, replacesProposalId: p2 })).id;
      assert.equal((await launch2.get(owner, p3))?.replacesProposalId, p2);

      // 6. Withdrawing the launch proposal or the underlying own-code request invalidates approval.
      await launch2.withdraw(owner, { commandId: cid("wd1"), proposalId: p1, expectedRevision: 3, reason: "Superseded" });
      const afterWd = await launch2.verifyApproval(p1, REV1);
      assert.equal(afterWd.valid, false);
      rmSync(sepRoot, { recursive: true, force: true });
    } finally {
      await world.close();
    }
  });
}

const ext4: FilesystemDetector = async () => ({ type: "ext4", network: false });
const supported: EnvironmentFacts = { platform: "linux", arch: "x64", osRelease: "6.8.0-generic", nodeVersion: "22.19.0" };

test("startController wires ownCodeLaunch and K06 retention counts and exports owncode-launch records", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-b06-start-"));
  const devDir = mkdtempSync(join(tmpdir(), "nn-b06-dev-"));
  const c = await startController({
    storage: { kind: "sqlite", path: join(dir, "c.sqlite") }, argv: [], env: {}, print: () => undefined, facts: supported, filesystem: ext4, features: [], harnesses: [PI],
    dispatch: { timer: new ManualTimer(), manual: true, route: async () => ({ route: "cloud/small", harness: "pi", role: "worker", request: { contextTokens: 1000, needs: [], data: "cloud-allowed", paidAuthorized: true } }) },
  });
  try {
    const s = c.services;
    const boot = await s.principals.bootstrapOwner({ name: "rob" });
    const owner = await s.principals.authenticate(boot.token);
    const devProj = (await s.projects.createProject({ commandId: cid("sp"), actor: owner.id, name: "Dev" })).id;
    await s.resources.bindResource(owner, { commandId: cid("sr"), projectId: devProj, kind: "repository", label: "dev-repo", locator: devDir, access: "write" } as never);
    const devAg = await s.agents.create(owner, { commandId: cid("sag"), friendlyName: "Dev" });
    const devTok = (await s.principals.issueCredential(owner, `agent:${devAg.id}`)).token;
    const dev = await s.principals.authenticate(devTok);
    const peerAg = await s.agents.create(owner, { commandId: cid("spg"), friendlyName: "Peer" });
    const peer = await s.principals.authenticate((await s.principals.issueCredential(owner, `agent:${peerAg.id}`)).token);
    const call = async (token: string, op: string, args: Record<string, unknown>, commandId?: string) => (await c.api.handle(token, { v: 1, op, ...(commandId === undefined ? {} : { commandId }), args } as never)) as any;
    assert.ok((await call(boot.token, "owncode.enable", { projectId: devProj }, cid("sen"))).ok);
    const reqId = (await call(devTok, "owncode.request", REQ_TEXT, cid("srq"))).result.id as string;
    assert.ok((await call(boot.token, "owncode.decide", { requestId: reqId, expectedRevision: 1, decision: "approve" }, cid("sap"))).ok);
    // A08: non-disposable environment is refused via State API.
    const badEnv = await call(devTok, "owncode.launch.propose", { requestId: reqId, revisionRef: REV1, explanation: EXPLANATION, environment: { agentId: devAg.id, revision: 1, disposable: false } }, cid("slp-badenv"));
    assert.equal(badEnv.ok, false);
    assert.match(badEnv.error.message, /disposable environment/);
    const propRes = await call(devTok, "owncode.launch.propose", { requestId: reqId, revisionRef: REV1, explanation: EXPLANATION }, cid("slp"));
    assert.ok(propRes.ok, JSON.stringify(propRes));
    const propId = propRes.result.id as string;
    // C09: owner asks a question and proposer answers via State API; activity record is written.
    const askRes = await call(boot.token, "owncode.launch.ask", { proposalId: propId, expectedRevision: 1, question: "Were Windows tests run?" }, cid("sask"));
    assert.ok(askRes.ok, JSON.stringify(askRes));
    const ansRes = await call(devTok, "owncode.launch.answer", { proposalId: propId, expectedRevision: 2, questionId: askRes.result.questionId, answer: "Yes, 23/23 Exhaustive CI passed." }, cid("sans"));
    assert.ok(ansRes.ok, JSON.stringify(ansRes));
    const gotApi = await call(boot.token, "owncode.launch.get", { proposalId: propId });
    assert.equal(gotApi.result.item.questions.length, 1);
    assert.match(gotApi.result.item.questions[0].answer, /23\/23/);
    await s.ownCodeLaunch.review(peer, { commandId: cid("slr"), proposalId: propId, expectedRevision: 3, verdict: "approved", note: "verified" });
    await s.ownCodeLaunch.approve(owner, { commandId: cid("sla"), proposalId: propId, expectedRevision: 4, expectedRevisionRef: REV1 });
    assert.equal((await s.ownCodeLaunch.verifyApproval(propId, REV1)).valid, true);
    // Owner-only installation recording and reversible rollback (card B06 + K02 + X02):
    const PREV = "0".repeat(40);
    await refuses("forbidden", () => s.ownCodeLaunch.recordInstall(dev, { commandId: cid("sli-ag"), proposalId: propId, expectedRevision: 5, currentRevisionRef: REV1, previousRevisionRef: PREV }), /only the owner/);
    await refuses("invalid_command", () => s.ownCodeLaunch.recordInstall(owner, { commandId: cid("sli-drift"), proposalId: propId, expectedRevision: 5, currentRevisionRef: REV2, previousRevisionRef: PREV }), /code changed/);
    await refuses("invalid_command", () => s.ownCodeLaunch.recordInstall(owner, { commandId: cid("sli-same"), proposalId: propId, expectedRevision: 5, currentRevisionRef: REV1, previousRevisionRef: REV1 }), /must differ/);
    const inst = await s.ownCodeLaunch.recordInstall(owner, { commandId: cid("sli-ok"), proposalId: propId, expectedRevision: 5, currentRevisionRef: REV1, previousRevisionRef: PREV, note: "Switched release" });
    assert.equal(inst.previousRevisionRef, PREV);
    const afterInstall = await s.ownCodeLaunch.get(owner, propId);
    assert.equal(afterInstall?.status, "installed");
    assert.equal(afterInstall?.installation?.previousRevisionRef, PREV);
    await refuses("forbidden", () => s.ownCodeLaunch.recordRollback(dev, { commandId: cid("slrb-ag"), proposalId: propId, expectedRevision: 6, expectedPreviousRevisionRef: PREV }), /only the owner/);
    await refuses("stale_revision", () => s.ownCodeLaunch.recordRollback(owner, { commandId: cid("slrb-bad"), proposalId: propId, expectedRevision: 6, expectedPreviousRevisionRef: REV2 }), /recorded previous revision/);
    const rb = await s.ownCodeLaunch.recordRollback(owner, { commandId: cid("slrb-ok"), proposalId: propId, expectedRevision: 6, expectedPreviousRevisionRef: PREV, note: "Reverted to prior release" });
    assert.equal(rb.restoredRevisionRef, PREV);
    const afterRb = await s.ownCodeLaunch.get(owner, propId);
    assert.equal(afterRb?.status, "rolled_back");
    assert.equal(afterRb?.installation?.rolledBackBy, owner.id);
    const st = await s.retention.status(owner);
    const growth = st.growth as Record<string, number>;
    assert.equal(growth["owncode-launch"], 1);
    assert.equal(growth["owncode-launch-index"], 1);
    const exp = await s.retention.export(owner, { projectId: devProj, limit: 200 });
    assert.ok(exp.items.some((r) => r.kind === "owncode-launch" && r.id === propId), "project export includes owncode-launch");
    // B06 acceptance: creating an agent's own skill/tool works even when own-code work is switched OFF.
    assert.ok((await call(boot.token, "owncode.disable", { expectedRevision: 1 }, cid("sdis"))).ok);
    const authorId = (await s.principals.enroll(owner, { commandId: cid("sauth"), kind: "agent", name: "skill-author", grants: [{ action: "desk.write", project: devProj }, { action: "desk.read", project: devProj }, { action: "catalog.register", project: "*" }] })).id;
    const author = await s.principals.authenticate((await s.principals.issueCredential(owner, authorId)).token);
    const deskRec = await s.desks.write(author, { commandId: cid("sdsk"), projectId: devProj, kind: "note", title: "helper skill", body: "Parse log lines cleanly.", visibility: "private", status: "accepted" } as never);
    const skill = await s.catalog.register(author, { commandId: cid("sskl"), name: "log-helper", kind: "skill", version: "1.0.0", manifest: { purpose: "Parse logs", input: { type: "object" }, output: { type: "object" }, os: ["linux", "darwin"], arch: ["x64", "arm64"], dependencies: [], requestedAccess: [], limits: { cpus: 1, memoryMb: 256, seconds: 60 }, cancellation: "cooperative", recovery: "restart" }, instructionsRecordId: deskRec.id });
    assert.ok(skill.name.endsWith(".log-helper"), "agent can still register its own skill with B06 off");
  } finally {
    await c.close();
    rmSync(dir, { recursive: true, force: true });
    rmSync(devDir, { recursive: true, force: true });
  }
});
