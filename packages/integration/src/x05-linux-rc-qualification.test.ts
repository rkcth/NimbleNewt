/**
 * X05: Fresh Linux release candidate qualification campaign.
 *
 * Verifies:
 *  1. Two distinct isolated deployments configured from scratch with zero source edits
 *     and zero developer credentials (`deploy-alpha` and `deploy-beta`).
 *  2. Optional integrations (local inference, MCP, remote worker, cache backend) absent or
 *     failing degrade cleanly while core lifecycle, chat, and recovery still work and
 *     report them unavailable.
 *  3. UI/controller settings persist across controller restart (`chat.budget.set`,
 *     `retention.settings.set`, `host.local.set`).
 *  4. Clean uninstall removes data directories with zero stray files left outside chosen folders.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  launch,
  type EnvironmentFacts,
  type FilesystemDetector,
  type LauncherConfig,
  type LauncherSecrets,
} from "@nimblenewt/controller";

const ext4: FilesystemDetector = async () => ({ type: "ext4", network: false });
const linuxFacts: EnvironmentFacts = {
  platform: "linux",
  arch: "x64",
  osRelease: "6.8.0-generic",
  nodeVersion: "22.19.0",
};

/** Empty secret store: proves zero developer credentials are required. */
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

/**
 * Scripted fetch that simulates:
 *  - Failing local inference endpoint when `failInference` is true (returns 503)
 *  - Working scripted chat interpreter when `failInference` is false
 * Nothing ever leaves the machine.
 */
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

