# Card D04b: Code-Navigation Aids — Design & Measurement Protocol

## 1. Purpose & Scope

Card **D04b** (*Measure code-navigation aids on real coding tasks — optional, after the first release*) evaluates four candidate code-navigation aids against a baseline (no aid) on identical coding and review tasks. Each candidate is kept only if it measurably helps; any candidate that does not help is recorded as dropped with its measured numbers.

All four candidate aids live in `@nimblenewt/worker` (`packages/worker/src/codenav/`) and are independently toggleable via `CodeNavToolkit` (`CodeNavToggleConfig`). The A/B measurement harness lives in `@nimblenewt/integration` (`packages/integration/src/d04b-benchmark.ts` and `d04b-benchmark-cli.ts`).

---

## 2. Architectural Invariants (Sandbox-Only, Cache-Safe, Controller-Free)

Every candidate aid strictly honors the D04b architectural constraints:

1. **Sandbox-only execution**: All file walks, parsing, and search execute inside the worker's local checkout (`packages/worker/src/codenav/`). Path traversal (`..`), symlinks, and `.git` paths are refused.
2. **Tree-hash stamping**: Every result carries a deterministic `treeHash` (`sha256:...`) computed over sorted POSIX relative file paths and their content SHA-256 digests. This works identically in NimbleNewt checkouts where `.git` lives outside the workspace (`GitBridge`).
3. **Explicit output & runtime budgets**: Every aid enforces `maxBytes`, `maxLines`, `maxTokens`, and `maxTimeMs` caps (`BudgetTracker`), stopping cleanly and setting `truncated: true` + `budgetExceeded` when a cap is reached.
4. **Dependency read tracking**: Every aid returns `filesRead: DependencyRead[]` (`{ kind: "file" | "directory" | "search", key, hash }`) matching NimbleNewt's `dependency.record` bridge schema so callers can record every file inspected.
5. **Nothing stored on the controller**: No controller database tables, no controller-side shared indexes, and no interpreter prompt changes (`packages/controller/src/chat/` is untouched).
6. **Prompt-cache reuse preserved**: No aid injects a startup architecture summary into the system prompt or initial context. Every aid is strictly on-demand.

### Explicit Non-Candidates (Not Built)

Per owner decision (2026-10-26), the following are **excluded** and must not be added:

- Graphify or graph-database indexes
- Model-extracted relationships
- Code visualizations / diagrams
- Startup architecture summaries (breaks prompt-cache reuse)
- Controller-side shared indexes

---

## 3. The Four Candidate Aids

Each aid is independently toggled via `CodeNavToggleConfig` (`{ "ripgrep-paged"?, "code-map"?, "neighbour-files"?, "changed-export-callers"? }`). Invoking a disabled aid returns `{ ok: false, disabled: true, aid, reason }`.

### Aid 1: Paged Ripgrep (`ripgrep-paged`)
- **Implementation**: `packages/worker/src/codenav/aid-ripgrep.ts` (`runRipgrepPaged`)
- **Behavior**: Runs `rg --json --no-config --sort=path` when `rg` is available on `PATH`, with a deterministic pure-Node fallback scanner when `rg` is unavailable (or when `forceFallback: true`).
- **Paging & Caps**: Deterministic path/line/column ordering under `maxBytes` (16 KiB default), `maxLines` (200), `maxTokens` (4,000), `maxMatchesPerPage` (50), and `maxTimeMs` (5,000 ms). Returns an opaque base64url `nextCursor` binding `{ offset, treeHash, queryHash }`. If the workspace tree changes between pages, `staleCursor: true` is reported and pagination resets safely.

### Aid 2: On-Demand Code Map & References (`code-map`)
- **Implementation**: `packages/worker/src/codenav/aid-code-map.ts` (`runCodeMap`)
- **Behavior**: Builds an on-demand structural map (symbols, exports, imports, template selectors, and optional cross-file references for a target `symbol`) using a language-neutral structural parser (`structural-parser.ts`), optionally accelerated when Universal `ctags` is available.
- **Caps & Integrity**: Default caps `maxBytes: 24 KiB`, `maxLines: 300`, `maxTokens: 6,000`, `maxTimeMs: 5,000 ms`. Returns `treeHash` and `filesRead`. If the target scope contains only unsupported files, returns `status: "unsupported"` with `unsupportedFiles` and `unsupportedReason` — never a silent empty map.

