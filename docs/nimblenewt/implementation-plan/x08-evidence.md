# X08: Representative Soak and Automated Release Audit Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x08-soak-audit-campaign.test.js
```

## Soak & Release-Audit Matrix

| Verification Area | Subsystem Exercised | Verified Behavior | Status |
|---|---|---|---|
| Bounded Multi-Cycle Mixed Workload Soak | `startController`, `ProjectService`, `AssignmentService`, `ContinuationService`, `MeetingFloorService`, `MeetingProcedureService`, `RetentionService` | 8 consecutive full cycles on SQLite (with a mid-soak controller restart after cycle 4): each cycle executes task creation -> `ready` -> assignment -> `pi` attempt admission -> verified `continuation.capture` checkpoint -> facilitated meeting decision (`adopted`) -> task `done` -> retention preview/run & status check | Passed |
| Memory & Handle Hygiene | `process.memoryUsage().heapUsed`, `controller.close()` | Post-warmup heap delta across cycles stays bounded (`< 128 MB`); controllers shut down cleanly with no dangling timers | Passed |
| Zero Unhandled / Internal Errors | `unhandledRejection`, `uncaughtException`, `onInternalError` | Zero unhandled rejections, zero uncaught exceptions, and zero controller internal errors across all cycles and restarts | Passed |
| Audit Log Continuity Across Restart | `ControllerStorage.listAudit` | Full audit walk across epochs confirms strictly monotonic `seq` ordering with zero gaps/duplicates, covering task lifecycle, checkpoints, and meeting decisions | Passed |
| Secret Hygiene Invariant | `status.ask`, `listAudit`, raw SQLite file bytes | Zero occurrences of raw secret sentinel in audit records, status views, or persisted SQLite database bytes; checkpoints record credential names only (`credentialRefs`) | Passed |
| Schema & Post-Soak Integrity | `startController` reopen verification | Final reopen confirms epoch progression and all 8 completed tasks intact in `done` state | Passed |
| License & Package-Boundary Invariants | `packages/*/package.json`, `license-inventory.md` | Every workspace package declares a valid `license`, `@nimblenewt/integration` remains `private: true` with no product runtime exports, and `license-inventory.md` is present and non-empty | Passed |

## Complementary Audit & Boundary Checks

- `npm run check:deps` (`scripts/check-package-boundaries.mjs`)
- `scripts/license-inventory.test.mjs` & `packages/integration/src/credential-scan-drift.test.ts`
