import assert from "node:assert/strict";
import { after, test } from "node:test";
import { DomainError } from "../domain/errors.js";
import { CommandRunner } from "../domain/runner.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { PrincipalService } from "../security/principals.js";
import { RETENTION_DEFAULTS, RetentionService } from "./index.js";

after(() => stopServer());

let seq = 0;
const cid = (p: string): string => `${p}-${++seq}`;

for (const backend of backends) {
  test(`${backend.name}: K06 compactArchivedImprovement removes only aged-out ended adoptions and unreferenced ended experiments`, async () => {
    const world = await backend.open();
    try {
      const DAY = 24 * 60 * 60 * 1000;
      let now = Date.parse("2026-11-01T00:00:00Z");
      const options = { clock: () => new Date(now).toISOString() };
      const projects = await ProjectService.open(world.storage, { holder: "c1", ...options });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(world.storage, epoch, options);
      const boot = await principals.bootstrapOwner({ name: "rob" });
      const owner = await principals.authenticate(boot.token);
      const agId = (await principals.enroll(owner, { commandId: cid("ag"), kind: "agent", name: "worker", grants: [] })).id;
      const agent = await principals.authenticate((await principals.issueCredential(owner, agId)).token);
      const projectId = (await projects.createProject({ commandId: cid("p"), actor: owner.id, name: "Compact" })).id;

      // Seed records at t=0:
      // - exp-old-ended: concluded, NOT in index, NOT cited -> SHOULD be compacted
      // - exp-cited: concluded, NOT in index, CITED by active adoption -> MUST STAY
      // - exp-indexed: concluded, IN index -> MUST STAY
      // - adp-old-ended: withdrawn, NOT in index -> SHOULD be compacted
      // - adp-active: active, cites exp-cited -> MUST STAY
      // - adp-indexed: declined, IN index -> MUST STAY
      const runner = new CommandRunner(world.storage, epoch, options);
      await runner.command("test.seed", { commandId: cid("seed"), actor: owner.id }, async () => ({
        payload: { projectId },
        build: async () => ({
          ref: { kind: "experiment", id: "exp-old-ended" },
          creates: true,
          changes: [
            { type: "create", ref: { kind: "experiment", id: "exp-old-ended" }, body: { projectId, status: "concluded" } },
            { type: "create", ref: { kind: "experiment", id: "exp-cited" }, body: { projectId, status: "concluded" } },
            { type: "create", ref: { kind: "experiment", id: "exp-indexed" }, body: { projectId, status: "concluded" } },
            { type: "create", ref: { kind: "experiment-index", id: projectId }, body: { ids: ["exp-indexed"] } },
            { type: "create", ref: { kind: "adoption", id: "adp-old-ended" }, body: { projectId, status: "withdrawn", experimentId: "exp-old-ended" } },
            { type: "create", ref: { kind: "adoption", id: "adp-active" }, body: { projectId, status: "active", experimentId: "exp-cited" } },
            { type: "create", ref: { kind: "adoption", id: "adp-indexed" }, body: { projectId, status: "declined", experimentId: "exp-indexed" } },
            { type: "create", ref: { kind: "adoption-index", id: projectId }, body: { ids: ["adp-active", "adp-indexed"] } },
          ],
          detail: {},
        }),
      }));

      const retention = RetentionService.withEpoch(
        world.storage,
        epoch,
        { settings: { effective: async () => ({ ...RETENTION_DEFAULTS, reserveBytes: 0, thinkingAuto: false }) }, now: () => now } as never,
        options,
      );

      // Non-owner is refused.
      await assert.rejects(
        () => retention.compactArchivedImprovement(agent, { commandId: cid("ag-try"), olderThanDays: 30, dryRun: true }),
        (e: unknown) => e instanceof DomainError && e.code === "forbidden",
      );

      // Too young (0 days elapsed < 30 days): nothing compacted.
      const tooYoung = await retention.compactArchivedImprovement(owner, { commandId: cid("young"), olderThanDays: 30, dryRun: true });
      assert.equal(tooYoung.candidates.length, 0);

      // Advance 40 days: dry-run previews exactly adp-old-ended and exp-old-ended.
      now += 40 * DAY;
      const preview = await retention.compactArchivedImprovement(owner, { commandId: cid("prev"), olderThanDays: 30, dryRun: true });
      assert.equal(preview.dryRun, true);
      assert.deepEqual(
        preview.candidates.map((c) => `${c.kind}/${c.id}`).sort(),
        ["adoption/adp-old-ended", "experiment/exp-old-ended"],
      );
      assert.equal(preview.compacted, 0);

      // Live run compacts exactly those two and preserves all protected records.
      const ran = await retention.compactArchivedImprovement(owner, { commandId: cid("run"), olderThanDays: 30 });
      assert.equal(ran.dryRun, false);
      assert.equal(ran.compacted, 2);
      assert.equal(ran.skipped, 0);

      assert.equal(await runner.get("adoption", "adp-old-ended"), undefined);
      assert.equal(await runner.get("experiment", "exp-old-ended"), undefined);
      assert.notEqual(await runner.get("experiment", "exp-cited"), undefined, "experiment cited by active adoption stays");
      assert.notEqual(await runner.get("experiment", "exp-indexed"), undefined, "indexed experiment stays");
      assert.notEqual(await runner.get("adoption", "adp-active"), undefined, "active adoption stays");
      assert.notEqual(await runner.get("adoption", "adp-indexed"), undefined, "indexed adoption stays");
    } finally {
      await world.close();
    }
  });
}
