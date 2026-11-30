/**
 * X10: Partition and remote-worker safety campaign.
 *
 * Exercises partition, failover, fencing, stop-authority, and reconnect-replay
 * invariants against real production `@nimblenewt/controller` services + `SqliteStorage`
 * with deterministic trace IDs:
 *  - x10-trace-01: Split-brain primary fencing (old epoch fenced after successor promotes via promoteController / assertStartAllowed)
 *  - x10-trace-02: Stale remote worker heartbeat & generation fencing after network partition (partitioned worker cannot mutate task or double-execute after handoff/reclaim)
 *  - x10-trace-03: Remote stop authority contract (StopService / PauseService / AssignmentService stop & checked resume invalidating stale evidence)
 *  - x10-trace-04: Reconnect & catch-up with idempotent replay (no duplicate execution, zero silent stuck states)
 */
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  AgentService,
  ArtifactService,
  AssignmentService,
  DomainError,
  FileBlobStore,
  HostService,
  PauseRefused,
  PauseService,
  PrincipalService,
  ProjectService,
  SqliteStorage,
  StopService,
  StorageError,
  recovery,
  type StopPorts,
} from "@nimblenewt/controller";

interface MatrixRow {
  readonly traceId: string;
  readonly scenario: string;
  readonly outcome: "passed";
  readonly stuckStates: 0;
  readonly detail: string;
}

const CAPS = {
  os: "linux",
  arch: "x64",
  harnesses: [{ name: "pi", version: "1.3.0" }],
  isolation: ["bubblewrap"],
  tools: [],
  workspaces: [],
};

const isStaleEpoch = (err: unknown): boolean =>
  (err instanceof StorageError && err.kind === "stale_epoch") ||
  (err instanceof DomainError && err.code === "stale_epoch") ||
  /stale_epoch|no longer the primary/i.test(String((err as Error)?.message ?? ""));

