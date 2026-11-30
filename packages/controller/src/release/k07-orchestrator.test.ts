import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  DowntimeInbox,
  runMaintenanceOrchestration,
  testMigrationOnIsolatedCopy,
  type MaintenanceOrchestrationPorts,
  type QuarantineRuntimeMode,
  type VerificationStage,
} from "./maintenance-orchestrator.js";

function makeBasePorts(
  overrides: Partial<MaintenanceOrchestrationPorts> = {},
  log: string[] = [],
  modes: QuarantineRuntimeMode[] = [],
  notices: { level: string; summary: string; detail: string }[] = [],
  quarantined: { id: string; reason: string }[] = [],
): MaintenanceOrchestrationPorts {
  return {
    windowId: "rwin-k07test000000000001",
    candidateId: "rel-2.0.0",
    previousReleaseId: "rel-1.9.0",
    checkpointDigest: "a".repeat(64),
    healthDeadlineMs: 30_000,
    acquireSingleWriter: async (h) => { log.push(`lock:${h}`); return true; },
    releaseSingleWriter: async (h) => { log.push(`unlock:${h}`); },
    setRuntimeMode: async (m) => { modes.push(m); log.push(`mode:d=${m.dispatchEnabled},e=${m.effectsEnabled}`); },
    verifyStartup: async () => { log.push("verify:startup"); return { ok: true }; },
    verifyRegistration: async () => { log.push("verify:registration"); return { ok: true }; },
    verifyLocalAdmin: async () => { log.push("verify:localAdmin"); return { ok: true }; },
    verifyFakeTaskCycle: async () => { log.push("verify:fakeTaskCycle"); return { ok: true }; },
    commitRelease: async (id) => { log.push(`commit:${id}`); },
    terminateCandidateTree: async (id) => { log.push(`terminate:${id}`); return { terminatedPids: [4101, 4102] }; },
    restoreCheckpoint: async (digest) => { log.push(`restore:${digest.slice(0, 8)}`); },
    verifyOldRelease: async (id) => { log.push(`verify-old:${id}`); return { ok: true }; },
    quarantineCandidate: async (id, reason) => { quarantined.push({ id, reason }); log.push(`quarantine:${id}`); },
    notifyOwner: async (n) => { notices.push(n); log.push(`notify:${n.level}`); },
    ...overrides,
  };
}

