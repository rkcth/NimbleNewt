import assert from "node:assert/strict";
import { after, test } from "node:test";
import { DomainError } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { PrincipalService } from "../security/principals.js";
import { AcceptanceService } from "./acceptance.js";
import { SubmissionService } from "./submissions.js";

after(() => stopServer());

let seq = 0;
const cid = (p: string): string => `${p}-${++seq}`;

for (const backend of backends) {
  test(`${backend.name}: P02 verifyLandedHead refuses acceptance and voids review/acceptance when landed head diverges from linked code submission`, async () => {
    const world = await backend.open();
    try {
      const projects = await ProjectService.open(world.storage, { holder: "c1" });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(world.storage, epoch);
      const submissions = SubmissionService.withEpoch(world.storage, epoch, async () => ["author"]);

      let headMatches = true;
      const acceptance = AcceptanceService.withEpoch(world.storage, epoch, {
        rolesOf: async () => [],
        contractVersion: async () => 1,
        verifyLandedHead: async (_taskId, submissionId) =>
          headMatches ? { ok: true } : { ok: false, reason: `landed head moved past ${submissionId}` },
      });

      const boot = await principals.bootstrapOwner({ name: "rob" });
      const owner = await principals.authenticate(boot.token);
      const projectId = (await projects.createProject({ commandId: cid("p"), actor: owner.id, name: "Code" })).id;
      const taskId = (await projects.createTask({ commandId: cid("t"), actor: owner.id, projectId, title: "Ship feature" })).id;
      const devId = (await principals.enroll(owner, { commandId: cid("ag"), kind: "agent", name: "dev", grants: [{ action: "task.read", project: projectId }, { action: "task.work", project: projectId }] })).id;
      const dev = await principals.authenticate((await principals.issueCredential(owner, devId)).token);

      const sub = await submissions.record(dev, {
        commandId: cid("sub"),
        taskId,
        kind: "code",
        role: "author",
        base: "b".repeat(40),
        tree: "a".repeat(40),
        patchId: "c".repeat(40),
      });

      const dlv = await acceptance.draft(owner, {
        commandId: cid("dlv"),
        taskId,
        type: "code",
        title: "Feature code",
        audience: ["project"],
        accessScope: "project",
        responsibleAgent: dev.id,
        submissionIds: [sub.id],
      });
      await acceptance.submit(owner, { commandId: cid("s1"), id: dlv.id, expectedRevision: 1, contractVersion: 1 });
      await acceptance.startReview(owner, { commandId: cid("r1"), id: dlv.id, version: 1, expectedRevision: 2 });

      // 1. Landed head diverges before acceptance -> accept refuses AND invalidates back to submitted.
      headMatches = false;
      await assert.rejects(
        () => acceptance.accept(owner, { commandId: cid("a1"), id: dlv.id, version: 1, expectedRevision: 3 }),
        (e: unknown) => e instanceof DomainError && e.code === "integrity" && /landed head moved/.test(e.message),
      );
      const afterMismatch = (await acceptance.get(owner, dlv.id)) as { version?: { state?: string } };
      assert.equal(afterMismatch.version?.state, "submitted", "review voided back to submitted");
      const hist = await acceptance.events(owner, dlv.id, { limit: 50 });
      assert.ok(hist.items.some((e: unknown) => (e as { kind?: string; reason?: string }).kind === "invalidated" && /landed head moved/.test(String((e as { reason?: string }).reason ?? ""))), "invalidation event records landed-head mismatch");

      // 2. Once landed head matches again, review and accept succeed.
      headMatches = true;
      await acceptance.startReview(owner, { commandId: cid("r2"), id: dlv.id, version: 1 });
      await acceptance.accept(owner, { commandId: cid("a2"), id: dlv.id, version: 1 });
      const okCheck = await acceptance.check(owner, { commandId: cid("c1"), id: dlv.id });
      assert.equal(okCheck.ok, true);
      assert.equal(okCheck.invalidated, false);

      // 3. If landed head diverges after acceptance, check detects it and voids the acceptance.
      headMatches = false;
      const badCheck = await acceptance.check(owner, { commandId: cid("c2"), id: dlv.id });
      assert.equal(badCheck.ok, false);
      assert.equal(badCheck.invalidated, true);
      const afterCheck = (await acceptance.get(owner, dlv.id)) as { version?: { state?: string } };
      assert.equal(afterCheck.version?.state, "submitted");
    } finally {
      await world.close();
    }
  });
}