test("X10: partition and remote-worker safety campaign passes with deterministic trace IDs and zero silent stuck states", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-x10-campaign-"));
  const matrix: MatrixRow[] = [];

  try {
    // =========================================================================
    // x10-trace-01: Split-brain primary fencing (promoteController / assertStartAllowed)
    // =========================================================================
    {
      const dbPath = join(dir, "x10-trace-01.sqlite");
      const storage = await SqliteStorage.open({ path: dbPath });
      const T = "2026-11-30T10:00:00.000Z";
      const clock = () => T;
      const now = () => new Date(T);
      try {
        const blobsA = await FileBlobStore.open({ directory: join(dir, "blobs-a") });
        const artifactsA = await ArtifactService.open(storage, blobsA, { holder: "ctl-primary-a", clock });
        const epochA = await storage.currentEpoch();
        await artifactsA.publish({
          commandId: "x10-trace-01:pub-a",
          actor: "owner:rob",
          name: "pre-failover-report",
          files: [{ path: "report.txt", content: Buffer.from("state-before-partition") }],
        });

        // Write fenced recovery manifest under primary A and replicate blobs to successor B.
        const manifestDir = join(dir, "manifest-01");
        await recovery.writeFencedRecoveryManifest({ storage, epoch: epochA, directory: manifestDir, now });
        cpSync(join(dir, "blobs-a"), join(dir, "blobs-b"), { recursive: true, force: false, errorOnExist: false });
        const blobsB = await FileBlobStore.open({ directory: join(dir, "blobs-b") });

        // Promote successor ctl-primary-b: fences ctl-primary-a first, then names ctl-primary-b.
        const promoted = await recovery.promoteController({
          storage,
          manifestDirectory: manifestDir,
          blobs: blobsB,
          successor: "ctl-primary-b",
          promotionId: "x10-trace-01-p1",
          now,
        });
        assert.equal(promoted.controller, "promoted");
        assert.equal(promoted.fencedEpoch, epochA);
        assert.equal(promoted.fencedHolder, "ctl-primary-a");
        assert.equal(promoted.fenceEpoch, epochA + 1);

        // Old primary A (still holding its open handle at epochA) is fenced on every write & manifest write.
        await assert.rejects(
          () =>
            artifactsA.publish({
              commandId: "x10-trace-01:split-brain-write",
              actor: "owner:rob",
              name: "split-brain",
              files: [{ path: "bad.txt", content: Buffer.from("must-fail") }],
            }),
          isStaleEpoch,
        );
        await assert.rejects(
          () => recovery.writeFencedRecoveryManifest({ storage, epoch: epochA, directory: manifestDir, now }),
          (e: unknown) => e instanceof recovery.RecoveryWriteRefused && e.reason === "stale_epoch",
        );

        // Returning old primary A or any unauthorized holder is refused at startup by assertStartAllowed.
        const fenceEpoch = await storage.currentEpoch();
        await assert.rejects(
          () => recovery.assertStartAllowed(storage, "ctl-primary-a", fenceEpoch),
          /named ctl-primary-b .*fenced/i,
        );
        await assert.rejects(
          () => recovery.assertStartAllowed(storage, "ctl-rogue", fenceEpoch),
          /may not use this store/i,
        );
        // Only the promoted successor passes assertStartAllowed and can take the new epoch.
        await recovery.assertStartAllowed(storage, "ctl-primary-b", fenceEpoch);

        const artifactsB = await ArtifactService.open(storage, blobsB, { holder: "ctl-primary-b", clock });
        await artifactsB.publish({
          commandId: "x10-trace-01:pub-b",
          actor: "owner:rob",
          name: "post-failover-report",
          files: [{ path: "ok.txt", content: Buffer.from("state-after-failover") }],
        });
        const epochB = await storage.currentEpoch();
        assert.ok(epochB > fenceEpoch);
        // Old primary A remains permanently fenced even after successor B has started.
        await assert.rejects(() => recovery.assertStartAllowed(storage, "ctl-primary-a", epochB), /may not use this store/i);

        matrix.push({
          traceId: "x10-trace-01",
          scenario: "split-brain primary fencing via promoteController + assertStartAllowed",
          outcome: "passed",
          stuckStates: 0,
          detail: `ctl-primary-a (epoch ${epochA}) fenced at epoch ${fenceEpoch}; ctl-primary-b promoted to epoch ${epochB}`,
        });
      } finally {
        await storage.close();
      }
    }

    // =========================================================================
    // x10-trace-02: Stale remote worker heartbeat & generation fencing after partition
    // =========================================================================
    {
      const dbPath = join(dir, "x10-trace-02.sqlite");
      const storage = await SqliteStorage.open({ path: dbPath });
      let nowMs = Date.parse("2026-11-30T11:00:00.000Z");
      const clock = () => new Date(nowMs).toISOString();
      try {
        const projects = await ProjectService.open(storage, { holder: "ctl-x10-02", clock });
        const epoch = projects.epoch;
        const principals = PrincipalService.withEpoch(storage, epoch, { clock });
        const assign = AssignmentService.withEpoch(storage, epoch, projects, { clock });
        const hosts = HostService.withEpoch(storage, epoch, assign, { clock, staleAfterMs: 30_000 });

        const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
        await principals.enroll(owner, { commandId: "x10-trace-02:en-ha", kind: "host", name: "worker-a", grants: [] });
        await principals.enroll(owner, { commandId: "x10-trace-02:en-hb", kind: "host", name: "worker-b", grants: [] });
        const hostA = await principals.authenticate((await principals.issueCredential(owner, "host:worker-a")).token);
        const hostB = await principals.authenticate((await principals.issueCredential(owner, "host:worker-b")).token);

        await hosts.announce(hostA, { commandId: "x10-trace-02:ann-a", capabilities: CAPS });
        await hosts.announce(hostB, { commandId: "x10-trace-02:ann-b", capabilities: CAPS });
        await hosts.heartbeat(hostA, { commandId: "x10-trace-02:hb-a-1", sequence: 1 });
        await hosts.heartbeat(hostA, { commandId: "x10-trace-02:hb-a-2", sequence: 2 });
        await hosts.heartbeat(hostB, { commandId: "x10-trace-02:hb-b-1", sequence: 1 });

        // Replayed / out-of-order stale heartbeat sequence is rejected so an old packet cannot fake liveness.
        await assert.rejects(
          () => hosts.heartbeat(hostA, { commandId: "x10-trace-02:hb-a-old", sequence: 1 }),
          (e: unknown) => e instanceof DomainError && e.code === "invalid_command",
        );

        const projectId = (await projects.createProject({ commandId: "x10-trace-02:proj", actor: owner.id, name: "Partitioned Work" })).id;
        const taskId = (await projects.createTask({ commandId: "x10-trace-02:task", actor: owner.id, projectId, title: "Remote execution" })).id;
        await projects.transitionTask({ commandId: "x10-trace-02:ready", actor: owner.id, taskId, expectedRevision: 1, to: "ready" });

        const workerA = { kind: "agent" as const, id: "worker-a" };
        const workerB = { kind: "agent" as const, id: "worker-b" };
        await assign.assignTask({ commandId: "x10-trace-02:assign-a", actor: owner.id, taskId, owner: workerA });
        const a1 = (await assign.getAssignment(taskId))!;
        const attA = await assign.admitAttempt({
          commandId: "x10-trace-02:admit-a",
          actor: "host:worker-a",
          taskId,
          expectedRevision: a1.revision,
          generation: a1.generation,
          owner: workerA,
        });

        // Simulate network partition isolating worker A past staleAfterMs while worker B keeps beating.
        nowMs += 45_000;
        await hosts.heartbeat(hostB, { commandId: "x10-trace-02:hb-b-2", sequence: 2 });
        const statusA = await hosts.status(owner, "host:worker-a");
        const statusB = await hosts.status(owner, "host:worker-b");
        assert.equal(statusA?.freshness, "stale", "partitioned host A must be marked stale");
        assert.equal(statusB?.freshness, "fresh", "healthy host B must remain fresh");

        // Controller reclaims and hands off the task to worker B (generation advances).
        const a1Active = (await assign.getAssignment(taskId))!;
        await assign.transferTask({
          commandId: "x10-trace-02:handoff-b",
          actor: owner.id,
          taskId,
          expectedRevision: a1Active.revision,
          to: workerB,
          reason: "worker-a partitioned and stale",
        });
        const a2 = (await assign.getAssignment(taskId))!;
        assert.ok(a2.generation > a1.generation);

        // Partitioned worker A attempts a fenced task mutation with its old generation/attempt -> FENCED!
        const taskNow = (await projects.getTask(taskId))!;
        await assert.rejects(
          () =>
            assign.transitionTask({
              commandId: "x10-trace-02:stale-mutate",
              actor: "host:worker-a",
              taskId,
              expectedRevision: taskNow.revision,
              to: "in_progress",
              fence: { generation: a1.generation, attemptId: attA.id },
            }),
          (e: unknown) => e instanceof DomainError && e.code === "fenced",
        );

        // Partitioned worker A attempts to admit another attempt under its old generation -> REFUSED!
        await assert.rejects(
          () =>
            assign.admitAttempt({
              commandId: "x10-trace-02:stale-admit",
              actor: "host:worker-a",
              taskId,
              expectedRevision: a2.revision,
              generation: a1.generation,
              owner: workerA,
            }),
          (e: unknown) => e instanceof DomainError && /does not own task/i.test(e.message),
        );

        // Worker B admits and executes under the new generation cleanly with no double-execution.
        const attB = await assign.admitAttempt({
          commandId: "x10-trace-02:admit-b",
          actor: "host:worker-b",
          taskId,
          expectedRevision: a2.revision,
          generation: a2.generation,
          owner: workerB,
        });
        await assign.transitionTask({
          commandId: "x10-trace-02:progress-b",
          actor: "host:worker-b",
          taskId,
          expectedRevision: taskNow.revision,
          to: "in_progress",
          fence: { generation: a2.generation, attemptId: attB.id },
        });
        assert.equal((await projects.getTask(taskId))?.state, "in_progress");

        matrix.push({
          traceId: "x10-trace-02",
          scenario: "stale remote worker heartbeat & generation fencing after partition",
          outcome: "passed",
          stuckStates: 0,
          detail: `host:worker-a marked stale; old gen ${a1.generation}/${attA.id} fenced; worker-b progressed on gen ${a2.generation}/${attB.id}`,
        });
      } finally {
        await storage.close();
      }
    }

    // =========================================================================
    // x10-trace-03: Remote stop authority contract & checked resume invalidating stale evidence
    // =========================================================================
    {
      const dbPath = join(dir, "x10-trace-03.sqlite");
      const storage = await SqliteStorage.open({ path: dbPath });
      const clock = () => "2026-11-30T12:00:00.000Z";
      try {
        const projects = await ProjectService.open(storage, { holder: "ctl-x10-03", clock });
        const epoch = projects.epoch;
        const principals = PrincipalService.withEpoch(storage, epoch, { clock });
        const agents = AgentService.withEpoch(storage, epoch, { clock });
        const pauses = PauseService.withEpoch(storage, epoch, {}, { clock });
        const assign = AssignmentService.withEpoch(storage, epoch, projects, {
          clock,
          attemptGate: async (tId) => {
            const st = await pauses.status(owner, tId);
            return st?.paused ? `task ${tId} is paused/stopped` : undefined;
          },
        });

        const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
        const ag = await agents.create(owner, { commandId: "x10-trace-03:ag", friendlyName: "Remote Worker" });
        const unprivileged = await principals.authenticate((await principals.issueCredential(owner, `agent:${ag.id}`)).token);

        const projectId = (await projects.createProject({ commandId: "x10-trace-03:proj", actor: owner.id, name: "Stop Contract" })).id;
        const taskId = (await projects.createTask({ commandId: "x10-trace-03:task", actor: owner.id, projectId, title: "Stoppable remote job" })).id;
        await projects.transitionTask({ commandId: "x10-trace-03:ready", actor: owner.id, taskId, expectedRevision: 1, to: "ready" });
        await assign.assignTask({ commandId: "x10-trace-03:assign", actor: owner.id, taskId, owner: { kind: "agent", id: ag.id } });
        const a0 = (await assign.getAssignment(taskId))!;
        const att1 = await assign.admitAttempt({
          commandId: "x10-trace-03:admit-1",
          actor: `agent:${ag.id}`,
          taskId,
          expectedRevision: a0.revision,
          generation: a0.generation,
          owner: { kind: "agent", id: ag.id },
        });

        const calls: string[] = [];
        const ports: StopPorts = {
          inventory: async () => {
            calls.push("inventory");
            return [{ kind: "foreground", ref: att1.id, description: "active remote attempt", state: "running" }];
          },
          cleanup: async () => {
            calls.push("cleanup");
            return { remaining: [] };
          },
          checkpoint: async () => {
            calls.push("checkpoint");
            return { checkpointId: "cp-x10-03", durable: true, artifactsDurable: true };
          },
          terminate: async () => {
            calls.push("terminate");
            return { ended: true, unresolved: [] };
          },
          release: async () => {
            calls.push("release");
          },
        };
        const stops = StopService.withEpoch(storage, epoch, pauses, ports, { clock });

        // Unauthorized agent cannot stop the task.
        await assert.rejects(
          () => stops.request(unprivileged, { commandId: "x10-trace-03:stop-unauth", scope: { kind: "task", id: taskId }, mode: "stop", reason: "unauthorized" }),
          (e: unknown) => e instanceof DomainError && e.code === "forbidden",
        );

        // Owner issues remote stop and advances it to terminal durable completion.
        const req = await stops.request(owner, {
          commandId: "x10-trace-03:stop-req",
          scope: { kind: "task", id: taskId },
          mode: "stop",
          reason: "partition stop authority test",
        });
        await stops.advance(owner, { intentId: req.intentId });
        const intent = await stops.get(owner, req.intentId);
        assert.equal(intent?.phase, "done");
        assert.equal(intent?.outcome?.state, "stopped");
        assert.ok(calls.includes("checkpoint") && calls.includes("terminate"), `expected checkpoint+terminate, got ${calls.join(",")}`);

        const gateWhileStopped = await pauses.gate(owner, { kind: "task", id: taskId });
        assert.equal(gateWhileStopped?.intent, "pause");
        const stopGateRequestId = gateWhileStopped!.requestId!;
        assert.ok(stopGateRequestId, "stop must record a pause gate requestId");
        assert.ok(await stops.holding(taskId), "finished stop must hold the task while the stop gate stands");

        // While stopped, finishing att1 and trying to admit a new attempt is refused by the pause/stop gate.
        const aBeforeFin = (await assign.getAssignment(taskId))!;
        await assign.finishAttempt({
          commandId: "x10-trace-03:fin-1",
          actor: owner.id,
          taskId,
          expectedRevision: aBeforeFin.revision,
          fence: { generation: aBeforeFin.generation, attemptId: att1.id },
          outcome: "abandoned",
          summary: "remote stop settled",
        });
        const aAfterStop = (await assign.getAssignment(taskId))!;
        await assert.rejects(
          () =>
            assign.admitAttempt({
              commandId: "x10-trace-03:admit-blocked",
              actor: `agent:${ag.id}`,
              taskId,
              expectedRevision: aAfterStop.revision,
              generation: aAfterStop.generation,
              owner: { kind: "agent", id: ag.id },
            }),
          (e: unknown) => (e instanceof DomainError && /paused|stopped/i.test(e.message)) || e instanceof PauseRefused,
        );

        // Checked resume lifts the gate and invalidates the prior stop's hold & stale gateRequestId evidence.
        await pauses.resume(owner, {
          commandId: "x10-trace-03:resume",
          scope: { kind: "task", id: taskId },
          reason: "operator verified safe resume",
        });
        assert.equal(await stops.holding(taskId), undefined, "resuming must invalidate the prior stop's hold");
        // Attempting to use the stale stopGateRequestId on a subsequent pause must be refused (checked hold).
        await pauses.pause(owner, { commandId: "x10-trace-03:new-pause", scope: { kind: "task", id: taskId }, reason: "ordinary pause" });
        assert.equal(await stops.holding(taskId), undefined, "a new ordinary pause must not inherit stale stop evidence");
        await assert.rejects(
          () =>
            pauses.resumeOwnHold(owner, {
              commandId: "x10-trace-03:stale-hold-lift",
              scope: { kind: "task", id: taskId },
              requestId: stopGateRequestId,
              reason: "stale evidence lift must fail",
            }),
          (e: unknown) => e instanceof DomainError,
        );
        // Clean resume allows a fresh attempt to be admitted with zero stuck state.
        await pauses.resume(owner, { commandId: "x10-trace-03:resume-2", scope: { kind: "task", id: taskId }, reason: "ready to run" });
        const att2 = await assign.admitAttempt({
          commandId: "x10-trace-03:admit-2",
          actor: `agent:${ag.id}`,
          taskId,
          expectedRevision: aAfterStop.revision,
          generation: aAfterStop.generation,
          owner: { kind: "agent", id: ag.id },
        });
        assert.notEqual(att2.id, att1.id);

        matrix.push({
          traceId: "x10-trace-03",
          scenario: "remote stop authority contract & checked resume invalidating stale evidence",
          outcome: "passed",
          stuckStates: 0,
          detail: `stop ${req.intentId} settled (stopped); stale hold ${stopGateRequestId} invalidated on resume; fresh attempt ${att2.id} admitted`,
        });
      } finally {
        await storage.close();
      }
    }

    // =========================================================================
    // x10-trace-04: Reconnect & catch-up with idempotent replay (zero duplicates, zero stuck states)
    // =========================================================================
    {
      const dbPath = join(dir, "x10-trace-04.sqlite");
      const storage = await SqliteStorage.open({ path: dbPath });
      const clock = () => "2026-11-30T13:00:00.000Z";
      try {
        const projects = await ProjectService.open(storage, { holder: "ctl-x10-04", clock });
        const epoch = projects.epoch;
        const principals = PrincipalService.withEpoch(storage, epoch, { clock });
        const assign = AssignmentService.withEpoch(storage, epoch, projects, { clock });
        const hosts = HostService.withEpoch(storage, epoch, assign, { clock });

        const owner = await principals.authenticate((await principals.bootstrapOwner({ name: "rob" })).token);
        await principals.enroll(owner, { commandId: "x10-trace-04:en-h", kind: "host", name: "worker-r", grants: [] });
        const hostR = await principals.authenticate((await principals.issueCredential(owner, "host:worker-r")).token);
        await hosts.announce(hostR, { commandId: "x10-trace-04:ann", capabilities: CAPS });

        const projectId = (await projects.createProject({ commandId: "x10-trace-04:proj", actor: owner.id, name: "Reconnect Replay" })).id;
        const task = await projects.createTask({ commandId: "x10-trace-04:task", actor: owner.id, projectId, title: "Idempotent work" });
        await projects.transitionTask({ commandId: "x10-trace-04:ready", actor: owner.id, taskId: task.id, expectedRevision: 1, to: "ready" });
        const workerR = { kind: "agent" as const, id: "worker-r" };
        await assign.assignTask({ commandId: "x10-trace-04:assign", actor: owner.id, taskId: task.id, owner: workerR });
        const a = (await assign.getAssignment(task.id))!;
        const att = await assign.admitAttempt({
          commandId: "x10-trace-04:admit",
          actor: "host:worker-r",
          taskId: task.id,
          expectedRevision: a.revision,
          generation: a.generation,
          owner: workerR,
        });
        const hb1 = await hosts.heartbeat(hostR, { commandId: "x10-trace-04:hb-1", sequence: 1 });
        assert.equal(hb1.replayed, false);

        // Simulated reconnect storm: worker replays identical commandIds for task, assignment, attempt, and heartbeat.
        const replayTask = await projects.createTask({ commandId: "x10-trace-04:task", actor: owner.id, projectId, title: "Idempotent work" });
        assert.equal(replayTask.id, task.id);
        const replayAdmit = await assign.admitAttempt({
          commandId: "x10-trace-04:admit",
          actor: "host:worker-r",
          taskId: task.id,
          expectedRevision: a.revision,
          generation: a.generation,
          owner: workerR,
        });
        assert.equal(replayAdmit.id, att.id, "replayed attempt admission must not spawn a duplicate attempt");
        const replayHb = await hosts.heartbeat(hostR, { commandId: "x10-trace-04:hb-1", sequence: 1 });
        assert.equal(replayHb.replayed, true, "replayed heartbeat commandId must be idempotent");

        // Mutated payload on a replayed commandId is rejected loudly with command_conflict.
        await assert.rejects(
          () => projects.createTask({ commandId: "x10-trace-04:task", actor: owner.id, projectId, title: "TAMPERED TITLE" }),
          (e: unknown) => e instanceof DomainError && e.code === "command_conflict",
        );

        // Catch-up continues cleanly on the next sequence and finishes the attempt with zero stuck states.
        const hb2 = await hosts.heartbeat(hostR, { commandId: "x10-trace-04:hb-2", sequence: 2 });
        assert.equal(hb2.replayed, false);
        const aFin = (await assign.getAssignment(task.id))!;
        await assign.finishAttempt({
          commandId: "x10-trace-04:fin",
          actor: "host:worker-r",
          taskId: task.id,
          expectedRevision: aFin.revision,
          fence: { generation: aFin.generation, attemptId: att.id },
          outcome: "succeeded",
        });
        assert.equal((await assign.getAttempt(att.id))?.state, "succeeded");

        matrix.push({
          traceId: "x10-trace-04",
          scenario: "reconnect & catch-up with idempotent replay",
          outcome: "passed",
          stuckStates: 0,
          detail: `replayed task ${task.id}, attempt ${att.id}, and hb-1 without duplicate execution; mutated replay refused with command_conflict; caught up on hb-2`,
        });
      } finally {
        await storage.close();
      }
    }

    assert.equal(matrix.length, 4);
    assert.ok(matrix.every((r) => r.outcome === "passed" && r.stuckStates === 0));
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
