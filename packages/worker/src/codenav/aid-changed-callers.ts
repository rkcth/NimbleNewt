import { classifyFile } from "./languages.js";
import {
  findReferencesInContent,
  parseFileStructure,
  type ExtractedReference,
} from "./structural-parser.js";
import type {
  CodeNavBudget,
  CodeNavEnvelope,
  DependencyRead,
  UnsupportedFileReport,
} from "./types.js";
import {
  BudgetTracker,
  computeWorkspaceTreeHash,
  dedupeDependencies,
  normalizeRelativePath,
  readTextFileSafe,
  walkWorkspace,
} from "./workspace-walk.js";

export interface ChangedFileSpec {
  readonly path: string;
  /** Optional explicit list of changed exported symbol names. If omitted, all exports of the file are checked. */
  readonly exports?: readonly string[];
}

export interface ChangedExportCallersInput {
  readonly workspaceRoot: string;
  /** Unified diff text (`diff --git ...` / `+++ b/...`) to extract changed files and exports from. */
  readonly diff?: string;
  /** Explicit list of changed files and optional changed export names. */
  readonly changedFiles?: readonly ChangedFileSpec[];
  readonly maxCallersPerExport?: number;
  readonly budget?: CodeNavBudget;
}

export interface ExportCallersEntry {
  readonly symbol: string;
  readonly definedIn: string;
  readonly language: string;
  readonly framework?: string;
  readonly callers: readonly ExtractedReference[];
  readonly truncatedCallers: boolean;
}

export interface ChangedExportCallersResult extends CodeNavEnvelope {
  readonly aid: "changed-export-callers";
  readonly changedExports: readonly ExportCallersEntry[];
}

const DEFAULT_BUDGET: Required<CodeNavBudget> = {
  maxBytes: 24 * 1024,
  maxLines: 250,
  maxTokens: 6_000,
  maxTimeMs: 5_000,
};

/** Parses unified diff headers (`+++ b/<path>`) and changed line numbers per file. */
export function parseUnifiedDiff(diff: string): Map<string, Set<number>> {
  const result = new Map<string, Set<number>>();
  let currentFile: string | undefined;
  let newLine = 0;

  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ b/")) {
      const rawPath = line.slice(6).trim();
      if (rawPath !== "/dev/null" && rawPath.length > 0) {
        try {
          currentFile = normalizeRelativePath(rawPath);
          if (!result.has(currentFile)) result.set(currentFile, new Set());
        } catch {
          currentFile = undefined;
        }
      }
      continue;
    }
    if (line.startsWith("@@ ")) {
      const m = /\+(\d+)(?:,(\d+))?/.exec(line);
      if (m !== null) newLine = Number(m[1]!);
      continue;
    }
    if (currentFile === undefined) continue;
    if (line.startsWith("+") && !line.startsWith("+++")) {
      result.get(currentFile)!.add(newLine);
      newLine++;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      // Deletion does not advance newLine, but mark the anchor line as touched
      result.get(currentFile)!.add(Math.max(1, newLine));
    } else if (line.startsWith(" ")) {
      newLine++;
    }
  }
  return result;
}

/**
 * Candidate Aid 4 (`changed-export-callers`):
 * Reviewer "what calls the changed exports" view. Given a unified diff or an explicit
 * list of changed files/exports, identifies callers across the workspace under explicit
 * output/time budgets, stamped with the workspace tree hash, returning dependency reads,
 * and reporting any unsupported language/framework plainly.
 */
