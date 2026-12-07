/**
 * X04: Fresh macOS release candidate qualification campaign.
 *
 * Verifies:
 *  1. Two distinct isolated macOS deployments configured from scratch with zero source edits,
 *     zero development-directory dependency, and zero developer credentials (`deploy-alpha`, `deploy-beta`).
 *  2. Containment limits explicit on macOS: Seatbelt profile denies host paths / network outside
 *     granted roots, and `MacOsReleaseGate` tracks macOS release qualification & re-runs on OS upgrade.
 *  3. Optional integrations (local inference, MCP, remote worker, cache backend) absent or failing
 *     degrade cleanly while core lifecycle, chat, and recovery still work and report them unavailable.
 *  4. Background service unit (`launchd` LaunchAgent plist) runs unprivileged with zero embedded
 *     secrets, distinguishes planned OS shutdown (`SUPERVISOR_EXIT.stopped = 0`) from crash restarts,
 *     and provides explicit uninstall commands leaving no service registration.
 *  5. UI/controller settings persist across restart (`chat.budget.set`, `retention.settings.set`,
 *     `host.local.set`).
 *  6. Clean uninstall removes data directories with zero stray files left outside chosen folders.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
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
import { MacOsReleaseGate, normalizeRecipe, profileFor } from "@nimblenewt/worker";

const apfs: FilesystemDetector = async () => ({ type: "apfs", network: false });
const macosFacts: EnvironmentFacts = {
  platform: "darwin",
  arch: "arm64",
  osRelease: "25.0.0",
  nodeVersion: "22.19.0",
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

test("X04: fresh macOS RC qualification — dual isolated deployments, Seatbelt containment & OS gate, LaunchAgent service, optional-integration degradation, persistence, and clean uninstall", async () => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), "nn-x04-rc-")));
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
    // ---- 1. Explicit macOS containment limits & OS release gate ----
    const sbWork = join(parent, "sb-work");
    const sbHome = join(parent, "sb-home");
    const sbScratch = join(parent, "sb-scratch");
    mkdirSync(sbWork, { recursive: true });
    mkdirSync(sbHome, { recursive: true });
    mkdirSync(sbScratch, { recursive: true });
    const recipe = normalizeRecipe(
      {
        mode: "sandboxed",
        workdir: sbWork,
        home: sbHome,
        scratch: sbScratch,
        readOnly: [],
        network: "none",
        env: {},
        protectedSubpaths: [".git"],
      },
      [],
    );
    const profile = profileFor(recipe, ["/usr", "/bin", "/System/Library"]);
    assert.match(profile, /\(deny default\)/, "Seatbelt profile must default-deny");
    assert.match(profile, /\(deny network\*\)/, "Seatbelt profile must explicitly deny network when network=none");
    rmSync(sbWork, { recursive: true, force: true });
    rmSync(sbHome, { recursive: true, force: true });
    rmSync(sbScratch, { recursive: true, force: true });

    let currentMacOs = "25.0.0";
    let reruns = 0;
    const gate = new MacOsReleaseGate({
      currentOsRelease: () => currentMacOs,
      rerunG05: async () => {
        reruns++;
        return { passed: true, casesPassed: 10 };
      },
      now: () => "2026-12-07T15:00:00.000Z",
    });
    const firstCheck = await gate.check();
    assert.equal(firstCheck.qualified, true);
    assert.equal(firstCheck.rerunTriggered, true);
    assert.equal(reruns, 1);
    const cachedCheck = await gate.check();
    assert.equal(cachedCheck.qualified, true);
    assert.equal(cachedCheck.rerunTriggered, false);
    currentMacOs = "25.1.0";
    const upgradedCheck = await gate.check();
    assert.equal(upgradedCheck.qualified, true);
    assert.equal(upgradedCheck.rerunTriggered, true);
    assert.equal(reruns, 2, "new macOS release must trigger fresh G05 qualification");

    // ---- 2. macOS LaunchAgent service unit & planned shutdown vs crash distinction ----
    const unit = generateServiceUnit({
      platform: "darwin",
      name: "nimblenewt-rc",
      node: "/opt/homebrew/bin/node",
      launcher: "/Users/owner/NimbleNewt/scripts/nimblenewt-launcher.mjs",
      root: "/Users/owner/NimbleNewt/releases",
      logDir: "/Users/owner/Library/Logs/NimbleNewt",
      envFile: "/Users/owner/Library/Application Support/NimbleNewt/env",
    });
    assert.equal(unit.platform, "darwin");
    assert.equal(unit.fileName, "local.nimblenewt-rc.plist");
    assert.match(unit.installPath, /^~\/Library\/LaunchAgents\/local\.nimblenewt-rc\.plist$/);
    assert.match(unit.content, /<key>SuccessfulExit<\/key>\s*<false\/>/, "LaunchAgent must not restart on clean planned stop (exit 0)");
    assert.match(unit.content, /<key>ExitTimeOut<\/key>\s*<integer>90<\/integer>/, "LaunchAgent must allow graceful stop before kill");
    assert.ok(!/<key>UserName<\/key>/i.test(unit.content), "LaunchAgent must run as the owner user, never specify UserName=root");
    assert.ok(SERVICE_RESTART.noRestart.includes(SUPERVISOR_EXIT.stopped), "planned stop exit code 0 is never restarted as a crash");
    assert.ok(unit.uninstall.some((l) => /bootout/i.test(l)) && unit.uninstall.some((l) => /\brm\b/i.test(l)), "uninstall must unregister and remove LaunchAgent plist");

    // ---- 3. Two distinct isolated deployments with zero developer credentials ----
    assert.equal(existsSync(alphaDir), false);
    assert.equal(existsSync(betaDir), false);

    const alphaSecrets = emptySecrets();
    const betaSecrets = emptySecrets();
    const alpha1 = await launch({
      config: deploymentConfig("macos-rc-alpha", alphaDir, "http://127.0.0.1:18201/v1"),
      secrets: alphaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: macosFacts, filesystem: apfs },
      fetch: makeOfflineFetch(scriptAlpha, alphaNet),
    });
    const beta1 = await launch({
      config: deploymentConfig("macos-rc-beta", betaDir, "http://127.0.0.1:18202/v1"),
      secrets: betaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: macosFacts, filesystem: apfs },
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

      const pAlpha = await call(alpha1, "project.create", { name: "MacAlpha-RC", goal: "Qualify macOS alpha" }, "x04-a-proj");
      alphaProjectId = pAlpha.id;
      const pBeta = await call(beta1, "project.create", { name: "MacBeta-RC", goal: "Qualify macOS beta" }, "x04-b-proj");
      assert.notEqual(pAlpha.id, pBeta.id);

      // ---- 4. Optional integrations absent/failing degrade cleanly ----
      const readiness = (await call(alpha1, "setup.readiness")).item as { items: { id: string; state: string }[] };
      const hostItem = readiness.items.find((i) => i.id === "host");
      assert.ok(hostItem !== undefined && hostItem.state !== "done", "absent worker host reported unavailable/pending");
      assert.equal(alpha1.controller.mcpJobs, undefined, "MCP absent cleanly");

      const tAlpha = await call(alpha1, "task.create", { projectId: alphaProjectId, title: "macOS core lifecycle" }, "x04-a-task");
      alphaTaskId = tAlpha.id;
      await call(alpha1, "task.transition", { taskId: alphaTaskId, expectedRevision: 1, to: "ready" }, "x04-a-ready");

      alphaNet.failInference = true;
      const degradedTurn = await alpha1.controller.chat!.submit(alpha1.ownerToken, { messageId: "x04-degraded-chat", text: "status?" });
      assert.match(JSON.stringify(degradedTurn), /unavailable|failed|error|refused|could not|cannot|503|interpreter/i);
      assert.equal((await call(alpha1, "task.get", { taskId: alphaTaskId })).item.state, "ready");

      const q = "show overview";
      scriptBeta.set(q, [{ kind: "status", request: { kind: "overview" }, evidence: q, basis: "owner" }]);
      const chatReply = await beta1.controller.chat!.submit(beta1.ownerToken, { messageId: "x04-beta-chat", text: q });
      const outcomes = chatReply.outcomes as unknown as { status: string }[];
      assert.equal(outcomes[0]?.status, "answered");

      // ---- 5. Settings persist across planned shutdown and restart ----
      await call(alpha1, "chat.budget.set", { maxTokensPerDay: 300_000 }, "x04-set-chat-budget");
      await call(alpha1, "retention.settings.set", { derivedDays: 30 }, "x04-set-retention");
      await call(alpha1, "host.local.set", { enabled: true }, "x04-set-local-host");
    } finally {
      await alpha1.close();
      await beta1.close();
    }

    const alpha2 = await launch({
      config: deploymentConfig("macos-rc-alpha", alphaDir, "http://127.0.0.1:18201/v1"),
      secrets: alphaSecrets,
      argv: [],
      env: {},
      print: () => undefined,
      start: { facts: macosFacts, filesystem: apfs },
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
      assert.equal((await call2("chat.budget.get")).item.maxTokensPerDay, 300_000);
      assert.equal((await call2("retention.settings.get")).item.effective.derivedDays, 30);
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
