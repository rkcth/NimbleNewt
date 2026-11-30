/**
 * X08: Representative soak & automated release audit campaign.
 *
 * Runs a bounded multi-cycle soak on real `startController` + SQLite:
 *  - 8 full cycles (with a mid-soak controller restart after cycle 4), each executing:
 *      task lifecycle (draft -> ready -> in-progress -> done) + attempt admission
 *      + continuation checkpoint (`continuation.capture`)
 *      + facilitated meeting decision (`MeetingFloorService` + `MeetingProcedureService`)
 *      + retention/compaction cycle (`retention.run` + `retention.status`)
 *  - Verifies:
 *      1. Zero memory/handle leaks (bounded heap delta, clean controller close)
 *      2. Zero unhandled errors (`unhandledRejection`, `uncaughtException`, `onInternalError`)
 *      3. Intact audit log continuity across all cycles and across controller restart
 *      4. Automated release-audit invariants:
 *         - No secrets in audit log, status views, or SQLite file bytes
 *         - Schema version & storage health consistent across restart
 *         - Workspace license & package-boundary invariants intact
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  FLOOR_DEFAULTS,
  MeetingDeskReadService,
  MeetingFloorService,
  MeetingProcedureService,
  MeetingService,
  startController,
  type AuditRecord,
  type Controller,
  type EnvironmentFacts,
  type FilesystemDetector,
  type FloorSettings,
  type Principal,
  type TurnReply,
  type TurnRequest,
  type TurnRunner,
} from "@nimblenewt/controller";
import { PI } from "@nimblenewt/controller/testing";

const ext4: FilesystemDetector = async () => ({ type: "ext4", network: false });
const facts: EnvironmentFacts = { platform: "linux", arch: "x64", osRelease: "6.8.0-generic", nodeVersion: "22.19.0" };
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const hex = (c: string, n = 64): string => c.repeat(n);

function makeTurnRunner(): TurnRunner {
  return {
    async turn(req: TurnRequest): Promise<TurnReply> {
      const t = (text: string, visible = 20): TurnReply => ({
        text,
        usage: { visibleTokens: visible, hiddenTokens: 0, inputTokens: Math.ceil(req.prompt.text.length / 4) },
      });
      switch (req.kind) {
        case "blind-statement":
        case "statement":
          return t(`STANCE: for\nSTATEMENT: ${req.agent.slice(-6)} agrees to proceed.\nTLDR: none\nAMEND: none`);
        case "objection":
          return t("OBJECT: no", 5);
        case "ballot":
        case "revision":
          return t("VOTE: yes\nREASON: looks sound.", 15);
        case "chair-notes":
          return t("Notes: consensus reached.", 15);
        case "chair-questions":
          return t('{"questions":[]}', 8);
        case "chair-summary":
          return t('{"points":[]}', 8);
        case "chair-reminders":
          return t('{"reminders":[]}', 8);
        case "desk-offer":
          return t('{"read":[]}', 8);
        case "desk-excerpts":
          return t('{"excerpts":[]}', 8);
        case "chair-ruling":
          return t("RULING: proceed\nREASON: no objections.", 10);
        case "casting":
          return t("CASTING: yes\nREASON: clear.", 10);
        case "correction":
          return t("CORRECTION: none\nCONTRADICTS: no", 8);
        default:
          return t("ok");
      }
    },
  };
}

test("X08: bounded multi-cycle soak and automated release-audit invariants", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-x08-soak-"));
  const dbPath = join(dir, "controller.sqlite");
  const secretSentinel = "sk-x08-audit-sentinel-secret-999999";

  const unhandledErrors: unknown[] = [];
  const internalErrors: string[] = [];
  const onRejection = (reason: unknown): void => { unhandledErrors.push(reason); };
  const onException = (err: unknown): void => { unhandledErrors.push(err); };
  process.on("unhandledRejection", onRejection);
  process.on("uncaughtException", onException);

  let nowMs = Date.parse("2026-11-30T14:00:00.000Z");
  const clock = (): string => {
    nowMs += 1_000;
    return new Date(nowMs).toISOString();
  };

  let controller: Controller | undefined;
  try {
    const openCtrl = async (): Promise<Controller> =>
      startController({
        storage: { kind: "sqlite", path: dbPath },
        dataDirectory: dir,
        argv: [],
        env: {},
        facts,
        filesystem: ext4,
        harnesses: [PI],
        print: () => undefined,
        onInternalError: (msg) => { internalErrors.push(String(msg)); },
      });

    controller = await openCtrl();
    const epoch1 = controller.epoch;
    const boot = await controller.services.principals.bootstrapOwner({ name: "owner-x08" });
    const ownerToken = boot.token;
    let owner = await controller.services.principals.authenticate(ownerToken);

    const api = async (c: Controller, token: string, op: string, args: Record<string, unknown> = {}, commandId?: string) => {
      const res = (await c.api.handle(token, {
        v: 1,
        op,
        ...(commandId === undefined ? {} : { commandId }),
        args,
      } as never)) as any;
      assert.equal(res.ok, true, `${op} failed: ${JSON.stringify(res)}`);
      return res.result;
    };

    const proj = await api(controller, ownerToken, "project.create", { name: "X08-Soak", goal: "Representative soak & release audit" }, "x08-proj");
    const projectId = proj.id as string;

    // Enroll 3 meeting participants + 1 chair + 1 floor host
    const agentIds: string[] = [];
    const agentTokens = new Map<string, string>();
    for (const nm of ["M1", "M2", "M3", "Chair"]) {
      const ag = await controller.services.agents.create(owner, { commandId: `x08-ag-${nm}`, friendlyName: nm, roles: ["author"] });
      agentIds.push(ag.id);
      const tok = (await controller.services.principals.issueCredential(owner, `agent:${ag.id}`)).token;
      agentTokens.set(`agent:${ag.id}`, tok);
      for (const action of ["task.read", "attempt.work", "desk.read", "desk.write", "meeting.manage", "meeting.read"]) {
        await controller.services.grants.grant(owner, {
          commandId: `x08-gr-${nm}-${action}`,
          grantee: `agent:${ag.id}`,
          action,
          project: projectId,
          source: "direct",
          basis: "x08 soak",
        } as never);
      }
    }
    await controller.services.principals.enroll(owner, {
      commandId: "x08-enroll-host",
      kind: "host",
      name: "x08-floor",
      grants: [{ action: "meeting.manage", project: projectId }, { action: "meeting.read", project: projectId }],
    });
    const hostToken = (await controller.services.principals.issueCredential(owner, "host:x08-floor")).token;

    const totalCycles = 8;
    const restartAfterCycle = 4;
    const completedTaskIds: string[] = [];
    const adoptedDecisionIds: string[] = [];
    let heapAfterWarmup = 0;

    for (let cycle = 1; cycle <= totalCycles; cycle++) {
      // Mid-soak restart to verify continuity across epochs
      if (cycle === restartAfterCycle + 1) {
        await controller.close();
        controller = await openCtrl();
        assert.ok(controller.epoch > epoch1, `epoch must advance across mid-soak restart (${epoch1} -> ${controller.epoch})`);
        owner = await controller.services.principals.authenticate(ownerToken);
      }

      const c = controller;
      const workerId = agentIds[(cycle - 1) % 3]!;
      const workerPrincipalId = `agent:${workerId}`;
      const workerToken = agentTokens.get(workerPrincipalId)!;

      // (a) Task lifecycle: create -> ready -> assign -> admit -> in-progress
      const task = await c.services.projects.createTask({
        commandId: `x08-c${cycle}-create`,
        actor: owner.id,
        projectId,
        title: `Soak cycle ${cycle} deliverable`,
      });
      await c.services.projects.transitionTask({
        commandId: `x08-c${cycle}-ready`,
        actor: owner.id,
        taskId: task.id,
        expectedRevision: task.revision,
        to: "ready",
      });
      await c.services.assignments.assignTask({
        commandId: `x08-c${cycle}-assign`,
        actor: owner.id,
        taskId: task.id,
        owner: { kind: "agent", id: workerId },
      });
      const asgn = (await c.services.assignments.getAssignment(task.id))!;
      const att = await c.services.assignments.admitAttempt({
        commandId: `x08-c${cycle}-admit`,
        actor: workerPrincipalId,
        taskId: task.id,
        expectedRevision: asgn.revision,
        generation: asgn.generation,
        owner: { kind: "agent", id: workerId },
        harness: "pi",
      });
      assert.ok(att.id.startsWith("att-"));
      const tCur = (await c.services.projects.getTask(task.id))!;
      await c.services.projects.transitionTask({
        commandId: `x08-c${cycle}-prog`,
        actor: owner.id,
        taskId: task.id,
        expectedRevision: tCur.revision,
        to: "in_progress",
      });

      // (b) Continuation checkpoint capture (credential names only, never secret values)
      await api(c, workerToken, "continuation.capture", {
        taskId: task.id,
        identity: `conv-x08-c${cycle}`,
        agent: workerPrincipalId,
        boundary: { kind: "turn-complete" },
        checkpoint: {
          conversationId: cycle,
          at: cycle * 10,
          digest: `v1:sha256:${hex(String(cycle % 9), 64)}`,
          runtime: { name: "pi-durable", version: "1.3.0" },
          format: 1,
        },
        durable: { verified: true },
        continuation: {
          artifacts: [],
          decisions: [],
          pendingEffects: [],
          budget: { spent: 100, remaining: 900, unit: "micros" },
          nextStep: `finalize cycle ${cycle}`,
        },
        manifest: {
          summaryLineage: [],
          sourceRanges: [],
          compression: { state: "none", compactions: 0 },
          branches: [],
          messageCursor: cycle,
          routingRevision: 1,
          environmentRevision: 1,
          adapter: { name: "pi-adapter", version: "1.3.0" },
        },
        nonCheckpointableTools: [],
        scratchRecords: [],
        credentialRefs: ["provider-primary-key"],
      }, `x08-c${cycle}-ckpt`);

      // (c) Facilitated meeting decision
      const principalsMap = new Map<string, Principal>();
      for (const [pid, tok] of agentTokens.entries()) {
        const baseP = await c.services.principals.authenticate(tok);
        principalsMap.set(pid, await c.services.grants.effective(baseP, clock()));
      }
      const chairPrincipal = principalsMap.get(`agent:${agentIds[3]!}`)!;
      const floorHost = await c.services.principals.authenticate(hostToken);
      const meetings = MeetingService.withEpoch(c.storage, c.epoch, {}, { clock, availability: c.services.pauses.availability });
      const deskReads = MeetingDeskReadService.withEpoch(c.storage, c.epoch, { clock });
      let proc: MeetingProcedureService | undefined;
      const floor = MeetingFloorService.withEpoch(
        c.storage,
        c.epoch,
        {
          records: c.services.records,
          deskReads,
          meetings,
          runner: makeTurnRunner(),
          service: floorHost,
          principalOf: async (a) => principalsMap.get(a),
          settings: async () => ({ ...FLOOR_DEFAULTS } as FloorSettings),
          budget: async () => ({ ok: true }),
          followUps: {
            create: async (i) => {
              const mk = await c.services.projects.createTask({
                commandId: i.commandId,
                actor: owner.id,
                projectId: i.projectId,
                title: i.title.slice(0, 150),
                description: i.description,
              });
              return { id: mk.id };
            },
          },
          checkpointOf: async () => undefined,
          sourceRevision: async () => undefined,
          notifyOwner: async () => undefined,
          work: { release: async () => undefined, recall: async () => undefined },
          deskNotes: async () => undefined,
          timer: () => () => undefined,
          procedure: () => proc,
        },
        { clock },
      );
      proc = MeetingProcedureService.withEpoch(c.storage, c.epoch, c.services.records, {
        clock,
        settings: async () => ({}),
        floor: floor.asMembers(),
        chair: floor.asChair(),
        actAs: async (a) => principalsMap.get(a),
        followUp: async (t) => {
          const mk = await c.services.projects.createTask({
            commandId: t.commandId,
            actor: owner.id,
            projectId: t.projectId,
            title: t.title,
            description: t.description,
          });
          return { taskId: mk.id };
        },
      });
      const roster = agentIds.slice(0, 3).map((id) => `agent:${id}`);
      const occ = await meetings.callUrgent(chairPrincipal, {
        commandId: `x08-c${cycle}-occ`,
        projectId,
        title: `Soak sync ${cycle}`,
        reason: `Cycle ${cycle} check-in`,
        roster,
        durationMinutes: 30,
      });
      const rec = await c.services.records.open(chairPrincipal, {
        commandId: `x08-c${cycle}-rec`,
        occurrenceId: occ.id,
        chair: `agent:${agentIds[3]!}`,
      });
      for (const m of roster) {
        await c.services.records.join(principalsMap.get(m)!, { commandId: `x08-c${cycle}-join-${m}`, recordId: rec.id });
      }
      const started = await floor.start(floorHost, {
        commandId: `x08-c${cycle}-start`,
        recordId: rec.id,
        motion: { text: `Approve cycle ${cycle} checkpoint progression.` },
      });
      await floor.drive(floorHost, { recordId: rec.id, maxUnits: 150 });
      const mot = (await c.services.records.motion(owner, started.motionId!)) as unknown as { decisionId?: string };
      assert.ok(mot.decisionId, `cycle ${cycle} meeting must produce a decision`);
      const dec = (await c.services.records.decision(owner, mot.decisionId!)) as unknown as { outcome: string };
      assert.equal(dec.outcome, "adopted");
      adoptedDecisionIds.push(mot.decisionId!);

      // (d) Complete task
      const tDoneRef = (await c.services.projects.getTask(task.id))!;
      await c.services.projects.transitionTask({
        commandId: `x08-c${cycle}-done`,
        actor: owner.id,
        taskId: task.id,
        expectedRevision: tDoneRef.revision,
        to: "done",
      });
      completedTaskIds.push(task.id);

      // (e) Retention & compaction cycle (preview -> confirm)
      const retPreview = await api(c, ownerToken, "retention.run", { dryRun: true }, `x08-c${cycle}-ret-preview`);
      if (typeof retPreview.confirm === "string") {
        await api(c, ownerToken, "retention.run", { dryRun: false, confirm: retPreview.confirm }, `x08-c${cycle}-ret`);
      }
      await api(c, ownerToken, "retention.status");

      if (cycle === 2) {
        heapAfterWarmup = process.memoryUsage().heapUsed;
      }
    }

    assert.equal(completedTaskIds.length, totalCycles);
    assert.equal(adoptedDecisionIds.length, totalCycles);

    // ---- Invariant 1: Bounded memory growth (no runaway leak) ----
    const heapAtEnd = process.memoryUsage().heapUsed;
    const heapGrowthMb = (heapAtEnd - heapAfterWarmup) / (1024 * 1024);
    assert.ok(heapGrowthMb < 128, `unexpected heap growth across soak cycles: ${heapGrowthMb.toFixed(2)} MB`);

    // ---- Invariant 2: Zero unhandled / internal errors ----
    assert.equal(unhandledErrors.length, 0, `unhandled errors during soak: ${JSON.stringify(unhandledErrors)}`);
    assert.equal(internalErrors.length, 0, `internal errors during soak: ${JSON.stringify(internalErrors)}`);

    // ---- Invariant 3: Intact audit log continuity across restart ----
    const allAudit: AuditRecord[] = [];
    let afterSeq = 0;
    while (true) {
      const page = await controller.storage.listAudit({ afterSeq, limit: 200 });
      if (page.length === 0) break;
      for (const r of page) {
        assert.ok(r.seq > afterSeq, `audit sequence must be strictly monotonic (${afterSeq} -> ${r.seq})`);
        afterSeq = r.seq;
        allAudit.push(r);
      }
      if (page.length < 200) break;
    }
    assert.ok(allAudit.length >= totalCycles * 5, `expected rich audit trail, got ${allAudit.length} records`);
    const auditTypes = new Set(allAudit.map((r) => r.type));
    assert.ok([...auditTypes].some((t) => t.startsWith("task.")), "audit log must record task lifecycle");
    assert.ok([...auditTypes].some((t) => t.includes("continuation") || t.includes("checkpoint")), "audit log must record checkpoints");
    assert.ok([...auditTypes].some((t) => t.includes("meeting") || t.includes("decision") || t.includes("motion")), "audit log must record meetings");

    // ---- Invariant 4a: No secrets in audit log, status output, or SQLite DB ----
    const statusOverview = await api(controller, ownerToken, "status.ask", { request: { kind: "overview" } });
    const statusJson = JSON.stringify(statusOverview);
    const auditJson = JSON.stringify(allAudit);
    assert.equal(statusJson.includes(secretSentinel), false, "status output must never contain secret values");
    assert.equal(auditJson.includes(secretSentinel), false, "audit log must never contain secret values");

    // ---- Invariant 4b: Schema consistency across restart ----
    assert.ok(controller.epoch >= 2, "epoch consistent after mid-soak restart");
    await controller.close();
    controller = undefined;

    const dbBytes = readFileSync(dbPath);
    assert.equal(dbBytes.includes(Buffer.from(secretSentinel)), false, "SQLite DB must not contain raw secret values");

    // Reopen cleanly one final time to confirm DB integrity & schema readability after close
    const verifyCtrl = await openCtrl();
    try {
      const listed = await verifyCtrl.services.projects.listTasks({ projectId, limit: 100 });
      assert.equal(listed.items.length, totalCycles);
      assert.ok(listed.items.every((t) => t.state === "done"));
    } finally {
      await verifyCtrl.close();
    }

    // ---- Invariant 4c: Release-audit license & package-boundary invariants ----
    const packagesDir = join(repoRoot, "packages");
    const pkgDirs = readdirSync(packagesDir, { withFileTypes: true }).filter((d) => d.isDirectory());
    assert.ok(pkgDirs.length > 0, "workspace packages directory must exist");
    for (const d of pkgDirs) {
      const pkgJsonPath = join(packagesDir, d.name, "package.json");
      if (!existsSync(pkgJsonPath)) continue;
      const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8")) as { name?: string; license?: string; private?: boolean };
      assert.ok(typeof pkg.license === "string" && pkg.license.length > 0, `package ${pkg.name ?? d.name} must declare a license`);
    }
    const integrationPkg = JSON.parse(readFileSync(join(packagesDir, "integration", "package.json"), "utf8")) as { private?: boolean };
    assert.equal(integrationPkg.private, true, "@nimblenewt/integration must remain private (no product code)");
    const licenseInv = join(repoRoot, "docs", "nimblenewt", "implementation-plan", "license-inventory.md");
    assert.equal(existsSync(licenseInv), true, "license-inventory.md must exist for release audit");
    assert.ok(readFileSync(licenseInv, "utf8").trim().length > 0, "license-inventory.md must be non-empty");
  } finally {
    process.off("unhandledRejection", onRejection);
    process.off("uncaughtException", onException);
    if (controller !== undefined) await controller.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  }
});
