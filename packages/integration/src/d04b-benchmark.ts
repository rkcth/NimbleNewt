import {
  CODE_NAV_AID_IDS,
  CodeNavToolkit,
  createArmToolkit,
  type CodeNavAidId,
} from "@nimblenewt/worker";

export type BenchmarkArm = "baseline" | CodeNavAidId;

export interface BenchmarkTask {
  readonly id: string;
  readonly title: string;
  readonly kind: "author" | "reviewer";
  readonly workspaceDir: string;
  readonly languages: readonly string[];
  readonly frameworks: readonly string[];
  /** Optional aid-specific prompt parameters for deterministic or live runners. */
  readonly query?: string;
  readonly targetFile?: string;
  readonly diff?: string;
}

export interface UnsupportedMetricEntry {
  readonly file: string;
  readonly language?: string;
  readonly framework?: string;
  readonly reason: string;
}

/** Per-task measurement record required by card D04b. */
export interface TaskRunMetrics {
  readonly taskId: string;
  readonly arm: BenchmarkArm;
  readonly tokensSpentFindingCode: number;
  readonly toolCallsFindingCode: number;
  readonly taskSuccess: boolean;
  readonly reviewFindings: number;
  readonly elapsedMs: number;
  readonly languagesTried: readonly string[];
  readonly frameworksTried: readonly string[];
  readonly unsupportedReported: readonly UnsupportedMetricEntry[];
}

/**
 * Pluggable task runner: executes one task under one experimental arm (baseline or a single
 * candidate aid). Offline tests supply a deterministic mock runner; future Radiance runs
 * supply a live-model runner without changing the harness or report generator.
 */
export type BenchmarkTaskRunner = (
  task: BenchmarkTask,
  arm: BenchmarkArm,
  toolkit: CodeNavToolkit,
) => Promise<TaskRunMetrics>;

export interface DecisionThresholds {
  /** Minimum relative token reduction (e.g. 0.10 = 10% fewer tokens finding code) to recommend keep. */
  readonly minTokenReductionRatio?: number;
  /** Minimum relative tool-call reduction (e.g. 0.15 = 15% fewer tool calls) to recommend keep. */
  readonly minToolCallReductionRatio?: number;
  /** Minimum additional review findings on reviewer tasks to recommend keep. */
  readonly minAdditionalReviewFindings?: number;
  /** Maximum allowed drop in task success rate (default 0 = no regression allowed). */
  readonly maxSuccessRateDrop?: number;
}

export interface ArmAggregateMetrics {
  readonly arm: BenchmarkArm;
  readonly taskCount: number;
  readonly totalTokensFindingCode: number;
  readonly avgTokensFindingCode: number;
  readonly totalToolCallsFindingCode: number;
  readonly avgToolCallsFindingCode: number;
  readonly taskSuccessCount: number;
  readonly taskSuccessRate: number;
  readonly totalReviewFindings: number;
  readonly totalElapsedMs: number;
  readonly avgElapsedMs: number;
  readonly languagesTried: readonly string[];
  readonly frameworksTried: readonly string[];
  readonly unsupportedReported: readonly UnsupportedMetricEntry[];
}

export interface AidComparisonEntry {
  readonly aid: CodeNavAidId;
  readonly baseline: ArmAggregateMetrics;
  readonly candidate: ArmAggregateMetrics;
  readonly deltaTokensFindingCode: number;
  readonly tokenReductionRatio: number;
  readonly deltaToolCallsFindingCode: number;
  readonly toolCallReductionRatio: number;
  readonly deltaTaskSuccessRate: number;
  readonly deltaReviewFindings: number;
  readonly deltaElapsedMs: number;
  readonly recommendation: "keep" | "drop";
  readonly rationale: string;
}

