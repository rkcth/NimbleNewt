import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AssignmentService } from "../domain/assignments.js";
import { ProjectService } from "../domain/service.js";
import { PrincipalService } from "../security/index.js";
import { SqliteStorage } from "../storage/index.js";
import { EnvironmentService, type EnvironmentManifest, type EnvironmentRuntimeVersionSet } from "./environments.js";

const AGENT = "agent:worker-g11";
const DIGEST = "sha256:" + "a".repeat(64);

function makeManifest(runtimeVersionSet: EnvironmentRuntimeVersionSet): EnvironmentManifest {
  return {
    base: { name: "nn-base", version: "1.0.0", digest: DIGEST },
    packages: [],
    skills: [],
    capabilities: ["task.read"],
    configuration: { installation: 1 },
    limits: { cpus: 2, memoryMb: 2048, diskMb: 2048, processes: 64 },
    protectedExtensions: [],
    runtimeVersionSet,
  };
}

test("G11: full runtimeVersionSet is recorded on environments and checkpoint pins, and old-version metadata is retained for long-suspended work after upgrade", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-g11-env-"));
  const storage = await SqliteStorage.open({ path: join(dir, "store.sqlite") });
  try {
    const opts = { clock: () => "2026-11-29T00:00:00.000Z" };
    const projects = await ProjectService.open(storage, { holder: "ctl-g11", ...opts });
    const principals = PrincipalService.withEpoch(storage, projects.epoch, opts);
    const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
    const assign = AssignmentService.withEpoch(storage, projects.epoch, projects, opts);
    const project = (await projects.createProject({ commandId: "p-1", actor: owner.id, name: "G11" })).id;
    const taskId = (await projects.createTask({ commandId: "t-1", actor: owner.id, projectId: project, title: "Long suspended" })).id;
    await projects.transitionTask({ commandId: "tr-1", actor: owner.id, taskId, expectedRevision: 1, to: "ready" });
    const ownerRef = { kind: "agent" as const, id: "worker-g11" };
    await assign.assignTask({ commandId: "as-1", actor: owner.id, taskId, owner: ownerRef });
    const a = (await assign.getAssignment(taskId))!;
    const attId = (await assign.admitAttempt({ commandId: "ad-1", actor: "worker", taskId, expectedRevision: a.revision, generation: a.generation, owner: ownerRef })).id;

    const envs = EnvironmentService.withEpoch(storage, projects.epoch, {
      ...opts,
      reservedDigest: async () => undefined,
      skillUsable: async () => true,
    });

    const v1: EnvironmentRuntimeVersionSet = {
      piDurableVersion: "1.3.0",
      nodeVersion: "22.19.0",
      adapterVersion: "0.0.0",
      checkpointFormat: 2,
      historyFormat: "pi-durable:1",
      storageMarkerFormat: 1,
    };
    const v2: EnvironmentRuntimeVersionSet = {
      ...v1,
      piDurableVersion: "1.4.0",
      adapterVersion: "0.1.0",
    };

    // 1. Stage & activate v1 environment, then pin a long-suspended checkpoint on v1.
    const r1 = await envs.change(owner, { commandId: "stage-v1", agentId: AGENT, manifest: makeManifest(v1), reason: "initial v1 runtime" });
    await envs.activate(owner, { commandId: "act-v1", agentId: AGENT, revision: r1.revision, observed: {} });
    const pin = await envs.pin(owner, { commandId: "pin-ckpt-v1", attemptId: attId, agentId: AGENT, kind: "checkpoint" });
    assert.deepEqual(pin.runtimeVersionSet, v1);

    // 2. Upgrade the agent's active environment to v2.
    const r2 = await envs.change(owner, { commandId: "stage-v2", agentId: AGENT, manifest: makeManifest(v2), reason: "upgrade to pi-durable 1.4.0", expectedRevision: r1.revision });
    await envs.activate(owner, { commandId: "act-v2", agentId: AGENT, revision: r2.revision, observed: {} });

    const current = await envs.get(owner, AGENT);
    assert.deepEqual(current?.active?.manifest.runtimeVersionSet, v2);

    // 3. Long-suspended checkpoint still resolves its original v1 runtimeVersionSet!
    const resumed = await envs.resume(owner, attId, "checkpoint");
    assert.deepEqual(resumed.manifest.runtimeVersionSet, v1);
    assert.deepEqual(resumed.pin.runtimeVersionSet, v1);
  } finally {
    await storage.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
