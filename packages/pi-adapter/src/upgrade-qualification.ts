/**
 * G11: Pi Durable runtime upgrade qualification procedure —
 * - Real upstream inventory & explicit compatibility map for the pinned Pi Durable runtime
 * - Real @nimblenewt/registry reserved-name and wire-name conflict scan
 * - Executable upgrade & rollback qualification runner with fake-service fixtures covering:
 *   paused agents, suspended agents (long-suspended on previous pinned runtime), pending
 *   decisions, queued commands, interrupted effects, and branches
 * - Staged version-set activation & old-version retention store gating agent resume until
 *   post-activation verification passes.
 */
import { canonicalFromWire, MAX_WIRE_LENGTH, parseName, RESERVED_NAMESPACES, wireName } from "@nimblenewt/registry";
import { CHECKPOINT_FORMAT, HISTORY_FORMAT } from "./checkpoints.js";
import { MINIMUM_NODE_VERSION, PINNED_PI_DURABLE_VERSION } from "./runtime.js";
import { STORAGE_MARKER_FORMAT } from "./storage-compat.js";
import {
  evaluateRuntimeUpgrade,
  type CompatMapEntry,
  type RuntimeUpgradeVerdict,
  type RuntimeVersionSet,
  type UpgradeFixtures,
  type UpstreamFeature,
} from "./upgrade-gate.js";

export const ADAPTER_VERSION = "0.0.0";

/** Returns the full RuntimeVersionSet for the currently pinned Pi Durable runtime. */
export function currentRuntimeVersionSet(nodeVersion: string = MINIMUM_NODE_VERSION): RuntimeVersionSet {
  return {
    piDurableVersion: PINNED_PI_DURABLE_VERSION,
    nodeVersion,
    adapterVersion: ADAPTER_VERSION,
    checkpointFormat: CHECKPOINT_FORMAT,
    historyFormat: HISTORY_FORMAT,
    storageMarkerFormat: STORAGE_MARKER_FORMAT,
  };
}

/** Explicit inventory of upstream Pi Durable features consumed by @nimblenewt/pi-adapter. */
export const CURRENT_UPSTREAM_INVENTORY: readonly UpstreamFeature[] = Object.freeze([
  {
    name: "durable.conversation",
    semanticsDigest: "sha256:pi-durable-1.3.0:conversation:v1",
    nativeCommands: ["pi.conversation.start", "pi.conversation.resume"],
    wireNames: ["pi_durable__conversation_start", "pi_durable__conversation_resume"],
  },
  {
    name: "durable.checkpoint",
    semanticsDigest: "sha256:pi-durable-1.3.0:checkpoint:v2",
    nativeCommands: ["pi.checkpoint.save", "pi.checkpoint.restore"],
    wireNames: ["pi_durable__checkpoint_save", "pi_durable__checkpoint_restore"],
  },
  {
    name: "durable.branch",
    semanticsDigest: "sha256:pi-durable-1.3.0:branch:v1",
    nativeCommands: ["pi.branch.fork", "pi.branch.discard"],
    wireNames: ["pi_durable__branch_fork", "pi_durable__branch_discard"],
  },
  {
    name: "durable.hold",
    semanticsDigest: "sha256:pi-durable-1.3.0:hold:v1",
    nativeCommands: ["pi.hold.suspend", "pi.hold.readmit"],
    wireNames: ["pi_durable__hold_suspend", "pi_durable__hold_readmit"],
  },
  {
    name: "durable.effects",
    semanticsDigest: "sha256:pi-durable-1.3.0:effects:v1",
    nativeCommands: ["pi.effect.journal", "pi.effect.reconcile"],
    wireNames: ["pi_durable__effect_journal", "pi_durable__effect_reconcile"],
  },
]);

/** Explicit compatibility map pairing each upstream feature to its adapter target and expected semantics digest. */
export const CURRENT_COMPATIBILITY_MAP: readonly CompatMapEntry[] = Object.freeze(
  CURRENT_UPSTREAM_INVENTORY.map((f) => ({
    upstreamName: f.name,
    adapterName: `adapter.${f.name}`,
    expectedSemanticsDigest: f.semanticsDigest,
  })),
);

export interface RegistryConflictFinding {
  readonly feature: string;
  readonly kind: "reserved_namespace" | "wire_length" | "reserved_wire" | "reserved_native" | "duplicate_wire" | "duplicate_native";
  readonly name: string;
  readonly detail: string;
}

export interface RegistryConflictScanResult {
  readonly ok: boolean;
  readonly findings: readonly RegistryConflictFinding[];
}

/**
 * Real reserved-name & wire-name conflict scan against @nimblenewt/registry rules:
 * - No upstream native command or wire name may claim a reserved namespace (`nimblenewt`, `toolbox`, or `a_<id>`).
 * - No wire name may exceed MAX_WIRE_LENGTH (64) or decode via `canonicalFromWire` into a protected/toolbox/agent canonical name.
 * - No native command or wire name may collide with registered controller protected/toolbox canonical names or duplicate another upstream feature.
 */
