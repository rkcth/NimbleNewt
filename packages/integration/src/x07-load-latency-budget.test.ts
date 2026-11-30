/**
 * X07: Load, inquiry latency, and budget behavior campaign.
 *
 * Benchmarks and verifies:
 *  1. Concurrent task admissions + status/inquiry reads under load on real `startController`
 *     + SQLite, asserting bounded p50/p95 inquiry latency and 100% admission integrity.
 *  2. `WorkClassSpendService` PC ceiling, work-class pinning against relabeling, P isolation,
 *     and external campaign spend ceiling with zero drift across service reopen.
 *  3. `BudgetService` reservation/settlement accounting with partial-settle release, exact
 *     `spent + available === limit` invariant (zero drift), hard stop at ceiling, and
 *     `BudgetClosedError` enforcement after close.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import {
  BudgetClosedError,
  BudgetService,
  DomainError,
  WorkClassSpendService,
  startController,
  type EnvironmentFacts,
  type FilesystemDetector,
} from "@nimblenewt/controller";
import { PI } from "@nimblenewt/controller/testing";

const ext4: FilesystemDetector = async () => ({ type: "ext4", network: false });
const facts: EnvironmentFacts = { platform: "linux", arch: "x64", osRelease: "6.8.0-generic", nodeVersion: "22.19.0" };

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx]!;
}

test("X07: concurrent task admissions, bounded p50/p95 inquiry latency, and exact budget/work-class ceiling enforcement", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-x07-bench-"));
  const dbPath = join(dir, "controller.sqlite");
  let nowMs = Date.parse("2026-11-30T12:00:00.000Z");
  const clock = (): string => {
    nowMs += 100;
    return new Date(nowMs).toISOString();
  };

  try {
    const controller = await startController({
      storage: { kind: "sqlite", path: dbPath },
      dataDirectory: dir,
      argv: [],
      env: {},
      facts,
      filesystem: ext4,
      harnesses: [PI],
      print: () => undefined,
    });

    try {
      const boot = await controller.services.principals.bootstrapOwner({ name: "owner-x07" });
      const ownerToken = boot.token;
      const owner = await controller.services.principals.authenticate(ownerToken);

      const api = async (op: string, args: Record<string, unknown> = {}, commandId?: string) => {
        const res = (await controller.api.handle(ownerToken, {
          v: 1,
          op,
          ...(commandId === undefined ? {} : { commandId }),
          args,
        } as never)) as any;
        assert.equal(res.ok, true, `${op} failed: ${JSON.stringify(res)}`);
        return res.result;
      };

      // ---- Part 1: Concurrent task admissions + status/inquiry reads under load ----
      const proj = await api("project.create", { name: "X07-Load", goal: "Benchmark admissions & inquiries" }, "x07-proj");
      const projectId = proj.id as string;

      const workerCount = 6;
      const workerIds: string[] = [];
      for (let w = 0; w < workerCount; w++) {
        const ag = await controller.services.agents.create(owner, {
          commandId: `x07-agent-${w}`,
          friendlyName: `Worker-${w}`,
          roles: ["author"],
        });
        workerIds.push(ag.id);
      }

      const taskCount = 30;
      const admitStart = performance.now();

      // Create, ready, assign, and admit 30 tasks in concurrent batches while measuring inquiry/status latency
      const inquiryLatenciesMs: number[] = [];
      const admittedTaskIds: string[] = [];
      const batchSize = 6;

      for (let b = 0; b < taskCount; b += batchSize) {
        const batchIndices = Array.from({ length: Math.min(batchSize, taskCount - b) }, (_, i) => b + i);

        // Concurrent admissions in this batch
        const admissions = Promise.all(
          batchIndices.map(async (i) => {
            const workerId = workerIds[i % workerCount]!;
            const created = await controller.services.projects.createTask({
              commandId: `x07-t-create-${i}`,
              actor: owner.id,
              projectId,
              title: `Load task ${i}`,
            });
            await controller.services.projects.transitionTask({
              commandId: `x07-t-ready-${i}`,
              actor: owner.id,
              taskId: created.id,
              expectedRevision: created.revision,
              to: "ready",
            });
            await controller.services.assignments.assignTask({
              commandId: `x07-t-assign-${i}`,
              actor: owner.id,
              taskId: created.id,
              owner: { kind: "agent", id: workerId },
            });
            const a = (await controller.services.assignments.getAssignment(created.id))!;
            const att = await controller.services.assignments.admitAttempt({
              commandId: `x07-t-admit-${i}`,
              actor: `agent:${workerId}`,
              taskId: created.id,
              expectedRevision: a.revision,
              generation: a.generation,
              owner: { kind: "agent", id: workerId },
              harness: "pi",
            });
            assert.ok(att.id.startsWith("att-"));
            return created.id;
          }),
        );

        // Concurrent status & inquiry reads under the active admission load
        const reads = Promise.all(
          Array.from({ length: 12 }, async (_, r) => {
            const t0 = performance.now();
            if (r % 3 === 0) {
              await api("status.ask", { request: { kind: "overview" } });
            } else if (r % 3 === 1) {
              await api("inquiry.pending", {});
            } else {
              await api("task.list", { projectId });
            }
            inquiryLatenciesMs.push(performance.now() - t0);
          }),
        );

        const [batchIds] = await Promise.all([admissions, reads]);
        admittedTaskIds.push(...batchIds);
      }

      const admitElapsedMs = performance.now() - admitStart;
      assert.equal(admittedTaskIds.length, taskCount, "all 30 concurrent task admissions must succeed");
      assert.ok(inquiryLatenciesMs.length >= 60, `expected >= 60 inquiry samples, got ${inquiryLatenciesMs.length}`);

      const sorted = [...inquiryLatenciesMs].sort((a, b) => a - b);
      const p50 = percentile(sorted, 50);
      const p95 = percentile(sorted, 95);
      const max = sorted[sorted.length - 1]!;

      // Generous deterministic thresholds (safe on slow 2-core Windows/macOS CI runners while catching deadlocks/runaways)
      assert.ok(p50 < 2000, `p50 inquiry latency too high: ${p50.toFixed(2)}ms (admit elapsed ${admitElapsedMs.toFixed(1)}ms)`);
      assert.ok(p95 < 5000, `p95 inquiry latency too high: ${p95.toFixed(2)}ms (max ${max.toFixed(2)}ms)`);

      // ---- Part 2: WorkClassSpendService ceiling enforcement & zero drift ----
      const spend = WorkClassSpendService.withEpoch(controller.storage, controller.epoch, { clock });
      await spend.setPcCeiling(owner, { commandId: "x07-pc-cap", pcSpendCeilingMicros: 1000 });

      const c1 = await spend.charge(owner, { commandId: "x07-pc-1", taskId: admittedTaskIds[0]!, workClass: "PC", activity: "reflection", costMicros: 300 });
      const c2 = await spend.charge(owner, { commandId: "x07-pc-2", taskId: admittedTaskIds[1]!, workClass: "PC", activity: "experiment", costMicros: 400 });
      const c3 = await spend.charge(owner, { commandId: "x07-pc-3", taskId: admittedTaskIds[2]!, workClass: "PC", activity: "monitoring", costMicros: 300 });
      assert.deepEqual([c1.billedClass, c2.billedClass, c3.billedClass], ["PC", "PC", "PC"]);
      assert.equal(c3.pcSpentMicros, 1000, "exact PC spend accounting at ceiling");

      // Hard stop at PC ceiling (even for 1 micro, and even if relabeled as P)
      await assert.rejects(
        () => spend.charge(owner, { commandId: "x07-pc-over", taskId: admittedTaskIds[3]!, workClass: "PC", activity: "experiment", costMicros: 1 }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /PC spend ceiling/.test(e.message),
      );
      await assert.rejects(
        () => spend.charge(owner, { commandId: "x07-pc-relabel", taskId: admittedTaskIds[0]!, workClass: "P", activity: "model-call", costMicros: 1 }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /PC spend ceiling/.test(e.message),
      );

      // Production P work remains unaffected by PC ceiling
      const pCharge = await spend.charge(owner, { commandId: "x07-p-1", taskId: admittedTaskIds[4]!, workClass: "P", activity: "review", costMicros: 750 });
      assert.equal(pCharge.billedClass, "P");
      assert.equal(pCharge.pSpentMicros, 750);

      // External campaign ceiling enforcement + reopen persistence (zero drift)
      await spend.setCampaignLimit(owner, { commandId: "x07-cmp-lim", campaignId: "x07-outreach", maxCostMicros: 600 });
      const cmp1 = await spend.chargeCampaign(owner, { commandId: "x07-cmp-1", campaignId: "x07-outreach", costMicros: 400 });
      const cmp2 = await spend.chargeCampaign(owner, { commandId: "x07-cmp-2", campaignId: "x07-outreach", costMicros: 200 });
      assert.deepEqual(cmp1, { spentMicros: 400, remainingMicros: 200 });
      assert.deepEqual(cmp2, { spentMicros: 600, remainingMicros: 0 });

      const spendReopened = WorkClassSpendService.withEpoch(controller.storage, controller.epoch, { clock });
      await assert.rejects(
        () => spendReopened.chargeCampaign(owner, { commandId: "x07-cmp-over", campaignId: "x07-outreach", costMicros: 1 }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /external campaign x07-outreach limit/.test(e.message),
      );

      // ---- Part 3: BudgetService ceiling enforcement & exact zero-drift accounting ----
      const budgets = BudgetService.withEpoch(controller.storage, controller.epoch, { clock });
      const budgetTaskId = admittedTaskIds[5]!;
      const limitCost = 10_000;
      const limitCompute = 5_000;
      await budgets.open(owner, {
        commandId: "x07-b-open",
        taskId: budgetTaskId,
        currency: "USD",
        costMicros: limitCost,
        computeMs: limitCompute,
      });

      // 4 reserve + settle cycles with partial settlements (unspent reservation returns to available)
      const settlements: [number, number, number, number][] = [
        // [reserveCost, settleCost, reserveCompute, settleCompute]
        [3_000, 2_250, 1_500, 1_100],
        [3_000, 3_000, 1_500, 1_400],
        [2_500, 1_750, 1_200, 1_000],
        [2_500, 2_500, 1_200, 1_000],
      ];
      let expectedCost = 0;
      let expectedCompute = 0;
      for (let i = 0; i < settlements.length; i++) {
        const [rCost, sCost, rComp, sComp] = settlements[i]!;
        const resv = await budgets.reserve(owner, {
          commandId: `x07-b-res-${i}`,
          taskId: budgetTaskId,
          costMicros: rCost,
          computeMs: rComp,
          purpose: `load-step-${i}`,
          activity: "model-call",
        });
        await budgets.settle(owner, {
          commandId: `x07-b-set-${i}`,
          reservationId: resv.id,
          costMicros: sCost,
          computeMs: sComp,
        });
        expectedCost += sCost;
        expectedCompute += sComp;
      }

      const report = (await budgets.report(owner, budgetTaskId))!;
      assert.equal(report.spent.costMicros, expectedCost, "exact cost spend accounting");
      assert.equal(report.spent.computeMs, expectedCompute, "exact compute spend accounting");
      assert.equal(report.reservedInFlight.costMicros, 0);
      assert.equal(report.reservedInFlight.computeMs, 0);
      assert.equal(report.overrun.costMicros, 0);
      assert.equal(report.spent.costMicros + report.available.costMicros, limitCost, "zero cost drift");
      assert.equal(report.spent.computeMs + report.available.computeMs, limitCompute, "zero compute drift");
      assert.equal(report.available.costMicros, 500);
      assert.equal(report.available.computeMs, 500);

      // Hard stop when reservation exceeds remaining available ceiling (501 > 500)
      await assert.rejects(
        () => budgets.reserve(owner, {
          commandId: "x07-b-over-cost",
          taskId: budgetTaskId,
          costMicros: 501,
          computeMs: 100,
          purpose: "exceed-cost",
          activity: "model-call",
        }),
        (e: unknown) => e instanceof DomainError,
      );
      await assert.rejects(
        () => budgets.reserve(owner, {
          commandId: "x07-b-over-compute",
          taskId: budgetTaskId,
          costMicros: 100,
          computeMs: 501,
          purpose: "exceed-compute",
          activity: "model-call",
        }),
        (e: unknown) => e instanceof DomainError,
      );

      // Exact boundary reservation (500 == 500) succeeds and settles to 0 remaining
      const finalRes = await budgets.reserve(owner, {
        commandId: "x07-b-exact",
        taskId: budgetTaskId,
        costMicros: 500,
        computeMs: 500,
        purpose: "exact-ceiling",
        activity: "model-call",
      });
      await budgets.settle(owner, {
        commandId: "x07-b-exact-settle",
        reservationId: finalRes.id,
        costMicros: 500,
        computeMs: 500,
      });
      const finalReport = (await budgets.report(owner, budgetTaskId))!;
      assert.equal(finalReport.spent.costMicros, limitCost);
      assert.equal(finalReport.spent.computeMs, limitCompute);
      assert.equal(finalReport.available.costMicros, 0);
      assert.equal(finalReport.available.computeMs, 0);

      // Closing budget refuses any further reservation with BudgetClosedError
      await budgets.close(owner, { commandId: "x07-b-close", taskId: budgetTaskId });
      await assert.rejects(
        () => budgets.reserve(owner, {
          commandId: "x07-b-after-close",
          taskId: budgetTaskId,
          costMicros: 1,
          computeMs: 1,
          purpose: "after-close",
          activity: "model-call",
        }),
        (e: unknown) => e instanceof BudgetClosedError,
      );
    } finally {
      await controller.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
