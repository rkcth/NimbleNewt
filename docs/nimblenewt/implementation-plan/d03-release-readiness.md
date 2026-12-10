# D03: Release Readiness Manifest & Publication Decision

> Status: **356 / 367 cards implemented (`c4024c82`, Exhaustive CI `48196742812` 23/23 GREEN, Quick CI `48196744718` 6/6 GREEN, PG 14–18 3-OS `48176869573` GREEN, real Windows 11 Pro `48175437511`/`48176873843` 10/10 + `packaged: true, passed: true`, Linux `D04` `qa.mjs --runs=5` + live trial + crash recovery PASS).** `W09` remains `planned` as a strict release blocker pending retrained model re-run (`evidence/w09-radiance-omni-qwen4-results.md`), followed by Wave 2 (`X04`–`X08`) and final `D03`/`D04`/`D05` owner sign-off.

## 1. Release Manifest Guarantees

- **Zero preset team or backlog:** fresh installations start empty with no bundled agents, tasks, or projects (`u14`, `x04`, `x05`, `x06`).
- **Zero embedded credentials:** owner credentials and model/database keys live exclusively in the OS secret store (Linux libsecret/Keyring, macOS Keychain, Windows DPAPI); `init` and service-unit generators refuse secrets in configs or command-line arguments.
- **Self-development (`B06`) off by default:** agents cannot request or execute work on NimbleNewt's own source unless the owner explicitly enables a separate NimbleNewt development project; agents hold zero authority over installation, updater, or launch (`x02-trace-02`).
- **Publication remains an explicit owner decision:** no automated publish or self-upgrade occurs without owner approval.

## 2. Support Matrix

| Dimension | Supported v1 Scope | Evidence |
| --- | --- | --- |
| **Node.js** | 22.19.0+ (verified on 22.19.0 & 24.21.0) | Exhaustive CI 23-job matrix across Linux, macOS, Windows |
| **Linux** | x64, kernel with unprivileged user namespaces (`bubblewrap` / `bwrap`) | Ubuntu CI + dev server + `X05` |
| **macOS** | Apple silicon (`arm64`), macOS 26 (Darwin 25)+ (`sandbox-exec` Seatbelt + `H12v` Unix-socket relay + `MacOsReleaseGate`) | `macos-latest` CI + `nimblenewt-mac` + `X04` |
| **Windows** | x64, Windows 11 24H2 / Server 2025 (build 26100)+ (`windows-native` AppContainer + Job Object + ACLs in signed-in, non-elevated `home-desktop` mode + `H12w` SID-restricted named-pipe relay) | `windows-latest` CI + `nimblenewt-windows` (build 26200/26300) + `X06` |
| **Filesystems (data dir)** | Linux: `ext4`, `xfs`, `btrfs`; macOS: `APFS`; Windows: `NTFS` (network/FUSE/SMB/NFS refused at startup) | Startup filesystem probes (`F04i`), `G06` NTFS long-paths |
| **Storage** | SQLite (`node:sqlite`, default) and PostgreSQL 17 & 18 (optional) | Four-backend controller test matrix + `F04g` |
| **Git** | 2.38.1+ | Startup prerequisite check (`F04j`) |
| **Agent runtime** | `@earendil-works/pi-durable` pinned to `1.3.0` | `G11` version pinning + history migration tests |

## 3. Recorded Pre-Release Owner Decisions

