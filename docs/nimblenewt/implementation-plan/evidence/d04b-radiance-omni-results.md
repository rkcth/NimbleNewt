# Card D04b A/B Benchmark Report

- Generated: 2026-12-07T17:20:21.039Z
- Tasks (6): ts-author-format-callers, py-author-prorated-credit, go-author-resolve-route, frontend-author-price-badge, ts-reviewer-format-diff, py-reviewer-webhook-diff-and-elixir
- Baseline languages tried: go, python, typescript
- Baseline frameworks tried: angular, react, vue

## Summary Table (Candidate vs Baseline)

| Aid | Tokens Finding Code (Δ) | Tool Calls (Δ) | Task Success | Review Findings (Δ) | Elapsed ms (Δ) | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| baseline | 19725 (—) | 20 (—) | 5/6 | 6 (—) | 11159 (—) | baseline |
| ripgrep-paged | 18818 (-907, -4.6%) | 14 (-6, -30.0%) | 6/6 | 6 (+0) | 13559 (+2400) | **keep** |
| code-map | 27168 (7443, --37.7%) | 22 (2, --10.0%) | 5/6 | 6 (+0) | 11681 (+522) | **drop** |
| neighbour-files | 21276 (1551, --7.9%) | 21 (1, --5.0%) | 4/6 | 4 (-2) | 9873 (-1286) | **drop** |
| changed-export-callers | 21750 (2025, --10.3%) | 19 (-1, -5.0%) | 6/6 | 6 (+0) | 12254 (+1095) | **keep** |

## Per-Aid Verdicts & Unsupported Reports

### ripgrep-paged — KEEP
- keep: tokens 4.6% reduction (-907 tokens), tool calls 30.0% reduction (-6 calls), review findings +0, success 6/6 vs 5/6
- Languages tried: go, python, typescript
- Frameworks tried: angular, react, vue
- Unsupported reported: 0

### code-map — DROP
- drop: no measurable gain meeting thresholds (tokens -37.7%, tool calls -10.0%, review findings +0, elapsed +522ms)
- Languages tried: go, python, typescript
- Frameworks tried: angular, react, vue
- Unsupported reported: 0

### neighbour-files — DROP
- drop: task success rate regressed by 16.7% (4/6 vs baseline 5/6)
- Languages tried: go, python, typescript
- Frameworks tried: angular, react, vue
- Unsupported reported: 0

### changed-export-callers — KEEP
- keep: tokens -10.3% reduction (2025 tokens), tool calls 5.0% reduction (-1 calls), review findings +0, success 6/6 vs 5/6
- Languages tried: go, python, typescript
- Frameworks tried: angular, react, vue
- Unsupported reported: 0

