import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import type { BudgetExceededReason, CodeNavBudget, DependencyRead } from "./types.js";

/** Directories skipped during workspace walks to avoid generated/vendor noise and Git internals. */
export const DEFAULT_IGNORED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".svelte-kit",
  "target",
  "vendor",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".mypy_cache",
  ".cache",
  "coverage",
]);

/** Maximum single file size read by navigation aids (1 MiB). */
export const MAX_SCAN_FILE_BYTES = 1024 * 1024;

export interface WalkedFile {
  /** POSIX-normalized relative path inside workspace root (e.g. `src/app.ts`). */
  readonly relPath: string;
  readonly absolutePath: string;
  readonly size: number;
}

export interface ReadWorkspaceFile extends WalkedFile {
  readonly content: string;
  readonly sha256: string;
}

export const toPosix = (p: string): string => (sep === "/" ? p : p.split(sep).join("/"));

/** Conservative token estimate (~4 characters per token, standard heuristic). */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

export const sha256Text = (text: string): string =>
  createHash("sha256").update(text, "utf8").digest("hex");

/**
 * Checks whether a relative path is safe and stays inside `root` (no `..`, no `.git`, no absolute path).
 */
export function normalizeRelativePath(input: string): string {
  if (typeof input !== "string" || input.length === 0) {
    throw new Error("path must be a non-empty relative path");
  }
  const normalized = input.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  if (normalized.length === 0 || normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized)) {
    throw new Error(`path must be relative to workspace root: ${JSON.stringify(input)}`);
  }
  const parts = normalized.split("/");
  for (const part of parts) {
    if (part === "" || part === "." || part === "..") {
      throw new Error(`invalid path segment in ${JSON.stringify(input)}`);
    }
    if (part.toLowerCase() === ".git") {
      throw new Error(`access to .git is refused: ${JSON.stringify(input)}`);
    }
  }
  return parts.join("/");
}

/**
 * Safely walks the workspace directory without following symlinks, skipping ignored dirs,
 * returning files in deterministic lexicographic POSIX path order.
 */
export async function walkWorkspace(
  workspaceRoot: string,
  options: {
    readonly maxFiles?: number;
    readonly subPath?: string;
    readonly ignoredDirs?: ReadonlySet<string>;
  } = {},
): Promise<{ readonly realRoot: string; readonly files: readonly WalkedFile[] }> {
  const realRoot = await realpath(resolve(workspaceRoot));
  const ignored = options.ignoredDirs ?? DEFAULT_IGNORED_DIRS;
  const maxFiles = options.maxFiles ?? 10_000;

  let startDir = realRoot;
  if (options.subPath !== undefined && options.subPath !== "" && options.subPath !== ".") {
    const safeRel = normalizeRelativePath(options.subPath);
    const candidate = resolve(realRoot, safeRel);
    const relCheck = relative(realRoot, candidate);
    if (relCheck.startsWith("..") || relCheck.includes(`..${sep}`)) {
      throw new Error(`subPath escapes workspace root: ${options.subPath}`);
    }
    const info = await lstat(candidate);
    if (info.isSymbolicLink()) {
      throw new Error(`symlink refused: ${options.subPath}`);
    }
    const realCand = await realpath(candidate);
    if (realCand !== realRoot && !realCand.startsWith(realRoot + sep)) {
      throw new Error(`subPath escapes workspace root through a link: ${options.subPath}`);
    }
    if (info.isFile()) {
      return {
        realRoot,
        files: info.size <= MAX_SCAN_FILE_BYTES
          ? [{ relPath: safeRel, absolutePath: candidate, size: info.size }]
          : [],
      };
    }
    startDir = candidate;
  }

  const files: WalkedFile[] = [];
  const stack: string[] = [startDir];

  while (stack.length > 0 && files.length < maxFiles) {
    const dir = stack.pop()!;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    // Sort deterministically before traversal.
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

    const subdirs: string[] = [];
    for (const entry of entries) {
      if (files.length >= maxFiles) break;
      const fullPath = join(dir, entry.name);
      let info;
      try {
        info = await lstat(fullPath);
      } catch {
        continue;
      }
      if (info.isSymbolicLink()) continue;
      if (entry.name.toLowerCase() === ".git") continue;
      if (info.isDirectory()) {
        if (ignored.has(entry.name)) continue;
        subdirs.push(fullPath);
      } else if (info.isFile()) {
        if (info.size > MAX_SCAN_FILE_BYTES) continue;
        const relPath = toPosix(relative(realRoot, fullPath));
        files.push({ relPath, absolutePath: fullPath, size: info.size });
      }
    }
    // Push in reverse so stack pop visits lexicographically first subdir first.
    for (let i = subdirs.length - 1; i >= 0; i--) {
      stack.push(subdirs[i]!);
    }
  }

  files.sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));
  return { realRoot, files };
}

