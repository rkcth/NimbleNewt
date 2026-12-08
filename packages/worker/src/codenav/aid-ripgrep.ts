import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { classifyFile } from "./languages.js";
import type { CodeNavBudget, CodeNavEnvelope, DependencyRead } from "./types.js";
import {
  BudgetTracker,
  computeWorkspaceTreeHash,
  dedupeDependencies,
  readTextFileSafe,
  sha256Text,
  toPosix,
  walkWorkspace,
} from "./workspace-walk.js";

const execFileAsync = promisify(execFile);

export interface RipgrepMatch {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly text: string;
}

export interface RipgrepPagedInput {
  readonly workspaceRoot: string;
  readonly query: string;
  readonly isRegex?: boolean;
  readonly caseSensitive?: boolean;
  readonly subPath?: string;
  readonly cursor?: string;
  readonly maxMatchesPerPage?: number;
  readonly budget?: CodeNavBudget;
  /** Test seam: forces the pure-Node fallback even if `rg` is installed. */
  readonly forceFallback?: boolean;
  /** Optional abort signal to cancel search promptly. */
  readonly signal?: AbortSignal;
}

export interface RipgrepPagedResult extends CodeNavEnvelope {
  readonly aid: "ripgrep-paged";
  readonly backend: "ripgrep" | "node-fallback";
  readonly matches: readonly RipgrepMatch[];
  readonly totalMatches: number;
  readonly returnedMatches: number;
  readonly nextCursor?: string;
  readonly staleCursor?: boolean;
}

interface CursorPayload {
  readonly offset: number;
  readonly treeHash: string;
  readonly queryHash: string;
}

const DEFAULT_BUDGET: Required<CodeNavBudget> = {
  maxBytes: 16 * 1024,
  maxLines: 200,
  maxTokens: 4_000,
  maxTimeMs: 5_000,
};

let cachedRgAvailable: boolean | undefined;

async function hasRipgrep(): Promise<boolean> {
  if (cachedRgAvailable !== undefined) return cachedRgAvailable;
  try {
    await execFileAsync("rg", ["--version"], { timeout: 2000 });
    cachedRgAvailable = true;
  } catch {
    cachedRgAvailable = false;
  }
  return cachedRgAvailable;
}

function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): CursorPayload | undefined {
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as Partial<CursorPayload>;
    if (
      typeof parsed.offset === "number" &&
      Number.isInteger(parsed.offset) &&
      parsed.offset >= 0 &&
      typeof parsed.treeHash === "string" &&
      typeof parsed.queryHash === "string"
    ) {
      return { offset: parsed.offset, treeHash: parsed.treeHash, queryHash: parsed.queryHash };
    }
    return undefined;
  } catch {
    return undefined;
  }
}

async function runRipgrepCli(
  realRoot: string,
  input: RipgrepPagedInput,
  timeoutMs: number,
): Promise<RipgrepMatch[]> {
  const args: string[] = [
    "--json",
    "--no-config",
    "--sort=path",
    "--glob=!.git",
    "--glob=!.git/**",
    "--glob=!node_modules/**",
    "--glob=!dist/**",
    "--glob=!build/**",
    "--glob=!target/**",
  ];
  if (input.isRegex !== true) args.push("--fixed-strings");
  if (input.caseSensitive === false) args.push("--ignore-case");
  args.push("--", input.query);
  args.push(input.subPath ?? ".");

  try {
    const { stdout } = await execFileAsync("rg", args, {
      cwd: realRoot,
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024,
      env: { PATH: process.env["PATH"] ?? "/usr/bin:/bin", LC_ALL: "C" },
      ...(input.signal !== undefined ? { signal: input.signal } : {}),
    });
    return parseRipgrepJson(stdout);
  } catch (err) {
    const e = err as { code?: number; stdout?: string };
    // Exit code 1 means no matches (normal).
    if (e.code === 1) return [];
    if (typeof e.stdout === "string" && e.stdout.length > 0) {
      return parseRipgrepJson(e.stdout);
    }
    throw err;
  }
}

function parseRipgrepJson(stdout: string): RipgrepMatch[] {
  const matches: RipgrepMatch[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line) as {
        type?: string;
        data?: {
          path?: { text?: string };
          line_number?: number;
          lines?: { text?: string };
          submatches?: { start?: number }[];
        };
      };
      if (obj.type !== "match" || obj.data === undefined) continue;
      const file = toPosix((obj.data.path?.text ?? "").replace(/^\.\//, ""));
      const lineNo = obj.data.line_number ?? 1;
      const col = (obj.data.submatches?.[0]?.start ?? 0) + 1;
      const text = (obj.data.lines?.text ?? "").replace(/\r?\n$/, "");
      matches.push({ file, line: lineNo, column: col, text });
    } catch {
      // Ignore malformed JSON lines
    }
  }
  matches.sort((a, b) =>
    a.file !== b.file ? (a.file < b.file ? -1 : 1) : a.line !== b.line ? a.line - b.line : a.column - b.column,
  );
  return matches;
}

