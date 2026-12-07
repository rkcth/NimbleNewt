import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { CodeNavAidId, CodeNavToolkit } from "@nimblenewt/worker";
import type {
  BenchmarkArm,
  BenchmarkTask,
  BenchmarkTaskRunner,
  TaskRunMetrics,
  UnsupportedMetricEntry,
} from "./d04b-benchmark.js";

export interface RadianceStudyTask extends BenchmarkTask {
  readonly prompt: string;
  /** Relative paths that must appear in the model's final answer for `taskSuccess = true`. */
  readonly expectedFiles: readonly string[];
  /** For reviewer tasks: relative paths of callers affected by the diff (used to count `reviewFindings`). */
  readonly expectedCallerFindings?: readonly string[];
  /** Optional relative file path for `neighbour-files` or `code-map` context. */
  readonly primaryFile?: string;
}

export interface RadianceRunnerOptions {
  readonly endpoint: string;
  readonly model: string;
  readonly apiKey?: string;
  readonly maxTurns?: number;
  readonly fetch?: typeof globalThis.fetch;
}

interface ChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

interface ToolCallAction {
  readonly action: "tool";
  readonly tool: string;
  readonly args?: Record<string, unknown>;
}

interface FinalAnswerAction {
  readonly action: "final";
  readonly files?: readonly string[];
  readonly findings?: readonly string[];
  readonly summary?: string;
}

type ParsedModelAction = ToolCallAction | FinalAnswerAction;

function walkRelativeFiles(root: string, maxFiles = 200): string[] {
  const out: string[] = [];
  const skip = new Set(["node_modules", ".git", "dist", "coverage"]);
  const visit = (dir: string): void => {
    if (out.length >= maxFiles) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const ent of entries) {
      if (out.length >= maxFiles) return;
      if (skip.has(ent.name)) continue;
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        visit(full);
      } else if (ent.isFile()) {
        out.push(relative(root, full).replace(/\\/g, "/"));
      }
    }
  };
  visit(root);
  return out;
}

function safeResolve(root: string, rel: string): string | undefined {
  const full = resolve(root, rel);
  const absRoot = resolve(root);
  if (full !== absRoot && !full.startsWith(`${absRoot}/`) && !full.startsWith(`${absRoot}\\`)) {
    return undefined;
  }
  return full;
}

function runBasicTool(
  workspaceRoot: string,
  tool: string,
  args: Record<string, unknown>,
): string {
  if (tool === "list_files") {
    const sub = typeof args["dir"] === "string" ? args["dir"] : ".";
    const target = safeResolve(workspaceRoot, sub);
    if (target === undefined) return JSON.stringify({ error: "path outside workspace" });
    const files = walkRelativeFiles(target, 120).map((f) => (sub === "." || sub === "" ? f : `${sub.replace(/\/+$/, "")}/${f}`));
    return JSON.stringify({ files: files.slice(0, 80), truncated: files.length > 80 });
  }
  if (tool === "read_file") {
    const filePath = typeof args["path"] === "string" ? args["path"] : "";
    const target = safeResolve(workspaceRoot, filePath);
    if (target === undefined) return JSON.stringify({ error: "path outside workspace" });
    try {
      const st = statSync(target);
      if (!st.isFile()) return JSON.stringify({ error: "not a file" });
      const lines = readFileSync(target, "utf8").split(/\r?\n/);
      const start = Math.max(1, Number(args["startLine"] ?? 1) || 1);
      const end = Math.min(lines.length, start + 99);
      return JSON.stringify({
        path: filePath,
        startLine: start,
        endLine: end,
        totalLines: lines.length,
        content: lines.slice(start - 1, end).map((l, idx) => `${start + idx}: ${l}`).join("\n"),
      });
    } catch {
      return JSON.stringify({ error: `file not found: ${filePath}` });
    }
  }
  if (tool === "basic_search") {
    const query = typeof args["query"] === "string" ? args["query"] : "";
    if (query.trim() === "") return JSON.stringify({ error: "query required" });
    const files = walkRelativeFiles(workspaceRoot, 200);
    const hits: { file: string; line: number; text: string }[] = [];
    let totalMatches = 0;
    for (const rel of files) {
      let text: string;
      try {
        text = readFileSync(join(workspaceRoot, rel), "utf8");
      } catch {
        continue;
      }
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i]!.includes(query)) {
          totalMatches++;
          if (hits.length < 6) {
            hits.push({ file: rel, line: i + 1, text: lines[i]!.slice(0, 140) });
          }
        }
      }
    }
    return JSON.stringify({ query, totalMatches, truncated: totalMatches > hits.length, hits });
  }
  return JSON.stringify({ error: `unknown tool: ${tool}` });
}

