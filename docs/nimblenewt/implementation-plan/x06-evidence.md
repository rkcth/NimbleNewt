# X06: Fresh Windows Release Candidate Qualification Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x06-windows-rc-qualification.test.js
```

## Qualification Matrix

| Check | Subsystem Exercised | Verified Behavior | Status |
|---|---|---|---|
| Native Home-Desktop & Sign-Out/Resume Contract | `NATIVE_BACKEND_NAME`, `NATIVE_MODE`, `WINDOW_STATION_MODES`, `parseAfterSignOut`, `afterSignOutProblems` | Confirms signed-in non-elevated `home-desktop` mode (`windows-native`, `process-level`), validates clean sign-out stop + zero leftover profiles + checked resume after next sign-in, and flags surviving PIDs or leftover profiles | Passed |
| Task Scheduler Logon Unit (No Stored Password) | `generateServiceUnit("win32")`, `SERVICE_RESTART`, `SUPERVISOR_EXIT` | Generates `<LogonType>InteractiveToken</LogonType>` + `<RunLevel>LeastPrivilege</RunLevel>` with zero embedded passwords/secrets and explicit `Stop-ScheduledTask` + `Unregister-ScheduledTask` uninstall steps | Passed |
| Dual Isolated Deployments | `launch` (`deploy-alpha`, `deploy-beta`, NTFS) | Two distinct fresh installations configured from scratch with zero source edits, zero development-directory dependency, and empty secret stores; independent owners, tokens, SQLite stores, and projects | Passed |
| Optional-Integration Degradation | `SetupReadinessService`, `Controller.mcpJobs`, `ChatService` (HTTP 503 injection) | Absent worker/remote host, MCP, and cache backend plus failing local inference (HTTP 503) degrade cleanly while core lifecycle, State API, and isolated deployment chat remain healthy | Passed |
| Settings Persistence Across Restart | `chat.budget.set`, `retention.settings.set`, `host.local.set` | Owner-configured settings (`maxTokensPerDay: 200000`, `derivedDays: 60`, `host.local: true`) and task state survive full shutdown and relaunch with epoch advance | Passed |
| Clean Uninstall & Zero Stray Files | Host filesystem inspection | Only the two chosen deployment folders exist in the parent directory prior to uninstall; removing both leaves zero stray files outside chosen directories | Passed |

## Real-Hardware Verification

- **Windows 11 Pro (`nimblenewt-windows`, build 26200/26300, NTFS, Developer Mode ON, non-elevated):**
  - `A03b` / `G05`: **10 / 10 PASS** (`docs/nimblenewt/implementation-plan/evidence/g05-win32-real-hardware.json`, run `46520178378`).
  - `G06`: **100% PASS** (3/3 long-paths on NTFS, `docs/nimblenewt/implementation-plan/evidence/g06-win32-real-hardware.json`, runs `46514979933` & `47845392638`).
  - `H12w` named-pipe network relay: real Windows named-pipe tests pass on `windows-latest` in Exhaustive CI (`46687932403`).
