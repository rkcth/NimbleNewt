# X01: Integrated Crash and Handoff Campaign Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x01-crash-handoff-campaign.test.js
```

## Fault Matrix

| Trace ID | Persistence Boundary | Fault Injected | Expected & Verified Behavior | Silent Stuck States |
|---|---|---|---|---|
| `x01-trace-01` | SQLite controller storage (`SqliteStorage`) | Abrupt controller close & reopen mid-lifecycle | Primary epoch advances (`epoch1 -> epoch2`); project and task remain intact in `ready` state | 0 |
| `x01-trace-02` | Command idempotency log (`CommandRunner`) | Duplicate command delivery + mutated-payload replay after restart | Exact replay returns original task ID without duplicating work; mutated payload fails loudly with `command_conflict` | 0 |
| `x01-trace-03` | Assignment generation & revision fencing (`AssignmentService`) | Delayed worker admission (stale generation) & out-of-order transfer (stale revision) | Both stale generation and stale `expectedRevision` are rejected; newer owner/generation is untouched | 0 |
| `x01-trace-04` | Disk-full boundary & emergency reserve (`guardStorage` + `ReserveFile`) | Injected `SQLITE_FULL` on a critical `stop.record` operation | `ReserveFile` releases reserved room, critical write retries and commits, and ordinary non-critical writes are fenced (`unavailable`) until room is freed | 0 |
| `x01-trace-05` | Primary epoch fencing (`ProjectService.withEpoch`) | Stale primary/worker attempting a write under superseded `epoch1` | Write is rejected with `stale_epoch`; current `epoch2` remains unaffected | 0 |
| `x01-trace-06` | Handoff & lost wakeup recovery (`AssignmentService`) | Worker vanishes mid-attempt without sending completion wakeup | Controller transfers ownership to successor worker and admits a fresh attempt ID; work progresses cleanly | 0 |

## Complementary Cross-Platform Persistence & Kill Suites (Also Green on Exhaustive CI)

- `packages/integration/src/g04-kill-*.test.ts` (SQLite, SQLite worker thread, PostgreSQL real SIGKILL at persistence boundaries)
- `packages/integration/src/g04-faults-*.test.ts`, `g04-stream-*.test.ts`, `g04-tool-*.test.ts`, `g04-wait-*.test.ts`
- `packages/integration/src/g08-remote-stop.test.ts` (remote stop & failover authority contracts)
- `packages/integration/src/handoff-brief-submission.test.ts` & `packages/integration/src/w11-job-wake.test.ts`