export function scanRegistryConflicts(options: {
  readonly upstreamInventory: readonly UpstreamFeature[];
  readonly registeredCanonicalNames?: readonly string[];
  readonly reservedNativeCommands?: readonly string[];
}): RegistryConflictScanResult {
  const findings: RegistryConflictFinding[] = [];
  const reservedNative = new Set(options.reservedNativeCommands ?? []);
  const reservedWire = new Set<string>();
  for (const canonical of options.registeredCanonicalNames ?? []) {
    const parsed = parseName(canonical);
    if (parsed !== null) {
      reservedWire.add(wireName(parsed.canonical));
      reservedNative.add(parsed.canonical);
    }
  }

  const seenNative = new Map<string, string>();
  const seenWire = new Map<string, string>();

  for (const feat of options.upstreamInventory) {
    for (const cmd of feat.nativeCommands) {
      const parsed = parseName(cmd);
      if (parsed !== null && (RESERVED_NAMESPACES.includes(parsed.namespace) || parsed.layer === "agent")) {
        findings.push({ feature: feat.name, kind: "reserved_namespace", name: cmd, detail: `native command "${cmd}" enters reserved namespace "${parsed.namespace}"` });
      }
      if (reservedNative.has(cmd)) {
        findings.push({ feature: feat.name, kind: "reserved_native", name: cmd, detail: `native command "${cmd}" collides with a registered/reserved native command` });
      }
      const prev = seenNative.get(cmd);
      if (prev !== undefined && prev !== feat.name) {
        findings.push({ feature: feat.name, kind: "duplicate_native", name: cmd, detail: `native command "${cmd}" collides between "${prev}" and "${feat.name}"` });
      } else {
        seenNative.set(cmd, feat.name);
      }
    }

    for (const wire of feat.wireNames) {
      if (wire.length > MAX_WIRE_LENGTH) {
        findings.push({ feature: feat.name, kind: "wire_length", name: wire, detail: `wire name "${wire}" exceeds MAX_WIRE_LENGTH (${MAX_WIRE_LENGTH})` });
      }
      const decoded = canonicalFromWire(wire);
      if (decoded !== null) {
        findings.push({ feature: feat.name, kind: "reserved_namespace", name: wire, detail: `wire name "${wire}" decodes to reserved NimbleNewt canonical name "${decoded}"` });
      }
      if (reservedWire.has(wire)) {
        findings.push({ feature: feat.name, kind: "reserved_wire", name: wire, detail: `wire name "${wire}" collides with a registered NimbleNewt wire name` });
      }
      const prev = seenWire.get(wire);
      if (prev !== undefined && prev !== feat.name) {
        findings.push({ feature: feat.name, kind: "duplicate_wire", name: wire, detail: `wire name "${wire}" collides between "${prev}" and "${feat.name}"` });
      } else {
        seenWire.set(wire, feat.name);
      }
    }
  }

  return { ok: findings.length === 0, findings };
}

// ---- Real fixture model & staged version-set activation runner ----------------------------------------

export interface RuntimeUpgradeFixtureState {
  readonly pausedAgentIds: readonly string[];
  readonly suspendedAgents: readonly { readonly agentId: string; readonly pinnedVersionSet: RuntimeVersionSet; readonly checkpointDigest: string }[];
  readonly pendingDecisionIds: readonly string[];
  readonly queuedCommandIds: readonly string[];
  readonly interruptedEffectIds: readonly string[];
  readonly branches: readonly { readonly branchId: string; readonly parentConversationId: number; readonly checkpointDigest: string }[];
}

export interface StagedRuntimeUpgradePorts {
  readonly previousVersionSet: RuntimeVersionSet;
  readonly targetVersionSet: RuntimeVersionSet;
  readonly upstreamInventory: readonly UpstreamFeature[];
  readonly compatibilityMap: readonly CompatMapEntry[];
  readonly registeredCanonicalNames: readonly string[];
  readonly reservedNativeCommands: readonly string[];
  readonly fixtureState: RuntimeUpgradeFixtureState;
  /** Runs G02 contract/adapter suite on the candidate runtime with fake services. */
  runG02Suite(target: RuntimeVersionSet): Promise<boolean>;
  /** Runs G03 storage/checkpoint compatibility suite on the candidate runtime with fake services. */
  runG03Suite(target: RuntimeVersionSet): Promise<boolean>;
  /** Verifies rollback to the previous pinned runtime before activating the candidate. */
  verifyRollbackToPrevious(previous: RuntimeVersionSet, target: RuntimeVersionSet): Promise<boolean>;
  /** Verifies all 6 fixture states survive upgrade to target and rollback to previous. */
  verifyFixtures(state: RuntimeUpgradeFixtureState, target: RuntimeVersionSet): Promise<UpgradeFixtures>;
  /** Runs post-activation verification on the staged target before allowing agents to resume. */
  verifyPostActivation(target: RuntimeVersionSet): Promise<boolean>;
}

