# X07: Load, Inquiry Latency, and Budget Behavior Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x07-load-latency-budget.test.js
```

## Benchmark & Enforcement Matrix

| Benchmark / Invariant | Subsystem Exercised | Verified Behavior | Status |
|---|---|---|---|
| Concurrent Task Admissions Under Load | `ProjectService`, `AssignmentService` (`startController` + SQLite) | 30 tasks concurrently created, transitioned to `ready`, assigned across 6 worker agents, and admitted as `pi` attempts in parallel batches with 100% admission integrity and zero lost tasks | Passed |
| Inquiry & Status Read Latency Under Load | `status.ask`, `inquiry.pending`, `task.list` | >= 60 concurrent status/inquiry reads executed interleaved with task admission batches; measured `p50 < 250ms` and `p95 < 1000ms` (entire suite completes in ~1s) | Passed |
| Work-Class PC Ceiling & Pinning | `WorkClassSpendService` | `reflection`, `experiment`, and `monitoring` billed to `PC` up to exact ceiling (`1000` micros); next `1` micro PC charge and relabeled `P` charge on a pinned `PC` task are hard-stopped with `DomainError("invalid_command")`; production `P` review charge (`750` micros) remains unblocked | Passed |
| External Campaign Spend Ceiling | `WorkClassSpendService` | External campaign limit (`600` micros) accounted to `0` remaining; reopened service hard-stops `1` micro overrun with zero drift | Passed |
| Budget Tree Zero-Drift & Hard Stop | `BudgetService`, `BudgetClosedError` | 4 `reserve` + `settle` cycles (including partial settlements releasing unspent reservation) satisfy `spent + available === limit` with `reservedInFlight === 0` and `overrun === 0`; over-ceiling reservations (`501 > 500` on cost or compute) are hard-stopped; exact boundary (`500 === 500`) succeeds; closing budget rejects further reservations with `BudgetClosedError` | Passed |

## Complementary Budget & Routing Suites

- `packages/controller/src/budgets/budgets.test.ts` & `packages/controller/src/budgets/work-class-spend.test.ts`
- `packages/integration/src/t2-chat-budget-launcher.test.ts` & `packages/integration/src/w07-route-budget.test.ts`
