/**
 * X03: Chat-only complete product workflow campaign.
 *
 * Drives a complete end-to-end product workflow through `startController` +
 * State API + scripted `ChatInterpreter` on real SQLite storage:
 *  1. Bootstrap owner and enroll agents via chat
 *  2. Create project, create & transition task, assign & admit attempt (chat + coexisting direct API)
 *  3. Run a facilitated meeting decision (`MeetingFloorService` + `MeetingProcedureService` + scripted `TurnRunner`)
 *  4. Record code submission, independent review approval, independent QA evidence/gate, and landing queue entry
 *  5. Record observation -> accepted lesson -> improved experiment -> approved practice adoption
 *  6. Restart controller on the same SQLite database and verify all workflow state survives with epoch advance
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  FLOOR_DEFAULTS,
  MeetingDeskReadService,
  MeetingFloorService,
  MeetingProcedureService,
  MeetingService,
  startController,
  type ChatInterpreter,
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
const hex = (c: string, n = 40): string => c.repeat(n);

let seq = 0;
const cid = (prefix: string): string => `x03-${prefix}-${++seq}`;

function createScriptedInterpreter(script: Map<string, unknown[]>): ChatInterpreter {
  return {
    async interpret(input) {
      return script.get(input.text) ?? [{ kind: "none", reason: "unscripted" }];
    },
  };
}

function createScriptedTurnRunner(): TurnRunner & { calls: TurnRequest[] } {
  const calls: TurnRequest[] = [];
  return {
    calls,
    async turn(req: TurnRequest): Promise<TurnReply> {
      calls.push(req);
      const t = (text: string, visible = 30): TurnReply => ({
        text,
        usage: { visibleTokens: visible, hiddenTokens: 0, inputTokens: Math.ceil(req.prompt.text.length / 4) },
      });
      switch (req.kind) {
        case "blind-statement":
        case "statement":
          return t(`STANCE: for\nSTATEMENT: ${req.agent.slice(-6)} supports adopting the release checklist.\nTLDR: none\nAMEND: none`);
        case "objection":
          return t("OBJECT: no", 5);
        case "ballot":
        case "revision":
          return t("VOTE: yes\nREASON: improves delivery consistency.", 20);
        case "chair-notes":
          return t("Notes: unanimous support for the release checklist.", 25);
        case "chair-questions":
          return t('{"questions":[]}', 10);
        case "chair-summary":
          return t('{"points":[]}', 10);
        case "chair-reminders":
          return t('{"reminders":[]}', 10);
        case "desk-offer":
          return t('{"read":[]}', 10);
        case "desk-excerpts":
          return t('{"excerpts":[]}', 10);
        case "chair-ruling":
          return t("RULING: proceed\nREASON: no unresolved objections.", 15);
        case "casting":
          return t("CASTING: yes\nREASON: majority support.", 15);
        case "correction":
          return t("CORRECTION: none\nCONTRADICTS: no", 10);
        default:
          return t("ok");
      }
    },
  };
}

async function chatSettle(
  controller: Controller,
  ownerToken: string,
  script: Map<string, unknown[]>,
  text: string,
  intents: unknown[],
  expectedFirst: "proposed" | "applied" = "proposed",
): Promise<void> {
  script.set(text, intents);
  const first = await controller.chat!.submit(ownerToken, { messageId: cid("msg"), text });
  const firstOutcomes = first.outcomes as unknown as { status: string; proposalId?: string }[];
  assert.deepEqual(
    firstOutcomes.map((o) => o.status),
    [expectedFirst],
    `chat "${text}" expected [${expectedFirst}], got ${JSON.stringify(firstOutcomes)}`,
  );
  for (const outcome of firstOutcomes) {
    if (outcome.status === "proposed") {
      const yes = `yes, go ahead with ${outcome.proposalId}`;
      script.set(yes, [{ kind: "apply_proposal", proposalId: outcome.proposalId, evidence: yes, basis: "owner" }]);
      const confirmed = await controller.chat!.submit(ownerToken, { messageId: cid("confirm"), text: yes });
      const applied = confirmed.outcomes as unknown as { status: string }[];
      assert.ok(
        applied.length > 0 && applied.every((x) => x.status === "applied"),
        `confirm "${yes}" failed: ${JSON.stringify(applied)}`,
      );
    }
  }
}

test("X03: chat-only complete product workflow from bootstrap through meeting, review/QA/landing, learning/adoption, and restart", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-x03-campaign-"));
  const dbPath = join(dir, "controller.sqlite");
  const script = new Map<string, unknown[]>();
  const interpreter = createScriptedInterpreter(script);
  let nowMs = Date.parse("2026-11-30T10:00:00.000Z");
  const clock = (): string => {
    nowMs += 1000;
    return new Date(nowMs).toISOString();
  };

  const intent = (op: string, args: Record<string, unknown>, evidence: string) => ({
    kind: "command",
    op,
    args,
    evidence,
    basis: "owner",
  });

  let ownerToken = "";
  let epoch1 = 0;
  let projectId = "";
  let taskId = "";
  let codeSubId = "";
  let reviewSubId = "";
  let qaEvidenceId = "";
  let motionId = "";
  let decisionId = "";
  let observationId = "";
  let lessonId = "";
  let experimentId = "";
  let adoptionId = "";

  try {
    // ---- Phase 1: Boot controller, bootstrap owner, drive setup & task workflow via chat ----
    const c1 = await startController({
      storage: { kind: "sqlite", path: dbPath },
      dataDirectory: dir,
      argv: [],
      env: {},
      facts,
      filesystem: ext4,
      harnesses: [PI],
      print: () => undefined,
      chat: { interpreter },
    });

    try {
      epoch1 = c1.epoch;
      const boot = await c1.services.principals.bootstrapOwner({ name: "owner-x03" });
      ownerToken = boot.token;
      const ownerPrincipal = await c1.services.principals.authenticate(ownerToken);

      const api = async (token: string, op: string, args: Record<string, unknown> = {}, commandId?: string) => {
        const res = (await c1.api.handle(token, {
          v: 1,
          op,
          ...(commandId === undefined ? {} : { commandId }),
          args,
        } as never)) as any;
        assert.equal(res.ok, true, `${op} failed: ${JSON.stringify(res)}`);
        return res.result;
      };

      // Chat: create project (all values grounded in the owner's message)
      const repoPath = join(dir, "repo");
      const createProjMsg = `Create the project Aurora with goal Aurora, repository aurora at ${repoPath}, no code host`;
      await chatSettle(c1, ownerToken, script, createProjMsg, [
        intent("project.create", {
          name: "Aurora",
          goal: "Aurora",
          repositories: [{ id: "aurora", location: repoPath }],
          versionControl: { host: "none" },
          integration: { landing: "default", integrator: "default", requiredChecks: "default", refreshRounds: "default" },
        }, createProjMsg),
      ]);
      const projects = (await api(ownerToken, "project.list")).items as { id: string; name: string }[];
      assert.equal(projects.length, 1);
      projectId = projects[0]!.id;
      assert.equal(projects[0]!.name, "Aurora");

      // Chat: create agents (author, reviewer, qa, chair)
      for (const [name, roles] of [
        ["Alice", ["author"]],
        ["Bob", ["reviewer"]],
        ["Cara", ["qa"]],
        ["Dan", ["author"]],
      ] as const) {
        const msg = `Add an agent called ${name} as ${roles.join(",")}`;
        await chatSettle(c1, ownerToken, script, msg, [
          intent("agent.create", { friendlyName: name, roles: [...roles] }, msg),
        ]);
      }

      const agents = (await api(ownerToken, "agent.list")).items as { id: string; friendlyName: string }[];
      const byName = new Map(agents.map((a) => [a.friendlyName, a.id]));
      const aliceId = byName.get("Alice")!;
      const bobId = byName.get("Bob")!;
      const caraId = byName.get("Cara")!;
      const danId = byName.get("Dan")!;

      // Issue credentials for agents and grant project rights via chat + API
      const aliceToken = (await c1.services.principals.issueCredential(ownerPrincipal, `agent:${aliceId}`)).token;
      const bobToken = (await c1.services.principals.issueCredential(ownerPrincipal, `agent:${bobId}`)).token;
      const caraToken = (await c1.services.principals.issueCredential(ownerPrincipal, `agent:${caraId}`)).token;
      const danToken = (await c1.services.principals.issueCredential(ownerPrincipal, `agent:${danId}`)).token;

      const alicePrincipal = await c1.services.principals.authenticate(aliceToken);
      const bobPrincipal = await c1.services.principals.authenticate(bobToken);
      const caraPrincipal = await c1.services.principals.authenticate(caraToken);
      const danPrincipal = await c1.services.principals.authenticate(danToken);

      // Grant Alice task & submission rights via chat
      for (const action of ["task.read", "attempt.work", "review.request", "desk.read", "desk.write", "meeting.agenda", "meeting.read"]) {
        const msg = `Give Alice ${action} in Aurora because author role`;
        await chatSettle(c1, ownerToken, script, msg, [
          intent("grant.create", { agentName: "Alice", action, projectName: "Aurora", basis: "author role" }, msg),
        ]);
      }
      // Grant Bob review rights, Cara QA rights, Dan meeting chair/manage rights
      for (const [agentName, actions] of [
        ["Bob", ["task.read", "review.decide", "desk.read", "desk.write", "meeting.agenda", "meeting.manage"]],
        ["Cara", ["task.read", "desk.read", "desk.write", "meeting.agenda"]],
        ["Dan", ["task.read", "desk.read", "desk.write", "meeting.manage", "meeting.read"]],
      ] as const) {
        for (const action of actions) {
          await c1.services.grants.grant(ownerPrincipal, {
            commandId: cid("grant"),
            grantee: `agent:${byName.get(agentName)!}`,
            action,
            project: projectId,
            source: "direct",
            basis: "x03 campaign setup",
          } as never);
        }
      }

      // Chat: create task, move to ready, assign to Alice
      const createTaskMsg = "Add a task Implement release checklist to Aurora";
      await chatSettle(c1, ownerToken, script, createTaskMsg, [
        intent("task.create", { title: "Implement release checklist", projectName: "Aurora" }, createTaskMsg),
      ]);
      const tasks = (await api(ownerToken, "task.list", { projectId })).items as { id: string; title: string; revision: number; state: string }[];
      assert.equal(tasks.length, 1);
      taskId = tasks[0]!.id;

      const readyMsg = "Implement release checklist is ready";
      await chatSettle(c1, ownerToken, script, readyMsg, [
        intent("task.transition", { taskTitle: "Implement release checklist", to: "ready" }, readyMsg),
      ], "applied");

      const assignMsg = "Assign Implement release checklist to Alice";
      await chatSettle(c1, ownerToken, script, assignMsg, [
        intent("task.assign", { taskTitle: "Implement release checklist", agentName: "Alice" }, assignMsg),
      ]);

      // Coexisting direct State API edit: admit attempt and transition to in-progress
      const assignment = (await c1.services.assignments.getAssignment(taskId))!;
      assert.equal(assignment.owner?.id, aliceId);
      const attempt = await c1.services.assignments.admitAttempt({
        commandId: cid("admit"),
        actor: `agent:${aliceId}`,
        taskId,
        expectedRevision: assignment.revision,
        generation: assignment.generation,
        owner: { kind: "agent", id: aliceId },
        harness: "pi",
      });
      assert.ok(attempt.id.startsWith("att-"));
      const tBeforeProgress = (await c1.services.projects.getTask(taskId))!;
      await c1.services.projects.transitionTask({
        commandId: cid("in-progress"),
        actor: ownerPrincipal.id,
        taskId,
        expectedRevision: tBeforeProgress.revision,
        to: "in_progress",
      });

      // ---- Phase 2: Facilitated meeting decision (MeetingFloorService + MeetingProcedureService + TurnRunner) ----
      const meetings = MeetingService.withEpoch(c1.storage, c1.epoch, {}, { clock, availability: c1.services.pauses.availability });
      const deskReads = MeetingDeskReadService.withEpoch(c1.storage, c1.epoch, { clock });
      await c1.services.principals.enroll(ownerPrincipal, {
        commandId: cid("enroll-floorhost"),
        kind: "host",
        name: "x03-floor-host",
        grants: [{ action: "meeting.manage", project: projectId }, { action: "meeting.read", project: projectId }],
      });
      const floorHostToken = (await c1.services.principals.issueCredential(ownerPrincipal, "host:x03-floor-host")).token;
      const floorHost = await c1.services.principals.authenticate(floorHostToken);

      const logins = new Map<string, Principal>([
        [`agent:${aliceId}`, await c1.services.grants.effective(alicePrincipal, clock())],
        [`agent:${bobId}`, await c1.services.grants.effective(bobPrincipal, clock())],
        [`agent:${caraId}`, await c1.services.grants.effective(caraPrincipal, clock())],
        [`agent:${danId}`, await c1.services.grants.effective(danPrincipal, clock())],
      ]);
      const danEffective = logins.get(`agent:${danId}`)!;
      const runner = createScriptedTurnRunner();
      let procedure: MeetingProcedureService | undefined;
      const floor = MeetingFloorService.withEpoch(
        c1.storage,
        c1.epoch,
        {
          records: c1.services.records,
          deskReads,
          meetings,
          runner,
          service: floorHost,
          principalOf: async (a) => logins.get(a),
          settings: async () => ({ ...FLOOR_DEFAULTS } as FloorSettings),
          budget: async () => ({ ok: true }),
          followUps: {
            create: async (i) => {
              const created = await c1.services.projects.createTask({
                commandId: i.commandId,
                actor: ownerPrincipal.id,
                projectId: i.projectId,
                title: i.title.slice(0, 150),
                description: i.description,
              });
              return { id: created.id };
            },
          },
          checkpointOf: async () => undefined,
          sourceRevision: async () => undefined,
          notifyOwner: async () => undefined,
          work: { release: async () => undefined, recall: async () => undefined },
          deskNotes: async () => undefined,
          timer: () => () => undefined,
          procedure: () => procedure,
        },
        { clock },
      );
      procedure = MeetingProcedureService.withEpoch(c1.storage, c1.epoch, c1.services.records, {
        clock,
        settings: async () => ({}),
        floor: floor.asMembers(),
        chair: floor.asChair(),
        actAs: async (a) => logins.get(a),
        followUp: async (t) => {
          const made = await c1.services.projects.createTask({
            commandId: t.commandId,
            actor: ownerPrincipal.id,
            projectId: t.projectId,
            title: t.title,
            description: t.description,
          });
          return { taskId: made.id };
        },
      });

      const roster = [`agent:${aliceId}`, `agent:${bobId}`, `agent:${caraId}`];
      const occ = await meetings.callUrgent(danEffective, {
        commandId: cid("mtg-urg"),
        projectId,
        title: "Release Checklist Decision",
        reason: "Adopt standard release checklist before shipping",
        roster,
        durationMinutes: 60,
      });
      const rec = await c1.services.records.open(danEffective, {
        commandId: cid("mtg-open"),
        occurrenceId: occ.id,
        chair: `agent:${danId}`,
      });
      for (const member of roster) {
        await c1.services.records.join(logins.get(member)!, { commandId: cid("mtg-join"), recordId: rec.id });
      }
      const started = await floor.start(floorHost, {
        commandId: cid("mtg-start"),
        recordId: rec.id,
        motion: { text: "Adopt the automated release checklist for Aurora." },
      });
      motionId = started.motionId!;
      await floor.drive(floorHost, { recordId: rec.id, maxUnits: 200 });

      const floorState = (await floor.state(ownerPrincipal, rec.id)) as unknown as { phase: string };
      assert.equal(floorState.phase, "concluded", "meeting floor must conclude");
      const motion = (await c1.services.records.motion(ownerPrincipal, motionId)) as unknown as { decisionId?: string };
      assert.ok(motion.decisionId, "concluded motion must produce a decision");
      decisionId = motion.decisionId!;
      const decision = (await c1.services.records.decision(ownerPrincipal, decisionId)) as unknown as { outcome: string; table: unknown[] };
      assert.equal(decision.outcome, "adopted");
      assert.equal(decision.table.length, 3);
      assert.ok(runner.calls.some((c) => c.kind === "blind-statement"), "blind first round ran");
      assert.ok(runner.calls.some((c) => c.kind === "ballot"), "ballots ran");

      // ---- Phase 3: Review, independent QA evidence/gate, and landing queue ----
      const baseCommit = hex("a", 40);
      const treeHash = hex("b", 40);
      const codeSub = await api(aliceToken, "submission.record", {
        taskId,
        kind: "code",
        role: "author",
        base: baseCommit,
        tree: treeHash,
        patchId: hex("c", 40),
      }, cid("sub-code"));
      codeSubId = codeSub.id;

      const revSub = await api(bobToken, "submission.record", {
        taskId,
        kind: "review",
        role: "reviewer",
        subject: codeSubId,
        verdict: "approve",
      }, cid("sub-rev"));
      reviewSubId = revSub.id;

      const qaEv = await api(caraToken, "qa.evidence.record", {
        submissionId: codeSubId,
        criteriaRevision: 0,
        environment: "linux x64 node 22.19.0",
        observedAt: clock(),
        checks: [
          { name: "unit-tests", result: "passed", detail: "all suites green" },
          { name: "integration-smoke", result: "passed", detail: "workflow verified" },
        ],
      }, cid("qa-ev"));
      qaEvidenceId = qaEv.id;
      assert.equal(qaEv.source, "independent");

      const qaGate = await api(ownerToken, "qa.evidence.gate", { submissionId: codeSubId });
      assert.equal(qaGate.item.verdict, "passed");
      assert.equal(qaGate.item.counts.passed, 2);

      // Set project landing branch so approved submissions can enter the landing queue
      await api(ownerToken, "project.branches.set", {
        project: projectId,
        protected: ["main"],
        landing: "main",
      }, cid("landing-branch"));

      // Verify submission is queued for landing (auto-queued on approval or explicit add)
      const queueBefore = await api(ownerToken, "landing.queue.list", { projectId });
      const alreadyQueued = (queueBefore.items as { submissionId?: string }[]).some((q) => q.submissionId === codeSubId);
      if (!alreadyQueued) {
        await api(ownerToken, "landing.queue.add", { submissionId: codeSubId }, cid("land-add"));
      }
      const queueAfter = await api(ownerToken, "landing.queue.list", { projectId });
      assert.ok(
        (queueAfter.items as { submissionId?: string }[]).some((q) => q.submissionId === codeSubId),
        "approved code submission must be in landing queue",
      );

      // Verify status.ask reports consistent task/overview state
      const statusOverview = await api(ownerToken, "status.ask", { request: { kind: "overview" } });
      assert.ok(Array.isArray(statusOverview.item.lines) && statusOverview.item.lines.length > 0);
      const statusTask = await api(ownerToken, "status.ask", { request: { kind: "task", taskId } });
      assert.ok(
        (statusTask.item.lines as { text: string }[]).some((l) => l.text.includes("Implement release checklist") || l.text.includes(taskId)),
        "status.ask(task) must cite the task",
      );

      // ---- Phase 4: Learning loop (Observation -> Lesson -> Experiment -> Adoption) ----
      const obs = await api(aliceToken, "observation.submit", {
        projectId,
        summary: "Automated checklist prevented missing QA sign-off",
        detail: "Running checklist before submission eliminated rework rounds.",
        sources: [{ kind: "task", id: taskId }, { kind: "submission", id: codeSubId }],
      }, cid("obs"));
      observationId = obs.id;

      const lsn = await api(bobToken, "lesson.propose", {
        projectId,
        title: "Require pre-submission checklist",
        statement: "Authors should verify unit and integration checks before code submission.",
        applicability: "All Aurora code submissions",
        evidence: [{ kind: "observation", id: observationId }],
      }, cid("lsn-prop"));
      lessonId = lsn.id;

      const lsnCur = await api(ownerToken, "lesson.get", { lessonId });
      await api(ownerToken, "lesson.decide", {
        lessonId,
        expectedRevision: lsnCur.revision ?? 1,
        to: "accepted",
        finding: "Verified by independent QA evidence and clean review.",
      }, cid("lsn-acc"));

      // Experiment + Practice Adoption (card B05)
      const envManifest = {
        base: { name: "nimblenewt-base", version: "1.0.0", digest: `sha256:${hex("1", 64)}` },
        packages: [],
        skills: [],
        capabilities: ["desk.read"],
        configuration: { installation: 1 },
        limits: { cpus: 1, memoryMb: 512, diskMb: 1024, processes: 64 },
        protectedExtensions: [],
      };
      const envReg = await c1.services.environments.change(ownerPrincipal, {
        commandId: cid("env-reg"),
        agentId: `agent:${aliceId}`,
        manifest: envManifest,
        reason: "x03 experiment environment",
      });

      const exp = await api(aliceToken, "experiment.propose", {
        projectId,
        title: "Checklist reduces review rework",
        affectedKey: "aurora-reviews",
        lessonId,
        proposal: {
          problem: "Reviews bounce back when checks are omitted",
          affectedWork: "Aurora code reviews",
          change: "Run pre-submission checklist",
          effort: "10 minutes",
          runningCost: "zero extra tokens",
          benefit: "fewer rework cycles",
          evaluation: "compare rework count across 2 runs",
          stoppingCondition: "2 completed runs",
        },
      }, cid("exp-prop"));
      experimentId = exp.id;

      const expCur = await api(ownerToken, "experiment.get", { experimentId });
      await api(ownerToken, "experiment.pin", {
        experimentId,
        expectedRevision: expCur.revision ?? 1,
        criteria: {
          baseline: { label: "v1", ref: "commit-1", digest: hex("a", 64) },
          evaluator: { label: "rubric-1", ref: "rubric", digest: hex("b", 64) },
          cases: [{ id: "c1", text: "release checklist task" }],
          baselinePassing: ["c1"],
          baselineMetrics: { timeToAcceptedSeconds: 120, reworkCount: 3, adoptionCount: 1 },
          budget: { maxRuns: 3, maxCost: 50 },
          minRuns: 2,
          minImprovementPct: 5,
          maxRegressionPct: 0,
        },
      }, cid("exp-pin"));

      for (let i = 1; i <= 2; i++) {
        await api(aliceToken, "experiment.run", {
          experimentId,
          environment: {
            agentId: `agent:${aliceId}`,
            revision: envReg.revision,
            observed: {},
            disposable: true,
          },
          cost: 5,
          metrics: { timeToAcceptedSeconds: 80, reworkCount: 1, adoptionCount: 2 },
          cases: [{ id: "c1", passed: true }],
          note: `run ${i} improved`,
        }, cid(`exp-run-${i}`));
      }

      const expBeforeConclude = await api(ownerToken, "experiment.get", { experimentId });
      await api(ownerToken, "experiment.conclude", {
        experimentId,
        expectedRevision: expBeforeConclude.item.revision,
        finding: "Rework dropped from 3 to 1 across both runs.",
      }, cid("exp-conclude"));

      const adp = await api(aliceToken, "adoption.request", {
        experimentId,
        target: { kind: "practice" },
        reason: "Adopt pre-submission checklist as standard practice",
      }, cid("adp-req"));
      adoptionId = adp.id;

      const adpCur = await api(ownerToken, "adoption.get", { adoptionId });
      await api(ownerToken, "adoption.approve", {
        adoptionId,
        expectedRevision: adpCur.item.revision,
        review: "Approved independently by owner after verified experiment improvement.",
      }, cid("adp-app"));

      const adpApproved = await api(ownerToken, "adoption.get", { adoptionId });
      assert.equal(adpApproved.item.status, "active", "approved adoption must be active");
      const inForceBefore = await api(ownerToken, "adoption.in-force", {
        projectId,
        target: { kind: "practice" },
        experimentId,
      });
      assert.equal(inForceBefore.item.adoptionId, adoptionId, "approved adoption must be in force");
    } finally {
      await c1.close();
    }

    // ---- Phase 5: Restart controller on the same SQLite DB & verify complete persistence ----
    const c2 = await startController({
      storage: { kind: "sqlite", path: dbPath },
      dataDirectory: dir,
      argv: [],
      env: {},
      facts,
      filesystem: ext4,
      harnesses: [PI],
      print: () => undefined,
      chat: { interpreter },
    });
    try {
      assert.ok(c2.epoch > epoch1, `epoch must advance on restart (${epoch1} -> ${c2.epoch})`);
      const api2 = async (op: string, args: Record<string, unknown> = {}) => {
        const res = (await c2.api.handle(ownerToken, { v: 1, op, args } as never)) as any;
        assert.equal(res.ok, true, `after restart ${op} failed: ${JSON.stringify(res)}`);
        return res.result;
      };

      const ownerAfter = await c2.services.principals.authenticate(ownerToken);
      const projAfter = await c2.services.projects.getProject(projectId);
      assert.equal(projAfter?.name, "Aurora");

      const taskAfter = await c2.services.projects.getTask(taskId);
      assert.equal(taskAfter?.state, "in_progress");
      assert.equal(taskAfter?.title, "Implement release checklist");

      const decAfter = (await c2.services.records.decision(ownerAfter, decisionId)) as unknown as { outcome: string };
      assert.equal(decAfter.outcome, "adopted");

      const subAfter = await api2("submission.get", { submissionId: codeSubId });
      assert.equal(subAfter.item.kind, "code");
      const revAfter = await api2("submission.get", { submissionId: reviewSubId });
      assert.equal(revAfter.item.verdict, "approve");

      const qaAfter = await api2("qa.evidence.get", { id: qaEvidenceId });
      assert.equal(qaAfter.item.source, "independent");
      const gateAfter = await api2("qa.evidence.gate", { submissionId: codeSubId });
      assert.equal(gateAfter.item.verdict, "passed");

      const queueAfter = await api2("landing.queue.list", { projectId });
      assert.ok((queueAfter.items as { submissionId?: string }[]).some((q) => q.submissionId === codeSubId));

      const obsAfter = await api2("observation.get", { observationId });
      assert.equal(obsAfter.item.summary, "Automated checklist prevented missing QA sign-off");

      const lsnAfter = await api2("lesson.get", { lessonId });
      assert.equal(lsnAfter.item.status, "accepted");

      const expAfter = await api2("experiment.get", { experimentId });
      assert.equal(expAfter.item.status, "concluded");

      const inForceAfter = await api2("adoption.in-force", {
        projectId,
        target: { kind: "practice" },
        experimentId,
      });
      assert.equal(inForceAfter.item.adoptionId, adoptionId);
    } finally {
      await c2.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
