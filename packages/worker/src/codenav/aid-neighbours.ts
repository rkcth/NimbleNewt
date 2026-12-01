import { basename, dirname, extname, posix } from "node:path";
import { classifyFile } from "./languages.js";
import { parseFileStructure } from "./structural-parser.js";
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

export type NeighbourRelation = "test" | "imports" | "imported-by" | "sibling";

export interface NeighbourSuggestion {
  readonly file: string;
  readonly relation: NeighbourRelation;
  readonly reason: string;
}

export interface NeighbourFilesInput {
  readonly workspaceRoot: string;
  /** Relative path of the target file inside the workspace. */
  readonly filePath: string;
  readonly maxSuggestions?: number;
  readonly budget?: CodeNavBudget;
}

export interface NeighbourFilesResult extends CodeNavEnvelope {
  readonly aid: "neighbour-files";
  readonly targetFile: string;
  readonly suggestions: readonly NeighbourSuggestion[];
}

const DEFAULT_BUDGET: Required<CodeNavBudget> = {
  maxBytes: 12 * 1024,
  maxLines: 100,
  maxTokens: 3_000,
  maxTimeMs: 5_000,
};

const RELATION_PRIORITY: Readonly<Record<NeighbourRelation, number>> = {
  test: 0,
  imports: 1,
  "imported-by": 2,
  sibling: 3,
};

function stripAllTestSuffixes(stem: string): string {
  return stem
    .replace(/\.(?:test|spec)$/i, "")
    .replace(/(?:_test|_spec|Test|Spec)$/i, "")
    .replace(/^test_/i, "");
}

function isTestCounterpart(targetRel: string, candidateRel: string): boolean {
  if (targetRel === candidateRel) return false;
  const targetBase = basename(targetRel, extname(targetRel));
  const candBase = basename(candidateRel, extname(candidateRel));
  const targetCore = stripAllTestSuffixes(targetBase).toLowerCase();
  const candCore = stripAllTestSuffixes(candBase).toLowerCase();
  if (targetCore.length === 0 || targetCore !== candCore) return false;
  const candIsTest = /(?:^test_|\.(?:test|spec)$|(?:_test|_spec|Test|Spec)$)/i.test(candBase) ||
    /(?:^|\/)(?:__tests__|tests?|specs?)\//i.test(candidateRel);
  const targetIsTest = /(?:^test_|\.(?:test|spec)$|(?:_test|_spec|Test|Spec)$)/i.test(targetBase);
  return candIsTest !== targetIsTest;
}

function resolveImportToWorkspaceFile(
  fromRel: string,
  specifier: string,
  allRelPaths: ReadonlySet<string>,
): string | undefined {
  // Handle relative JS/TS/C++/Vue/Svelte/Angular paths
  if (specifier.startsWith(".")) {
    const dir = posix.dirname(fromRel);
    const joined = posix.normalize(dir === "." ? specifier : `${dir}/${specifier}`);
    if (allRelPaths.has(joined)) return joined;

    // Strip .js -> try .ts/.tsx/.mts etc. (NodeNext ESM imports in TS)
    const noExt = joined.replace(/\.(?:js|mjs|cjs|jsx)$/, "");
    const candidateExts = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".html", ".py", ".rb"];
    for (const ext of candidateExts) {
      if (allRelPaths.has(`${noExt}${ext}`)) return `${noExt}${ext}`;
    }
    for (const idx of ["index.ts", "index.tsx", "index.js", "index.jsx"]) {
      if (allRelPaths.has(`${noExt}/${idx}`)) return `${noExt}/${idx}`;
    }
    return undefined;
  }

  // Handle Python dotted imports, Go package suffixes, C++ headers, Ruby require, etc.
  const slashForm = specifier.replace(/\./g, "/").replace(/::/g, "/").replace(/\\/g, "/");
  for (const candidate of allRelPaths) {
    if (
      candidate === specifier ||
      candidate.endsWith(`/${specifier}`) ||
      candidate === `${slashForm}.py` ||
      candidate.endsWith(`/${slashForm}.py`) ||
      candidate === `${slashForm}.rb` ||
      candidate.endsWith(`/${slashForm}.rb`) ||
      candidate === `${slashForm}.go` ||
      candidate === `${slashForm}.rs` ||
      candidate.endsWith(`/${slashForm}.java`) ||
      candidate.endsWith(`/${slashForm}.cs`) ||
      candidate.endsWith(`/${slashForm}.php`)
    ) {
      return candidate;
    }
  }
  return undefined;
}

/**
 * Candidate Aid 3 (`neighbour-files`):
 * Suggests related files (tests, direct imports, direct importers, same-module siblings)
 * for a given file path, bounded by cap and budget, with explicit `"unsupported"`
 * reporting for unrecognized languages/frameworks.
 */
