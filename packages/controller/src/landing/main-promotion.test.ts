import assert from "node:assert/strict";
import { after, test } from "node:test";
import { IntegrationPolicyService } from "../policy/integration-policy.js";
import { DomainError } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { PrincipalService } from "../security/principals.js";
import { MainPromotionGate, MainPromotionService, evaluateMainPromotion } from "./main-promotion.js";

after(() => stopServer());

let seq = 0;
const cid = (p: string): string => `${p}-${++seq}`;

test("P10c: evaluateMainPromotion enforces automatic promotion, installation lock, non-blocking human-promotes, and upstream PR refusal", () => {
  // 1. main-automatic promotes with no human step once all required checks pass.
  assert.deepEqual(
    evaluateMainPromotion({
      landing: "main-automatic",
      requiredChecks: ["tests", "review"],
      passedChecks: ["tests", "review"],
      targetKind: "local-main",
    }),
    { action: "promote", mode: "automatic", requiresHuman: false, landingBlocked: false },
  );

  // Missing a required check waits without blocking integration landing.
  const waiting = evaluateMainPromotion({
    landing: "main-automatic",
    requiredChecks: ["tests", "review"],
    passedChecks: ["tests"],
    targetKind: "local-main",
  });
  assert.equal(waiting.action, "wait_checks");
  assert.equal(waiting.landingBlocked, false);
  if (waiting.action === "wait_checks") assert.deepEqual(waiting.missingChecks, ["review"]);

  // main-automatic with zero required checks fails closed.
  assert.equal(
    evaluateMainPromotion({
      landing: "main-automatic",
      requiredChecks: [],
      passedChecks: [],
      targetKind: "local-main",
    }).action,
    "refuse",
  );

  // 2. An installation lock blocks main-automatic even if all checks passed.
  const locked = evaluateMainPromotion({
    landing: "human-promotes",
    heldFrom: "main-automatic",
    requiredChecks: ["tests"],
    passedChecks: ["tests"],
    targetKind: "local-main",
  });
  assert.equal(locked.action, "blocked_by_lock");
  assert.equal(locked.landingBlocked, false);

  // 3. human-promotes waits for a human without stopping landing, and promotes once approved.
  const waitHuman = evaluateMainPromotion({
    landing: "human-promotes",
    requiredChecks: ["tests"],
    passedChecks: ["tests"],
    targetKind: "local-main",
  });
  assert.equal(waitHuman.action, "wait_human");
  assert.equal(waitHuman.requiresHuman, true);
  assert.equal(waitHuman.landingBlocked, false);

  const promotedByHuman = evaluateMainPromotion({
    landing: "human-promotes",
    requiredChecks: ["tests"],
    passedChecks: ["tests"],
    targetKind: "local-main",
    humanApprovedBy: "owner:rob",
  });
  assert.deepEqual(promotedByHuman, {
    action: "promote",
    mode: "human",
    approvedBy: "owner:rob",
    requiresHuman: true,
    landingBlocked: false,
  });

  // 4. An upstream pull request is never treated as a main promotion, even under main-automatic.
  const upstream = evaluateMainPromotion({
    landing: "main-automatic",
    requiredChecks: ["tests"],
    passedChecks: ["tests"],
    targetKind: "upstream-pr",
    humanApprovedBy: "owner:rob",
  });
  assert.equal(upstream.action, "refuse");
  if (upstream.action === "refuse") assert.match(upstream.reason, /upstream pull request/i);

  // integration-branch stays on integration branch.
  assert.equal(
    evaluateMainPromotion({
      landing: "integration-branch",
      requiredChecks: ["tests"],
      passedChecks: ["tests"],
      targetKind: "local-main",
    }).action,
    "stay_on_integration",
  );
});