### Aid 3: Neighbour-File Suggestions (`neighbour-files`)
- **Implementation**: `packages/worker/src/codenav/aid-neighbours.ts` (`runNeighbourFiles`)
- **Behavior**: For a given `filePath`, suggests related workspace files ranked deterministically by relation:
  1. `test` — matching test/spec counterparts (`*.test.*`, `*.spec.*`, `test_*.py`, `*_test.go`, `*Test.java`, `__tests__/*`)
  2. `imports` — workspace files directly imported by the target
  3. `imported-by` — workspace files that directly import the target
  4. `sibling` — same-component or same-directory module siblings
- **Caps & Unsupported Handling**: Bounded by `maxSuggestions` (20 default) and byte/line/token/time caps. If `filePath` is in an unsupported language or framework, returns `status: "unsupported"` with `unsupportedReason` instead of an empty list.

### Aid 4: Reviewer "What Calls the Changed Exports" (`changed-export-callers`)
- **Implementation**: `packages/worker/src/codenav/aid-changed-callers.ts` (`runChangedExportCallers`)
- **Behavior**: Accepts a unified `diff` (`+++ b/...` + hunk line numbers) and/or an explicit `changedFiles: [{ path, exports? }]` list. Identifies changed exported symbols and locates cross-file callers, imports, JSX tags, and template references across the workspace.
- **Caps & Unsupported Handling**: Bounded by `maxCallersPerExport` (25 default) and byte/line/token/time caps. Any changed file in an unsupported language/framework is recorded in `unsupportedFiles`; if all changed files are unsupported, top-level `status` is `"unsupported"`.

---

## 4. Language & JS/TS Framework Support Matrix

Per D04b, no structural aid is specific to one language: the same structural layer covers all **top 10 programming languages** plus the major **JS/TS frameworks**, and any unsupported language or framework is reported explicitly as `"unsupported"` (never an empty or silently partial result).

| Language / Framework | Extensions / Detection | Status | Extracted Structure |
| --- | --- | --- | --- |
| TypeScript | `.ts`, `.mts`, `.cts` | **Supported** | Functions, classes, interfaces, types, enums, exported consts, ES/CJS imports, re-exports |
| JavaScript | `.js`, `.mjs`, `.cjs` | **Supported** | Functions, classes, exported consts, ES/CJS imports, re-exports |
| Python | `.py`, `.pyi` | **Supported** | Classes, functions, methods, `import`/`from ... import`, public exports |
| Go | `.go` | **Supported** | Functions, methods, structs, interfaces, types, single & block imports, capitalized exports |
| Rust | `.rs` | **Supported** | `fn`, `struct`, `enum`, `trait`, `type`, `mod`, `use` imports, `pub` exports |
| Java | `.java` | **Supported** | Classes, interfaces, enums, records, methods, `import`, `public` exports |
| C# | `.cs` | **Supported** | Classes, interfaces, structs, enums, records, methods, `using`, `public` exports |
| C / C++ | `.c`, `.h`, `.cc`, `.cpp`, `.cxx`, `.hpp`, `.hh`, `.hxx` | **Supported** | Functions, classes, structs, enums, namespaces, `#include` |
| Ruby | `.rb`, `.rake` | **Supported** | Classes, modules, methods, `require`/`require_relative` |
| PHP | `.php` | **Supported** | Classes, interfaces, traits, enums, functions, methods, `use` |
| Swift & Kotlin | `.swift`, `.kt`, `.kts` | **Supported** | Classes, structs, enums, protocols/interfaces, functions, `import`, visibility |
| **React (JSX/TSX)** | `.tsx`, `.jsx`, or `react` import | **Supported** | Function/arrow components, hooks, exports, JSX `<Component />` tag references |
| **Angular** | `@Component`/`@Injectable`/`@Directive`/`@Pipe`/`@NgModule`, `*.component.ts`, `*.component.html`, Angular template syntax | **Supported** | Decorators, `selector`, `templateUrl` link, component tags (`<app-...>`), `(event)="handler()"` bindings |
| **Vue SFC** | `.vue` | **Supported** | `<script>` / `<script setup>` symbols/imports/exports, `defineProps`/`defineEmits`, `<template>` component tags |
| **Svelte SFC** | `.svelte` | **Supported** | `<script>` symbols/imports/`export let`/`export function`, markup component tags |
| Other languages & template frameworks (e.g. `.zig`, `.ex`, `.hs`, `.lua`, `.scala`, `.dart`, `.astro`, `.hbs`, `.erb`, plain `.html`) | Any extension outside the table above | **Explicitly `unsupported`** | Returns `status: "unsupported"` with `unsupportedFiles` + `reason`; NEVER returns a silent empty result |