export async function runNeighbourFiles(input: NeighbourFilesInput): Promise<NeighbourFilesResult> {
  const tracker = new BudgetTracker(input.budget, DEFAULT_BUDGET);
  const targetRel = normalizeRelativePath(input.filePath);

  const walked = await walkWorkspace(input.workspaceRoot);
  const { treeHash } = await computeWorkspaceTreeHash(input.workspaceRoot, walked.files);
  const fileMap = new Map(walked.files.map((f) => [f.relPath, f]));
  const allRelPaths = new Set(walked.files.map((f) => f.relPath));

  const targetEntry = fileMap.get(targetRel);
  if (targetEntry === undefined) {
    throw new Error(`target file not found in workspace: ${targetRel}`);
  }

  const targetLoaded = await readTextFileSafe(targetEntry);
  if (targetLoaded === undefined) {
    throw new Error(`target file is binary or unreadable: ${targetRel}`);
  }

  const deps: DependencyRead[] = [
    { kind: "file", key: targetLoaded.relPath, hash: `sha256:${targetLoaded.sha256}` },
  ];

  const targetClass = classifyFile(targetLoaded.relPath, targetLoaded.content);
  if (targetClass.status === "unsupported") {
    const report: UnsupportedFileReport = {
      file: targetLoaded.relPath,
      extension: targetClass.extension,
      ...(targetClass.language !== undefined ? { language: targetClass.language } : {}),
      ...(targetClass.framework !== undefined ? { framework: targetClass.framework } : {}),
      reason: targetClass.reason,
    };
    return {
      aid: "neighbour-files",
      status: "unsupported",
      targetFile: targetRel,
      treeHash,
      filesRead: dedupeDependencies(deps),
      elapsedMs: tracker.elapsedMs(),
      truncated: false,
      languagesDetected: [],
      frameworksDetected: [],
      unsupportedFiles: [report],
      unsupportedReason: targetClass.reason,
      suggestions: [],
    };
  }

  const langs = new Set<string>([targetClass.language]);
  const frameworks = new Set<string>(targetClass.framework !== undefined ? [targetClass.framework] : []);
  const unsupportedFiles: UnsupportedFileReport[] = [];

  const targetParsed = parseFileStructure(targetClass, targetLoaded.content);
  const rawSuggestions = new Map<string, NeighbourSuggestion>();

  const addSuggestion = (file: string, relation: NeighbourRelation, reason: string): void => {
    if (file === targetRel) return;
    const existing = rawSuggestions.get(file);
    if (existing === undefined || RELATION_PRIORITY[relation] < RELATION_PRIORITY[existing.relation]) {
      rawSuggestions.set(file, { file, relation, reason });
    }
  };

  // 1. Direct imports of target file
  for (const imp of targetParsed.imports) {
    const resolved = resolveImportToWorkspaceFile(targetRel, imp.specifier, allRelPaths);
    if (resolved !== undefined) {
      addSuggestion(resolved, "imports", `directly imported via ${JSON.stringify(imp.specifier)}`);
    }
  }

  // 2. Scan workspace for test counterparts, same-directory siblings, and direct importers
  const targetDir = dirname(targetRel);
  const targetStem = basename(targetRel, extname(targetRel)).replace(/\.component$/i, "");

  for (const wf of walked.files) {
    if (!tracker.checkTime()) break;
    if (wf.relPath === targetRel) continue;

    if (isTestCounterpart(targetRel, wf.relPath)) {
      addSuggestion(wf.relPath, "test", "matching test/source counterpart");
    }

    if (dirname(wf.relPath) === targetDir) {
      const wfStem = basename(wf.relPath, extname(wf.relPath)).replace(/\.component$/i, "");
      const sameComponentFamily = wfStem === targetStem;
      addSuggestion(
        wf.relPath,
        "sibling",
        sameComponentFamily ? "same-component sibling file" : "same-module directory sibling",
      );
    }

    // Check if this file imports targetRel
    const cls = classifyFile(wf.relPath);
    if (cls.status === "unsupported") continue;
    const loaded = await readTextFileSafe(wf);
    if (loaded === undefined) continue;
    deps.push({ kind: "file", key: loaded.relPath, hash: `sha256:${loaded.sha256}` });
    const fullCls = classifyFile(loaded.relPath, loaded.content);
    if (fullCls.status === "unsupported") {
      unsupportedFiles.push({
        file: loaded.relPath,
        extension: fullCls.extension,
        ...(fullCls.language !== undefined ? { language: fullCls.language } : {}),
        ...(fullCls.framework !== undefined ? { framework: fullCls.framework } : {}),
        reason: fullCls.reason,
      });
      continue;
    }
    langs.add(fullCls.language);
    if (fullCls.framework !== undefined) frameworks.add(fullCls.framework);

    const parsed = parseFileStructure(fullCls, loaded.content);
    for (const imp of parsed.imports) {
      const resolved = resolveImportToWorkspaceFile(loaded.relPath, imp.specifier, allRelPaths);
      if (resolved === targetRel) {
        addSuggestion(loaded.relPath, "imported-by", `imports ${targetRel}`);
        break;
      }
    }
  }

  const sorted = [...rawSuggestions.values()].sort((a, b) =>
    RELATION_PRIORITY[a.relation] !== RELATION_PRIORITY[b.relation]
      ? RELATION_PRIORITY[a.relation] - RELATION_PRIORITY[b.relation]
      : a.file < b.file ? -1 : a.file > b.file ? 1 : 0,
  );

  const maxSuggestions = input.maxSuggestions ?? 20;
  const bounded: NeighbourSuggestion[] = [];
  let truncated = tracker.exceeded !== undefined;

  for (const s of sorted) {
    if (bounded.length >= maxSuggestions) {
      truncated = true;
      break;
    }
    if (!tracker.tryConsume(JSON.stringify(s), 1)) {
      truncated = true;
      break;
    }
    bounded.push(s);
  }

  return {
    aid: "neighbour-files",
    status: "ok",
    targetFile: targetRel,
    treeHash,
    filesRead: dedupeDependencies(deps),
    elapsedMs: tracker.elapsedMs(),
    truncated,
    ...(tracker.exceeded !== undefined ? { budgetExceeded: tracker.exceeded } : {}),
    languagesDetected: [...langs].sort(),
    frameworksDetected: [...frameworks].sort(),
    unsupportedFiles,
    suggestions: bounded,
  };
}