export interface StagedRuntimeUpgradeResult {
  readonly stage: "blocked" | "activated-awaiting-verify" | "verified-and-resumable";
  readonly verdict: RuntimeUpgradeVerdict;
  readonly registryScan: RegistryConflictScanResult;
  readonly activeVersionSet: RuntimeVersionSet;
  readonly retainedVersions: readonly RuntimeVersionSet[];
  readonly resumeAllowed: boolean;
}

/**
 * Maintains the active RuntimeVersionSet and retains all historical version sets needed by
 * long-suspended work, gating activation and resume through `evaluateRuntimeUpgrade`.
 */
export class StagedRuntimeUpgradeController {
  #active: RuntimeVersionSet;
  readonly #retained: Map<string, RuntimeVersionSet> = new Map();
  #resumeAllowed = true;

  constructor(initial: RuntimeVersionSet) {
    this.#active = initial;
    this.#retain(initial);
  }

  get activeVersionSet(): RuntimeVersionSet { return this.#active; }
  get retainedVersions(): readonly RuntimeVersionSet[] { return [...this.#retained.values()]; }
  get resumeAllowed(): boolean { return this.#resumeAllowed; }

  #key(v: RuntimeVersionSet): string {
    return `${v.piDurableVersion}|${v.adapterVersion}|${v.checkpointFormat}|${v.historyFormat}|${v.storageMarkerFormat}`;
  }

  #retain(v: RuntimeVersionSet): void {
    this.#retained.set(this.#key(v), v);
  }

  hasRetainedVersion(v: RuntimeVersionSet): boolean {
    return this.#retained.has(this.#key(v));
  }

  async qualifyAndStage(ports: StagedRuntimeUpgradePorts): Promise<StagedRuntimeUpgradeResult> {
    // Always retain the previous pinned version set and any version sets pinned by long-suspended agents.
    this.#retain(ports.previousVersionSet);
    for (const s of ports.fixtureState.suspendedAgents) this.#retain(s.pinnedVersionSet);

    const registryScan = scanRegistryConflicts({
      upstreamInventory: ports.upstreamInventory,
      registeredCanonicalNames: ports.registeredCanonicalNames,
      reservedNativeCommands: ports.reservedNativeCommands,
    });

    const g02Passed = await ports.runG02Suite(ports.targetVersionSet);
    const g03Passed = await ports.runG03Suite(ports.targetVersionSet);
    const rollbackVerified = await ports.verifyRollbackToPrevious(ports.previousVersionSet, ports.targetVersionSet);
    const fixtures = await ports.verifyFixtures(ports.fixtureState, ports.targetVersionSet);

    const reservedWireNames = ports.registeredCanonicalNames
      .map((c) => parseName(c))
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .map((p) => wireName(p.canonical));

    const preVerdict = evaluateRuntimeUpgrade({
      previousVersionSet: ports.previousVersionSet,
      targetVersionSet: ports.targetVersionSet,
      retainedVersions: this.retainedVersions,
      upstreamInventory: ports.upstreamInventory,
      compatibilityMap: ports.compatibilityMap,
      reservedNativeCommands: ports.reservedNativeCommands,
      reservedWireNames,
      checks: {
        g02Passed,
        g03Passed,
        reservedScanPassed: registryScan.ok,
        rollbackVerified,
        fixtures,
      },
      postActivationVerified: false,
    });

    if (!preVerdict.activateAllowed) {
      return {
        stage: "blocked",
        verdict: preVerdict,
        registryScan,
        activeVersionSet: this.#active,
        retainedVersions: this.retainedVersions,
        resumeAllowed: this.#resumeAllowed,
      };
    }

    // Staged activation: switch active version set, keep previous retained, and HOLD agent resume until post-activation verification passes.
    this.#active = ports.targetVersionSet;
    this.#retain(ports.targetVersionSet);
    this.#resumeAllowed = false;

    const postOk = await ports.verifyPostActivation(ports.targetVersionSet);
    const finalVerdict = evaluateRuntimeUpgrade({
      previousVersionSet: ports.previousVersionSet,
      targetVersionSet: ports.targetVersionSet,
      retainedVersions: this.retainedVersions,
      upstreamInventory: ports.upstreamInventory,
      compatibilityMap: ports.compatibilityMap,
      reservedNativeCommands: ports.reservedNativeCommands,
      reservedWireNames,
      checks: {
        g02Passed,
        g03Passed,
        reservedScanPassed: registryScan.ok,
        rollbackVerified,
        fixtures,
      },
      postActivationVerified: postOk,
    });

    this.#resumeAllowed = finalVerdict.resumeAllowed;
    return {
      stage: finalVerdict.resumeAllowed ? "verified-and-resumable" : "activated-awaiting-verify",
      verdict: finalVerdict,
      registryScan,
      activeVersionSet: this.#active,
      retainedVersions: this.retainedVersions,
      resumeAllowed: this.#resumeAllowed,
    };
  }
}
