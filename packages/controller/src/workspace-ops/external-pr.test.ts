import assert from "node:assert/strict";
import { after, test } from "node:test";
import { DomainError } from "../domain/errors.js";
import { ProjectService } from "../domain/service.js";
import { backends, stopServer } from "../domain/testing/backends.js";
import { PrincipalService } from "../security/principals.js";
import { ExternalPrService } from "./external-pr.js";

after(() => stopServer());

let seq = 0;
const cid = (p: string): string => `${p}-${++seq}`;
const SHA1 = "a".repeat(40);
const SHA2 = "b".repeat(40);
const ATTR = { authorName: "Rob", authorEmail: "rob@example.com", coAuthors: ["Agent <agent@example.com>"], signedOffBy: "Rob <rob@example.com>" };

for (const backend of backends) {
  test(`${backend.name}: P05 ExternalPrService enforces separate grants, branch protection/CI, main-landing refusal, attribution, revisions and effect ledger`, async () => {
    const world = await backend.open();
    try {
      const projects = await ProjectService.open(world.storage, { holder: "c1" });
      const epoch = projects.epoch;
      const principals = PrincipalService.withEpoch(world.storage, epoch);
      const prs = ExternalPrService.withEpoch(world.storage, epoch);

      const boot = await principals.bootstrapOwner({ name: "rob" });
      const owner = await principals.authenticate(boot.token);
      const projectId = (await projects.createProject({ commandId: cid("p"), actor: owner.id, name: "Upstream" })).id;
      const taskId = (await projects.createTask({ commandId: cid("t"), actor: owner.id, projectId, title: "Fix parser" })).id;

      // Agent with ONLY local workspace edit grant cannot push, open PR, or merge.
      const localOnlyId = (await principals.enroll(owner, { commandId: cid("ag1"), kind: "agent", name: "local-editor", grants: [{ action: "workspace.manage", project: projectId }] })).id;
      const localOnly = await principals.authenticate((await principals.issueCredential(owner, localOnlyId)).token);

      // Agent with push + PR grants (still no merge grant).
      const prAgentId = (await principals.enroll(owner, { commandId: cid("ag2"), kind: "agent", name: "pr-author", grants: [{ action: "external.push", project: projectId }, { action: "external.pr", project: projectId }] })).id;
      const prAgent = await principals.authenticate((await principals.issueCredential(owner, prAgentId)).token);

      await assert.rejects(
        () => prs.openPr(localOnly, { commandId: cid("o1"), projectId, taskId, remote: "origin", targetBranch: "main", sourceBranch: "fix/parser", commitRef: SHA1, title: "Fix parser", attribution: ATTR }),
        (e: unknown) => e instanceof DomainError && e.code === "forbidden" && /local edit grant does not permit push/.test(e.message),
      );

      // Landing on main never pushes upstream (P05 + P10c).
      await assert.rejects(
        () => prs.openPr(owner, { commandId: cid("o-main"), projectId, taskId, remote: "origin", targetBranch: "main", sourceBranch: "main", commitRef: SHA1, title: "Auto", attribution: ATTR, sourceOperation: "main-landing" }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /landing on main never pushes upstream/.test(e.message),
      );

      // Missing sign-off when required is refused.
      await assert.rejects(
        () => prs.openPr(prAgent, { commandId: cid("o-nosign"), projectId, taskId, remote: "origin", targetBranch: "main", sourceBranch: "fix/parser", commitRef: SHA1, title: "Fix parser", attribution: { authorName: "Rob", authorEmail: "rob@example.com" }, signOffRequired: true }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /signedOffBy/.test(e.message),
      );

      // Opening a PR records both push and pr.open effect-ledger entries and attribution.
      const opened = await prs.openPr(prAgent, {
        commandId: cid("open"),
        projectId,
        taskId,
        remote: "origin",
        targetBranch: "main",
        sourceBranch: "fix/parser",
        commitRef: SHA1,
        title: "Fix parser edge case",
        attribution: ATTR,
        signOffRequired: true,
        externalUrl: "https://example.invalid/org/repo/pull/42",
      });
      assert.equal(opened.effectIds.length, 2);
      assert.ok(opened.effectIds.every((id) => id.startsWith("eff-")));

      // Revision after review comments advances commitRef and appends revision + effect entry.
      const revised = await prs.revisePr(prAgent, {
        commandId: cid("rev"),
        prId: opened.id,
        expectedRevision: 1,
        commitRef: SHA2,
        addressedComments: ["comment-101: add edge test"],
        note: "Added regression test",
      });
      assert.equal(revised.round, 2);
      assert.ok(revised.effectId.startsWith("eff-"));

      // Agent with push+PR but no external.merge grant cannot merge.
      await assert.rejects(
        () => prs.recordMerge(prAgent, { commandId: cid("m-ag"), prId: opened.id, expectedRevision: 2, expectedCommitRef: SHA2, branchProtectionPassed: true, ciPassed: true }),
        (e: unknown) => e instanceof DomainError && e.code === "forbidden",
      );

      // Even the owner cannot bypass branch protection or CI on merge.
      await assert.rejects(
        () => prs.recordMerge(owner, { commandId: cid("m-nobp"), prId: opened.id, expectedRevision: 2, expectedCommitRef: SHA2, branchProtectionPassed: false, ciPassed: true }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /does not bypass branch protection or required CI/.test(e.message),
      );
      await assert.rejects(
        () => prs.recordMerge(owner, { commandId: cid("m-noci"), prId: opened.id, expectedRevision: 2, expectedCommitRef: SHA2, branchProtectionPassed: true, ciPassed: false }),
        (e: unknown) => e instanceof DomainError && e.code === "invalid_command" && /does not bypass branch protection or required CI/.test(e.message),
      );

      // Once branch protection & CI pass, owner merge succeeds and records pr.merge effect.
      const merged = await prs.recordMerge(owner, { commandId: cid("m-ok"), prId: opened.id, expectedRevision: 2, expectedCommitRef: SHA2, branchProtectionPassed: true, ciPassed: true });
      assert.ok(merged.effectId.startsWith("eff-"));

      const view = await prs.get(opened.id);
      assert.equal(view?.status, "merged");
      assert.equal(view?.revisions.length, 2);
      assert.equal(view?.effects.length, 4);
      assert.deepEqual(view?.effects.map((e) => e.operation), ["push", "pr.open", "pr.revise", "pr.merge"]);
      assert.equal(view?.attribution.signedOffBy, ATTR.signedOffBy);
    } finally {
      await world.close();
    }
  });
}