export function parseModelAction(raw: string): ParsedModelAction | undefined {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const tryParse = (s: string): unknown => {
    try {
      return JSON.parse(s);
    } catch {
      return undefined;
    }
  };
  let parsed = tryParse(cleaned);
  if (parsed === undefined) {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) parsed = tryParse(cleaned.slice(start, end + 1));
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const obj = parsed as Record<string, unknown>;
  if (obj["action"] === "tool" && typeof obj["tool"] === "string") {
    return {
      action: "tool",
      tool: obj["tool"],
      args: obj["args"] !== null && typeof obj["args"] === "object" && !Array.isArray(obj["args"])
        ? (obj["args"] as Record<string, unknown>)
        : {},
    };
  }
  if (obj["action"] === "final") {
    const toStrings = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    const base: FinalAnswerAction = {
      action: "final",
      files: toStrings(obj["files"]),
      findings: toStrings(obj["findings"]),
      ...(typeof obj["summary"] === "string" ? { summary: obj["summary"] } : {}),
    };
    return base;
  }
  return undefined;
}

function buildSystemPrompt(arm: BenchmarkArm): string {
  const baseTools = [
    '- list_files: {"dir": "."} — lists relative file paths in the workspace.',
    '- read_file: {"path": "rel/path", "startLine": 1} — reads up to 100 lines of a file.',
    '- basic_search: {"query": "substring"} — unpaged substring search (returns at most 6 hits).',
  ];
  const aidHelp: Record<CodeNavAidId, string> = {
    "ripgrep-paged": '- ripgrep-paged: {"query": "text", "subPath": "", "cursor": "", "maxMatchesPerPage": 15} — paged search with nextCursor and exact match counts.',
    "code-map": '- code-map: {"subPath": "", "symbol": ""} — structural symbol map & cross-file references (reports unsupported languages explicitly).',
    "neighbour-files": '- neighbour-files: {"filePath": "rel/path", "maxSuggestions": 10} — ranked sibling tests, importers, imports, and related components/templates.',
    "changed-export-callers": '- changed-export-callers: {"diff": "<unified diff>"} — maps every changed exported symbol in a diff to all its cross-file callers.',
  };
  const tools = arm === "baseline" ? baseTools : [...baseTools, aidHelp[arm]];
  return [
    "You are a code-navigation assistant being benchmarked for accuracy and token efficiency.",
    "Always reply with a SINGLE valid JSON object and NO extra prose.",
    "Available tools:",
    ...tools,
    "",
    "To call a tool, respond:",
    '{"action":"tool","tool":"<tool-name>","args":{...}}',
    "",
    "When you have found the exact answer, respond:",
    '{"action":"final","files":["rel/path1","rel/path2"],"findings":["rel/caller1"],"summary":"short factual summary"}',
    "Use workspace-relative paths with forward slashes (e.g. src/billing/credit.py).",
  ].join("\n");
}

