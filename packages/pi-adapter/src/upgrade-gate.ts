/**
 * Runtime upgrade qualification gate for Pi Durable (card G11):
 *
 * - Upstream inventory vs. explicit compatibility map: an unknown mapping blocks activation, and a
 *   name-only mapping fails when semantics change (`semanticsDigest` mismatch).
 * - Registry check including native commands and wire names: any collision with reserved names or
 *   duplicate wire names blocks activation.
 * - Pre-activation suites (G02, G03, reserved-name conflict scan, rollback to previous pinned runtime)
 *   and fixtures (paused/suspended agents, pending decisions, queued commands, interrupted effects,
 *   branches) must all pass before activation.
 * - Full version-set metadata is recorded and previous pinned version metadata is retained for
 *   long-suspended work; agents resume only after post-activation verification passes.
 */

export interface RuntimeVersionSet {
  readonly piDurableVersion: string;
  readonly nodeVersion: string;
  readonly adapterVersion: string;
  readonly checkpointFormat: number;
  readonly historyFormat: string;
  readonly storageMarkerFormat: number;
}

export interface UpstreamFeature {
  readonly name: string;
  readonly semanticsDigest: string;
  readonly nativeCommands: readonly string[];
  readonly wireNames: readonly string[];
}

export interface CompatMapEntry {
  readonly upstreamName: string;
  readonly adapterName: string;
  readonly expectedSemanticsDigest: string;
}

export interface UpgradeFixtures {
  readonly pausedAgents: boolean;
  readonly suspendedAgents: boolean;
  readonly pendingDecisions: boolean;
  readonly queuedCommands: boolean;
  readonly interruptedEffects: boolean;
  readonly branches: boolean;
}

export interface UpgradeChecks {
  readonly g02Passed: boolean;
  readonly g03Passed: boolean;
  readonly reservedScanPassed: boolean;
  readonly rollbackVerified: boolean;
  readonly fixtures: UpgradeFixtures;
}

export interface RuntimeUpgradePlan {
  readonly previousVersionSet: RuntimeVersionSet;
  readonly targetVersionSet: RuntimeVersionSet;
  readonly retainedVersions: readonly RuntimeVersionSet[];
  readonly upstreamInventory: readonly UpstreamFeature[];
  readonly compatibilityMap: readonly CompatMapEntry[];
  readonly reservedNativeCommands: readonly string[];
  readonly reservedWireNames: readonly string[];
  readonly checks: UpgradeChecks;
  readonly postActivationVerified?: boolean;
}

export type UpgradeBlockerCode =
  | "unknown_mapping"
  | "semantics_changed"
  | "native_collision"
  | "wire_collision"
  | "missing_check"
  | "missing_fixture"
  | "missing_retained_version";

export interface UpgradeBlocker {
  readonly code: UpgradeBlockerCode;
  readonly detail: string;
}

export interface RuntimeUpgradeVerdict {
  readonly ok: boolean;
  readonly activateAllowed: boolean;
  readonly resumeAllowed: boolean;
  readonly blockers: readonly UpgradeBlocker[];
  readonly targetVersionSet: RuntimeVersionSet;
  readonly retainedVersions: readonly RuntimeVersionSet[];
}

export function evaluateRuntimeUpgrade(plan: RuntimeUpgradePlan): RuntimeUpgradeVerdict {
  const blockers: UpgradeBlocker[] = [];
  const byUpstream = new Map<string, CompatMapEntry>();
  for (const entry of plan.compatibilityMap) byUpstream.set(entry.upstreamName, entry);

  const reservedNative = new Set(plan.reservedNativeCommands);
  const reservedWire = new Set(plan.reservedWireNames);
  const seenWire = new Map<string, string>();
  const seenNative = new Map<string, string>();

  for (const feat of plan.upstreamInventory) {
    const mapped = byUpstream.get(feat.name);
    if (mapped === undefined) {
      blockers.push({ code: "unknown_mapping", detail: `upstream feature "${feat.name}" has no entry in the explicit compatibility map` });
    } else if (mapped.expectedSemanticsDigest !== feat.semanticsDigest) {
      blockers.push({ code: "semantics_changed", detail: `upstream feature "${feat.name}" (mapped to "${mapped.adapterName}") changed semantics: expected ${mapped.expectedSemanticsDigest}, got ${feat.semanticsDigest}` });
    }
    for (const cmd of feat.nativeCommands) {
      if (reservedNative.has(cmd)) {
        blockers.push({ code: "native_collision", detail: `native command "${cmd}" of "${feat.name}" collides with a reserved native command` });
      }
      const prev = seenNative.get(cmd);
      if (prev !== undefined && prev !== feat.name) {
        blockers.push({ code: "native_collision", detail: `native command "${cmd}" collides between "${prev}" and "${feat.name}"` });
      } else {
        seenNative.set(cmd, feat.name);
      }
    }
    for (const wire of feat.wireNames) {
      if (reservedWire.has(wire)) {
        blockers.push({ code: "wire_collision", detail: `wire name "${wire}" of "${feat.name}" collides with a reserved wire name` });
      }
      const prev = seenWire.get(wire);
      if (prev !== undefined && prev !== feat.name) {
        blockers.push({ code: "wire_collision", detail: `wire name "${wire}" collides between "${prev}" and "${feat.name}"` });
      } else {
        seenWire.set(wire, feat.name);
      }
    }
  }

  const c = plan.checks;
  if (!c.g02Passed) blockers.push({ code: "missing_check", detail: "G02 suite has not passed on the candidate runtime" });
  if (!c.g03Passed) blockers.push({ code: "missing_check", detail: "G03 compatibility suite has not passed on the candidate runtime" });
  if (!c.reservedScanPassed) blockers.push({ code: "missing_check", detail: "reserved-name conflict scan has not passed" });
  if (!c.rollbackVerified) blockers.push({ code: "missing_check", detail: "rollback to the previous pinned runtime has not been verified" });

  const fixtureEntries: readonly [keyof UpgradeFixtures, string][] = [
    ["pausedAgents", "paused agents"],
    ["suspendedAgents", "suspended agents"],
    ["pendingDecisions", "pending decisions"],
    ["queuedCommands", "queued commands"],
    ["interruptedEffects", "interrupted effects"],
    ["branches", "branches"],
  ];
  for (const [key, label] of fixtureEntries) {
    if (!c.fixtures[key]) blockers.push({ code: "missing_fixture", detail: `upgrade fixture missing or failed: ${label}` });
  }

  const retainsPrev = plan.retainedVersions.some(
    (v) => v.piDurableVersion === plan.previousVersionSet.piDurableVersion && v.adapterVersion === plan.previousVersionSet.adapterVersion,
  );
  if (!retainsPrev) {
    blockers.push({ code: "missing_retained_version", detail: `previous version set (${plan.previousVersionSet.piDurableVersion} / ${plan.previousVersionSet.adapterVersion}) is not retained for long-suspended work` });
  }

  const ok = blockers.length === 0;
  return {
    ok,
    activateAllowed: ok,
    resumeAllowed: ok && plan.postActivationVerified === true,
    blockers,
    targetVersionSet: plan.targetVersionSet,
    retainedVersions: plan.retainedVersions,
  };
}
