import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CURRENT_COMPATIBILITY_MAP,
  CURRENT_UPSTREAM_INVENTORY,
  StagedRuntimeUpgradeController,
  currentRuntimeVersionSet,
  scanRegistryConflicts,
  type RuntimeUpgradeFixtureState,
  type StagedRuntimeUpgradePorts,
} from "./upgrade-qualification.js";
import type { RuntimeVersionSet } from "./upgrade-gate.js";

const PREV = currentRuntimeVersionSet("22.19.0");
const TARGET: RuntimeVersionSet = {
  ...PREV,
  piDurableVersion: "1.4.0",
  adapterVersion: "0.1.0",
};

const FIXTURE_STATE: RuntimeUpgradeFixtureState = {
  pausedAgentIds: ["agent:paused-1"],
  suspendedAgents: [
    { agentId: "agent:long-suspended-1", pinnedVersionSet: PREV, checkpointDigest: "v1:sha256:" + "1".repeat(64) },
  ],
  pendingDecisionIds: ["dec-001"],
  queuedCommandIds: ["cmd-001"],
  interruptedEffectIds: ["eff-001"],
  branches: [
    { branchId: "br-001", parentConversationId: 42, checkpointDigest: "v1:sha256:" + "2".repeat(64) },
  ],
};

function makePorts(overrides: Partial<StagedRuntimeUpgradePorts> = {}): StagedRuntimeUpgradePorts {
  return {
    previousVersionSet: PREV,
    targetVersionSet: TARGET,
    upstreamInventory: CURRENT_UPSTREAM_INVENTORY,
    compatibilityMap: CURRENT_COMPATIBILITY_MAP,
    registeredCanonicalNames: ["nimblenewt.status", "nimblenewt.lifecycle-pause", "toolbox.git-status"],
    reservedNativeCommands: ["nimblenewt.lifecycle-pause", "nimblenewt.stop"],
    fixtureState: FIXTURE_STATE,
    runG02Suite: async () => true,
    runG03Suite: async () => true,
    verifyRollbackToPrevious: async () => true,
    verifyFixtures: async (state) => ({
      pausedAgents: state.pausedAgentIds.length > 0,
      suspendedAgents: state.suspendedAgents.length > 0,
      pendingDecisions: state.pendingDecisionIds.length > 0,
      queuedCommands: state.queuedCommandIds.length > 0,
      interruptedEffects: state.interruptedEffectIds.length > 0,
      branches: state.branches.length > 0,
    }),
    verifyPostActivation: async () => true,
    ...overrides,
  };
}

test("G11: real registry conflict scan passes on current upstream inventory and catches reserved namespace / wire / native collisions", () => {
  const clean = scanRegistryConflicts({
    upstreamInventory: CURRENT_UPSTREAM_INVENTORY,
    registeredCanonicalNames: ["nimblenewt.status", "toolbox.git-status"],
    reservedNativeCommands: ["nimblenewt.stop"],
  });
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.findings, []);

  // Wire name colliding with nimblenewt__status (protected namespace) and native command colliding with reserved command.
  const colliding = scanRegistryConflicts({
    upstreamInventory: [
      ...CURRENT_UPSTREAM_INVENTORY,
      {
        name: "durable.bad",
        semanticsDigest: "sha256:bad",
        nativeCommands: ["nimblenewt.stop"],
        wireNames: ["nimblenewt__status", "x".repeat(65)],
      },
    ],
    registeredCanonicalNames: ["nimblenewt.status"],
    reservedNativeCommands: ["nimblenewt.stop"],
  });
  assert.equal(colliding.ok, false);
  assert.ok(colliding.findings.some((f) => f.kind === "reserved_namespace"));
  assert.ok(colliding.findings.some((f) => f.kind === "reserved_native"));
  assert.ok(colliding.findings.some((f) => f.kind === "reserved_wire"));
  assert.ok(colliding.findings.some((f) => f.kind === "wire_length"));
});

test("G11: staged version-set activation runs pre-activation checks, retains old version metadata, and gates agent resume on post-activation verification", async () => {
  const controller = new StagedRuntimeUpgradeController(PREV);

  // 1. Unknown mapping blocks activation.
  const unknown = await controller.qualifyAndStage(makePorts({
    upstreamInventory: [...CURRENT_UPSTREAM_INVENTORY, { name: "durable.unmapped", semanticsDigest: "sha256:x", nativeCommands: [], wireNames: [] }],
  }));
  assert.equal(unknown.stage, "blocked");
  assert.equal(controller.activeVersionSet.piDurableVersion, PREV.piDurableVersion);
  assert.ok(unknown.verdict.blockers.some((b) => b.code === "unknown_mapping"));

  // 2. Name-only mapping with changed semantics blocks activation.
  const semChanged = await controller.qualifyAndStage(makePorts({
    upstreamInventory: CURRENT_UPSTREAM_INVENTORY.map((f, i) => (i === 0 ? { ...f, semanticsDigest: "sha256:changed" } : f)),
  }));
  assert.equal(semChanged.stage, "blocked");
  assert.ok(semChanged.verdict.blockers.some((b) => b.code === "semantics_changed"));

  // 3. Passing pre-checks but failing post-activation verification keeps resumeAllowed === false!
  const awaiting = await controller.qualifyAndStage(makePorts({ verifyPostActivation: async () => false }));
  assert.equal(awaiting.stage, "activated-awaiting-verify");
  assert.equal(awaiting.resumeAllowed, false);
  assert.equal(controller.resumeAllowed, false);
  assert.equal(controller.hasRetainedVersion(PREV), true);

  // 4. Full passing staged activation enables resume and retains both previous and target version sets.
  const controller2 = new StagedRuntimeUpgradeController(PREV);
  const passed = await controller2.qualifyAndStage(makePorts());
  assert.equal(passed.stage, "verified-and-resumable");
  assert.equal(passed.resumeAllowed, true);
  assert.equal(controller2.activeVersionSet.piDurableVersion, "1.4.0");
  assert.equal(controller2.hasRetainedVersion(PREV), true);
  assert.equal(controller2.hasRetainedVersion(TARGET), true);
});
