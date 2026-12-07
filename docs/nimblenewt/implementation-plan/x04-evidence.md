# X04: Fresh macOS Release Candidate Qualification Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x04-macos-rc-qualification.test.js
```

## Qualification Matrix

| Check | Subsystem Exercised | Verified Behavior | Status |
|---|---|---|---|
| Seatbelt Containment & OS Release Gate | `profileFor`, `MacOsReleaseGate` | Seatbelt profile explicitly enforces `(deny default)` and `(deny network*)`; `MacOsReleaseGate` re-triggers G05 qualification whenever the macOS release increments | Passed |
| LaunchAgent Service & Planned Shutdown vs Crash | `generateServiceUnit("darwin")`, `SERVICE_RESTART`, `SUPERVISOR_EXIT` | Generates unprivileged `~/Library/LaunchAgents/local.<name>.plist` with zero embedded secrets, `<key>SuccessfulExit</key><false/>` so planned stop (`exit 0`) is never treated as a crash, 90s `ExitTimeOut`, and explicit `launchctl bootout` + `rm` uninstall steps | Passed |
| Dual Isolated Deployments | `launch` (`deploy-alpha`, `deploy-beta`, APFS) | Two distinct fresh installations configured from scratch with zero source edits, zero development-directory dependency, and empty secret stores; independent owners, tokens, SQLite stores, and projects | Passed |
| Optional-Integration Degradation | `SetupReadinessService`, `Controller.mcpJobs`, `ChatService` (HTTP 503 injection) | Absent worker/remote host, MCP, and cache backend plus failing local inference (HTTP 503) degrade cleanly while core lifecycle, State API, and isolated deployment chat remain healthy | Passed |
| Settings Persistence Across Restart | `chat.budget.set`, `retention.settings.set`, `host.local.set` | Owner-configured settings (`maxTokensPerDay: 300000`, `derivedDays: 30`, `host.local: true`) and task state survive full shutdown and relaunch with epoch advance | Passed |
| Clean Uninstall & Zero Stray Files | Host filesystem inspection | Only the two chosen deployment folders exist in the parent directory prior to uninstall; removing both leaves zero stray files outside chosen directories | Passed |

## Real-Hardware Verification

- **macOS Hardware Runner (`nimblenewt-mac`):** `Probe nimblenewt-mac` passed 100% GREEN in `own-hardware.yml` run `47845392638` (commit `b5ecc811`).
- **macOS CI Coverage:** `G05 containment / macos-latest`, `Y02 scenarios / macos-latest`, and `macos-latest / node 22.19.0 & 24.21.0` (including real Seatbelt + `H12v` Unix-socket network relay tests).