1. **Windows worker execution mode (2026-11-25 / 2026-11-26):** Runs only while a human is signed in, non-elevated, in `home-desktop` mode (no stored-password unattended route). Shared home-desktop clipboard and atom table are explicitly accepted exposures; work stops on sign-out and resumes through the checked resume path on next sign-in.
2. **Owner inspection & control policy:** Owner-only gates on `B06` self-modification launch, `P10c` human main promotion, `K05` fenced recovery promotion (independent token, fencing never bypassable), and tool reservation (`policy_edit` reserve; chat never unreserves).
3. **`P10b` clause 3 (landing queue priority):** Two shared control places with landing prioritized over inquiry/review (`81477218`).
4. **`A08c` (macOS/Windows OS-native resource limits):** Explicitly **deferred to post-v1** by owner decision; design constraint recorded for future implementation: **CPU limits must throttle, never kill an agent on normal CPU spikes.** (`P02b` WIP branch backup stays in v1.)
5. **`H12v` (macOS Seatbelt Unix-socket network relay):** Explicitly **built for v1** (`949e7fab`, `00f099e9`).
6. **`H12w` (Windows AppContainer SID-restricted named-pipe network relay):** Explicitly **built for v1** (`92a47736`, `33a729f8`, `9a21f5e9`).
7. **Chat `ModelInterpreter` progressive-disclosure topic lookup:** Approved v2 design built (`e90bc067`), cutting base prompt by >90% (`15,149` chars, clearing Radiance's 2,048-token prefix-cache step) and enabling automatic `"control_vector": "auto"` on Radiance (`kind: "radiance"`).
8. **`D04b` (sandbox-only code-navigation aids study):** Built (`b0f41870`), wired for Radiance (`d04b-radiance-runner.ts`), **completed live A/B study on Radiance Omni Qwen 4** (`evidence/d04b-radiance-omni-results.md`), and per owner decision (2026-12-08) shipped the two winning aids (`ripgrep-paged` as `search`, `changed-export-callers` as `callers`) into `work.checkout` (`65ffa096`) while keeping `code-map` and `neighbour-files` unshipped.
9. **Packaged controller release & `PACKAGED_CONTROLLER_EXISTS = true` (2026-12-08):** Built self-contained K02 packaged controller builder (`scripts/package-controller.mjs`, `npm run package:controller`), wired `g05-workdir-check.mjs --release-dir` into `g05-owner-bundle.mjs` + `run-g05.ps1`, verified `10/10 cases hold` and `packagedControllerWorkingDirectory: { packaged: true, passed: true }` on real non-elevated Windows 11 Pro (`own-hardware` run `48175437511`, commit `818a31b8`, saved to `evidence/g05-win32-818a31b8.json`), and flipped `PACKAGED_CONTROLLER_EXISTS = true` in `containment.ts`.
10. **Defensive `W09` guards & `D04` approval (2026-12-08):** Shipped `wideTestRefusal()` (refusing whole-package test suites in `work.checkout` `run`) and permanent clause-mapping rule in uncompacted `COMPLETION_PLAN_RULE` (`65ffa096`) while keeping `W09` `planned` as a strict release blocker until Radiance returns online for a clean 9-task batch; `D04` real-world QA plan approved by owner (`d04-real-world-qa-plan.md`).

## 4. Known Limitations

- **Process-level confinement on macOS & Windows:** Seatbelt (`darwin`) and native AppContainer (`win32`) are explicitly reported as weaker than Linux user namespaces (`weakerThanLinux: true`).
- **Windows unattended operation:** Windows agent work runs only while the owner is signed in (non-elevated); unattended Windows service execution is out of scope for v1 by owner decision.
- **macOS/Windows OS-native resource limits (`A08c`):** Deferred to post-v1; Linux cgroup/rlimit enforcement (`A08b`) is active in v1.
- **Controller automatic failover:** No NimbleNewt-managed automatic controller failover in v1 (`K05`); promotion is an explicit, fenced, owner-authenticated action on the independent recovery endpoint.
- **`W09` local-model single-run reliability (`qwen4-35b-a3b-iq4r-v4`):** Across the clean 9-task Variant D batch on `c4024c82` (`evidence/w09-radiance-omni-qwen4-results.md`), **6/9 tasks passed 100% of hidden acceptance tests** with **0/9 silent/unclassified non-finishes** and **92.1%–93.6% KV-cache read rates**, but strict single-run gates failed (`S 2/3`, `M 1/3`, `L 0/3`, `false done 2/9 = 22.2% > 5%`). Per Decision 1B, `W09` stays `planned` as a strict release blocker until the retrained model clears all numeric gates in a clean 9-task batch.

## 5. Gate-to-Evidence Map

| Gate | Evidence File / Workflow |
| --- | --- |
| `A03b` / `G05` | `docs/nimblenewt/implementation-plan/evidence/g05-win32-818a31b8.json` (`10/10`, `packaged: true, passed: true`), `g05-win32-real-hardware.json`, Exhaustive CI `G05 containment` (Linux/macOS/Windows) |
| `G06` | `docs/nimblenewt/implementation-plan/evidence/g06-win32-real-hardware.json`, `own-hardware.yml` Windows evidence |
| `Y02` / `Y03` | `scripts/y02-checkpoint.mjs`, `docs/nimblenewt/signoff/y02-checklist.md`, `y03-checklist.md` |
| `W09` | `docs/nimblenewt/implementation-plan/evidence/w09-radiance-omni-qwen4-results.md` (`c4024c82` clean 9-task batch + baseline runs; release blocker per Decision 1B) |
| `D04` (Linux) | `docs/nimblenewt/implementation-plan/evidence/d04-linux-qa-runs5.md` (5/5 PASS), `evidence/d04-linux-live-trial.md` (K02 `SIGKILL` recovery + live Radiance chat + `owner-load` avg `2 <= 3`/day + clean uninstall) |
| `X01`–`X10` | `x01-evidence.md`, `x02-evidence.md`, `x03-evidence.md`, `x04-evidence.md`, `x05-evidence.md`, `x06-evidence.md`, `x07-evidence.md`, `x08-evidence.md`, `x10` campaign suite |
| `D01` | `docs/nimblenewt/user-guide.md`, `getting-started.md`, `compatibility-and-support.md`, `standby-recovery.md` (`d01-user-guide.test.ts`) |

## 6. Owner Publication Sign-Off

- [ ] **Owner review & approval of release readiness and publication decision (`D03`)**
  - Reviewer: ______________________
  - Commit SHA: ____________________
  - Date (UTC): ____________________