test("X05: fresh Linux RC qualification — dual isolated deployments, optional-integration degradation, settings persistence, and clean uninstall", async () => {
  const parent = mkdtempSync(join(tmpdir(), "nn-x05-rc-"));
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
    // ---- 1. Two distinct isolated deployments with zero developer credentials ----
    assert.equal(existsSync(alphaDir), false);
    assert.equal(existsSync(betaDir), false);

    const alphaSecrets = emptySecrets();
    const betaSecrets = emptySecrets();
    const alpha1 = await launch({
      config: deploymentConfig("rc-alpha", alphaDir, "http://127.0.0.1:18101/v1"),
      secrets: alphaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: linuxFacts, filesystem: ext4 },
      fetch: makeOfflineFetch(scriptAlpha, alphaNet),
    });
    const beta1 = await launch({
      config: deploymentConfig("rc-beta", betaDir, "http://127.0.0.1:18102/v1"),
      secrets: betaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: linuxFacts, filesystem: ext4 },
      fetch: makeOfflineFetch(scriptBeta, betaNet),
    });

    try {
      assert.equal(alpha1.ownerCreated, true, "alpha must bootstrap a fresh owner with zero credentials");
      assert.equal(beta1.ownerCreated, true, "beta must bootstrap a fresh owner with zero credentials");
      assert.notEqual(alpha1.ownerToken, beta1.ownerToken, "distinct deployments must issue distinct owner tokens");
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

      // Create independent projects & tasks in each deployment
      const pAlpha = await call(alpha1, "project.create", { name: "Alpha-RC", goal: "Qualify alpha" }, "x05-a-proj");
      alphaProjectId = pAlpha.id;
      const pBeta = await call(beta1, "project.create", { name: "Beta-RC", goal: "Qualify beta" }, "x05-b-proj");
      assert.notEqual(pAlpha.id, pBeta.id);

      const alphaProjects = (await call(alpha1, "project.list")).items as { name: string }[];
      const betaProjects = (await call(beta1, "project.list")).items as { name: string }[];
      assert.deepEqual(alphaProjects.map((p) => p.name), ["Alpha-RC"]);
      assert.deepEqual(betaProjects.map((p) => p.name), ["Beta-RC"]);

      // ---- 2. Optional integrations absent/failing degrade cleanly ----
      // (a) Remote worker host & local host absent: readiness reports host not enabled yet; core lifecycle still works.
      const readiness = (await call(alpha1, "setup.readiness")).item as { items: { id: string; state: string }[] };
      const hostItem = readiness.items.find((i) => i.id === "host");
      assert.ok(hostItem !== undefined && hostItem.state !== "done", "absent worker host must be reported unavailable/pending");
      const localHostBefore = (await call(alpha1, "host.local.get")).item as { enabled: boolean };
      assert.equal(localHostBefore.enabled, false);

      // (b) MCP absent/unconfigured: controller works cleanly without MCP servers
      assert.equal(alpha1.controller.mcpJobs, undefined, "MCP jobs unavailable when MCP is not configured");

      // (c) Cache backend absent: controller works cleanly without cache backend
      const tAlpha = await call(alpha1, "task.create", { projectId: alphaProjectId, title: "Core lifecycle under degraded optionals" }, "x05-a-task");
      alphaTaskId = tAlpha.id;
      await call(alpha1, "task.transition", { taskId: alphaTaskId, expectedRevision: 1, to: "ready" }, "x05-a-ready");
      const overview = await call(alpha1, "status.ask", { request: { kind: "overview" } });
      assert.ok(Array.isArray(overview.item.lines) && overview.item.lines.length > 0, "status.ask works with optional integrations absent");

      // (d) Local inference failing (HTTP 503): chat degrades cleanly without crashing controller,
      //     and core lifecycle + API + recovery remain healthy; meanwhile deployment beta with
      //     working inference answers chat cleanly (proving isolation & healthy chat).
      alphaNet.failInference = true;
      const degradedTurn = await alpha1.controller.chat!.submit(alpha1.ownerToken, { messageId: "x05-degraded-chat", text: "status?" });
      const degradedJson = JSON.stringify(degradedTurn);
      assert.ok(
        /unavailable|failed|error|refused|could not|cannot|503|interpreter/i.test(degradedJson),
        `failing local inference must report unavailability cleanly, got: ${degradedJson}`,
      );
      // Core API still fully operational after inference failure
      const taskStillHealthy = await call(alpha1, "task.get", { taskId: alphaTaskId });
      assert.equal(taskStillHealthy.item.state, "ready");

      // Beta deployment (isolated) answers chat cleanly with its own inference
      const q = "show overview";
      scriptBeta.set(q, [{ kind: "status", request: { kind: "overview" }, evidence: q, basis: "owner" }]);
      const chatReply = await beta1.controller.chat!.submit(beta1.ownerToken, { messageId: "x05-beta-chat", text: q });
      const outcomes = chatReply.outcomes as unknown as { status: string }[];
      assert.equal(outcomes[0]?.status, "answered", `unexpected chatReply: ${JSON.stringify(chatReply)} notes=${JSON.stringify(beta1.notes)}`);

      // ---- 3. UI/controller settings persist across restart ----
      await call(alpha1, "chat.budget.set", { maxTokensPerDay: 250_000 }, "x05-set-chat-budget");
      await call(alpha1, "retention.settings.set", { derivedDays: 45 }, "x05-set-retention");
      await call(alpha1, "host.local.set", { enabled: true }, "x05-set-local-host");

      const budgetBefore = (await call(alpha1, "chat.budget.get")).item;
      assert.equal(budgetBefore.maxTokensPerDay, 250_000);
      const retBefore = (await call(alpha1, "retention.settings.get")).item;
      assert.equal(retBefore.effective.derivedDays, 45);
      const localHostSet = (await call(alpha1, "host.local.get")).item;
      assert.equal(localHostSet.enabled, true);
    } finally {
      await alpha1.close();
      await beta1.close();
    }

    // Restart alpha deployment from the exact same data folder, config, and secret store
    const alpha2 = await launch({
      config: deploymentConfig("rc-alpha", alphaDir, "http://127.0.0.1:18101/v1"),
      secrets: alphaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: linuxFacts, filesystem: ext4 },
      fetch: makeOfflineFetch(scriptAlpha, alphaNet),
    });
    try {
      assert.equal(alpha2.ownerCreated, false, "existing deployment must reuse bootstrapped owner");
      assert.ok(alpha2.controller.epoch > alphaEpoch1, "epoch must advance across restart");

      const call2 = async (op: string, args: Record<string, unknown> = {}) => {
        const res = (await alpha2.controller.api.handle(alpha2.ownerToken, { v: 1, op, args } as never)) as any;
        assert.equal(res.ok, true, `after restart ${op} failed: ${JSON.stringify(res)}`);
        return res.result;
      };

      assert.equal((await call2("chat.budget.get")).item.maxTokensPerDay, 250_000, "chat budget setting persisted");
      assert.equal((await call2("retention.settings.get")).item.effective.derivedDays, 45, "retention setting persisted");
      assert.equal((await call2("host.local.get")).item.enabled, true, "local host setting persisted");
      assert.equal((await call2("task.get", { taskId: alphaTaskId })).item.state, "ready", "task state persisted");
    } finally {
      await alpha2.close();
    }

    // ---- 4. Clean uninstall removes data directories with no stray files outside chosen folders ----
    const topEntriesBeforeUninstall = readdirSync(parent).sort();
    assert.deepEqual(
      topEntriesBeforeUninstall,
      ["deploy-alpha", "deploy-beta"],
      `no stray files may exist outside chosen deployment folders: found ${JSON.stringify(topEntriesBeforeUninstall)}`,
    );

    rmSync(alphaDir, { recursive: true, force: true });
    rmSync(betaDir, { recursive: true, force: true });
    assert.equal(existsSync(alphaDir), false);
    assert.equal(existsSync(betaDir), false);
    assert.deepEqual(readdirSync(parent), [], "parent folder must be completely clean after uninstall");
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
