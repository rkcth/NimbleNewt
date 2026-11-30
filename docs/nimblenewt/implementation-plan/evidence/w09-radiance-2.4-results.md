# W09: Real-Worker Bench Results on Radiance 2.4.0 (2026-11-30)

- **Route:** `radiance/qwen3.8-flash-next-iq4r` (Radiance `2.4.0`, 200k context, via real NimbleNewt worker + controller model relay `packages/pi-adapter/src/worker/relay-fetch.ts`)
- **Bench commits:** `d47d6354` (`quote-lines` D), `eae039f1` (`phrase-hints`, `c07m`, `flaky-proposal`, `grant-proposals`, `landing-proposal`, `quote-lines` A/B/C)
- **Worker/relay health:** **0 worker-channel decode errors** (`message must be text` resolved), **0 unclassified non-finishes** across 1,341+ model calls. End-to-end admission → real tool execution inside `bwrap` → `work.end` → second-agent questioning → verified acceptance pass confirmed on `phrase-hints` (M, Variant D).

## Per-Run Summary

| Task | Size | Variant | Outcome | Wall (min) | Shipped Tests | Notes |
|---|---|---|---|---:|---|---|
| `quote-lines` | S | A | `stopped-early` | 10.9 | 154 / 154 | Plain prompt; stopped cleanly without calling `work.end` |
| `quote-lines` | S | B | `stopped-early` | 17.9 | 154 / 154 | Completion rules without continuation |
| `quote-lines` | S | C | `error` (server down) | 21.3 | — | Interrupted when Radiance went offline (`ECONNREFUSED`) at 08:50 UTC |
| `quote-lines` | S | D | `wrong` | 15.3 | 153 / 154 | 77 agent calls, 2.42 s median; 14 / 15 hidden acceptance passed |
| `flaky-proposal` | S | D | `timeout` | 60.0 | 34 / 38 | Hit 60-min S wall-clock limit |
| `grant-proposals` | S | D | `timeout` | 60.0 | 245 / 275 | Hit 60-min S wall-clock limit |
| `phrase-hints` | M | D | **`verified-finish`** | 86.6 | 365 / 376 | 207 agent calls, 4.73 s median; verified `work.end`, second-agent `supported`, all hidden acceptance tests passed |
| `landing-proposal` | M | D | **`verified-finish`** | 41.2 | 12 / 34 | 180 agent calls, 3.94 s median (commit `81ef8ad3`); verified `work.end`, second-agent `supported`, all hidden acceptance tests passed (earlier attempt at 08:50 UTC had been interrupted by Radiance shutdown) |
| `c07m` | L | D | `stopped-early` | 86.9 | — | 376 agent calls, 2.36 s median; second agent caught unsupported claim (`report_unsupported`), 0% false done |

## W09 Release Gate Verdict

- **Status:** **FAIL (Release Blocker retained — W09 stays `planned`)**
- **What passed:** End-to-end real worker + controller relay + `bwrap` + Radiance `2.4.0` pipeline (`phrase-hints` M achieved `verified-finish`; 0 unclassified non-finishes; 0 worker-channel decode errors; concurrency 2 achieved 2.36 s median call time with near-zero `store_full` KV evictions).
- **What blocked:** Variant D verified-finish rates did not yet meet the W01 release gates (`>= 90%` S, `>= 85%` M, `>= 70%` L, `<= 5%` false done), and the remaining tasks (`landing-proposal`, `c07n`, `m03h-1`, `l02e-2`, `quote-lines` C) could not finish after Radiance went offline at `08:50 UTC`.