export interface D04bBenchmarkReport {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly taskIds: readonly string[];
  readonly armsRun: readonly BenchmarkArm[];
  readonly baseline: ArmAggregateMetrics;
  readonly comparisons: readonly AidComparisonEntry[];
  readonly runs: readonly TaskRunMetrics[];
}

const DEFAULT_THRESHOLDS: Required<DecisionThresholds> = {
  minTokenReductionRatio: 0.10,
  minToolCallReductionRatio: 0.15,
  minAdditionalReviewFindings: 1,
  maxSuccessRateDrop: 0,
};

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function dedupeStrings(items: readonly string[]): string[] {
  return [...new Set(items)].sort();
}

function dedupeUnsupported(entries: readonly UnsupportedMetricEntry[]): UnsupportedMetricEntry[] {
  const seen = new Map<string, UnsupportedMetricEntry>();
  for (const e of entries) {
    const key = `${e.file}|${e.language ?? ""}|${e.framework ?? ""}|${e.reason}`;
    if (!seen.has(key)) seen.set(key, e);
  }
  return [...seen.values()].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

export function aggregateArmMetrics(
  arm: BenchmarkArm,
  runs: readonly TaskRunMetrics[],
): ArmAggregateMetrics {
  const n = runs.length;
  const totalTokens = runs.reduce((s, r) => s + r.tokensSpentFindingCode, 0);
  const totalCalls = runs.reduce((s, r) => s + r.toolCallsFindingCode, 0);
  const successCount = runs.reduce((s, r) => s + (r.taskSuccess ? 1 : 0), 0);
  const totalFindings = runs.reduce((s, r) => s + r.reviewFindings, 0);
  const totalElapsed = runs.reduce((s, r) => s + r.elapsedMs, 0);

  return {
    arm,
    taskCount: n,
    totalTokensFindingCode: totalTokens,
    avgTokensFindingCode: n > 0 ? round4(totalTokens / n) : 0,
    totalToolCallsFindingCode: totalCalls,
    avgToolCallsFindingCode: n > 0 ? round4(totalCalls / n) : 0,
    taskSuccessCount: successCount,
    taskSuccessRate: n > 0 ? round4(successCount / n) : 0,
    totalReviewFindings: totalFindings,
    totalElapsedMs: totalElapsed,
    avgElapsedMs: n > 0 ? round4(totalElapsed / n) : 0,
    languagesTried: dedupeStrings(runs.flatMap((r) => r.languagesTried)),
    frameworksTried: dedupeStrings(runs.flatMap((r) => r.frameworksTried)),
    unsupportedReported: dedupeUnsupported(runs.flatMap((r) => r.unsupportedReported)),
  };
}

export function compareAidToBaseline(
  aid: CodeNavAidId,
  baseline: ArmAggregateMetrics,
  candidate: ArmAggregateMetrics,
  thresholds: DecisionThresholds = {},
): AidComparisonEntry {
  const t: Required<DecisionThresholds> = {
    minTokenReductionRatio: thresholds.minTokenReductionRatio ?? DEFAULT_THRESHOLDS.minTokenReductionRatio,
    minToolCallReductionRatio: thresholds.minToolCallReductionRatio ?? DEFAULT_THRESHOLDS.minToolCallReductionRatio,
    minAdditionalReviewFindings: thresholds.minAdditionalReviewFindings ?? DEFAULT_THRESHOLDS.minAdditionalReviewFindings,
    maxSuccessRateDrop: thresholds.maxSuccessRateDrop ?? DEFAULT_THRESHOLDS.maxSuccessRateDrop,
  };

  const deltaTokens = candidate.totalTokensFindingCode - baseline.totalTokensFindingCode;
  const tokenReductionRatio = baseline.totalTokensFindingCode > 0
    ? round4((baseline.totalTokensFindingCode - candidate.totalTokensFindingCode) / baseline.totalTokensFindingCode)
    : 0;

  const deltaCalls = candidate.totalToolCallsFindingCode - baseline.totalToolCallsFindingCode;
  const toolCallReductionRatio = baseline.totalToolCallsFindingCode > 0
    ? round4((baseline.totalToolCallsFindingCode - candidate.totalToolCallsFindingCode) / baseline.totalToolCallsFindingCode)
    : 0;

  const deltaSuccessRate = round4(candidate.taskSuccessRate - baseline.taskSuccessRate);
  const deltaFindings = candidate.totalReviewFindings - baseline.totalReviewFindings;
  const deltaElapsed = candidate.totalElapsedMs - baseline.totalElapsedMs;

  const successRegressed = deltaSuccessRate < -t.maxSuccessRateDrop;
  const helpedTokens = tokenReductionRatio >= t.minTokenReductionRatio;
  const helpedCalls = toolCallReductionRatio >= t.minToolCallReductionRatio;
  const helpedReview = deltaFindings >= t.minAdditionalReviewFindings;
  const helpedSuccess = deltaSuccessRate > 0;

  const recommendation: "keep" | "drop" =
    !successRegressed && (helpedTokens || helpedCalls || helpedReview || helpedSuccess)
      ? "keep"
      : "drop";

  const pct = (r: number): string => `${(r * 100).toFixed(1)}%`;
  const rationale = successRegressed
    ? `drop: task success rate regressed by ${pct(-deltaSuccessRate)} (${candidate.taskSuccessCount}/${candidate.taskCount} vs baseline ${baseline.taskSuccessCount}/${baseline.taskCount})`
    : recommendation === "keep"
      ? `keep: tokens ${pct(tokenReductionRatio)} reduction (${deltaTokens} tokens), tool calls ${pct(toolCallReductionRatio)} reduction (${deltaCalls} calls), review findings ${deltaFindings >= 0 ? "+" : ""}${deltaFindings}, success ${candidate.taskSuccessCount}/${candidate.taskCount} vs ${baseline.taskSuccessCount}/${baseline.taskCount}`
      : `drop: no measurable gain meeting thresholds (tokens ${pct(tokenReductionRatio)}, tool calls ${pct(toolCallReductionRatio)}, review findings ${deltaFindings >= 0 ? "+" : ""}${deltaFindings}, elapsed ${deltaElapsed >= 0 ? "+" : ""}${deltaElapsed}ms)`;

  return {
    aid,
    baseline,
    candidate,
    deltaTokensFindingCode: deltaTokens,
    tokenReductionRatio,
    deltaToolCallsFindingCode: deltaCalls,
    toolCallReductionRatio,
    deltaTaskSuccessRate: deltaSuccessRate,
    deltaReviewFindings: deltaFindings,
    deltaElapsedMs: deltaElapsed,
    recommendation,
    rationale,
  };
}

export interface RunBenchmarkOptions {
  readonly tasks: readonly BenchmarkTask[];
  readonly runner: BenchmarkTaskRunner;
  /** Candidate aids to evaluate against baseline. Defaults to all 4 D04b aids. */
  readonly aids?: readonly CodeNavAidId[];
  readonly thresholds?: DecisionThresholds;
  readonly now?: () => string;
}

/**
 * Runs the D04b A/B benchmark: executes the exact same task set under `baseline` (no aid)
 * and under each candidate aid independently, then computes per-aid keep/drop comparisons.
 */
export async function runD04bBenchmark(options: RunBenchmarkOptions): Promise<D04bBenchmarkReport> {
  if (options.tasks.length === 0) {
    throw new Error("D04b benchmark requires at least one task");
  }
  const aids = options.aids ?? CODE_NAV_AID_IDS;
  const arms: BenchmarkArm[] = ["baseline", ...aids];
  const allRuns: TaskRunMetrics[] = [];
  const runsByArm = new Map<BenchmarkArm, TaskRunMetrics[]>();

  for (const arm of arms) {
    const toolkit = createArmToolkit(arm);
    const armRuns: TaskRunMetrics[] = [];
    for (const task of options.tasks) {
      const metrics = await options.runner(task, arm, toolkit);
      armRuns.push(metrics);
      allRuns.push(metrics);
    }
    runsByArm.set(arm, armRuns);
  }

  const baselineAgg = aggregateArmMetrics("baseline", runsByArm.get("baseline") ?? []);
  const comparisons = aids.map((aid) => {
    const candAgg = aggregateArmMetrics(aid, runsByArm.get(aid) ?? []);
    return compareAidToBaseline(aid, baselineAgg, candAgg, options.thresholds);
  });

  return {
    schemaVersion: 1,
    generatedAt: (options.now ?? (() => new Date().toISOString()))(),
    taskIds: options.tasks.map((t) => t.id),
    armsRun: arms,
    baseline: baselineAgg,
    comparisons,
    runs: allRuns,
  };
}

/** Formats a D04b benchmark report into a structured Markdown comparison table. */
export function formatD04bMarkdownReport(report: D04bBenchmarkReport): string {
  const lines: string[] = [
    "# Card D04b A/B Benchmark Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Tasks (${report.taskIds.length}): ${report.taskIds.join(", ")}`,
    `- Baseline languages tried: ${report.baseline.languagesTried.join(", ") || "(none)"}`,
    `- Baseline frameworks tried: ${report.baseline.frameworksTried.join(", ") || "(none)"}`,
    "",
    "## Summary Table (Candidate vs Baseline)",
    "",
    "| Aid | Tokens Finding Code (Δ) | Tool Calls (Δ) | Task Success | Review Findings (Δ) | Elapsed ms (Δ) | Verdict |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    `| baseline | ${report.baseline.totalTokensFindingCode} (—) | ${report.baseline.totalToolCallsFindingCode} (—) | ${report.baseline.taskSuccessCount}/${report.baseline.taskCount} | ${report.baseline.totalReviewFindings} (—) | ${report.baseline.totalElapsedMs} (—) | baseline |`,
  ];

  for (const c of report.comparisons) {
    const tokPct = `${(c.tokenReductionRatio * 100).toFixed(1)}%`;
    const callPct = `${(c.toolCallReductionRatio * 100).toFixed(1)}%`;
    const findDelta = `${c.deltaReviewFindings >= 0 ? "+" : ""}${c.deltaReviewFindings}`;
    const msDelta = `${c.deltaElapsedMs >= 0 ? "+" : ""}${c.deltaElapsedMs}`;
    lines.push(
      `| ${c.aid} | ${c.candidate.totalTokensFindingCode} (${c.deltaTokensFindingCode}, -${tokPct}) | ${c.candidate.totalToolCallsFindingCode} (${c.deltaToolCallsFindingCode}, -${callPct}) | ${c.candidate.taskSuccessCount}/${c.candidate.taskCount} | ${c.candidate.totalReviewFindings} (${findDelta}) | ${c.candidate.totalElapsedMs} (${msDelta}) | **${c.recommendation}** |`,
    );
  }

  lines.push("", "## Per-Aid Verdicts & Unsupported Reports", "");
  for (const c of report.comparisons) {
    lines.push(`### ${c.aid} — ${c.recommendation.toUpperCase()}`);
    lines.push(`- ${c.rationale}`);
    lines.push(`- Languages tried: ${c.candidate.languagesTried.join(", ") || "(none)"}`);
    lines.push(`- Frameworks tried: ${c.candidate.frameworksTried.join(", ") || "(none)"}`);
    if (c.candidate.unsupportedReported.length > 0) {
      lines.push(`- Unsupported reported (${c.candidate.unsupportedReported.length}):`);
      for (const u of c.candidate.unsupportedReported) {
        lines.push(`  - \`${u.file}\`: ${u.reason}`);
      }
    } else {
      lines.push("- Unsupported reported: 0");
    }
    lines.push("");
  }

  return lines.join("\n");
}
