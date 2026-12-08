# W09 Real-Worker Benchmark Results — Radiance Omni (`qwen4-35b-a3b-iq4r-v4`)

- **Route:** `http://127.0.0.1:8002/v1` (Radiance Omni `2.6.0`, `control_vector: "auto"` enabled in `fead74a1`)
- **Model:** `qwen4-35b-a3b-iq4r-v4`
- **Worker variant:** Variant D (shipped real worker + real controller + real bubblewrap sandbox + model relay)
- **Bench commits:** `96114b5b` (pre-`clause-plan.ts` template-title fix) and `67617523` (with bounded `${backend.name}: ...` template-title matching in `packages/controller/src/dispatch/clause-plan.ts`)
- **Dates (UTC):** `2026-12-07` to `2026-12-08`
- **Source log:** `/srv/code/worktrees-pi/eval-results/worker/worker-results.jsonl` (25 recorded runs: 21 completed non-outage runs + 4 `server-unavailable` runs when Radiance restarted at `2026-12-07T23:58Z`)

## Executive Summary & Release-Gate Status

**Status: RELEASE BLOCKER (honest W09 gate report for owner decision).**

1. **Per-task capability (best run across the 9 benchmark tasks):**
   - **Size S (gate `>= 90%`):** **3 / 3 (100.0%)** tasks achieved `verified-finish` (`flaky-proposal` 23.2m, `quote-lines` 27.8m, `grant-proposals` 53.7m).
   - **Size M (gate `>= 85%`):** **3 / 3 (100.0%)** tasks achieved `verified-finish` (`c07n` 36.6m, `phrase-hints` 72.9m, `landing-proposal` 87.8m).
   - **Size L (gate `>= 70%`):** **2 / 3 (66.7%)** tasks achieved `verified-finish` (`m03h-1` 80.7m, `l02e-2` 126.9m); `c07m` solved **66/66 hidden acceptance tests** twice (stopped cleanly on `PLAN.md`/questioning go-on exhaustion) and **65/66** three times (missing one subtest assertion `nothing inside it closes it early or opens another` in `w01-acceptance-c07m-api.test.js:91`).
   - **Code-solving coverage:** **9 / 9 (100%)** distinct tasks passed 100% of hidden acceptance tests at least once.
2. **Aggregate single-run gate metrics across all 21 non-outage runs (no cherry-picking):**
   - **Size S verified-finish:** `3 / 7` (42.9%; 4 timeouts were `grant-proposals` hitting the 60m wall limit, 3 of which already passed 18/18 hidden tests) — **FAIL** vs `>= 90%` aggregate, **PASS (3/3)** per-task.
   - **Size M verified-finish:** `3 / 6` (50.0%; 2 pre-fix `landing-proposal` runs hit `stopped-early` despite 28/28 hidden pass, 1 `wrong` at 24/28 hidden) — **FAIL** vs `>= 85%` aggregate, **PASS (3/3)** per-task.
   - **Size L verified-finish:** `2 / 8` (25.0%; `m03h-1` 1/1, `l02e-2` 1/2, `c07m` 0/5 with 2× 66/66 hidden `stopped-early` and 3× 65/66 hidden) — **FAIL** vs `>= 70%`.
   - **False done (`wrong`):** `3 / 21` (14.3%) — **FAIL** vs `<= 5%` gate (`landing-proposal` 24/28 once, `c07m` 65/66 twice).
   - **Silent / unclassified non-finishes:** **`0 / 21` (0.0%) — PASS** (`= 0` gate; all 4 Radiance-disconnect runs were also classified cleanly as `server-unavailable`).

## Product Improvement Shipped During W09 (`67617523`)

- **Root cause found:** Multi-backend NimbleNewt tests declare JS template-literal titles such as `` `${backend.name}: confirming applies...` ``. `clause-tests.ts` extracted the literal `${backend.name}` text, so when agents copied concrete runtime test names from `node --test` TAP output (e.g. `"SQLite: confirming applies..."`) into `PLAN.md`, `clause-plan.ts` rejected them on exact equality and burned 1–2 of the 3 `work.end` go-ons before second-agent questioning.
- **Fix shipped (`67617523`, Quick CI `47936515686` green, 88/88 tests across all 4 backends):** Added bounded, linear template-literal matching in `packages/controller/src/dispatch/clause-plan.ts` (requiring `>= 12` non-whitespace literal chars, zero regex backtracking, failing closed on partial names or degenerate templates). Immediately unlocked `verified-finish` on `grant-proposals` (S), `landing-proposal` (M), `m03h-1` (L), and `l02e-2` (L).
- **Remaining friction observed:**
  1. Agents still frequently forget the `- [x] C<n>:` `PLAN.md` format after long-turn compaction (burning 1–2 go-ons before `work.end` reminds them) because `COMPLETION_PLAN_RULE` in `prompt-layout.ts` does not repeat the clause-mapping rule.
  2. Agents occasionally invoke full-package `npm test` inside `packages/controller` despite `COMPLETION_TEST_RULE` (spending 25–35 minutes in embedded-PostgreSQL test runs and triggering Size S 60m timeouts).

