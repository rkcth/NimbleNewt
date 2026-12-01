import { classifyFile } from "./languages.js";
import {
  findReferencesInContent,
  hasUniversalCtags,
  parseFileStructure,
  type ExtractedImport,
  type ExtractedReference,
  type ExtractedSymbol,
} from "./structural-parser.js";
import type {
  CodeNavBudget,
  CodeNavEnvelope,
  DependencyRead,
  JsTsFramework,
  SupportedLanguage,
  UnsupportedFileReport,
} from "./types.js";
import {
  BudgetTracker,
  computeWorkspaceTreeHash,
  dedupeDependencies,
  readTextFileSafe,
  walkWorkspace,
} from "./workspace-walk.js";

export interface CodeMapFileEntry {
  readonly file: string;
  readonly language: SupportedLanguage;
  readonly framework?: JsTsFramework;
  readonly symbols: readonly ExtractedSymbol[];
  readonly imports: readonly ExtractedImport[];
  readonly exports: readonly string[];
  readonly templateSelectors?: readonly string[];
}

export interface CodeMapInput {
  readonly workspaceRoot: string;
  /** Optional relative file or directory to scope the code map. */
  readonly subPath?: string;
  /** Optional symbol name to also collect cross-file references for. */
  readonly symbol?: string;
  /** Explicit token/byte/line/time budget caps. */
  readonly budget?: CodeNavBudget;
}

export interface CodeMapResult extends CodeNavEnvelope {
  readonly aid: "code-map";
  readonly parserBackend: "ctags+structural" | "structural";
  readonly files: readonly CodeMapFileEntry[];
  readonly references: readonly ExtractedReference[];
}

const DEFAULT_BUDGET: Required<CodeNavBudget> = {
  maxBytes: 24 * 1024,
  maxLines: 300,
  maxTokens: 6_000,
  maxTimeMs: 5_000,
};

/**
 * Candidate Aid 2 (`code-map`):
 * On-demand code map and references built inside the sandbox from a language-neutral
 * structural parser covering the top 10 languages plus React JSX/TSX, Angular decorators
 * & templates, Vue SFC, and Svelte SFC.
 *
 * - Stamped with the workspace tree hash.
 * - Bounded by explicit token/byte/line/time budgets.
 * - Returns every file read as `filesRead` for `dependency.record`.
 * - Stores nothing on the controller.
 * - Reports `"unsupported"` explicitly for any unsupported language/framework, NEVER
 *   returning a silent empty or silently partial result.
 */
export async function runCodeMap(input: CodeMapInput): Promise<CodeMapResult> {
  const tracker = new BudgetTracker(input.budget, DEFAULT_BUDGET);
  const walked = await walkWorkspace(input.workspaceRoot, {
    ...(input.subPath !== undefined ? { subPath: input.subPath } : {}),
  });
  const { treeHash } = await computeWorkspaceTreeHash(input.workspaceRoot, walked.files);
  const ctagsAvailable = await hasUniversalCtags();

  const entries: CodeMapFileEntry[] = [];
  const references: ExtractedReference[] = [];
  const unsupportedFiles: UnsupportedFileReport[] = [];
  const deps: DependencyRead[] = [];
  const langs = new Set<string>();
  const frameworks = new Set<string>();

  for (const wf of walked.files) {
    if (!tracker.checkTime()) break;
    const loaded = await readTextFileSafe(wf);
    if (loaded === undefined) continue;
    deps.push({ kind: "file", key: loaded.relPath, hash: `sha256:${loaded.sha256}` });

    const classification = classifyFile(loaded.relPath, loaded.content);
    if (classification.status === "unsupported") {
      unsupportedFiles.push({
        file: loaded.relPath,
        extension: classification.extension,
        ...(classification.language !== undefined ? { language: classification.language } : {}),
        ...(classification.framework !== undefined ? { framework: classification.framework } : {}),
        reason: classification.reason,
      });
      continue;
    }

    langs.add(classification.language);
    if (classification.framework !== undefined) frameworks.add(classification.framework);

    const parsed = parseFileStructure(classification, loaded.content);
    const entry: CodeMapFileEntry = {
      file: loaded.relPath,
      language: parsed.language,
      ...(parsed.framework !== undefined ? { framework: parsed.framework } : {}),
      symbols: parsed.symbols,
      imports: parsed.imports,
      exports: parsed.exports,
      ...(parsed.templateSelectors !== undefined ? { templateSelectors: parsed.templateSelectors } : {}),
    };

    const serialized = JSON.stringify(entry);
    const entryLines = Math.max(1, parsed.symbols.length + parsed.imports.length);
    if (!tracker.tryConsume(serialized, entryLines)) {
      break;
    }
    entries.push(entry);

    if (input.symbol !== undefined && input.symbol.length > 0) {
      const fileRefs = findReferencesInContent(
        loaded.relPath,
        loaded.content,
        input.symbol,
        classification.framework,
      );
      for (const ref of fileRefs) {
        if (!tracker.tryConsume(JSON.stringify(ref), 1)) {
          break;
        }
        references.push(ref);
      }
      if (tracker.exceeded !== undefined) break;
    }
  }

  // Never silently return an empty map when the target scope only contains unsupported files.
  const allUnsupported = entries.length === 0 && unsupportedFiles.length > 0;

  return {
    aid: "code-map",
    status: allUnsupported ? "unsupported" : "ok",
    parserBackend: ctagsAvailable ? "ctags+structural" : "structural",
    treeHash,
    filesRead: dedupeDependencies(deps),
    elapsedMs: tracker.elapsedMs(),
    truncated: tracker.exceeded !== undefined,
    ...(tracker.exceeded !== undefined ? { budgetExceeded: tracker.exceeded } : {}),
    languagesDetected: [...langs].sort(),
    frameworksDetected: [...frameworks].sort(),
    unsupportedFiles,
    ...(allUnsupported
      ? {
          unsupportedReason: unsupportedFiles
            .map((u) => `${u.file}: ${u.reason}`)
            .slice(0, 5)
            .join("; "),
        }
      : {}),
    files: entries,
    references,
  };
}
