import assert from "node:assert/strict";
import { test } from "node:test";
import { CHECKPOINT_FORMAT, HISTORY_FORMAT } from "./checkpoints.js";
import { PINNED_PI_DURABLE_VERSION } from "./runtime.js";
import { STORAGE_MARKER_FORMAT } from "./storage-compat.js";
import { evaluateRuntimeUpgrade, type RuntimeUpgradePlan, type RuntimeVersionSet } from "./upgrade-gate.js";

// Card G11: runtime upgrade qualification gate — unknown mapping, semantics change, native/wire
// collision, pre-activation checks and fixtures, old-version retention, and post-activation resume gate.

const prevVersion: RuntimeVersionSet = {
  piDurableVersion: PINNED_PI_DURABLE_VERSION,
  nodeVersion: "22.19.0",
  adapterVersion: "0.1.0",
  checkpointFormat: CHECKPOINT_FORMAT,
  historyFormat: HISTORY_FORMAT,
  storageMarkerFormat: STORAGE_MARKER_FORMAT,
};

const targetVersion: RuntimeVersionSet = {
  ...prevVersion,
  piDurableVersion: "1.4.0",
  adapterVersion: "0.2.0",
};

function passingPlan(over: Partial<RuntimeUpgradePlan> = {}): RuntimeUpgradePlan {
  return {
    previousVersionSet: prevVersion,
    targetVersionSet: targetVersion,
    retainedVersions: [prevVersion],
    upstreamInventory: [
      { name: "pi.checkpoint", semanticsDigest: "sha256:aaa", nativeCommands: ["pi-ckpt"], wireNames: ["checkpoint", "checkpoint.ok"] },
      { name: "pi.compact", semanticsDigest: "sha256:bbb", nativeCommands: ["pi-compact"], wireNames: ["compact", "compact.ok"] },
    ],
    compatibilityMap: [
      { upstreamName: "pi.checkpoint", adapterName: "adapter.checkpoint", expectedSemanticsDigest: "sha256:aaa" },
      { upstreamName: "pi.compact", adapterName: "adapter.compact", expectedSemanticsDigest: "sha256:bbb" },
    ],
    reservedNativeCommands: ["nimblenewt-guard", "nimblenewt-stop"],
    reservedWireNames: ["start", "ready", "fault"],
    checks: {
      g02Passed: true,
      g03Passed: true,
      reservedScanPassed: true,
      rollbackVerified: true,
      fixtures: {
        pausedAgents: true,
        suspendedAgents: true,
        pendingDecisions: true,
        queuedCommands: true,
        interruptedEffects: true,
        branches: true,
      },
    },
    postActivationVerified: true,
    ...over,
  };
}

test("a complete, verified runtime upgrade plan allows activation and agent resume", () => {
  const v = evaluateRuntimeUpgrade(passingPlan());
  assert.deepEqual(v.blockers, []);
  assert.equal(v.ok, true);
  assert.equal(v.activateAllowed, true);
  assert.equal(v.resumeAllowed, true);
});

test("agents cannot resume until post-activation verification passes", () => {
  const v = evaluateRuntimeUpgrade(passingPlan({ postActivationVerified: false }));
  assert.equal(v.ok, true);
  assert.equal(v.activateAllowed, true);
  assert.equal(v.resumeAllowed, false);
});

test("an unknown upstream mapping blocks activation", () => {
  const plan = passingPlan();
  const v = evaluateRuntimeUpgrade({
    ...plan,
    upstreamInventory: [...plan.upstreamInventory, { name: "pi.new-feature", semanticsDigest: "sha256:ccc", nativeCommands: [], wireNames: [] }],
  });
  assert.equal(v.ok, false);
  assert.equal(v.activateAllowed, false);
  assert.equal(v.resumeAllowed, false);
  assert.ok(v.blockers.some((b) => b.code === "unknown_mapping" && /pi\.new-feature/.test(b.detail)));
});

test("a name-only mapping fails when semantics change", () => {
  const plan = passingPlan();
  const v = evaluateRuntimeUpgrade({
    ...plan,
    upstreamInventory: [
      { ...plan.upstreamInventory[0]!, semanticsDigest: "sha256:changed" },
      plan.upstreamInventory[1]!,
    ],
  });
  assert.equal(v.ok, false);
  assert.ok(v.blockers.some((b) => b.code === "semantics_changed" && /pi\.checkpoint/.test(b.detail)));
});

test("native command and wire name collisions (reserved or duplicate) block activation", () => {
  const plan = passingPlan();
  const v = evaluateRuntimeUpgrade({
    ...plan,
    upstreamInventory: [
      { name: "pi.checkpoint", semanticsDigest: "sha256:aaa", nativeCommands: ["nimblenewt-guard"], wireNames: ["start", "dup"] },
      { name: "pi.compact", semanticsDigest: "sha256:bbb", nativeCommands: ["pi-compact"], wireNames: ["dup"] },
    ],
  });
  assert.equal(v.ok, false);
  assert.ok(v.blockers.some((b) => b.code === "native_collision" && /nimblenewt-guard/.test(b.detail)));
  assert.ok(v.blockers.some((b) => b.code === "wire_collision" && /start/.test(b.detail)));
  assert.ok(v.blockers.some((b) => b.code === "wire_collision" && /dup/.test(b.detail)));
});

test("missing pre-activation suites, fixtures, or retained previous version metadata block activation", () => {
  const base = passingPlan();
  const v = evaluateRuntimeUpgrade({
    ...base,
    retainedVersions: [],
    checks: {
      g02Passed: false,
      g03Passed: true,
      reservedScanPassed: false,
      rollbackVerified: false,
      fixtures: { ...base.checks.fixtures, interruptedEffects: false, branches: false },
    },
  });
  assert.equal(v.ok, false);
  assert.ok(v.blockers.some((b) => b.code === "missing_check" && /G02/.test(b.detail)));
  assert.ok(v.blockers.some((b) => b.code === "missing_check" && /reserved-name/.test(b.detail)));
  assert.ok(v.blockers.some((b) => b.code === "missing_check" && /rollback/.test(b.detail)));
  assert.ok(v.blockers.some((b) => b.code === "missing_fixture" && /interrupted effects/.test(b.detail)));
  assert.ok(v.blockers.some((b) => b.code === "missing_fixture" && /branches/.test(b.detail)));
  assert.ok(v.blockers.some((b) => b.code === "missing_retained_version"));
});