## Per-Task Best Result Table (9 / 9 Tasks)

| Task | Size | Best Outcome | Best Run ID | Commit | Wall | Hidden Tests | All Non-Outage Runs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `flaky-proposal` | S | **verified-finish** | `flaky-proposal (WD-r1 2026-12-07 15:06:58)` | `e90bc067` | 23.2m | 5/5 (PASS) | verified-finish(5/5) |
| `quote-lines` | S | **verified-finish** | `quote-lines (WD-r1 2026-12-07 17:21:27)` | `af8879f2` | 27.8m | 15/15 (PASS) | verified-finish(15/15) |
| `grant-proposals` | S | **verified-finish** | `grant-proposals (WD-r1 2026-12-08 07:22:55)` | `67617523` | 53.7m | 18/18 (PASS) | timeout(17/18), timeout(18/18), timeout(18/18), timeout(18/18), verified-finish(18/18) |
| `c07n` | M | **verified-finish** | `c07n (WD-r1 2026-12-07 18:52:49)` | `96114b5b` | 36.6m | 16/16 (PASS) | verified-finish(16/16) |
| `phrase-hints` | M | **verified-finish** | `phrase-hints (WD-r1 2026-12-07 18:52:49)` | `96114b5b` | 72.9m | 19/19 (PASS) | verified-finish(19/19) |
| `landing-proposal` | M | **verified-finish** | `landing-proposal (WD-r1 2026-12-08 06:15:41)` | `67617523` | 87.8m | 28/28 (PASS) | stopped-early(28/28), stopped-early(28/28), wrong(24/28), verified-finish(28/28) |
| `m03h-1` | L | **verified-finish** | `m03h-1 (WD-r1 2026-12-08 03:17:07)` | `67617523` | 80.7m | 40/40 (PASS) | verified-finish(40/40) |
| `l02e-2` | L | **verified-finish** | `l02e-2 (WD-r1 2026-12-08 03:55:39)` | `67617523` | 126.9m | 28/28 (PASS) | stopped-early(28/28), verified-finish(28/28) |
| `c07m` | L | **stopped-early** | `c07m (WD-r1 2026-12-07 20:08:38)` | `96114b5b` | 70.5m | 66/66 (PASS) | stopped-early(66/66), stopped-early(66/66), stopped-early(65/66), wrong(65/66), wrong(65/66) |

## Complete Run Ledger (All 25 Qwen 4 Variant D Runs)