---

## 5. A/B Measurement Protocol & Keep/Drop Decision Rule

### Harness Architecture
`packages/integration/src/d04b-benchmark.ts` (`runD04bBenchmark`) runs the **exact same task set** across:
1. `baseline` (all 4 aids disabled)
2. `ripgrep-paged` (only Aid 1 enabled)
3. `code-map` (only Aid 2 enabled)
4. `neighbour-files` (only Aid 3 enabled)
5. `changed-export-callers` (only Aid 4 enabled)

### Per-Task Metrics Recorded (`TaskRunMetrics`)
- `tokensSpentFindingCode`: prompt + tool-result tokens consumed locating relevant code
- `toolCallsFindingCode`: number of navigation/search tool calls before first edit or review verdict
- `taskSuccess`: boolean whether the task passed its acceptance checks
- `reviewFindings`: number of valid issues identified (on reviewer tasks)
- `elapsedMs`: wall-clock duration
- `languagesTried`: languages exercised by the task
- `frameworksTried`: JS/TS frameworks exercised by the task
- `unsupportedReported`: explicit `unsupported` reports emitted by the aid

### Keep vs. Drop Decision Rule (`compareAidToBaseline`)
For each candidate aid compared against `baseline`:
- **Never `keep`** if `taskSuccessRate` regresses beyond `maxSuccessRateDrop` (default `0`, i.e. zero regression allowed).
- **Recommend `keep`** if task success does not regress AND at least one measurable gain meets threshold:
  - `tokenReductionRatio >= 0.10` (≥10% fewer tokens finding code), OR
  - `toolCallReductionRatio >= 0.15` (≥15% fewer navigation tool calls), OR
  - `deltaReviewFindings >= 1` (at least 1 additional valid review finding), OR
  - `deltaTaskSuccessRate > 0` (higher task success rate).
- Otherwise **recommend `drop`**, recording the exact numbers in both the JSON report and Markdown summary (`formatD04bMarkdownReport`).

---

## 6. How to Run the Study

### Offline Verification (No Network / No Radiance)
```bash
npm run build
npm run check:deps
node --import=file://$(pwd)/scripts/offline-guard.mjs --test \
  packages/worker/dist/codenav/codenav.test.js \
  packages/integration/dist/d04b-benchmark.test.js
```

To run the offline deterministic dry-run CLI:
```bash
node packages/integration/dist/d04b-benchmark-cli.js \
  --mode mock \
  --workspace . \
  --out /tmp/d04b-dry-run.json \
  --md /tmp/d04b-dry-run.md
```

### Running the Real A/B Study on Radiance (Post-Release)
When ready to measure against real projects on the owner's Radiance server:
1. Select a representative set of real author and reviewer tasks from the owner's repositories (naming every language and JS/TS framework exercised).
2. Implement a `BenchmarkTaskRunner` that invokes the Pi adapter against the pinned Radiance model with `createArmToolkit(arm)` exposed as the attempt's sandbox navigation tools, respecting `ServerGate` and explicit call/token budgets (following the pattern in `packages/integration/src/g09-radiance-gate.ts`).
3. Pass `{ tasks, runner }` to `runD04bBenchmark(...)` and write both the JSON evidence and `formatD04bMarkdownReport(report)` to `docs/nimblenewt/implementation-plan/evidence/`.
4. Keep only the aids whose report verdict is `keep`; record every `drop` verdict with its exact numbers.