/** Returns true if buffer looks like a binary file (contains NUL byte in first 4 KiB). */
export function isBinaryBuffer(buf: Buffer): boolean {
  const limit = Math.min(buf.length, 4096);
  for (let i = 0; i < limit; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

/** Reads a text file safely (returns undefined for binary or unreadable files). */
export async function readTextFileSafe(file: WalkedFile): Promise<ReadWorkspaceFile | undefined> {
  try {
    const info = await lstat(file.absolutePath);
    if (info.isSymbolicLink() || !info.isFile() || info.size > MAX_SCAN_FILE_BYTES) {
      return undefined;
    }
    const buf = await readFile(file.absolutePath);
    if (isBinaryBuffer(buf)) return undefined;
    const content = buf.toString("utf8");
    const sha256 = createHash("sha256").update(buf).digest("hex");
    return { ...file, content, sha256 };
  } catch {
    return undefined;
  }
}

/**
 * Computes a deterministic SHA-256 tree hash over sorted relative file paths and
 * their content SHA-256 digests. Works even in NimbleNewt checkouts that have no `.git`.
 */
export async function computeWorkspaceTreeHash(
  workspaceRoot: string,
  preWalked?: readonly WalkedFile[],
): Promise<{ readonly treeHash: string; readonly files: readonly WalkedFile[] }> {
  const files = preWalked ?? (await walkWorkspace(workspaceRoot)).files;
  const hasher = createHash("sha256");
  hasher.update("nn-tree-v1\0");
  for (const file of files) {
    try {
      const buf = await readFile(file.absolutePath);
      const digest = createHash("sha256").update(buf).digest("hex");
      hasher.update(`${file.relPath}\0${digest}\n`);
    } catch {
      hasher.update(`${file.relPath}\0unreadable\n`);
    }
  }
  return { treeHash: `sha256:${hasher.digest("hex")}`, files };
}

/** Tracks byte/line/token/time budgets across incremental output generation. */
export class BudgetTracker {
  readonly maxBytes: number;
  readonly maxLines: number;
  readonly maxTokens: number;
  readonly maxTimeMs: number;
  readonly startedAt: number;
  bytes = 0;
  lines = 0;
  tokens = 0;
  exceeded: BudgetExceededReason | undefined;

  constructor(budget: CodeNavBudget = {}, defaults: Required<CodeNavBudget>) {
    this.maxBytes = budget.maxBytes ?? defaults.maxBytes;
    this.maxLines = budget.maxLines ?? defaults.maxLines;
    this.maxTokens = budget.maxTokens ?? defaults.maxTokens;
    this.maxTimeMs = budget.maxTimeMs ?? defaults.maxTimeMs;
    this.startedAt = Date.now();
  }

  elapsedMs(): number {
    return Math.max(0, Date.now() - this.startedAt);
  }

  checkTime(): boolean {
    if (this.exceeded !== undefined) return false;
    if (this.elapsedMs() >= this.maxTimeMs) {
      this.exceeded = "time";
      return false;
    }
    return true;
  }

  /** Attempts to consume budget for a serialized chunk; returns false if it would exceed a cap. */
  tryConsume(text: string, lineCount = 1): boolean {
    if (!this.checkTime()) return false;
    const addBytes = Buffer.byteLength(text, "utf8");
    const addTokens = estimateTokens(text);
    if (this.bytes + addBytes > this.maxBytes) {
      this.exceeded = "bytes";
      return false;
    }
    if (this.lines + lineCount > this.maxLines) {
      this.exceeded = "lines";
      return false;
    }
    if (this.tokens + addTokens > this.maxTokens) {
      this.exceeded = "tokens";
      return false;
    }
    this.bytes += addBytes;
    this.lines += lineCount;
    this.tokens += addTokens;
    return true;
  }
}

/** Deduplicates dependency reads deterministically by kind + key. */
export function dedupeDependencies(reads: readonly DependencyRead[]): DependencyRead[] {
  const seen = new Map<string, DependencyRead>();
  for (const r of reads) {
    const k = `${r.kind}:${r.key}`;
    if (!seen.has(k)) seen.set(k, r);
  }
  return [...seen.values()].sort((a, b) =>
    a.kind !== b.kind ? (a.kind < b.kind ? -1 : 1) : a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
}