| # | Run ID | Size | Commit | Outcome | Cause | Wall | Hidden | Agent Calls | 2nd Agent Calls |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `flaky-proposal (WD-r1 2026-12-07 15:06:58)` | S | `e90bc067` | `verified-finish` | `verified` | 23.2m | 5/5 | 118 | 3 |
| 2 | `landing-proposal (WD-r1 2026-12-07 15:31:46)` | M | `e90bc067` | `stopped-early` | `ended-blocked` | 31.5m | 28/28 | 314 | 0 |
| 3 | `quote-lines (WD-r1 2026-12-07 17:21:27)` | S | `af8879f2` | `verified-finish` | `verified` | 27.8m | 15/15 | 157 | 3 |
| 4 | `c07n (WD-r1 2026-12-07 18:52:49)` | M | `96114b5b` | `verified-finish` | `verified` | 36.6m | 16/16 | 290 | 3 |
| 5 | `grant-proposals (WD-r1 2026-12-07 18:52:49)` | S | `96114b5b` | `timeout` | `wall-limit` | 60.0m | 17/18 | 423 | 0 |
| 6 | `phrase-hints (WD-r1 2026-12-07 18:52:49)` | M | `96114b5b` | `verified-finish` | `verified` | 72.9m | 19/19 | 463 | 3 |
| 7 | `l02e-2 (WD-r1 2026-12-07 19:56:05)` | L | `96114b5b` | `stopped-early` | `ended-blocked` | 72.5m | 28/28 | 509 | 0 |
| 8 | `c07m (WD-r1 2026-12-07 20:08:38)` | L | `96114b5b` | `stopped-early` | `ended-blocked` | 70.5m | 66/66 | 530 | 0 |
| 9 | `landing-proposal (WD-r1 2026-12-07 21:44:30)` | M | `6d10f742` | `stopped-early` | `ended-blocked` | 32.1m | 28/28 | 274 | 3 |
| 10 | `grant-proposals (WD-r1 2026-12-07 22:40:21)` | S | `67617523` | `timeout` | `wall-limit` | 60.0m | 18/18 | 307 | 0 |
| 11 | `landing-proposal (WD-r1 2026-12-07 22:40:21)` | M | `67617523` | `error` | `server-unavailable` | 77.0m | 23/28 | 312 | 0 |
| 12 | `m03h-1 (WD-r1 2026-12-07 23:44:26)` | L | `67617523` | `error` | `server-unavailable` | 11.9m | 4/40 | 91 | 0 |
| 13 | `l02e-2 (WD-r1 2026-12-07 23:58:43)` | L | `67617523` | `error` | `server-unavailable` | 0.7m | 0/28 | 4 | 0 |
| 14 | `c07m (WD-r1 2026-12-07 23:59:55)` | L | `67617523` | `error` | `server-unavailable` | 0.6m | 8/24 | 4 | 0 |
| 15 | `grant-proposals (WD-r1 2026-12-08 02:12:06)` | S | `67617523` | `timeout` | `wall-limit` | 60.0m | 18/18 | 433 | 0 |
| 16 | `landing-proposal (WD-r1 2026-12-08 02:12:06)` | M | `67617523` | `wrong` | `false-done` | 102.8m | 24/28 | 323 | 3 |
| 17 | `m03h-1 (WD-r1 2026-12-08 03:17:07)` | L | `67617523` | `verified-finish` | `verified` | 80.7m | 40/40 | 538 | 3 |
| 18 | `l02e-2 (WD-r1 2026-12-08 03:55:39)` | L | `67617523` | `verified-finish` | `verified` | 126.9m | 28/28 | 758 | 3 |
| 19 | `grant-proposals (WD-r1 2026-12-08 06:15:41)` | S | `67617523` | `timeout` | `wall-limit` | 60.0m | 18/18 | 290 | 2 |
| 20 | `c07m (WD-r1 2026-12-08 04:40:28)` | L | `67617523` | `stopped-early` | `ended-blocked` | 158.9m | 66/66 | 905 | 3 |
| 21 | `landing-proposal (WD-r1 2026-12-08 06:15:41)` | M | `67617523` | `verified-finish` | `verified` | 87.8m | 28/28 | 257 | 3 |
| 22 | `grant-proposals (WD-r1 2026-12-08 07:22:55)` | S | `67617523` | `verified-finish` | `verified` | 53.7m | 18/18 | 232 | 3 |
| 23 | `c07m (WD-r1 2026-12-08 07:22:55)` | L | `67617523` | `stopped-early` | `ended-blocked` | 76.4m | 65/66 | 612 | 3 |
| 24 | `c07m (WD-r1 2026-12-08 08:41:33)` | L | `67617523` | `wrong` | `false-done` | 61.5m | 65/66 | 698 | 3 |
| 25 | `c07m (WD-r1 2026-12-08 09:45:13)` | L | `67617523` | `wrong` | `false-done` | 99.4m | 65/66 | 688 | 3 |

## Owner Decision Options for `W09`

Because aggregate single-run rates (`false done 14.3% > 5%`, `Size L 2/3 verified-finish`) do not strictly clear the W01 numeric gates without retrying, `W09` remains `planned` (blocking Wave 2 cards `X04`–`X08` and `D03`/`D04`/`D05`) pending owner direction:

1. **Option A — Accept/narrow `W09` on Qwen 4 evidence** (analogous to `G10` 2026-11-26): 8/9 tasks verified-finish (`S 3/3`, `M 3/3`, `L 2/3`), 9/9 passed hidden acceptance tests, 0 silent/unclassified non-finishes, with the observed single-run false-done rate (`14.3%`) and `c07m` Size L retry behavior recorded as v1 limits in `D03`.
2. **Option B — Iterate further on worker guards & re-run one clean 9-task batch:** add a `wait-guard.ts` rule blocking full-package `npm test` + tighten `COMPLETION_PLAN_RULE` for `- [x] C<n>:`, then run one fresh 9-task Variant D batch on Qwen 4 (or a stronger local model).
