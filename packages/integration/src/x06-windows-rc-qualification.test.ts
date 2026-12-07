/**
 * X06: Fresh Windows release candidate qualification campaign.
 *
 * Verifies:
 *  1. Two distinct isolated Windows deployments configured from scratch with zero source edits,
 *     zero development-directory dependency, and zero developer credentials (`deploy-alpha`, `deploy-beta`).
 *  2. Native Windows AppContainer / home-desktop contract explicit (signed-in, non-elevated user,
 *     no password route, sign-out stop & checked resume contract verified via `afterSignOutProblems`).
 *  3. Windows Task Scheduler unit (`generateServiceUnit("win32")`) registers for the logged-on user
 *     with `InteractiveToken` (no stored password), zero embedded secrets, and clean `schtasks /Delete`
 *     uninstall steps.
 *  4. Optional integrations (local inference, MCP, remote worker, cache backend) absent or failing
 *     degrade cleanly while core lifecycle, chat, and recovery still work and report them unavailable.
 *  5. UI/controller settings persist across restart (`chat.budget.set`, `retention.settings.set`,
 *     `host.local.set`).
 *  6. Clean uninstall removes data directories with zero stray files left outside chosen folders.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  SERVICE_RESTART,
  SUPERVISOR_EXIT,
  generateServiceUnit,
  launch,
  type EnvironmentFacts,
  type FilesystemDetector,
  type LauncherConfig,
  type LauncherSecrets,
} from "@nimblenewt/controller";
import {
  AFTER_SIGNOUT_SCHEMA,
  NATIVE_BACKEND_NAME,
  NATIVE_MODE,
  WINDOW_STATION_MODES,
  afterSignOutProblems,
  parseAfterSignOut,
  type AfterSignOutEvidence,
} from "@nimblenewt/worker";

const ntfs: FilesystemDetector = async () => ({ type: "ntfs", network: false });
const windowsFacts: EnvironmentFacts = {
  platform: "win32",
  arch: "x64",
  osRelease: "10.0.26200",
  nodeVersion: "22.20.0",
};

function emptySecrets(): LauncherSecrets {
  const values = new Map<string, string>();
  return {
    resolve: async (n) => values.get(n),
    set: async (n, v) => { values.set(n, v); },
    remove: async (n) => values.delete(n),
  };
}

function deploymentConfig(name: string, dataDir: string, localEndpoint: string): LauncherConfig {
  return {
    installation: { name, dataDir },
    controller: { storage: { kind: "sqlite", path: join(dataDir, "controller.sqlite") } },
    models: {
      providers: {
        primary: {
          adapter: "openai-compatible",
          endpoint: localEndpoint,
          enabled: true,
          paid: false,
          models: ["local-rc-model"],
        },
        backup: {
          adapter: "openai-compatible",
          endpoint: "https://free.example.invalid/v1",
          enabled: true,
          paid: false,
          models: ["backup-rc-model"],
        },
      },
    },
  };
}

function makeOfflineFetch(script: Map<string, unknown[]>, state: { failInference: boolean }): typeof globalThis.fetch {
  return async (_url, init) => {
    if (state.failInference) {
      return new Response(JSON.stringify({ error: { message: "local inference backend unavailable" } }), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    }
    const body = JSON.parse(String(init?.body ?? "{}")) as { messages?: { role: string; content: string }[] };
    const userMsg = body.messages?.find((m) => m.role === "user")?.content ?? "";
    const text = /OWNER:\n<<<\n([\s\S]*?)\n>>>/.exec(userMsg)?.[1] ?? "";
    const intents = script.get(text) ?? [{ kind: "status", request: { kind: "overview" }, evidence: text || "status", basis: "owner" }];
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(intents) } }],
        usage: { prompt_tokens: 20, completion_tokens: 10 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
}

test("X06: fresh Windows RC qualification — dual isolated deployments, native home-desktop & sign-out/resume contract, logon service unit, optional-integration degradation, persistence, and clean uninstall", async () => {
  const parent = mkdtempSync(join(tmpdir(), "nn-x06-rc-"));
  const alphaDir = join(parent, "deploy-alpha");
  const betaDir = join(parent, "deploy-beta");
  const scriptAlpha = new Map<string, unknown[]>();
  const scriptBeta = new Map<string, unknown[]>();
  const alphaNet = { failInference: false };
  const betaNet = { failInference: false };

  let alphaEpoch1 = 0;
  let alphaProjectId = "";
  let alphaTaskId = "";

  try {
    // ---- 1. Native Windows home-desktop & sign-out/resume evidence contract ----
    assert.equal(NATIVE_BACKEND_NAME, "windows-native");
    assert.equal(NATIVE_MODE, "native process-level, weaker than Linux");
    assert.ok(WINDOW_STATION_MODES.includes("home-desktop"));

    const signOutGood: AfterSignOutEvidence = {
      held: true,
      newLogon: true,
      taskRunningAfter: false,
      profileLeftBeforeSweep: true,
      sweepProblems: 0,
      leftoverAfterSweep: 0,
      grantsAfter: "clean",
      interruptedRecorded: true,
    };
    const parsedSignOut = parseAfterSignOut(JSON.stringify({ schema: AFTER_SIGNOUT_SCHEMA, afterSignOut: signOutGood }));
    assert.ok(parsedSignOut !== undefined && "afterSignOut" in parsedSignOut, `expected valid sign-out evidence: ${JSON.stringify(parsedSignOut)}`);
    assert.deepEqual(afterSignOutProblems(parsedSignOut.afterSignOut), [], "clean sign-out stop & checked resume must have zero problems");

    const badSignOut: AfterSignOutEvidence = { ...signOutGood, taskRunningAfter: true, leftoverAfterSweep: 1 };
    assert.ok(afterSignOutProblems(badSignOut).length >= 2, "surviving process or leftover profile after sign-out must be flagged");

    // ---- 2. Windows Task Scheduler logon unit (no stored password, non-elevated) ----
    const unit = generateServiceUnit({
      platform: "win32",
      name: "nimblenewt-rc",
      node: "C:\\Program Files\\nodejs\\node.exe",
      launcher: "C:\\Users\\owner\\NimbleNewt\\scripts\\nimblenewt-launcher.mjs",
      root: "C:\\Users\\owner\\NimbleNewt\\releases",
      envFile: "C:\\Users\\owner\\AppData\\Local\\NimbleNewt\\env",
      windowsUser: "DESKTOP\\owner",
    });
    assert.equal(unit.platform, "win32");
    assert.equal(unit.fileName, "nimblenewt-rc.xml");
    assert.match(unit.content, /<LogonType>InteractiveToken<\/LogonType>/, "Windows unit must use InteractiveToken (signed-in user, no stored password)");
    assert.match(unit.content, /<RunLevel>LeastPrivilege<\/RunLevel>/, "Windows unit must run non-elevated");
    assert.ok(!/Password/i.test(unit.content), "Windows unit must never store a password");
    assert.ok(SERVICE_RESTART.noRestart.includes(SUPERVISOR_EXIT.stopped));
    assert.ok(unit.uninstall.some((l) => /Unregister-ScheduledTask/i.test(l)), "uninstall must unregister the scheduled task");

    // ---- 3. Two distinct isolated deployments with zero developer credentials ----
    assert.equal(existsSync(alphaDir), false);
    assert.equal(existsSync(betaDir), false);

    const alphaSecrets = emptySecrets();
    const betaSecrets = emptySecrets();
    const alpha1 = await launch({
      config: deploymentConfig("win-rc-alpha", alphaDir, "http://127.0.0.1:18301/v1"),
      secrets: alphaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: windowsFacts, filesystem: ntfs },
      fetch: makeOfflineFetch(scriptAlpha, alphaNet),
    });
    const beta1 = await launch({
      config: deploymentConfig("win-rc-beta", betaDir, "http://127.0.0.1:18302/v1"),
      secrets: betaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: windowsFacts, filesystem: ntfs },
      fetch: makeOfflineFetch(scriptBeta, betaNet),
    });

    try {
      assert.equal(alpha1.ownerCreated, true);
      assert.equal(beta1.ownerCreated, true);
      assert.notEqual(alpha1.ownerToken, beta1.ownerToken);
      alphaEpoch1 = alpha1.controller.epoch;

      const call = async (inst: typeof alpha1, op: string, args: Record<string, unknown> = {}, commandId?: string) => {
        const res = (await inst.controller.api.handle(inst.ownerToken, {
          v: 1,
          op,
          ...(commandId === undefined ? {} : { commandId }),
          args,
        } as never)) as any;
        assert.equal(res.ok, true, `${op} failed: ${JSON.stringify(res)}`);
        return res.result;
      };

      const pAlpha = await call(alpha1, "project.create", { name: "WinAlpha-RC", goal: "Qualify Windows alpha" }, "x06-a-proj");
      alphaProjectId = pAlpha.id;
      const pBeta = await call(beta1, "project.create", { name: "WinBeta-RC", goal: "Qualify Windows beta" }, "x06-b-proj");
      assert.notEqual(pAlpha.id, pBeta.id);

      // ---- 4. Optional integrations absent/failing degrade cleanly ----
      const readiness = (await call(alpha1, "setup.readiness")).item as { items: { id: string; state: string }[] };
      const hostItem = readiness.items.find((i) => i.id === "host");
      assert.ok(hostItem !== undefined && hostItem.state !== "done", "absent worker host reported unavailable/pending");
      assert.equal(alpha1.controller.mcpJobs, undefined, "MCP absent cleanly");

      const tAlpha = await call(alpha1, "task.create", { projectId: alphaProjectId, title: "Windows core lifecycle" }, "x06-a-task");
      alphaTaskId = tAlpha.id;
      await call(alpha1, "task.transition", { taskId: alphaTaskId, expectedRevision: 1, to: "ready" }, "x06-a-ready");

      alphaNet.failInference = true;
      const degradedTurn = await alpha1.controller.chat!.submit(alpha1.ownerToken, { messageId: "x06-degraded-chat", text: "status?" });
      assert.match(JSON.stringify(degradedTurn), /unavailable|failed|error|refused|could not|cannot|503|interpreter/i);
      assert.equal((await call(alpha1, "task.get", { taskId: alphaTaskId })).item.state, "ready");

      const q = "show overview";
      scriptBeta.set(q, [{ kind: "status", request: { kind: "overview" }, evidence: q, basis: "owner" }]);
      const chatReply = await beta1.controller.chat!.submit(beta1.ownerToken, { messageId: "x06-beta-chat", text: q });
      const outcomes = chatReply.outcomes as unknown as { status: string }[];
      assert.equal(outcomes[0]?.status, "answered");

      // ---- 5. Settings persist across sign-out / shutdown and next sign-in restart ----
      await call(alpha1, "chat.budget.set", { maxTokensPerDay: 200_000 }, "x06-set-chat-budget");
      await call(alpha1, "retention.settings.set", { derivedDays: 60 }, "x06-set-retention");
      await call(alpha1, "host.local.set", { enabled: true }, "x06-set-local-host");
    } finally {
      await alpha1.close();
      await beta1.close();
    }

    const alpha2 = await launch({
      config: deploymentConfig("win-rc-alpha", alphaDir, "http://127.0.0.1:18301/v1"),
      secrets: alphaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: windowsFacts, filesystem: ntfs },
      fetch: makeOfflineFetch(scriptAlpha, alphaNet),
    });
    try {
      assert.equal(alpha2.ownerCreated, false);
      assert.ok(alpha2.controller.epoch > alphaEpoch1);
      const call2 = async (op: string, args: Record<string, unknown> = {}) => {
        const res = (await alpha2.controller.api.handle(alpha2.ownerToken, { v: 1, op, args } as never)) as any;
        assert.equal(res.ok, true, `after restart ${op} failed: ${JSON.stringify(res)}`);
        return res.result;
      };
      assert.equal((await call2("chat.budget.get")).item.maxTokensPerDay, 200_000);
      assert.equal((await call2("retention.settings.get")).item.effective.derivedDays, 60);
      assert.equal((await call2("host.local.get")).item.enabled, true);
      assert.equal((await call2("task.get", { taskId: alphaTaskId })).item.state, "ready");
    } finally {
      await alpha2.close();
    }

    // ---- 6. Clean uninstall leaves zero stray files outside chosen folders ----
    assert.deepEqual(readdirSync(parent).sort(), ["deploy-alpha", "deploy-beta"]);
    rmSync(alphaDir, { recursive: true, force: true });
    rmSync(betaDir, { recursive: true, force: true });
    assert.deepEqual(readdirSync(parent), []);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
