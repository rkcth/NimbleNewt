import assert from "node:assert/strict";
import { after, test } from "node:test";
import { DomainError } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { PrincipalService } from "../security/principals.js";
import { WorkClassSpendService, allowsQuotaWake, pcAllowanceWithoutCarryover } from "./work-class-spend.js";

after(() => stopServer());

let seq = 0;
const cid = (p: string): string => `${p}-${++seq}`;

test("B01: paused/suspended work is never woken to meet a quota and unused PC creates no catch-up debt", () => {
  assert.equal(allowsQuotaWake({ paused: true, suspended: false, unmetPcSlots: 3 }), false);
  assert.equal(allowsQuotaWake({ paused: false, suspended: true, unmetPcSlots: 3 }), false);
  assert.equal(allowsQuotaWake({ paused: false, suspended: false, unmetPcSlots: 3 }), false);
  assert.equal(pcAllowanceWithoutCarryover(2, 10), 2, "unused prior PC slots never accumulate catch-up debt");
});

for (const backend of backends) {
  test(`${backend.name}: B01 WorkClassSpendService charges reflection/experiment/monitoring to PC, pins workClass against relabeling, enforces PC ceiling and external campaign spend limits`, async () => {
    const world = await backend.open();
    try {
      const projects = await ProjectService.open(world.storage, { holder: "c1" });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(world.storage, epoch);
      const spend = WorkClassSpendService.withEpoch(world.storage, epoch);

      const boot = await principals.bootstrapOwner({ name: "rob" });
      const owner = await principals.authenticate(boot.token);

      // Set PC spend ceiling = 1000 micros.
      await spend.setPcCeiling(owner, { commandId: cid("cap"), pcSpendCeilingMicros: 1000 });

      // Charge reflection, experiment, monitoring -> all billed to PC.
      const c1 = await spend.charge(owner, { commandId: cid("ch1"), taskId: "task-pc-1", workClass: "PC", activity: "reflection", costMicros: 300 });
      const c2 = await spend.charge(owner, { commandId: cid("ch2"), taskId: "task-pc-2", workClass: "PC", activity: "experiment", costMicros: 400 });
      const c3 = await spend.charge(owner, { commandId: cid("ch3"), taskId: "task-pc-3", workClass: "PC", activity: "monitoring", costMicros: 200 });
      assert.deepEqual([c1.billedClass, c2.billedClass, c3.billedClass], ["PC", "PC", "PC"]);
      assert.equal(c3.pcSpentMicros, 900);

      // Relabeling task-pc-1 as P still bills to its pinned class PC and trips the PC ceiling (900 + 200 > 1000).
      await assert.rejects(
        () => spend.charge(owner, { commandId: cid("relabel"), taskId: "task-pc-1", workClass: "P", activity: "model-call", costMicros: 200 }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /PC spend ceiling/.test(e.message),
      );

      // Production review remains P and is NOT blocked by the PC spend ceiling.
      const prodRev = await spend.charge(owner, { commandId: cid("rev"), taskId: "task-p-1", workClass: "P", activity: "review", costMicros: 500 });
      assert.equal(prodRev.billedClass, "P");
      assert.equal(prodRev.pSpentMicros, 500);

      // External campaign spend limit is enforced and survives restart.
      await spend.setCampaignLimit(owner, { commandId: cid("cmp-lim"), campaignId: "ext-outreach-q4", maxCostMicros: 600 });
      const m1 = await spend.chargeCampaign(owner, { commandId: cid("cmp-1"), campaignId: "ext-outreach-q4", costMicros: 450 });
      assert.deepEqual(m1, { spentMicros: 450, remainingMicros: 150 });

      const spendAfterRestart = WorkClassSpendService.withEpoch(world.storage, epoch);
      await assert.rejects(
        () => spendAfterRestart.chargeCampaign(owner, { commandId: cid("cmp-over"), campaignId: "ext-outreach-q4", costMicros: 200 }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /external campaign ext-outreach-q4 limit/.test(e.message),
      );
    } finally {
      await world.close();
    }
  });
}
