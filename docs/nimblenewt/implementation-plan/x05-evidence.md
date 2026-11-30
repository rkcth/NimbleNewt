# X05: Fresh Linux Release Candidate Qualification Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x05-linux-rc-qualification.test.js
```

## Qualification Matrix

| Check | Subsystem Exercised | Verified Behavior | Status |
|---|---|---|---|
| Dual Isolated Deployments | `launch` (`deploy-alpha`, `deploy-beta`) | Two distinct fresh installations configured from scratch with zero source edits and empty secret stores (zero developer credentials); independent owners, tokens, SQLite stores, and projects with zero cross-contamination | Passed |
| Absent Worker / Remote Host Degradation | `SetupReadinessService`, `LocalHostSettingService` | Absent local/remote worker host reported cleanly as unavailable/pending (`host.local.get` disabled, `setup.readiness` host not done) while core project/task lifecycle and `status.ask` remain healthy | Passed |
| Absent MCP & Cache Backend Degradation | `Controller.mcpJobs`, `StateApi` | Unconfigured MCP and inference cache backend degrade cleanly (`mcpJobs` undefined) without impairing core controller operations | Passed |
| Failing Local Inference Degradation | `ChatService`, `GuardedModelCall` (HTTP 503 injection) | When local inference returns HTTP 503, `chat.submit` degrades cleanly reporting unavailability without crashing or hanging; core State API lifecycle remains operational and isolated `deploy-beta` chat remains healthy | Passed |
| Settings Persistence Across Restart | `chat.budget.set`, `retention.settings.set`, `host.local.set` | Owner-configured settings (`maxTokensPerDay: 250000`, `derivedDays: 45`, `host.local: true`) and task state survive full controller shutdown and relaunch with epoch advance | Passed |
| Clean Uninstall & Zero Stray Files | Host filesystem inspection | Only the two chosen deployment folders exist in the parent directory prior to uninstall; removing both leaves zero stray files outside the chosen directories | Passed |

## Complementary Fresh-Install & Packaging Suites

- `packages/integration/src/u14-launcher.test.ts`, `u14b-launcher.test.ts`, `u14c-setup-walk.test.ts`, `u14e-chat-only-first-task.test.ts`
- `scripts/nimblenewt-service.test.mjs`, `scripts/nimblenewt-updater.test.mjs`, `scripts/nimblenewt-watchdog.test.mjs`
