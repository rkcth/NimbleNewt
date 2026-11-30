/**
 * Card M05 live proof on Radiance 2.4.0:
 * Runs a real meeting through the production `startController` + `MeetingFloorService` +
 * `MeetingProcedureService` + `MeetingRecordService` + `StatusService` against Radiance
 * (`qwen3.8-flash-next-iq4r`), exercising bounded tool-less turns, owner interruption
 * (`meeting.floor.owner-ask`), `meeting_waiting` status, and full motion adoption.
 *
 * Not a test and never run by CI. Run by hand:
 *   node packages/integration/dist/m05-radiance-live-run.js --out docs/nimblenewt/implementation-plan/evidence/m05-radiance-run1.json
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  startController,
  type TurnReply,
  type TurnRequest,
  type TurnRunner,
} from "@nimblenewt/controller";
import { PINNED_MODEL, pinnedServed, radianceKey, serverRoot, writeEvidence } from "./g09-radiance-gate.js";

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1]! : fallback;
};
const OUT = arg("out", "docs/nimblenewt/implementation-plan/evidence/m05-radiance-run1.json");

const key = radianceKey();
const root = serverRoot(key.baseUrl);
const models = await (await fetch(`${root}/v1/models`, { headers: key.header() })).json() as unknown;
const served = pinnedServed(models, PINNED_MODEL);
if (!served.ok) {
  process.stderr.write(`${key.scrub(served.why)}\n`);
  process.exit(3);
}

const calls: { kind: string; agent: string; inputTokens: number; outputTokens: number; cachedTokens: number; wallMs: number }[] = [];

const radianceRunner: TurnRunner = {
  async turn(req: TurnRequest): Promise<TurnReply> {
    const started = performance.now();
    const res = await fetch(`${root}/v1/chat/completions`, {
      method: "POST",
      headers: { ...key.header(), "content-type": "application/json" },
      signal: req.signal,
      body: JSON.stringify({
        model: PINNED_MODEL,
        temperature: 0,
        max_tokens: Math.max(256, Math.min(2048, req.maxVisibleTokens + req.maxHiddenTokens)),
        chat_template_kwargs: { enable_thinking: false },
        messages: [{ role: "user", content: req.prompt.text }],
      }),
    });
    if (!res.ok) throw new Error(`Radiance HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
    };
    const text = body.choices?.[0]?.message?.content ?? "";
    const inputTokens = body.usage?.prompt_tokens ?? 0;
    const outputTokens = body.usage?.completion_tokens ?? 0;
    const cachedTokens = body.usage?.prompt_tokens_details?.cached_tokens ?? 0;
    const wallMs = Math.round(performance.now() - started);
    calls.push({ kind: req.kind, agent: req.agent, inputTokens, outputTokens, cachedTokens, wallMs });
    process.stdout.write(`[M05] ${req.kind} (${req.agent}): in=${inputTokens} out=${outputTokens} cached=${cachedTokens} ${wallMs}ms\n`);
    return {
      text,
      usage: { visibleTokens: outputTokens, hiddenTokens: 0, inputTokens, cachedTokens },
      costUsd: 0,
    };
  },
};

const dir = mkdtempSync(join(tmpdir(), "nn-m05-live-"));
let clock = Date.parse("2026-11-30T05:00:00.000Z");
const c = await startController({
  storage: { kind: "sqlite", path: join(dir, "c.sqlite") },
  argv: ["--allow-unsupported-environment"],
  env: {},
  print: () => undefined,
  features: [],
  dispatch: { manual: true, intervalMs: 1000, clock: () => new Date(clock).toISOString() },
  notifications: { clock: () => new Date(clock).toISOString() },
  meetingFloor: { runner: radianceRunner },
});

try {
  const boot = await c.services.principals.bootstrapOwner({ name: "rob" });
  const rob = (await c.services.principals.authenticate(boot.token))!;
  const call = async (token: string, op: string, args: Record<string, unknown>, commandId?: string) =>
    (await c.api.handle(token, { v: 1, op, ...(commandId === undefined ? {} : { commandId }), args } as never)) as any;

  const project = (await call(boot.token, "project.create", { name: "M05 Live" }, "p1")).result.id as string;
  const tokens = new Map<string, string>();
  for (const name of ["ann", "bob", "cat"]) {
    await c.services.principals.enroll(rob, { commandId: `e-${name}`, kind: "agent", name, grants: [{ action: "task.read", project }, { action: "meeting.attend", project }] });
    tokens.set(name, (await c.services.principals.issueCredential(rob, `agent:${name}`)).token);
  }

  const urgent = await call(boot.token, "meeting.call-urgent", { projectId: project, title: "Adopt deterministic CI build cache", reason: "speed up builds", roster: ["agent:ann", "agent:bob", "agent:cat"], durationMinutes: 180 }, "mu1");
  const recordId = (await call(boot.token, "meeting.record.open", { occurrenceId: urgent.result.id, chair: "agent:cat" }, "mo1")).result.id as string;
  for (const [name, token] of tokens) {
    const j = await call(token, "meeting.record.join", { recordId }, `j-${name}`);
    if (!j.ok) throw new Error(`join failed for ${name}: ${JSON.stringify(j)}`);
  }

  const started = await call(boot.token, "meeting.floor.start", { recordId, motion: { text: "Enable deterministic TypeScript build caching in CI keyed by lockfile and tsconfig." } }, "fs1");
  if (!started.ok) throw new Error(`floor.start failed: ${JSON.stringify(started)}`);
  const motionId = started.result.motionId as string;

  // Owner interrupts with a targeted question to agent:ann.
  const asked = await call(boot.token, "meeting.floor.ask", { recordId, agent: "agent:ann", question: "What is the single biggest risk of caching build artifacts in CI?" }, "oa1");
  if (!asked.ok) throw new Error(`owner-ask failed: ${JSON.stringify(asked)}`);

  const waitingBefore = (await call(boot.token, "status.ask", { request: { kind: "meeting_waiting", limit: 10 } })).result;

  let ticks = 0;
  let stage = "";
  for (; ticks < 250; ticks += 1) {
    clock += 1000;
    await c.dispatch!.dispatcher.tick();
    const st = await call(boot.token, "meeting.proc.status", { motionId });
    stage = st.result?.item?.stage ?? "";
    if (stage === "concluded" || stage === "tabled") break;
  }

  const finalMotion = (await call(boot.token, "meeting.record.motion", { motionId })).result?.item;
  const waitingAfter = (await call(boot.token, "status.ask", { request: { kind: "meeting_waiting", limit: 10 } })).result;

  const evidence = {
    card: "M05",
    ranAt: new Date().toISOString(),
    model: PINNED_MODEL,
    recordId,
    motionId,
    finalStage: stage,
    finalMotionState: finalMotion?.state,
    ticks,
    waitingBeforeSummary: waitingBefore?.item?.summary ?? null,
    waitingAfterSummary: waitingAfter?.item?.summary ?? null,
    totalCalls: calls.length,
    totalInputTokens: calls.reduce((s, x) => s + x.inputTokens, 0),
    totalOutputTokens: calls.reduce((s, x) => s + x.outputTokens, 0),
    totalCachedTokens: calls.reduce((s, x) => s + x.cachedTokens, 0),
    calls,
  };
  writeEvidence(OUT, evidence, key);
  process.stdout.write(`M05 live evidence written: ${OUT} (${calls.length} calls, stage=${stage}, state=${finalMotion?.state})\n`);
} finally {
  await c.close();
  rmSync(dir, { recursive: true, force: true });
}
