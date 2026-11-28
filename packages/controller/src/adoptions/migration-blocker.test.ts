import assert from "node:assert/strict";
import { after, test } from "node:test";
import { BLOCKER_TYPES, BlockerService, defaultBasis } from "../domain/blockers.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { migrationBlockerSummary } from "./affected.js";

// Card B05, typed migration blocker slice: `migration_needed` is a first-class BlockerType so a paused
// or open task whose adopted tool version was set aside, revoked or dropped gets a durable, typed
// blocker that blocks dispatch until resolved and survives controller restarts.

after(stopServer);

const now = Date.parse("2026-11-28T12:45:00.000Z");
const options = { clock: () => new Date(now).toISOString(), pause: async () => undefined };
let n = 0;
const cid = (label: string): string => `mb-${label}-${n++}`;

test("migration_needed is in BLOCKER_TYPES with technical default basis and clear deterministic summaries", () => {
  assert.ok(BLOCKER_TYPES.includes("migration_needed"));
  assert.equal(defaultBasis("migration_needed"), "technical");
  assert.match(migrationBlockerSummary({ adoptionId: "adp-aaaaaaaaaaaaaaaaaaaa", toolName: "toolbox.lint", version: "1.0.0", standing: "revoked" }), /revoked in the catalog/);
  assert.match(migrationBlockerSummary({ adoptionId: "adp-aaaaaaaaaaaaaaaaaaaa", toolName: "toolbox.lint", version: "1.0.0", standing: "set-aside" }), /set aside in the catalog/);
  assert.match(migrationBlockerSummary({ adoptionId: "adp-aaaaaaaaaaaaaaaaaaaa", toolName: "toolbox.lint", version: "1.0.0", standing: "gone" }), /no longer in the catalog/);
});

for (const backend of backends) {
  test(`${backend.name}: a migration_needed blocker opens on a task, survives restart, and clears on resolution`, async () => {
    const world = await backend.open();
    try {
      const projects = await ProjectService.open(world.storage, { holder: "c1", ...options });
      const epoch = projects.epoch;
      const proj = (await projects.createProject({ commandId: cid("p"), actor: "owner:rob", name: "A" })).id;
      const taskId = (await projects.createTask({ commandId: cid("t"), actor: "owner:rob", projectId: proj, title: "Paused task" })).id;
      const subject = { kind: "task", id: taskId };
      const blockers = BlockerService.withEpoch(world.storage, epoch, options);
      const summary = migrationBlockerSummary({ adoptionId: "adp-aaaaaaaaaaaaaaaaaaaa", toolName: "toolbox.lint", version: "1.0.0", standing: "set-aside" });
      const opened = await blockers.openBlocker({ commandId: cid("open"), actor: "controller", type: "migration_needed", subject, summary, resolver: "owner" });
      assert.equal(opened.replayed, false);

      // Fresh service (restart) still sees the open migration_needed blocker.
      const blockers2 = BlockerService.withEpoch(world.storage, epoch, options);
      const live = await blockers2.openFor("migration_needed", subject);
      assert.ok(live !== undefined);
      assert.equal(live.id, opened.id);
      assert.equal(live.type, "migration_needed");
      assert.equal(live.summary, summary);
      assert.equal(live.resolver, "owner");

      await blockers2.resolveBlocker({ commandId: cid("res"), actor: "owner:rob", blockerId: opened.id, expectedRevision: live.revision, resolution: "Migrated task to toolbox.lint 1.1.0" });
      assert.equal(await blockers2.openFor("migration_needed", subject), undefined);
    } finally {
      await world.close();
    }
  });
}
