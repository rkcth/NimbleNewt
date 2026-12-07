# G06 evidence: the Windows implementation on the supplied Windows host

> Note 2026-11-25: this record qualifies the native AppContainer launcher (A03b, see `../windows-isolation-plan.md`).
> Note 2026-11-26: the Windows Sandbox code and its workflow steps were removed; the job and artifact names below are the current ones (`Windows evidence (G06, Y02)`; G05 on Windows comes from the owner bundle run).

Card G06 asks for the crash, output, migration and containment cases to be repeated on the supplied Windows host, with its OS, runtime and filesystem documented, no Mac or Linux substitute, the production implementation invoked (not a test-only state machine), the implementation commit and reproducible evidence attached, and path cases covering Unicode, case-insensitive collisions, drive roots, paths over 260 characters and junctions.

**Status: recorded from real-hardware runs on the owner's Windows 11 Pro machine (`nimblenewt-windows`) at commit `96114b5bbd5655ad991f5a6147eed42983d0b34c`.** Nothing in this file replaces owner human sign-off.

## Run

| Item | Value |
|---|---|
| Own-hardware Mode 1 run id (G05 AppContainer owner bundle) | `47888425551` (`completed/success`) |
| Own-hardware Mode 2 run id (G06 host/long-paths, Y02 scenarios, full-suite probe) | `47889447624` (`Windows evidence (G06, Y02)` `completed/success`) |
| Commit (40 hex) | `96114b5bbd5655ad991f5a6147eed42983d0b34c` |
| Date (UTC) | `2026-12-07` |
| Runner label | `nimblenewt-windows` (signed-in, non-elevated `home-desktop` mode) |

## Host (from `evidence/g06-win32-real-hardware.json`)

| Item | Value |
|---|---|
| OS caption, version, build | `Microsoft Windows 11 Pro`, `10.0.26300`, build `26300` |
| Architecture | `64-bit` (`x64`) |
| Node.js | `v22.20.0` (npm `11.6.1`) |
| Checkout volume filesystem / cluster size / drive type | `NTFS` / `4096` bytes / `Fixed` |
| Temporary folder on the same volume | `NTFS` / `Fixed`, `sameAsCheckout: true` |
| `LongPathsEnabled` | `1` (the workspace keeps every full path at or under 240 characters whatever this says) |
| 8.3 short names on the checkout's volume | `unknown` |
| Case sensitivity of the checkout folder | `disabled` |

## Cases

| Case | Where it runs | Result | Evidence |
|---|---|---|---|
| Crash, output and migration (the whole suite once) | Probe job `146875376870`, `qa.mjs --runs=1` | `13,131 / 13,132` pass (`313` Linux/macOS-only skips, `0` functional failures; the single failure was a `< 5000 ms` NFKC wall-clock timing check in `clause-questions.test.ts:247` hitting `6985 ms` under 8-way parallel CPU load) | `own-hardware-nimblenewt-windows` (`47889447624`) |
| Containment (G05 cases through the production launcher) | `G05 owner bundle on the Windows runner` (`47888425551`) | **10 / 10 PASS** (`0` inconclusive, `elevated: false`, `windowStation: "home-desktop"`, `windowStationOk: true`, `profiles.leftover: 0`, `grantsReadBack: "clean"`; passes `containment-evidence.mjs gate` exit 0 alongside Linux and macOS) | `evidence/g05-win32-real-hardware.json` |
| Unicode names and case-insensitive collisions | `workspace.test.ts` in the probe run | **PASS** (`0` failures in `packages/worker`) | `own-hardware-nimblenewt-windows` (`47889447624`) |
| Drive roots, device names and junctions | `workspace.test.ts` (Windows-only test `ok 499`) in the probe run | **PASS** (`ok 499 - Windows: a junction is a link and is refused, as are drive roots and device names`) | `own-hardware-nimblenewt-windows` (`47889447624`) |
| Paths over 260 characters | `long-paths.test.ts` (Windows-only test) | **3 / 3 PASS** (`0` fail, `0` skipped) | `g06-host-windows/long-paths-counts.txt` (`47889447624`) |
| Y02 scenario set on this machine | `Y02 scenarios on this machine` (`47889447624`) | **8 / 8 scenarios PASS** (`980` tests pass, `0` fail, `0` skipped suites) | `evidence/y02-scenarios-win32-real-hardware.json` |

## What this record cannot show

- Sign-out and restart behaviour are not measured, and service mode is not supported (owner decision 2026-11-26: Windows runs need a signed-in user; shared clipboard/atom table of `home-desktop` is an accepted exposure).
- The packaged controller working-directory check (`scripts/g05-workdir-check.mjs`) is not run: no packaged controller release exists yet (`PACKAGED_CONTROLLER_EXISTS` is false), and the gate records it as not yet measurable.
- Windows Home edition is unmeasured (this host is Windows 11 Pro).