export async function runChangedExportCallers(
  input: ChangedExportCallersInput,
): Promise<ChangedExportCallersResult> {
  const tracker = new BudgetTracker(input.budget, DEFAULT_BUDGET);

  const walked = await walkWorkspace(input.workspaceRoot);
  const { treeHash } = await computeWorkspaceTreeHash(input.workspaceRoot, walked.files);
  const fileMap = new Map(walked.files.map((f) => [f.relPath, f]));

  const diffTouchedLines = input.diff !== undefined ? parseUnifiedDiff(input.diff) : new Map<string, Set<number>>();
  const targetSpecs = new Map<string, readonly string[] | undefined>();

  for (const [path] of diffTouchedLines) {
    targetSpecs.set(path, undefined);
  }
  for (const spec of input.changedFiles ?? []) {
    const norm = normalizeRelativePath(spec.path);
    targetSpecs.set(norm, spec.exports);
  }

  if (targetSpecs.size === 0) {
    throw new Error("changed-export-callers requires either a diff with changed files or changedFiles");
  }

  const deps: DependencyRead[] = [];
  const langs = new Set<string>();
  const frameworks = new Set<string>();
  const unsupportedFiles: UnsupportedFileReport[] = [];

  interface TargetExport {
    readonly symbol: string;
    readonly definedIn: string;
    readonly language: string;
    readonly framework?: string;
  }

  const targetExports: TargetExport[] = [];
  let supportedTargetFileCount = 0;

  for (const [relPath, explicitExports] of targetSpecs) {
    if (!tracker.checkTime()) break;
    const wf = fileMap.get(relPath);
    if (wf === undefined) continue;
    const loaded = await readTextFileSafe(wf);
    if (loaded === undefined) continue;
    deps.push({ kind: "file", key: loaded.relPath, hash: `sha256:${loaded.sha256}` });

    const cls = classifyFile(loaded.relPath, loaded.content);
    if (cls.status === "unsupported") {
      unsupportedFiles.push({
        file: loaded.relPath,
        extension: cls.extension,
        ...(cls.language !== undefined ? { language: cls.language } : {}),
        ...(cls.framework !== undefined ? { framework: cls.framework } : {}),
        reason: cls.reason,
      });
      continue;
    }

    supportedTargetFileCount++;
    langs.add(cls.language);
    if (cls.framework !== undefined) frameworks.add(cls.framework);

    const parsed = parseFileStructure(cls, loaded.content);
    let exportNames: string[];

    if (explicitExports !== undefined && explicitExports.length > 0) {
      exportNames = [...new Set(explicitExports)];
    } else {
      const touched = diffTouchedLines.get(relPath);
      if (touched !== undefined && touched.size > 0) {
        // Prefer exported symbols whose declaration line is near a touched line; if none match directly
        // (e.g. body-only edit inside an exported function), include all exported symbols in the file.
        const nearby = parsed.symbols
          .filter((s) => s.exported && [...touched].some((ln) => Math.abs(ln - s.line) <= 5))
          .map((s) => s.name);
        exportNames = nearby.length > 0 ? [...new Set(nearby)] : [...parsed.exports];
      } else {
        exportNames = [...parsed.exports];
      }
    }

    for (const sym of exportNames) {
      targetExports.push({
        symbol: sym,
        definedIn: relPath,
        language: cls.language,
        ...(cls.framework !== undefined ? { framework: cls.framework } : {}),
      });
    }
  }

  // If all changed files were in unsupported languages/frameworks, report unsupported explicitly.
  if (supportedTargetFileCount === 0 && unsupportedFiles.length > 0) {
    return {
      aid: "changed-export-callers",
      status: "unsupported",
      treeHash,
      filesRead: dedupeDependencies(deps),
      elapsedMs: tracker.elapsedMs(),
      truncated: false,
      languagesDetected: [],
      frameworksDetected: [],
      unsupportedFiles,
      unsupportedReason: unsupportedFiles.map((u) => `${u.file}: ${u.reason}`).join("; "),
      changedExports: [],
    };
  }

  // Scan workspace files for callers of each changed export.
  const maxCallersPerExport = input.maxCallersPerExport ?? 25;
  const callersByKey = new Map<string, ExtractedReference[]>();
  const truncatedByKey = new Map<string, boolean>();
  for (const te of targetExports) {
    const key = `${te.definedIn}::${te.symbol}`;
    callersByKey.set(key, []);
    truncatedByKey.set(key, false);
  }

  for (const wf of walked.files) {
    if (!tracker.checkTime()) break;
    const loaded = await readTextFileSafe(wf);
    if (loaded === undefined) continue;
    const cls = classifyFile(loaded.relPath, loaded.content);
    if (cls.status === "unsupported") continue;

    deps.push({ kind: "file", key: loaded.relPath, hash: `sha256:${loaded.sha256}` });
    langs.add(cls.language);
    if (cls.framework !== undefined) frameworks.add(cls.framework);

    for (const te of targetExports) {
      if (loaded.relPath === te.definedIn) continue;
      const key = `${te.definedIn}::${te.symbol}`;
      const bucket = callersByKey.get(key)!;
      if (bucket.length >= maxCallersPerExport) {
        truncatedByKey.set(key, true);
        continue;
      }

      const refs = findReferencesInContent(loaded.relPath, loaded.content, te.symbol, cls.framework);
      for (const ref of refs) {
        if (bucket.length >= maxCallersPerExport) {
          truncatedByKey.set(key, true);
          break;
        }
        if (!tracker.tryConsume(JSON.stringify(ref), 1)) {
          truncatedByKey.set(key, true);
          break;
        }
        bucket.push(ref);
      }
      if (tracker.exceeded !== undefined) break;
    }
    if (tracker.exceeded !== undefined) break;
  }

  const changedExports: ExportCallersEntry[] = targetExports.map((te) => {
    const key = `${te.definedIn}::${te.symbol}`;
    return {
      symbol: te.symbol,
      definedIn: te.definedIn,
      language: te.language,
      ...(te.framework !== undefined ? { framework: te.framework } : {}),
      callers: callersByKey.get(key) ?? [],
      truncatedCallers: truncatedByKey.get(key) === true,
    };
  });

  const anyTruncated = tracker.exceeded !== undefined || changedExports.some((e) => e.truncatedCallers);

  return {
    aid: "changed-export-callers",
    status: "ok",
    treeHash,
    filesRead: dedupeDependencies(deps),
    elapsedMs: tracker.elapsedMs(),
    truncated: anyTruncated,
    ...(tracker.exceeded !== undefined ? { budgetExceeded: tracker.exceeded } : {}),
    languagesDetected: [...langs].sort(),
    frameworksDetected: [...frameworks].sort(),
    unsupportedFiles,
    changedExports,
  };
}
