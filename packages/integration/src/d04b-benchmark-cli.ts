import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  formatD04bMarkdownReport,
  runD04bBenchmark,
  type BenchmarkArm,
  type BenchmarkTask,
  type BenchmarkTaskRunner,
  type TaskRunMetrics,
} from "./d04b-benchmark.js";
import { buildD04bFixtureWorkspace, createRadianceD04bRunner } from "./d04b-radiance-runner.js";

/**
 * Card D04b CLI runner.
 *
 * Offline deterministic dry-run (no network / no Radiance calls):
 *   node packages/integration/dist/d04b-benchmark-cli.js --mode mock --workspace . --out report.json [--md report.md]
 *
 * Live Radiance Omni A/B study (explicit opt-in only):
 *   node packages/integration/dist/d04b-benchmark-cli.js --mode radiance \
 *     --endpoint http://127.0.0.1:8002/v1 --model qwen4-35b-a3b-iq4r-v4 \
 *     --out report.json --md report.md
 */
function parseArg(argv: readonly string[], name: string, fallback?: string): string | undefined {
  const idx = argv.indexOf(`--${name}`);
  return idx >= 0 && argv[idx + 1] !== undefined ? argv[idx + 1] : fallback;
}

function resolveRadianceApiKey(): string | undefined {
  if (typeof process.env["RADIANCE_API_KEY"] === "string" && process.env["RADIANCE_API_KEY"].trim() !== "") {
    return process.env["RADIANCE_API_KEY"].trim();
  }
  const modelsPath = join(homedir(), ".pi", "agent", "models.json");
  if (!existsSync(modelsPath)) return undefined;
  try {
    const parsed = JSON.parse(readFileSync(modelsPath, "utf8")) as {
      providers?: { radiance?: { apiKey?: unknown } };
    };
    const key = parsed.providers?.radiance?.apiKey;
    return typeof key === "string" && key.trim() !== "" ? key.trim() : undefined;
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  const mode = parseArg(process.argv, "mode", "mock");
  const workspaceDir = parseArg(process.argv, "workspace", process.cwd())!;
  const outJson = parseArg(process.argv, "out");
  const outMd = parseArg(process.argv, "md");

  if (mode === "radiance") {
    const endpoint = parseArg(process.argv, "endpoint", "http://127.0.0.1:8002/v1")!;
    const model = parseArg(process.argv, "model", "qwen4-35b-a3b-iq4r-v4")!;
    const maxTurns = Math.max(2, Math.min(12, Number(parseArg(process.argv, "max-turns", "6")) || 6));
    const apiKey = resolveRadianceApiKey();
    const fixtureRoot = mkdtempSync(join(tmpdir(), "nn-d04b-radiance-"));
    try {
      const { tasks } = buildD04bFixtureWorkspace(fixtureRoot);
      const runner = createRadianceD04bRunner({
        endpoint,
        model,
        maxTurns,
        ...(apiKey !== undefined ? { apiKey } : {}),
      });
      const report = await runD04bBenchmark({ tasks, runner });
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
    } finally {
      rmSync(fixtureRoot, { recursive: true, force: true });
    }
    return;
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