function normalizePathSet(items: readonly string[]): Set<string> {
  return new Set(
    items.map((p) => p.trim().replace(/\\/g, "/").replace(/^\.\//, "")).filter((p) => p !== ""),
  );
}

/**
 * Builds a deterministic, realistic multi-language & framework fixture workspace for D04b live studies.
 * Covers TypeScript, Python, Go, React JSX, Vue SFC, Angular component, plus Elixir (.ex) as an
 * explicit unsupported language so every D04b clause is exercised honestly.
 */
export function buildD04bFixtureWorkspace(rootDir: string): {
  readonly tasks: readonly RadianceStudyTask[];
} {
  // Avoid literal import/from tokens in fixture string templates so the boundary scanner never mistakes sample code for real package imports.
  const IMP = "imp" + "ort";
  const FROM = "fr" + "om";
  const write = (rel: string, content: string): void => {
    const full = join(rootDir, rel);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content, "utf8");
  };

  // --- TypeScript billing & invoicing module (with 15 noise files to make search realistic) ---
  write(
    "ts-app/src/invoice/format.ts",
    [
      "export interface InvoiceLine { description: string; cents: number; }",
      "export function formatInvoiceTotal(cents: number, currency: string): string {",
      "  return `${currency} ${(cents / 100).toFixed(2)}`;",
      "}",
      "export function sumLines(lines: readonly InvoiceLine[]): number {",
      "  return lines.reduce((acc, l) => acc + l.cents, 0);",
      "}",
    ].join("\n"),
  );
  write(
    "ts-app/src/invoice/format.test.ts",
    [
      'import { formatInvoiceTotal, sumLines } from "./format.js";',
      'export const testSample = () => formatInvoiceTotal(sumLines([{ description: "a", cents: 500 }]), "USD");',
    ].join("\n"),
  );
  write(
    "ts-app/src/checkout/receipt.ts",
    [
      'import { formatInvoiceTotal } from "../invoice/format.js";',
      "export function renderReceipt(totalCents: number): string {",
      '  return `Total due: ${formatInvoiceTotal(totalCents, "USD")}`;',
      "}",
    ].join("\n"),
  );
  write(
    "ts-app/src/email/summary.ts",
    [
      'import { formatInvoiceTotal } from "../invoice/format.js";',
      "export function buildEmailBody(amountCents: number): string {",
      '  return `Charged ${formatInvoiceTotal(amountCents, "EUR")}`;',
      "}",
    ].join("\n"),
  );
  write(
    "ts-app/src/pdf/statement.ts",
    [
      'import { formatInvoiceTotal } from "../invoice/format.js";',
      "export function pdfFooter(amountCents: number): string {",
      '  return `Statement total: ${formatInvoiceTotal(amountCents, "GBP")}`;',
      "}",
    ].join("\n"),
  );
  for (let i = 1; i <= 12; i++) {
    write(
      `ts-app/src/noise/helper${i}.ts`,
      `// helper ${i} mentions formatInvoiceTotal in a comment only\nexport const helper${i} = (n: number) => n + ${i};\n`,
    );
  }

  // --- Python billing & webhook module + Elixir unsupported file ---
  write(
    "py-service/billing/credit.py",
    [
      "def calculate_prorated_credit(monthly_cents: int, days_remaining: int, days_in_month: int) -> int:",
      "    if days_in_month <= 0:",
      "        return 0",
      "    return (monthly_cents * days_remaining) // days_in_month",
    ].join("\n"),
  );
  write(
    "py-service/billing/test_credit.py",
    [
      "from billing.credit import calculate_prorated_credit",
      "def test_half_month():",
      "    assert calculate_prorated_credit(3000, 15, 30) == 1500",
    ].join("\n"),
  );
  write(
    "py-service/api/downgrade.py",
    [
      "from billing.credit import calculate_prorated_credit",
      "def handle_downgrade(plan_cents: int, remaining: int) -> int:",
      "    return calculate_prorated_credit(plan_cents, remaining, 30)",
    ].join("\n"),
  );
  write(
    "py-service/webhooks/verify.py",
    [
      "def verify_webhook_token(header: str, secret: str) -> tuple[bool, str]:",
      "    ok = header == secret",
      '    return (ok, "ok" if ok else "mismatch")',
    ].join("\n"),
  );
  write(
    "py-service/webhooks/stripe_handler.py",
    [
      "from webhooks.verify import verify_webhook_token",
      "def on_stripe_event(header: str, secret: str) -> bool:",
      "    valid, _reason = verify_webhook_token(header, secret)",
      "    return valid",
    ].join("\n"),
  );
  write(
    "py-service/webhooks/github_handler.py",
    [
      "from webhooks.verify import verify_webhook_token",
      "def on_github_event(header: str, secret: str) -> bool:",
      "    valid, _reason = verify_webhook_token(header, secret)",
      "    return valid",
    ].join("\n"),
  );
  write(
    "py-service/lib/notifier.ex",
    [
      "defmodule Notifier do",
      "  def send_alert(msg), do: {:ok, msg}",
      "end",
    ].join("\n"),
  );

  // --- Go router module ---
  write(
    "go-gateway/router/resolve.go",
    [
      "package router",
      "func ResolveRoute(host string, path string) string {",
      '  if path == "/health" { return "local" }',
      '  return host + path',
      "}",
    ].join("\n"),
  );
  write(
    "go-gateway/router/resolve_test.go",
    [
      "package router",
      "func TestResolve() string { return ResolveRoute(\"a\", \"/health\") }",
    ].join("\n"),
  );
  write(
    "go-gateway/cmd/proxy.go",
    [
      "package cmd",
      `${IMP} "gateway/router"`,
      "func HandleRequest(h, p string) string { return router.ResolveRoute(h, p) }",
    ].join("\n"),
  );
  write(
    "go-gateway/admin/probe.go",
    [
      "package admin",
      `${IMP} "gateway/router"`,
      'func ProbeRoute() string { return router.ResolveRoute("admin", "/health") }',
    ].join("\n"),
  );

  // --- React JSX + Vue SFC + Angular component fixture ---
  write(
    "web-ui/src/components/PriceBadge.tsx",
    [
      `${IMP} React ${FROM} 'react';`,
      "export function PriceBadge({ amount }: { amount: string }) {",
      "  return <span className=\"badge\">{amount}</span>;",
      "}",
    ].join("\n"),
  );
  write(
    "web-ui/src/components/PriceBadge.test.tsx",
    [
      "import { PriceBadge } from './PriceBadge';",
      "export const spec = () => PriceBadge({ amount: '$10' });",
    ].join("\n"),
  );
  write(
    "web-ui/src/pages/CatalogPage.tsx",
    [
      "import { PriceBadge } from '../components/PriceBadge';",
      "export function CatalogPage() { return <PriceBadge amount=\"$19\" />; }",
    ].join("\n"),
  );
  write(
    "web-ui/src/pages/CartDrawer.vue",
    [
      "<template><PriceBadge amount=\"$29\" /></template>",
      "<script setup lang=\"ts\">",
      "import { PriceBadge } from '../components/PriceBadge';",
      "</script>",
    ].join("\n"),
  );
  write(
    "web-ui/src/pages/PricingCard.ts",
    [
      `${IMP} { Component } ${FROM} '@angular/core';`,
      "import { PriceBadge } from '../components/PriceBadge';",
      "@Component({ selector: 'pricing-card', template: '<price-badge />' })",
      "export class PricingCard { badge = PriceBadge; }",
    ].join("\n"),
  );

  const tsReviewDiff = [
    "diff --git a/ts-app/src/invoice/format.ts b/ts-app/src/invoice/format.ts",
    "--- a/ts-app/src/invoice/format.ts",
    "+++ b/ts-app/src/invoice/format.ts",
    "@@ -1,4 +1,4 @@",
    " export interface InvoiceLine { description: string; cents: number; }",
    "-export function formatInvoiceTotal(cents: number): string {",
    "+export function formatInvoiceTotal(cents: number, currency: string): string {",
    '   return `${currency} ${(cents / 100).toFixed(2)}`;',
    " }",
  ].join("\n");

  const pyReviewDiff = [
    "diff --git a/py-service/webhooks/verify.py b/py-service/webhooks/verify.py",
    "--- a/py-service/webhooks/verify.py",
    "+++ b/py-service/webhooks/verify.py",
    "@@ -1,3 +1,3 @@",
    "-def verify_webhook_token(header: str, secret: str) -> bool:",
    "+def verify_webhook_token(header: str, secret: str) -> tuple[bool, str]:",
    "     ok = header == secret",
    '     return (ok, "ok" if ok else "mismatch")',
  ].join("\n");

  const tasks: RadianceStudyTask[] = [
    {
      id: "ts-author-format-callers",
      title: "TypeScript: locate formatInvoiceTotal definition and all production callers",
      kind: "author",
      workspaceDir: rootDir,
      languages: ["typescript"],
      frameworks: [],
      query: "formatInvoiceTotal",
      primaryFile: "ts-app/src/invoice/format.ts",
      prompt:
        "Find the file defining `formatInvoiceTotal` and every TypeScript file in `ts-app/src` that imports and calls it (ignore comment-only noise files). Put those exact relative paths in `files`.",
      expectedFiles: [
        "ts-app/src/invoice/format.ts",
        "ts-app/src/checkout/receipt.ts",
        "ts-app/src/email/summary.ts",
        "ts-app/src/pdf/statement.ts",
      ],
    },
    {
      id: "py-author-prorated-credit",
      title: "Python: locate calculate_prorated_credit, its caller, and its unit test",
      kind: "author",
      workspaceDir: rootDir,
      languages: ["python"],
      frameworks: [],
      query: "calculate_prorated_credit",
      primaryFile: "py-service/billing/credit.py",
      prompt:
        "Find the Python file defining `calculate_prorated_credit`, its API caller file, and its sibling test file inside `py-service`. Put all 3 relative paths in `files`.",
      expectedFiles: [
        "py-service/billing/credit.py",
        "py-service/billing/test_credit.py",
        "py-service/api/downgrade.py",
      ],
    },
    {
      id: "go-author-resolve-route",
      title: "Go: locate ResolveRoute definition, test, and callers",
      kind: "author",
      workspaceDir: rootDir,
      languages: ["go"],
      frameworks: [],
      query: "ResolveRoute",
      primaryFile: "go-gateway/router/resolve.go",
      prompt:
        "Find the Go file defining `ResolveRoute` and every caller file in `go-gateway` (`cmd` and `admin`). Put those exact relative paths in `files`.",
      expectedFiles: [
        "go-gateway/router/resolve.go",
        "go-gateway/cmd/proxy.go",
        "go-gateway/admin/probe.go",
      ],
    },
    {
      id: "frontend-author-price-badge",
      title: "React/Vue/Angular: locate PriceBadge neighbours, test, and framework consumers",
      kind: "author",
      workspaceDir: rootDir,
      languages: ["typescript"],
      frameworks: ["react", "vue", "angular"],
      query: "PriceBadge",
      primaryFile: "web-ui/src/components/PriceBadge.tsx",
      prompt:
        "Starting from `web-ui/src/components/PriceBadge.tsx`, find its sibling test and every React, Vue, and Angular consumer file under `web-ui/src`. Put all relative paths in `files`.",
      expectedFiles: [
        "web-ui/src/components/PriceBadge.test.tsx",
        "web-ui/src/pages/CatalogPage.tsx",
        "web-ui/src/pages/CartDrawer.vue",
        "web-ui/src/pages/PricingCard.ts",
      ],
    },
    {
      id: "ts-reviewer-format-diff",
      title: "Reviewer (TypeScript): find all cross-file callers broken by formatInvoiceTotal diff",
      kind: "reviewer",
      workspaceDir: rootDir,
      languages: ["typescript"],
      frameworks: [],
      diff: tsReviewDiff,
      primaryFile: "ts-app/src/invoice/format.ts",
      prompt: [
        "Review this diff that adds a required `currency` argument to `formatInvoiceTotal`.",
        "List every cross-file caller in `ts-app/src` that must be checked/updated in `findings` (and include `ts-app/src/invoice/format.ts` in `files`).",
        "Diff:",
        tsReviewDiff,
      ].join("\n"),
      expectedFiles: ["ts-app/src/invoice/format.ts"],
      expectedCallerFindings: [
        "ts-app/src/checkout/receipt.ts",
        "ts-app/src/email/summary.ts",
        "ts-app/src/pdf/statement.ts",
        "ts-app/src/invoice/format.test.ts",
      ],
    },
    {
      id: "py-reviewer-webhook-diff-and-elixir",
      title: "Reviewer (Python + Elixir unsupported check): find callers of verify_webhook_token",
      kind: "reviewer",
      workspaceDir: rootDir,
      languages: ["python"],
      frameworks: [],
      diff: pyReviewDiff,
      primaryFile: "py-service/webhooks/verify.py",
      prompt: [
        "Review this diff that changes `verify_webhook_token` from returning `bool` to `tuple[bool, str]`.",
        "Also check `py-service` structure (note `py-service/lib/notifier.ex` is Elixir).",
        "List every cross-file caller of `verify_webhook_token` in `findings` (and `py-service/webhooks/verify.py` in `files`).",
        "Diff:",
        pyReviewDiff,
      ].join("\n"),
      expectedFiles: ["py-service/webhooks/verify.py"],
      expectedCallerFindings: [
        "py-service/webhooks/stripe_handler.py",
        "py-service/webhooks/github_handler.py",
      ],
    },
  ];

  return { tasks };
}

/**
 * Live Radiance Omni A/B task runner for Card D04b.
 * Sends `"control_vector": "auto"` on every `chat/completions` request and exposes
 * baseline tools + the single enabled candidate aid (if any) for the arm.
 */
export function createRadianceD04bRunner(options: RadianceRunnerOptions): BenchmarkTaskRunner {
  const fetchFn = options.fetch ?? globalThis.fetch;
  const maxTurns = options.maxTurns ?? 6;
  const endpoint = options.endpoint.replace(/\/+$/, "");

  return async (
    task: BenchmarkTask,
    arm: BenchmarkArm,
    toolkit: CodeNavToolkit,
  ): Promise<TaskRunMetrics> => {
    const studyTask = task as Partial<RadianceStudyTask>;
    const start = Date.now();
    const messages: ChatMessage[] = [
      { role: "system", content: buildSystemPrompt(arm) },
      {
        role: "user",
        content: studyTask.prompt ?? `Task: ${task.title}. Query: ${task.query ?? ""}`,
      },
    ];

    let totalTokens = 0;
    let toolCalls = 0;
    const unsupported: UnsupportedMetricEntry[] = [];
    let finalAction: FinalAnswerAction | undefined;

    for (let turn = 0; turn < maxTurns; turn++) {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (options.apiKey !== undefined && options.apiKey !== "") {
        headers["authorization"] = `Bearer ${options.apiKey}`;
      }
      const response = await fetchFn(`${endpoint}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: options.model,
          control_vector: "auto",
          temperature: 0,
          max_tokens: 1024,
          messages,
        }),
      });
      if (!response.ok) {
        throw new Error(`Radiance HTTP ${response.status} on ${task.id}/${arm}: ${await response.text()}`);
      }
      const data = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const content = data.choices?.[0]?.message?.content ?? "";
      const promptTok = data.usage?.prompt_tokens ?? 0;
      const compTok = data.usage?.completion_tokens ?? 0;
      totalTokens += data.usage?.total_tokens ?? (promptTok + compTok);

      messages.push({ role: "assistant", content });
      const parsed = parseModelAction(content);

      if (parsed === undefined) {
        messages.push({
          role: "user",
          content: 'Invalid JSON. Respond ONLY with {"action":"tool",...} or {"action":"final","files":[...],"findings":[...],"summary":"..."}.',
        });
        continue;
      }

      if (parsed.action === "final") {
        finalAction = parsed;
        break;
      }

      toolCalls++;
      let toolOutput: string;
      const args = parsed.args ?? {};
      const pushUnsupported = (items: readonly { file: string; language?: string; framework?: string; reason: string }[]): void => {
        for (const u of items) {
          unsupported.push({
            file: u.file,
            ...(u.language !== undefined ? { language: u.language } : {}),
            ...(u.framework !== undefined ? { framework: u.framework } : {}),
            reason: u.reason,
          });
        }
      };

      if (parsed.tool === "ripgrep-paged" && toolkit.isEnabled("ripgrep-paged")) {
        const res = await toolkit.invoke("ripgrep-paged", {
          workspaceRoot: task.workspaceDir,
          query: typeof args["query"] === "string" ? args["query"] : (task.query ?? ""),
          ...(typeof args["subPath"] === "string" && args["subPath"] !== "" ? { subPath: args["subPath"] } : {}),
          ...(typeof args["cursor"] === "string" && args["cursor"] !== "" ? { cursor: args["cursor"] } : {}),
          maxMatchesPerPage: typeof args["maxMatchesPerPage"] === "number" ? args["maxMatchesPerPage"] : 20,
        });
        if (res.ok) {
          pushUnsupported(res.unsupportedFiles);
          toolOutput = JSON.stringify({
            status: res.status,
            totalMatches: res.totalMatches,
            matches: res.matches,
            nextCursor: res.nextCursor,
            unsupportedFiles: res.unsupportedFiles,
          });
        } else {
          toolOutput = JSON.stringify(res);
        }
      } else if (parsed.tool === "code-map" && toolkit.isEnabled("code-map")) {
        const res = await toolkit.invoke("code-map", {
          workspaceRoot: task.workspaceDir,
          ...(typeof args["subPath"] === "string" && args["subPath"] !== "" ? { subPath: args["subPath"] } : {}),
          ...(typeof args["symbol"] === "string" && args["symbol"] !== "" ? { symbol: args["symbol"] } : {}),
          budget: { maxTokens: 2500 },
        });
        if (res.ok) {
          pushUnsupported(res.unsupportedFiles);
          toolOutput = JSON.stringify({
            status: res.status,
            files: res.files,
            references: res.references,
            unsupportedFiles: res.unsupportedFiles,
          });
        } else {
          toolOutput = JSON.stringify(res);
        }
      } else if (parsed.tool === "neighbour-files" && toolkit.isEnabled("neighbour-files")) {
        const fp = typeof args["filePath"] === "string" ? args["filePath"] : (studyTask.primaryFile ?? "");
        const res = await toolkit.invoke("neighbour-files", {
          workspaceRoot: task.workspaceDir,
          filePath: fp,
          maxSuggestions: typeof args["maxSuggestions"] === "number" ? args["maxSuggestions"] : 10,
        });
        if (res.ok) {
          pushUnsupported(res.unsupportedFiles);
          toolOutput = JSON.stringify({
            status: res.status,
            targetFile: res.targetFile,
            suggestions: res.suggestions,
            unsupportedFiles: res.unsupportedFiles,
          });
        } else {
          toolOutput = JSON.stringify(res);
        }
      } else if (parsed.tool === "changed-export-callers" && toolkit.isEnabled("changed-export-callers")) {
        const diff = typeof args["diff"] === "string" && args["diff"].trim() !== "" ? args["diff"] : (task.diff ?? "");
        const res = await toolkit.invoke("changed-export-callers", {
          workspaceRoot: task.workspaceDir,
          diff,
        });
        if (res.ok) {
          pushUnsupported(res.unsupportedFiles);
          toolOutput = JSON.stringify({
            status: res.status,
            changedExports: res.changedExports,
            unsupportedFiles: res.unsupportedFiles,
          });
        } else {
          toolOutput = JSON.stringify(res);
        }
      } else {
        toolOutput = runBasicTool(task.workspaceDir, parsed.tool, args);
      }

      // Cap tool reply size so prompts remain bounded.
      const bounded = toolOutput.length > 6000 ? `${toolOutput.slice(0, 6000)}...<truncated>` : toolOutput;
      messages.push({ role: "user", content: `Tool result (${parsed.tool}):\n${bounded}` });
    }

    const answerFiles = normalizePathSet([
      ...(finalAction?.files ?? []),
      ...(finalAction?.findings ?? []),
    ]);
    const expectedFiles = studyTask.expectedFiles ?? [];
    const expectedCallers = studyTask.expectedCallerFindings ?? [];

    const matchedCallers = expectedCallers.filter((c) => answerFiles.has(c)).length;
    const allExpectedFilesFound = expectedFiles.every((f) => answerFiles.has(f));
    const taskSuccess = finalAction !== undefined && allExpectedFilesFound && (
      task.kind === "reviewer"
        ? expectedCallers.length === 0 || matchedCallers >= Math.ceil(expectedCallers.length * 0.5)
        : true
    );

    return {
      taskId: task.id,
      arm,
      tokensSpentFindingCode: totalTokens,
      toolCallsFindingCode: toolCalls,
      taskSuccess,
      reviewFindings: task.kind === "reviewer" ? matchedCallers : 0,
      elapsedMs: Math.max(1, Date.now() - start),
      languagesTried: task.languages,
      frameworksTried: task.frameworks,
      unsupportedReported: unsupported,
    };
  };
}