test("K07 Prepare: testMigrationOnIsolatedCopy tests migration on an isolated copy without touching the live store", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-k07-iso-"));
  try {
    const liveDb = join(dir, "controller.sqlite");
    writeFileSync(liveDb, "live-db-bytes-v1", "utf8");

    const ok = await testMigrationOnIsolatedCopy({
      liveDatabasePath: liveDb,
      candidateId: "rel-2.0.0",
      runMigration: async (isolatedPath, fakeServices) => {
        assert.notEqual(isolatedPath, liveDb);
        assert.equal(fakeServices.dispatchEnabled, false);
        assert.equal(fakeServices.effectsEnabled, false);
        assert.equal(fakeServices.networkEnabled, false);
        // Mutating the isolated copy must never mutate the live file.
        writeFileSync(isolatedPath, "migrated-db-bytes-v2", "utf8");
        return { ok: true };
      },
    });
    assert.equal(ok.ok, true);
    assert.equal(readFileSync(liveDb, "utf8"), "live-db-bytes-v1");

    const bad = await testMigrationOnIsolatedCopy({
      liveDatabasePath: liveDb,
      candidateId: "rel-2.0.1-bad",
      runMigration: async () => ({ ok: false, problems: ["foreign key violation on isolated copy"] }),
    });
    assert.equal(bad.ok, false);
    assert.match(bad.problems[0]!, /foreign key violation/);
    assert.equal(readFileSync(liveDb, "utf8"), "live-db-bytes-v1");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("K07 DowntimeInbox: persists and drains acknowledged input independently, and reports unavailability on overflow or schema mismatch", () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-k07-inbox-"));
  try {
    const inbox = new DowntimeInbox({ directory: dir, maxEntries: 2, now: () => "2026-11-29T12:00:00.000Z" });
    const a1 = inbox.acknowledge({ actor: "owner:rob", channel: "web", text: "pause billing sync" });
    assert.equal(a1.accepted, true);
    const a2 = inbox.acknowledge({ actor: "owner:rob", channel: "cli", text: "status check" });
    assert.equal(a2.accepted, true);
    // Overflow explicitly reports unavailability rather than silently dropping.
    const a3 = inbox.acknowledge({ actor: "owner:rob", channel: "web", text: "third message" });
    assert.equal(a3.accepted, false);
    if (!a3.accepted) {
      assert.equal(a3.unavailable, true);
      assert.match(a3.reason, /full/i);
    }

    // Re-open from disk (independent of controller storage) and drain.
    const reopened = new DowntimeInbox({ directory: dir, maxEntries: 2 });
    const drained = reopened.drain();
    assert.equal(drained.length, 2);
    assert.equal(drained[0]!.text, "pause billing sync");
    assert.equal(reopened.peek().length, 0);

    // Incompatible schema version explicitly reports unavailability.
    writeFileSync(join(dir, "downtime-inbox.json"), JSON.stringify({ schemaVersion: 999, entries: [] }), "utf8");
    const bad = reopened.acknowledge({ actor: "owner:rob", channel: "web", text: "hello" });
    assert.equal(bad.accepted, false);
    if (!bad.accepted) assert.match(bad.reason, /incompatible/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("K07 §44 happy path: quarantined activation (single-writer, dispatch/effects disabled) -> 4-stage verify -> commit -> inbox drain", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-k07-happy-"));
  try {
    const inbox = new DowntimeInbox({ directory: dir });
    inbox.acknowledge({ actor: "owner:rob", channel: "web", text: "queued during window" });

    const log: string[] = [];
    const modes: QuarantineRuntimeMode[] = [];
    const notices: { level: string; summary: string; detail: string }[] = [];
    const res = await runMaintenanceOrchestration(makeBasePorts({ inbox }, log, modes, notices));

    assert.equal(res.outcome, "committed");
    assert.equal(res.activeReleaseId, "rel-2.0.0");
    assert.equal(res.drainedInboxCount, 1);
    assert.equal(res.dispatchEnabled, true);
    assert.equal(res.effectsEnabled, true);
    // First runtime mode set MUST be quarantined (dispatch=false, effects=false) before any verification runs.
    assert.equal(modes[0]!.dispatchEnabled, false);
    assert.equal(modes[0]!.effectsEnabled, false);
    assert.deepEqual(log.slice(0, 7), [
      "lock:maintenance:rwin-k07test000000000001",
      "mode:d=false,e=false",
      "verify:startup",
      "verify:registration",
      "verify:localAdmin",
      "verify:fakeTaskCycle",
      "commit:rel-2.0.0",
    ]);
    assert.equal(inbox.peek().length, 0);
    assert.equal(notices[0]!.level, "notice");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("K07 §44 fault matrix: failure at each verification stage triggers full revert (terminate tree, restore state, verify old release, quarantine candidate)", async () => {
  const stages: readonly VerificationStage[] = ["startup", "registration", "localAdmin", "fakeTaskCycle"];
  for (const stage of stages) {
    const log: string[] = [];
    const modes: QuarantineRuntimeMode[] = [];
    const notices: { level: string; summary: string; detail: string }[] = [];
    const quarantined: { id: string; reason: string }[] = [];

    const failOverride: Partial<MaintenanceOrchestrationPorts> =
      stage === "startup" ? { verifyStartup: async () => ({ ok: false, detail: "crash on boot" }) }
      : stage === "registration" ? { verifyRegistration: async () => ({ ok: false, detail: "worker handshake refused" }) }
      : stage === "localAdmin" ? { verifyLocalAdmin: async () => ({ ok: false, detail: "admin 503" }) }
      : { verifyFakeTaskCycle: async () => ({ ok: false, detail: "checkpoint restore mismatch" }) };

    const res = await runMaintenanceOrchestration(makeBasePorts(failOverride, log, modes, notices, quarantined));
    assert.equal(res.outcome, "reverted", `stage ${stage} should revert`);
    assert.equal(res.failedStage, stage);
    assert.equal(res.activeReleaseId, "rel-1.9.0");
    assert.equal(res.quarantinedCandidateId, "rel-2.0.0");
    assert.deepEqual(res.terminatedPids, [4101, 4102]);
    assert.equal(res.checkpointRestored, true);
    assert.equal(quarantined.length, 1);
    assert.equal(quarantined[0]!.id, "rel-2.0.0");
    assert.ok(log.includes("terminate:rel-2.0.0"));
    assert.ok(log.includes("restore:aaaaaaaa"));
    assert.ok(log.includes("verify-old:rel-1.9.0"));
    assert.ok(!log.some((l) => l.startsWith("commit:")));
    assert.equal(notices[0]!.level, "needs-you");
  }
});

test("K07 §44 fault matrix: both candidate and old release failing enters bounded recovery mode with dispatch/effects disabled", async () => {
  const log: string[] = [];
  const modes: QuarantineRuntimeMode[] = [];
  const notices: { level: string; summary: string; detail: string }[] = [];
  const quarantined: { id: string; reason: string }[] = [];

  const res = await runMaintenanceOrchestration(
    makeBasePorts(
      {
        verifyFakeTaskCycle: async () => ({ ok: false, detail: "fake task restore failed" }),
        verifyOldRelease: async () => ({ ok: false, detail: "old release failed health check after restore" }),
      },
      log,
      modes,
      notices,
      quarantined,
    ),
  );

  assert.equal(res.outcome, "bounded-recovery");
  assert.equal(res.activeReleaseId, null);
  assert.equal(res.dispatchEnabled, false);
  assert.equal(res.effectsEnabled, false);
  assert.equal(res.quarantinedCandidateId, "rel-2.0.0");
  assert.equal(res.boundedRecoveryDiagnostics?.autoRetryHalted, true);
  assert.match(res.boundedRecoveryDiagnostics?.candidateFailure ?? "", /fake task restore failed/);
  assert.match(res.boundedRecoveryDiagnostics?.oldReleaseFailure ?? "", /old release failed/);
  // Last mode set keeps dispatch & effects disabled.
  assert.equal(modes.at(-1)!.dispatchEnabled, false);
  assert.equal(modes.at(-1)!.effectsEnabled, false);
  assert.equal(notices[0]!.level, "needs-you");
  assert.match(notices[0]!.summary, /bounded recovery/i);
});

test("K07 §44 fault matrix: single-writer contention blocks activation without switching or enabling dispatch", async () => {
  const log: string[] = [];
  const res = await runMaintenanceOrchestration(makeBasePorts({ acquireSingleWriter: async () => false }, log));
  assert.equal(res.outcome, "reverted");
  assert.equal(res.failedStage, "single-writer");
  assert.equal(res.activeReleaseId, "rel-1.9.0");
  assert.ok(!log.some((l) => l.startsWith("verify:") || l.startsWith("commit:")));
});
