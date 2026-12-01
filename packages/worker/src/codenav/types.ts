/**
 * Card D04b: Sandbox-only code-navigation aids.
 *
 * All four candidate aids run strictly inside the worker's sandbox over the local
 * checkout, stamp results with the workspace tree hash, enforce explicit byte/line/
 * token/time budgets, return every file read so callers can record dependencies via
 * `dependency.record`, and store nothing on the controller.
 */

export const CODE_NAV_AID_IDS = [
  "ripgrep-paged",
  "code-map",
  "neighbour-files",
  "changed-export-callers",
] as const;

export type CodeNavAidId = (typeof CODE_NAV_AID_IDS)[number];

/** Independent per-aid toggle flags for A/B experiments. Omitted or false means disabled. */
export interface CodeNavToggleConfig {
  readonly "ripgrep-paged"?: boolean;
  readonly "code-map"?: boolean;
  readonly "neighbour-files"?: boolean;
  readonly "changed-export-callers"?: boolean;
}

/**
 * Top 10 supported programming languages (plus TS/JS split and Swift/Kotlin coverage).
 * Every language receives the same structural symbol/import/reference layer.
 */
export const SUPPORTED_LANGUAGES = [
  "typescript",
  "javascript",
  "python",
  "go",
  "rust",
  "java",
  "csharp",
  "cpp",
  "ruby",
  "php",
  "swift",
  "kotlin",
] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** Supported JS/TS frameworks handled explicitly by the structural parser. */
export const SUPPORTED_JS_TS_FRAMEWORKS = [
  "react",
  "angular",
  "vue",
  "svelte",
] as const;

export type JsTsFramework = (typeof SUPPORTED_JS_TS_FRAMEWORKS)[number];

export interface SupportedFileClassification {
  readonly status: "supported";
  readonly language: SupportedLanguage;
  readonly extension: string;
  readonly framework?: JsTsFramework;
}

export interface UnsupportedFileClassification {
  readonly status: "unsupported";
  readonly extension: string;
  readonly language?: string;
  readonly framework?: string;
  readonly reason: string;
}

export type FileClassification =
  | SupportedFileClassification
  | UnsupportedFileClassification;

export interface UnsupportedFileReport {
  readonly file: string;
  readonly extension: string;
  readonly language?: string;
  readonly framework?: string;
  readonly reason: string;
}

/** Dependency record matching NimbleNewt's `dependency.record` bridge schema. */
export interface DependencyRead {
  readonly kind: "file" | "directory" | "search";
  readonly key: string;
  readonly hash?: string;
}

/** Explicit output and runtime caps enforced by every aid. */
export interface CodeNavBudget {
  readonly maxBytes?: number;
  readonly maxLines?: number;
  readonly maxTokens?: number;
  readonly maxTimeMs?: number;
}

export type BudgetExceededReason = "bytes" | "lines" | "tokens" | "time";

export interface CodeNavEnvelope {
  readonly aid: CodeNavAidId;
  readonly status: "ok" | "unsupported";
  /** Deterministic SHA-256 hash of the workspace file tree (paths + content hashes). */
  readonly treeHash: string;
  /** Every file/search read during execution so callers can call `dependency.record`. */
  readonly filesRead: readonly DependencyRead[];
  readonly elapsedMs: number;
  readonly truncated: boolean;
  readonly budgetExceeded?: BudgetExceededReason;
  readonly languagesDetected: readonly string[];
  readonly frameworksDetected: readonly string[];
  readonly unsupportedFiles: readonly UnsupportedFileReport[];
  readonly unsupportedReason?: string;
}

export interface DisabledAidResult {
  readonly ok: false;
  readonly disabled: true;
  readonly aid: CodeNavAidId;
  readonly reason: string;
}
