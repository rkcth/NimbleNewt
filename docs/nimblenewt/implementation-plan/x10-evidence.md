# X10: Partition and Remote-Worker Safety Campaign Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x10-partition-safety-campaign.test.js
```

## Fault & Partition Matrix

| Trace ID | Safety Boundary | Fault / Partition Injected | Expected & Verified Behavior | Silent Stuck States |
|---|---|---|---|---|
| `x10-trace-01` | Split-brain primary fencing (`recovery.promoteController`, `recovery.assertStartAllowed`, `SqliteStorage`) | Old primary `ctl-primary-a` retains an open handle at `epochA` while successor `ctl-primary-b` promotes after fenced recovery manifest verification | Promotion fences `ctl-primary-a` first (`fenceEpoch = epochA + 1`); stale primary writes and manifest writes fail with `stale_epoch`; returning `ctl-primary-a` and rogue holders are refused by `assertStartAllowed`; only `ctl-primary-b` starts and advances cleanly | 0 |
| `x10-trace-02` | Stale remote worker heartbeat & generation fencing (`HostService`, `AssignmentService`, `ProjectService`) | Out-of-order heartbeat replay, network partition isolating `host:worker-a` past `staleAfterMs`, controller handoff to `worker-b`, followed by late mutations/admissions from partitioned `worker-a` | Replayed heartbeat sequence rejected (`invalid_command`); `host:worker-a` marked `stale` while `host:worker-b` stays `fresh`; after transfer (`gen2 > gen1`), fenced task mutation from `worker-a` fails with `fenced` and stale admission is refused; `worker-b` progresses cleanly with no double-execution | 0 |
| `x10-trace-03` | Remote stop authority contract & checked resume (`StopService`, `PauseService`, `AssignmentService`) | Unauthorized stop attempt, owner-authorized stop with durable checkpoint & termination, blocked admission while stopped, then checked resume and attempt to reuse stale stop `gateRequestId` | Unauthorized stop refused (`forbidden`); owner stop reaches terminal `stopped` state and holds task; new admissions blocked while stopped; `pauses.resume` invalidates the prior stop's hold (`stops.holding` becomes `undefined`), stale `resumeOwnHold` is refused, and fresh admission succeeds cleanly | 0 |
| `x10-trace-04` | Reconnect & catch-up idempotent replay (`ProjectService`, `AssignmentService`, `HostService`) | Reconnect storm replaying identical `commandId`s for task creation, attempt admission, and heartbeat, plus mutated-payload replay under a reused `commandId` | Exact replays return original IDs with `replayed: true` and zero duplicate executions; mutated payload fails loudly with `command_conflict`; next sequence catches up and completes the attempt cleanly | 0 |

## Complementary Partition, Stop & Failover Suites

- `packages/integration/src/g08-remote-stop.test.ts` (real loopback blackhole/delay relay + bubblewrap remote host lease watchdog & SIGKILL hard-stop measurements)
- `packages/integration/src/l05e-remote-worker.test.ts` & `packages/integration/src/l04e-remote-resume.test.ts` (remote worker execution and checked resume across restarts)
- `packages/controller/src/recovery/controller.test.ts` & `packages/controller/src/recovery/hold.test.ts` (four-backend primary promotion fencing and reconnecting worker hold gates)
- `packages/integration/src/k01i-stop-attempts.test.ts` (installation-wide stop & restore barrier coordination)