async function runNodeFallback(
  workspaceRoot: string,
  input: RipgrepPagedInput,
  tracker: BudgetTracker,
): Promise<{ readonly matches: RipgrepMatch[]; readonly readFiles: readonly DependencyRead[] }> {
  const { files } = await walkWorkspace(workspaceRoot, {
    ...(input.subPath !== undefined ? { subPath: input.subPath } : {}),
  });
  const flags = input.caseSensitive === false ? "gi" : "g";
  const pattern = input.isRegex === true
    ? new RegExp(input.query, flags)
    : new RegExp(input.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags);

  const matches: RipgrepMatch[] = [];
  const readFiles: DependencyRead[] = [];

  for (const wf of files) {
    if (input.signal?.aborted) throw new Error("the search was stopped");
    if (!tracker.checkTime()) break;
    const loaded = await readTextFileSafe(wf);
    if (loaded === undefined) continue;
    readFiles.push({ kind: "file", key: loaded.relPath, hash: `sha256:${loaded.sha256}` });
    const lines = loaded.content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i]!;
      pattern.lastIndex = 0;
      const m = pattern.exec(text);
      if (m !== null) {
        matches.push({
          file: loaded.relPath,
          line: i + 1,
          column: m.index + 1,
          text: text.replace(/\r$/, ""),
        });
      }
    }
  }

  return { matches, readFiles };
}

/**
 * Candidate Aid 1 (`ripgrep-paged`):
 * Ripgrep-backed (with deterministic pure-Node fallback) workspace search with
 * deterministic paging under explicit byte/line/token/time caps and continuation cursors.
 */
export async function runRipgrepPaged(input: RipgrepPagedInput): Promise<RipgrepPagedResult> {
  const tracker = new BudgetTracker(input.budget, DEFAULT_BUDGET);
  if (typeof input.query !== "string" || input.query.length === 0) {
    throw new Error("ripgrep-paged requires a non-empty query");
  }

  const walked = await walkWorkspace(input.workspaceRoot, {
    ...(input.subPath !== undefined ? { subPath: input.subPath } : {}),
  });
  const { treeHash } = await computeWorkspaceTreeHash(input.workspaceRoot, walked.files);
  const queryHash = sha256Text(
    JSON.stringify({
      q: input.query,
      r: input.isRegex === true,
      c: input.caseSensitive !== false,
      s: input.subPath ?? "",
    }),
  );

  let startOffset = 0;
  let staleCursor = false;
  if (input.cursor !== undefined && input.cursor.length > 0) {
    const decoded = decodeCursor(input.cursor);
    if (decoded === undefined) {
      throw new Error("invalid ripgrep-paged continuation cursor");
    }
    if (decoded.treeHash !== treeHash || decoded.queryHash !== queryHash) {
      staleCursor = true;
      startOffset = 0;
    } else {
      startOffset = decoded.offset;
    }
  }

  const useRg = input.forceFallback !== true && (await hasRipgrep());
  let allMatches: RipgrepMatch[];
  let backend: "ripgrep" | "node-fallback";
  const deps: DependencyRead[] = [
    { kind: "search", key: `ripgrep-paged:${input.query}`, hash: treeHash },
  ];

  if (useRg) {
    backend = "ripgrep";
    allMatches = await runRipgrepCli(walked.realRoot, input, tracker.maxTimeMs);
    for (const m of allMatches) {
      deps.push({ kind: "file", key: m.file });
    }
  } else {
    backend = "node-fallback";
    const fb = await runNodeFallback(input.workspaceRoot, input, tracker);
    allMatches = fb.matches;
    deps.push(...fb.readFiles);
  }

  const pageCap = input.maxMatchesPerPage ?? 50;
  const pageMatches: RipgrepMatch[] = [];
  const langs = new Set<string>();
  const frameworks = new Set<string>();

  for (let i = startOffset; i < allMatches.length; i++) {
    if (pageMatches.length >= pageCap) break;
    const m = allMatches[i]!;
    const rendered = `${m.file}:${m.line}:${m.column}:${m.text}`;
    if (!tracker.tryConsume(rendered, 1)) {
      break;
    }
    pageMatches.push(m);
    const cls = classifyFile(m.file);
    if (cls.status === "supported") {
      langs.add(cls.language);
      if (cls.framework !== undefined) frameworks.add(cls.framework);
    }
  }

  const nextOffset = startOffset + pageMatches.length;
  const hasMore = nextOffset < allMatches.length;
  const nextCursor = hasMore
    ? encodeCursor({ offset: nextOffset, treeHash, queryHash })
    : undefined;

  return {
    aid: "ripgrep-paged",
    status: "ok",
    backend,
    treeHash,
    filesRead: dedupeDependencies(deps),
    elapsedMs: tracker.elapsedMs(),
    truncated: hasMore || tracker.exceeded !== undefined,
    ...(tracker.exceeded !== undefined ? { budgetExceeded: tracker.exceeded } : {}),
    languagesDetected: [...langs].sort(),
    frameworksDetected: [...frameworks].sort(),
    unsupportedFiles: [],
    matches: pageMatches,
    totalMatches: allMatches.length,
    returnedMatches: pageMatches.length,
    ...(nextCursor !== undefined ? { nextCursor } : {}),
    ...(staleCursor ? { staleCursor: true } : {}),
  };
}
