# D04: Real-World QA Execution Plan (macOS, Linux, Windows)

> **Status:** Plan **owner-approved (2026-12-08)**. Linux automated & live-model QA (`qa.mjs --runs=5`, packaged K02 install + `SIGKILL` crash recovery + clean uninstall, live Radiance Omni chat & `owner-load` check) **PASSED** on `42b89e2b`/`c4024c82`. `W09` clean 9-task batch completed on `c4024c82` and remains a strict release blocker pending retrained model re-run (Decision 1B).
> Prerequisite for final sign-off: `W09` gate pass on retrained model, owner manual Windows `-Hold`/`-AfterSignIn` check, and owner approval of `D03`/`D04`/`D05`.

## 1. Target Hardware & OS Floors

| Platform | Machine | OS / Filesystem Floor | Mode |
| --- | --- | --- | --- |
| **Linux** | Development server (`x64`) | Kernel with unprivileged userns (`bwrap`), `ext4`, Node 22.19+/24.21+ | Unattended user service (`systemd --user`) |
| **macOS** | Owner Mac (`nimblenewt-mac`, Apple silicon) | macOS 26 (Darwin 25)+, `APFS`, `sandbox-exec` + `H12v` relay | Unattended `LaunchAgent` (`~/Library/LaunchAgents`) |
| **Windows** | Owner PC (`nimblenewt-windows`, `x64`) | Windows 11 24H2+ (build 26100+, verified on 26200/26300), `NTFS`, Developer Mode ON, **non-elevated** | Signed-in `home-desktop` mode + `H12w` named-pipe relay (no unattended password route; shared clipboard accepted exposure) |

## 2. Step-by-Step QA Protocol (Per Platform)

1. **Clean Checkout & Release Artifact Install:**
   - Install from a fresh release extract into an empty data directory with zero source edits and zero developer credentials.
   - Verify startup prerequisite & filesystem checks (`F04i`, `F04j`) and confirm OS release floor enforcement.
2. **Repeated Automated Suite:**
   - Run `node scripts/qa.mjs --runs=5` on each real machine (Linux, `nimblenewt-mac`, `nimblenewt-windows` non-elevated) and record zero flakes.
   - Re-verify PostgreSQL 17 and 18 (`F04g`) against the exact release commit.
3. **Real-Agent Trial (Approved Provider: Radiance Omni / `qwen4-35b-a3b-iq4r-v4`):**
   - Run representative multi-step projects via chat (`user-guide.md` + real coding/non-code tasks + review/QA/landing).
   - Export the audit log and run `node scripts/y02-checkpoint.mjs owner-load --audit <file> --out <out>`.
   - **Acceptance targets:**
     - **<= 3 owner decisions per working day** after the first week.
     - **0 stalls that reach unrelated work.**
4. **Long-Running, Restart, Crash & Power-Loss Kills:**
   - Exercise graceful controller stop vs `SIGKILL` / Taskkill mid-task; confirm fenced reconciliation, zero duplicate protected effects, and clean checked resume.
5. **Platform-Specific Real-World Checks:**
   - **Windows (`nimblenewt-windows`, non-elevated):**
     - Run `run-g05.ps1 -Hold`, sign out, sign back in, and run `run-g05.ps1 -AfterSignIn` to verify agent work stops at sign-out, zero leftover `NimbleNewtRun-*` profiles remain after sweep, ACL grants read back clean, and checked resume works cleanly.
     - Verify Windows Defender / NTFS long-path behavior under active worker execution.
   - **macOS (`nimblenewt-mac`) & Laptop Behavior:**
     - Verify sleep/wake and network interface transitions do not corrupt state or leave orphaned Seatbelt sandboxes; confirm `MacOsReleaseGate` qualification record.
6. **Clean Uninstall Check:**
   - Unregister service (`systemctl --user`, `launchctl bootout`, `Unregister-ScheduledTask`), delete chosen data directory, and confirm zero stray files or registrations remain.

## 3. Typed Blocker & Sign-Off Rule

- Every failure discovered during `D04` is raised as a typed blocker, fixed, and re-verified before `D04` passes.
- Once all 3 platforms pass and the real-agent trial meets the approval-load targets, `D04` is signed off by the owner and `D05` closes the plan (recording every optional item — `P02b`, `H12v`, `H12w`, `D04b` built; `A08c` explicitly deferred by owner decision).

## 4. Platform Sign-Off Table

| Platform | Commit SHA | `qa.mjs --runs=5` | Real-Agent Trial & Owner Load | Crash / Sign-Out / Sleep | Sign-Off |
| --- | --- | --- | --- | --- | --- |
| Linux | `c4024c82` | [x] **5/5 PASS** (`evidence/d04-linux-qa-runs5.md`, 21,280 tests, 0 failures, 0 flakes; PG 14–18 3-OS GREEN in `48176869573`; Exhaustive CI `48196742812` **23/23 GREEN**) | [x] **PASS** (`evidence/d04-linux-live-trial.md`, 9/9 Radiance calls `control_vector=auto`, `owner-load` avg `2 <= 3`/day, `0` stalls) | [x] **PASS** (`evidence/d04-linux-live-trial.md`, K02 packaged ext4 boot, `SIGKILL` auto-restart, `SIGTERM` exit 0, 0 stray files) | [ ] (owner final sign-off after `W09`) |
| macOS (`nimblenewt-mac`) | `42b89e2b` | [ ] (`48178966992` Probe: 13,478/13,481 pass, 0 code failures — 1 file hit macOS kernel `SHMMNI` under parallel PG; PG 14–18 GREEN in `48176869573`) | [ ] (after `W09` retrained model) | [ ] (owner laptop sleep/wake) | [ ] |
| Windows (`nimblenewt-windows`) | `42b89e2b` | [ ] (`48175437511` & `48176873843` G05 **10/10 + `packaged: true, passed: true`**; `48178966992` G06 + Y02 **GREEN**; PG 14–18 GREEN in `48176869573`) | [ ] (after `W09` retrained model) | [ ] (owner manual `-Hold`/`-AfterSignIn`) | [ ] |
