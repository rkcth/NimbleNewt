# X03: Chat-Only Complete Product Workflow Campaign Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x03-chat-workflow-campaign.test.js
```

## Scenario Verification Matrix

| Stage | Subsystem Exercised | Verified Behavior | Status |
|---|---|---|---|
| 1. Bootstrap & Chat Setup | `startController`, `PrincipalService`, `ChatService` (scripted `ChatInterpreter`) | Owner bootstrapped; project (`Aurora`), 4 agents (`Alice`, `Bob`, `Cara`, `Dan`), and project grants created through free-form chat proposals & confirmations | Passed |
| 2. Task Lifecycle & API Coexistence | `ChatService`, `ProjectService`, `AssignmentService` | Task created, transitioned to `ready`, and assigned to `Alice` through chat; coexisting direct State API admits `pi` attempt and transitions to `in_progress` | Passed |
| 3. Facilitated Meeting Decision | `MeetingService`, `MeetingRecordService`, `MeetingFloorService`, `MeetingProcedureService` (scripted `TurnRunner`) | Urgent meeting opened and joined by 3 participants; blind first round, chair notes/summary, open second round, objection check, and ballots produce an `adopted` decision | Passed |
| 4. Review, Independent QA & Landing Queue | `SubmissionService`, `QaEvidenceService`, `LandingQueueOps`, `StatusService` | Author code submission recorded, reviewer approves, independent QA records passing checks and passes `qa.evidence.gate`, landing branch configured (`project.branches.set`), approved submission queued in `landing.queue.list`, and `status.ask` (`overview`, `task`) reports consistent state | Passed |
| 5. Learning & Adoption Loop | `ObservationService`, `LessonService`, `ExperimentService`, `AdoptionService` | Observation submitted citing task & submission -> lesson proposed & accepted -> experiment proposed, pinned, run twice with improved metrics, and concluded -> practice adoption requested, independently approved (`active`), and returned by `adoption.in-force` | Passed |
| 6. Controller Restart Continuity | `startController` + `SqliteStorage` | Controller closed and reopened on the same SQLite DB; primary epoch advances and project, task, adopted meeting decision, code/review submissions, QA evidence/gate, landing queue entry, observation, accepted lesson, concluded experiment, and in-force adoption all survive intact | Passed |

## Complementary Workflow Suites

- `packages/integration/src/u14e-chat-only-first-task.test.ts` (end-to-end sandboxed first task driven solely via launcher + chat)
- `packages/integration/src/p02b-product-wiring.test.ts` & `packages/integration/src/p09-landing-checks.test.ts`
- `packages/controller/src/meetings/floor.test.ts` & `packages/controller/src/meetings/procedure.test.ts`
