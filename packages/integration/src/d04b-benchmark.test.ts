import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import {
  formatD04bMarkdownReport,
  runD04bBenchmark,
  type BenchmarkArm,
  type BenchmarkTask,
  type BenchmarkTaskRunner,
  type TaskRunMetrics,
} from "./d04b-benchmark.js";
import {
  buildD04bFixtureWorkspace,
  createRadianceD04bRunner,
  parseModelAction,
} from "./d04b-radiance-runner.js";

async function makeFixtureWorkspace(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "nn-d04b-bench-"));
  const files: Record<string, string> = {
    "src/pricing.ts": "export function calcTax(amount: number) { return amount * 0.1; }\n",
    "src/pricing.test.ts": "import { calcTax } from './pricing.js';\ncalcTax(100);\n",
    "src/checkout.tsx": "import { calcTax } from './pricing.js';\nexport function Checkout() { return <span>{calcTax(50)}</span>; }\n",
    "src/legacy.zig": "pub fn legacyCalc() void {}\n",
  };
  for (const [rel, body] of Object.entries(files)) {
    const abs = join(root, rel);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, body, "utf8");
  }
  return root;
}

describe("D04b A/B Benchmark Harness", () => {
  it("runs baseline vs all 4 candidate aids on the same task set and emits keep/drop verdicts with exact numbers", async () => {
    const workspaceDir = await makeFixtureWorkspace();
    const tasks: BenchmarkTask[] = [
      {
        id: "t1-author-ts",
        title: "Locate calcTax usage across TS/React",
        kind: "author",
        workspaceDir,
        languages: ["typescript"],
        frameworks: ["react"],
        query: "calcTax",
        targetFile: "src/pricing.ts",
      },
      {
        id: "t2-reviewer-diff",
        title: "Review callers of changed calcTax export",
        kind: "reviewer",
        workspaceDir,
        languages: ["typescript", "zig"],
        frameworks: ["react"],
        targetFile: "src/legacy.zig",
        diff: "+++ b/src/pricing.ts\n@@ -1,1 +1,1 @@\n+export function calcTax(amount: number) { return amount * 0.1; }\n",
      },
    ];

    // Deterministic offline mock runner (no network / no Radiance) that exercises the real
    // sandbox aids via `toolkit` and produces deterministic per-arm metrics.
    const runner: BenchmarkTaskRunner = async (
      task: BenchmarkTask,
      arm: BenchmarkArm,
      toolkit,
    ): Promise<TaskRunMetrics> => {
      const unsupported: { file: string; language?: string; framework?: string; reason: string }[] = [];

      if (arm === "baseline") {
        return {
          taskId: task.id,
          arm,
          tokensSpentFindingCode: 5_000,
          toolCallsFindingCode: 10,
          taskSuccess: true,
          reviewFindings: task.kind === "reviewer" ? 1 : 0,
          elapsedMs: 1200,
          languagesTried: task.languages,
          frameworksTried: task.frameworks,
          unsupportedReported: [],
        };
      }

      if (arm === "ripgrep-paged") {
        const res = await toolkit.invoke("ripgrep-paged", {
          workspaceRoot: task.workspaceDir,
          query: task.query ?? "calcTax",
          forceFallback: true,
        });
        assert.equal(res.ok, true);
        // Measurable improvement: 30% fewer tokens, 40% fewer calls -> keep
        return {
          taskId: task.id,
          arm,
          tokensSpentFindingCode: 3_500,
          toolCallsFindingCode: 6,
          taskSuccess: true,
          reviewFindings: task.kind === "reviewer" ? 1 : 0,
          elapsedMs: 900,
          languagesTried: task.languages,
          frameworksTried: task.frameworks,
          unsupportedReported: [],
        };
      }

      if (arm === "code-map") {
        const res = await toolkit.invoke("code-map", {
          workspaceRoot: task.workspaceDir,
          symbol: "calcTax",
        });
        assert.equal(res.ok, true);
        if (res.ok) {
          for (const u of res.unsupportedFiles) {
            unsupported.push({
              file: u.file,
              ...(u.language !== undefined ? { language: u.language } : {}),
              ...(u.framework !== undefined ? { framework: u.framework } : {}),
              reason: u.reason,
            });
          }
        }
        // No measurable improvement (2% token delta, 0% call delta) -> drop
        return {
          taskId: task.id,
          arm,
          tokensSpentFindingCode: 4_900,
          toolCallsFindingCode: 10,
          taskSuccess: true,
          reviewFindings: task.kind === "reviewer" ? 1 : 0,
          elapsedMs: 1300,
          languagesTried: task.languages,
          frameworksTried: task.frameworks,
          unsupportedReported: unsupported,
        };
      }

      if (arm === "neighbour-files") {
        const res = await toolkit.invoke("neighbour-files", {
          workspaceRoot: task.workspaceDir,
          filePath: task.targetFile ?? "src/pricing.ts",
        });
        assert.equal(res.ok, true);
        if (res.ok) {
          for (const u of res.unsupportedFiles) {
            unsupported.push({
              file: u.file,
              ...(u.language !== undefined ? { language: u.language } : {}),
              ...(u.framework !== undefined ? { framework: u.framework } : {}),
              reason: u.reason,
            });
          }
        }
        // Regresses taskSuccess on t2 -> must be dropped even though tokens were lower!
        return {
          taskId: task.id,
          arm,
          tokensSpentFindingCode: 3_000,
          toolCallsFindingCode: 5,
          taskSuccess: task.id !== "t2-reviewer-diff",
          reviewFindings: task.kind === "reviewer" ? 1 : 0,
          elapsedMs: 800,
          languagesTried: task.languages,
          frameworksTried: task.frameworks,
          unsupportedReported: unsupported,
        };
      }

      // changed-export-callers: finds extra review finding on reviewer task -> keep
      const res = await toolkit.invoke("changed-export-callers", {
        workspaceRoot: task.workspaceDir,
        changedFiles: [{ path: "src/pricing.ts", exports: ["calcTax"] }],
      });
      assert.equal(res.ok, true);
      return {
        taskId: task.id,
        arm,
        tokensSpentFindingCode: 4_800,
        toolCallsFindingCode: 9,
        taskSuccess: true,
        reviewFindings: task.kind === "reviewer" ? 3 : 0,
        elapsedMs: 1100,
        languagesTried: task.languages,
        frameworksTried: task.frameworks,
        unsupportedReported: [],
      };
    };

    try {
      const report = await runD04bBenchmark({
        tasks,
        runner,
        now: () => "2026-12-01T12:00:00.000Z",
      });

      assert.equal(report.schemaVersion, 1);
      assert.deepEqual(report.taskIds, ["t1-author-ts", "t2-reviewer-diff"]);
      assert.equal(report.runs.length, 10); // 5 arms x 2 tasks
      assert.equal(report.baseline.totalTokensFindingCode, 10_000);
      assert.equal(report.baseline.totalToolCallsFindingCode, 20);
      assert.equal(report.baseline.taskSuccessRate, 1);
      assert.equal(report.baseline.totalReviewFindings, 1);

      const byAid = new Map(report.comparisons.map((c) => [c.aid, c]));

      const rg = byAid.get("ripgrep-paged")!;
      assert.equal(rg.recommendation, "keep");
      assert.equal(rg.deltaTokensFindingCode, -3_000);
      assert.equal(rg.tokenReductionRatio, 0.3);
      assert.equal(rg.deltaToolCallsFindingCode, -8);

      const cm = byAid.get("code-map")!;
      assert.equal(cm.recommendation, "drop");
      assert.ok(cm.candidate.unsupportedReported.some((u) => u.file === "src/legacy.zig"));

      const nf = byAid.get("neighbour-files")!;
      assert.equal(nf.recommendation, "drop");
      assert.match(nf.rationale, /regressed/i);
      assert.ok(nf.candidate.unsupportedReported.some((u) => u.file === "src/legacy.zig"));

      const cec = byAid.get("changed-export-callers")!;
      assert.equal(cec.recommendation, "keep");
      assert.equal(cec.deltaReviewFindings, 2);

      const md = formatD04bMarkdownReport(report);
      assert.match(md, /# Card D04b A\/B Benchmark Report/);
      assert.match(md, /ripgrep-paged.*keep/i);
      assert.match(md, /code-map.*drop/i);
      assert.match(md, /neighbour-files.*drop/i);
      assert.match(md, /changed-export-callers.*keep/i);
      assert.match(md, /src\/legacy\.zig/);
    } finally {
      await rm(workspaceDir, { recursive: true, force: true });
    }
  });

  it("createRadianceD04bRunner sends control_vector=auto, invokes enabled aids, scores reviewFindings, and surfaces unsupported Elixir files (offline scripted fetch)", async () => {
    const fixtureRoot = await mkdtemp(join(tmpdir(), "nn-d04b-rad-test-"));
    try {
      const { tasks } = buildD04bFixtureWorkspace(fixtureRoot);
      assert.equal(tasks.length, 6);
      assert.deepEqual(
        parseModelAction('```json\n{"action":"tool","tool":"code-map","args":{"subPath":"py-service"}}\n```'),
        { action: "tool", tool: "code-map", args: { subPath: "py-service" } },
      );

      const seenRequests: Record<string, unknown>[] = [];
      const fakeFetch: typeof globalThis.fetch = async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        seenRequests.push(body);
        const msgs = body["messages"] as { role: string; content: string }[];
        const isCodeMapArm = msgs[0]?.content.includes("code-map") ?? false;
        const hasToolResult = msgs.some((m) => m.role === "user" && m.content.startsWith("Tool result"));
        const reply = !hasToolResult
          ? JSON.stringify(
              isCodeMapArm
                ? { action: "tool", tool: "code-map", args: { subPath: "py-service" } }
                : { action: "tool", tool: "list_files", args: { dir: "py-service" } },
            )
          : JSON.stringify({
              action: "final",
              files: ["py-service/webhooks/verify.py"],
              findings: [
                "py-service/webhooks/stripe_handler.py",
                "py-service/webhooks/github_handler.py",
              ],
              summary: "Found both webhook callers.",
            });
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: reply } }],
            usage: { prompt_tokens: 400, completion_tokens: 50, total_tokens: 450 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      };

      const pyReviewerTask = tasks.find((t) => t.id === "py-reviewer-webhook-diff-and-elixir")!;
      const runner = createRadianceD04bRunner({
        endpoint: "http://127.0.0.1:8002/v1",
        model: "qwen4-35b-a3b-iq4r-v4",
        fetch: fakeFetch,
      });
      const report = await runD04bBenchmark({
        tasks: [pyReviewerTask],
        aids: ["code-map"],
        runner,
      });

      assert.equal(seenRequests.length, 4);
      assert.equal(seenRequests[0]!["control_vector"], "auto");
      assert.equal(seenRequests[0]!["model"], "qwen4-35b-a3b-iq4r-v4");

      const codeMapRun = report.runs.find((r) => r.arm === "code-map")!;
      assert.equal(codeMapRun.taskSuccess, true);
      assert.equal(codeMapRun.reviewFindings, 2);
      assert.equal(codeMapRun.toolCallsFindingCode, 1);
      assert.equal(codeMapRun.tokensSpentFindingCode, 900);
      assert.ok(
        codeMapRun.unsupportedReported.some((u) => u.file.endsWith("notifier.ex")),
        `expected unsupported .ex file report, got ${JSON.stringify(codeMapRun.unsupportedReported)}`,
      );
    } finally {
      await rm(fixtureRoot, { recursive: true, force: true });
    }
  });
});
