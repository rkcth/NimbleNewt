import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  formatD04bMarkdownReport,
  runD04bBenchmark,
  type BenchmarkArm,
  type BenchmarkTask,
  type BenchmarkTaskRunner,
  type TaskRunMetrics,
} from "./d04b-benchmark.js";

/**
 * Card D04b CLI runner.
 *
 * Usage (offline deterministic dry-run, no network / no Radiance calls):
 *   node packages/integration/dist/d04b-benchmark-cli.js --mode mock --workspace . --out report.json [--md report.md]
 *
 * Live Radiance studies are intentionally NOT invoked by default and require explicit
 * `--mode radiance` wiring when the owner runs the post-release study.
 */
function parseArg(argv: readonly string[], name: string, fallback?: string): string | undefined {
  const idx = argv.indexOf(`--${name}`);
  return idx >= 0 && argv[idx + 1] !== undefined ? argv[idx + 1] : fallback;
}

async function main(): Promise<void> {
  const mode = parseArg(process.argv, "mode", "mock");
  const workspaceDir = parseArg(process.argv, "workspace", process.cwd())!;
  const outJson = parseArg(process.argv, "out");
  const outMd = parseArg(process.argv, "md");

  if (mode === "radiance") {
    process.stderr.write(
      "d04b-benchmark-cli: --mode radiance is not run automatically; follow docs/nimblenewt/implementation-plan/d04b-code-navigation-aids.md to attach a live Radiance task runner when ready.\n",
    );
    process.exit(2);
  }

  if (mode !== "mock") {
    process.stderr.write(`d04b-benchmark-cli: unknown --mode ${JSON.stringify(mode)} (expected "mock" or "radiance")\n`);
    process.exit(2);
  }

  const tasks: BenchmarkTask[] = [
    {
      id: "task-author-search",
      title: "Locate symbol definition and call sites",
      kind: "author",
      workspaceDir,
      languages: ["typescript"],
      frameworks: [],
      query: "export",
    },
    {
      id: "task-reviewer-diff",
      title: "Review changed export callers",
      kind: "reviewer",
      workspaceDir,
      languages: ["typescript"],
      frameworks: [],
    },
  ];

  const mockRunner: BenchmarkTaskRunner = async (
    task: BenchmarkTask,
    arm: BenchmarkArm,
    toolkit,
  ): Promise<TaskRunMetrics> => {
    const start = Date.now();
    let tokens = 4_000;
    let calls = 8;
    let findings = task.kind === "reviewer" ? 1 : 0;

    if (arm === "ripgrep-paged" && toolkit.isEnabled("ripgrep-paged")) {
      const res = await toolkit.invoke("ripgrep-paged", {
        workspaceRoot: task.workspaceDir,
        query: task.query ?? "export",
        maxMatchesPerPage: 10,
      });
      if (res.ok) {
        tokens = 2_400;
        calls = 4;
      }
    } else if (arm === "code-map" && toolkit.isEnabled("code-map")) {
      const res = await toolkit.invoke("code-map", {
        workspaceRoot: task.workspaceDir,
        budget: { maxTokens: 2_000 },
      });
      if (res.ok) {
        tokens = 2_600;
        calls = 4;
      }
    } else if (arm === "neighbour-files" && toolkit.isEnabled("neighbour-files")) {
      tokens = 3_900;
      calls = 7;
    } else if (arm === "changed-export-callers" && toolkit.isEnabled("changed-export-callers")) {
      tokens = task.kind === "reviewer" ? 2_200 : 4_000;
      calls = task.kind === "reviewer" ? 3 : 8;
      findings = task.kind === "reviewer" ? 3 : 0;
    }

    return {
      taskId: task.id,
      arm,
      tokensSpentFindingCode: tokens,
      toolCallsFindingCode: calls,
      taskSuccess: true,
      reviewFindings: findings,
      elapsedMs: Math.max(1, Date.now() - start),
      languagesTried: task.languages,
      frameworksTried: task.frameworks,
      unsupportedReported: [],
    };
  };

  const report = await runD04bBenchmark({ tasks, runner: mockRunner });
  const md = formatD04bMarkdownReport(report);

  if (outJson !== undefined) {
    mkdirSync(dirname(outJson), { recursive: true });
    writeFileSync(outJson, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }
  if (outMd !== undefined) {
    mkdirSync(dirname(outMd), { recursive: true });
    writeFileSync(outMd, `${md}\n`, "utf8");
  }
  if (outJson === undefined && outMd === undefined) {
    process.stdout.write(`${md}\n`);
  }
}

void main();
