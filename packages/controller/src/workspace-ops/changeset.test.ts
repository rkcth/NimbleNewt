import assert from "node:assert/strict";
import { after, test } from "node:test";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { PrincipalService } from "../security/principals.js";
import { MultiRepoChangeSetService, nextResumableStep } from "./changeset.js";

after(() => stopServer());

let seq = 0;
const cid = (p: string): string => `${p}-${++seq}`;
const SHA1 = "1".repeat(40);
const SHA2 = "2".repeat(40);
const SHA3 = "3".repeat(40);

for (const backend of backends) {
  test(`${backend.name}: P05 MultiRepoChangeSetService records review order, shows partial completion, and resumes without treating changes as atomic`, async () => {
    const world = await backend.open();
    try {
      const projects = await ProjectService.open(world.storage, { holder: "c1" });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(world.storage, epoch);
      const changesets = MultiRepoChangeSetService.withEpoch(world.storage, epoch);

      const boot = await principals.bootstrapOwner({ name: "rob" });
      const owner = await principals.authenticate(boot.token);
      const projectId = (await projects.createProject({ commandId: cid("p"), actor: owner.id, name: "Multi" })).id;
      const taskId = (await projects.createTask({ commandId: cid("t"), actor: owner.id, projectId, title: "API bump" })).id;

      // Create out of order to verify reviewOrder sorts by explicit order.
      const created = await changesets.create(owner, {
        commandId: cid("cs"),
        projectId,
        taskId,
        title: "Bump shared protocol across contracts, sdk, and cli",
        steps: [
          { repoId: "cli", remote: "origin", targetBranch: "main", order: 3 },
          { repoId: "contracts", remote: "origin", targetBranch: "main", order: 1 },
          { repoId: "sdk", remote: "origin", targetBranch: "main", order: 2 },
        ],
      });
      assert.deepEqual(created.reviewOrder, ["contracts", "sdk", "cli"]);

      // 1. Complete repo 1 (contracts).
      const r1 = await changesets.recordStep(owner, { commandId: cid("s1"), changesetId: created.id, expectedRevision: 1, repoId: "contracts", status: "completed", commitRef: SHA1 });
      assert.equal(r1.state, "partial");

      // 2. Fail repo 2 (sdk): state stays "partial" and repo 1's completed state is preserved (never atomic).
      const r2 = await changesets.recordStep(owner, { commandId: cid("s2"), changesetId: created.id, expectedRevision: 2, repoId: "sdk", status: "failed", error: "upstream CI flaky" });
      assert.equal(r2.state, "partial");

      const mid = await changesets.get(created.id);
      assert.equal(mid?.atomic, false);
      assert.equal(mid?.completedCount, 1);
      assert.equal(mid?.failedCount, 1);
      assert.equal(mid?.pendingCount, 1);
      assert.equal(nextResumableStep(mid!)?.repoId, "sdk", "resumes from the failed step in review order");

      // 3. Resume repo 2 and finish repo 3.
      await changesets.recordStep(owner, { commandId: cid("s2-retry"), changesetId: created.id, expectedRevision: 3, repoId: "sdk", status: "completed", commitRef: SHA2 });
      const beforeLast = await changesets.get(created.id);
      assert.equal(nextResumableStep(beforeLast!)?.repoId, "cli");

      const r3 = await changesets.recordStep(owner, { commandId: cid("s3"), changesetId: created.id, expectedRevision: 4, repoId: "cli", status: "completed", commitRef: SHA3 });
      assert.equal(r3.state, "completed");

      const done = await changesets.get(created.id);
      assert.equal(done?.completedCount, 3);
      assert.equal(done?.failedCount, 0);
      assert.equal(nextResumableStep(done!), undefined);
    } finally {
      await world.close();
    }
  });
}