for (const backend of backends) {
  test(`${backend.name}: P10c MainPromotionGate reads live IntegrationPolicyService including installation lock`, async () => {
    const world = await backend.open();
    try {
      const storage = world.storage;
      const projects = await ProjectService.open(storage, { holder: "c1" });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(storage, epoch);
      const policy = IntegrationPolicyService.withEpoch(storage, epoch);
      const gate = new MainPromotionGate(policy);

      const boot = await principals.bootstrapOwner({ name: "rob" });
      const owner = await principals.authenticate(boot.token);
      const projectId = (await projects.createProject({ commandId: cid("p"), actor: owner.id, name: "Promo" })).id;

      // Set project to main-automatic with tests required.
      await policy.set(owner, { commandId: cid("s1"), projectId, landing: "main-automatic", requiredChecks: ["tests"] });
      assert.deepEqual(
        await gate.evaluate({ projectId, passedChecks: ["tests"] }),
        { action: "promote", mode: "automatic", requiresHuman: false, landingBlocked: false },
      );

      // Upstream PR is still refused even with main-automatic active.
      assert.equal((await gate.evaluate({ projectId, passedChecks: ["tests"], targetKind: "upstream-pr" })).action, "refuse");

      // Enabling the installation lock immediately blocks main-automatic on existing projects.
      await policy.setDefault(owner, { commandId: cid("lock"), forbidMainAutomatic: true });
      const locked = await gate.evaluate({ projectId, passedChecks: ["tests"] });
      assert.equal(locked.action, "blocked_by_lock");
      assert.equal(locked.landingBlocked, false);

      // Lifting the lock and switching to human-promotes waits for a human without blocking landing.
      await policy.setDefault(owner, { commandId: cid("unlock"), forbidMainAutomatic: false, expectedRevision: 1 });
      await policy.set(owner, { commandId: cid("s2"), projectId, landing: "human-promotes", expectedRevision: 2 });
      const waiting = await gate.evaluate({ projectId, passedChecks: ["tests"] });
      assert.equal(waiting.action, "wait_human");
      assert.equal(waiting.landingBlocked, false);
      const approved = await gate.evaluate({ projectId, passedChecks: ["tests"], humanApprovedBy: owner.id });
      assert.equal(approved.action, "promote");

      // MainPromotionService: branch-scoped grant enforcement + non-blocking human-promotes snapshot request.
      const svc = MainPromotionService.withEpoch(storage, epoch, policy);
      const SHA = "a".repeat(40);
      const agNoGrantId = (await principals.enroll(owner, { commandId: cid("ag-ng"), kind: "agent", name: "no-grant", grants: [] })).id;
      const agNoGrant = await principals.authenticate((await principals.issueCredential(owner, agNoGrantId)).token);
      const agBranchId = (await principals.enroll(owner, { commandId: cid("ag-bg"), kind: "agent", name: "branch-grant", grants: [{ action: "integration.promote.main", project: projectId }] })).id;
      const agBranch = await principals.authenticate((await principals.issueCredential(owner, agBranchId)).token);

      // Under human-promotes: creates awaiting_human snapshot without holding integrator lease; owner approves.
      const req = await svc.promote(agNoGrant, { commandId: cid("hp1"), projectId, snapshotRef: SHA, integrationBranch: "integrate", passedChecks: ["tests"] });
      assert.equal(req.status, "awaiting_human");
      assert.equal(req.holdsIntegratorLease, false);
      await assert.rejects(() => svc.approveHumanPromotion(agBranch, { commandId: cid("hpa-ag"), promotionId: req.id, expectedRevision: 1, expectedSnapshotRef: SHA }), (e: unknown) => e instanceof DomainError && e.code === "forbidden");
      const doneHuman = await svc.approveHumanPromotion(owner, { commandId: cid("hpa-own"), promotionId: req.id, expectedRevision: 1, expectedSnapshotRef: SHA });
      assert.equal(doneHuman.promotedRef, SHA);

      // Under main-automatic: requires branch-scoped integration.promote grant; promotes automatically with no human step.
      await policy.set(owner, { commandId: cid("s3"), projectId, landing: "main-automatic", expectedRevision: 3 });
      await assert.rejects(() => svc.promote(agNoGrant, { commandId: cid("ma-no"), projectId, snapshotRef: SHA, integrationBranch: "integrate", passedChecks: ["tests"] }), (e: unknown) => e instanceof DomainError && e.code === "forbidden");
      const doneAuto = await svc.promote(agBranch, { commandId: cid("ma-ok"), projectId, snapshotRef: SHA, integrationBranch: "integrate", passedChecks: ["tests"] });
      assert.equal(doneAuto.status, "promoted");
      assert.equal(doneAuto.mode, "automatic");
      assert.equal(doneAuto.holdsIntegratorLease, false);
    } finally {
      await world.close();
    }
  });
}
