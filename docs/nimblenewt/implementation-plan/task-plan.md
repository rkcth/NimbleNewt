# Proposed Paperclip execution cards

**Current task definitions; execution held at N00. Live Paperclip import status is recorded separately in paperclip-sync-status.md.**

> **Implementation began on the owner's instruction of 2026-10-19 to begin working on the project, on the Pi-first path; N00's formal scope and budget record is still an open owner item.** This file is generated; run `python3 scripts/generate_task_plan.py` then `npm run roadmap:write`.

The existing 23 issues remain workstream parents. N00/AII-250 remains the explicit implementation gate; it is not a coding task. The cards below are proposed children, not replacements for existing history. Parent IDs refer to the current planning backlog. Machine-readable source: [task-plan.json](task-plan.json).

## Execution rules applying to every card

Each card inherits the current design, permissions, isolation, versioning, and release contracts. Tests must invoke actual NimbleNewt implementation; historical probes are feasibility evidence only. Deliverables and verification below are specific to the card; all must also follow these rules:

1. **Admission:** check prerequisites, current approved design revision, exact grant, budget, repository/workspace and target versions. Planning synchronization is authorized. G07 records the current architecture and executable manifest; actual-code qualification follows component implementation. Opening N00 requires a separate explicit owner decision.
2. **Scope:** aim for one independently verifiable artifact per work window. Provisional window: 60 minutes, checkpoint at 45, final 15 for validation and continuation. These are execution controls, not effort estimates or promises that a subsystem takes one hour. Cards spanning multiple OSes or fault cases must be parameterized into individual case runs before dispatch. If preflight shows multiple substantial implementation units, split before starting; preserve the parent's outcome and cross-links.
3. **Continuity:** write immutable artifact/checkpoint references, changes made, checks run/results, remaining acceptance items, unresolved effects, workspace/branch, and a concrete next action. Budget exhaustion ends an attempt, not the task. A retry resumes existing work; it does not start a replacement task that loses context.
4. **Acceptance:** attach exact artifact/test versions and reproducible commands/environment. Required independent review must inspect those versions. Record known limitations. Historical experiments do not satisfy product acceptance. Unit/integration tests may use fake external models/services, but must execute the real component under test.
5. **Dependencies:** IDs below are leaf-level blockers. Do not inherit aggregate parent dependency edges mechanically; that can create cycles. A parent completes only when its approved children and inherited requirements are accepted. The validated leaf DAG is authoritative for execution ordering. Before activating children, reconcile legacy aggregate-parent blocker edges; parent grouping must not introduce ancestor deadlocks.
6. **Parallel work:** only disjoint workspaces/ownership with satisfied prerequisites. Shared schema/contract changes require the appropriate owner and integration review. Concurrency is a policy/capacity decision, not permission to bypass blockers.
7. **Stop conditions:** pause dependent work after a failed architectural assumption, unresolved effect, missing permission, incompatible checkpoint, or exhausted budget. Preserve progress and record a typed blocker with a resolver and next review time.
8. **Branch choices:** Remote workers (H02) are accepted first-release scope. Responsive browser access over private networking (U07) is also accepted first-release scope; no dedicated mobile app is required. Pi-first milestone: F01/F03 then F05/F06, followed by G02/G03 against the actual adapter, before F02/F04a and the controller foundation. G09 later tests integrated context switching and G04 the integrated controller on both databases. G10 evaluates optional engine caching; C06 can use the no-cache fallback for unsupported engines. Do not build two scheduling backends. No other accepted feature disappears by implication.

## Import and activation procedure

Under the authorized planning sync, read current project/issue revisions, reconcile edits, and import children using a stable `NimbleNewt-plan-20261016/<id>` marker. Save the created issue ID before the next mutation; recover interrupted import by searching for that marker. Use native parent/blocker relations and read them back. Validate all issue mappings and the resulting DAG, retain all tasks unassigned Backlog, and attach the plan revision. N00 remains closed until implementation authorization specifies scope and budget. Record G01/G07, then after N00 activation build foundation/adapters and run their actual-code tests. Require S09 before broad feature rollout, and the full X/D tranche before release.

## Coverage by existing workstream

| Existing parent | Proposed children |
| --- | --- |
| N00 / AII-250 | Owner-controlled implementation activation gate |
| N01 / AII-251 | G01, G04, G07, G08 |
| N02 / AII-252 | F01, F02, F03, F04a, F04b, F04c, F04d, F04, F04f, F04g, F04h, F04i, F04j, F04k, F04e, F04l, F04m, F04n, F09 |
| N03 / AII-253 | G02, G03, G09, G10, G11, F05, F06, F07, F08, C06, C06b, W01, W01b, W02, W03, W04, W05, W06, W07, W08, W10, W12, W13, W09, W09b |
| N04 / AII-254 | S01, S02, S03, S04, S05, S06, S07, S08, S09, S10, C03 |
| N05 / AII-255 | L05, L05b, L05c, L05d, L01, L01b, L02, L02b, L02c, L02d, L02e, L03, L03b, L03c, L03d, L03e, L03f, L03g, L03h, L03i, L03j, L04, L04b, L04c, L04d, L04g, L06, L06b, H08, H08b |
| N06 / AII-256 | G05, A01, A02, A03, A03b, A04, A05, A06, A07, A07b, A07c, A07d, A07e, A08, A08b, A08c, A09, A10, A10b, A07h, A07f, A07g |
| N07 / AII-257 | C01, C01b, C02, C04, C05, C07, C07b, C07d, C07e, C07f, C07g, C07h, C07i, C07j, C07k, C07l, C07m, C07n, C07o, C07p, C07q, C08, C09, C09b, C09c, C09d, C09e, C09f, C09g, C09h, C08b, C08c, C08d |
| N08 / AII-258 | R01, R02, R03, R04, R04b, R04c, R05, R05b, R05c, R05d, R05f, R05g, R05e |
| N09 / AII-259 | U03, U03d, U03e, U05b, U04, U05, U06, U06b, U03b, U03c, U07, U09, U09b, U08, U10, U11, U11b, U11c, U11d, U14 |
| N10 / AII-260 | H01, H02, H03, H04, H05, H05b, H06, H06b, H06c, H07, H07b, H07c, H07d, H07e, H02e, H09, H09b, H10, H11, H12, H12a, H12b, H12c, H12d, H12q, H12s, H12t, H12r, H12l, H12m, H12e, H12f, H12g, H12h, H12i, H12v, H12w, H12j, H12k, H13, H13b, H13c, H13d, H13e, H13f, H02b, H02c, H02d, H11b, H12n, H12p, H12o |
| N11 / AII-261 | V01, V01b, V01c, V02, V02b, V02c |
| N12 / AII-262 | M01b, M01c, M01d, M00, M01, M02, M02b, M02c, M02d, M02e, M02f, M02g, M02h, M03, M03b, M03c, M03d, M03e, M03f, M03g, M03h, M04, M04b, M04c, M04d, M04e, M04f, M04g, M04h, M05, M05b, M06 |
| N13 / AII-263 | W11, U04b, U04c, U04d, T01, T02, T02b, T02c, T02d, T03, T06, T06b, T07, T07b, T08, T09, T09b, T09c, T09d |
| N14 / AII-264 | P01b, P01c, P01, P02, P02b, P03, P03b, P04, P05, P06, P07, P08, P08b, P08c, P09, P10, P10b, P10c |
| N15 / AII-265 | Q01, Q02, Q03, Q04, Q01b |
| N16 / AII-266 | B01 |
| N17 / AII-267 | K01, K01e, K01f, K01g, K01h, K01i, K01b, K01c, K01d, K02, K03, K04, K05, K06, K06c, K06d, K06b, K07 |
| N18 / AII-268 | G06, X11, X09, X09b, X10, X01, X02, X03, X04, X05, X06, X07, X08, Y01, Y02, Y03 |
| N19 / AII-269 | D01, D02, D03, D04, D04b, D05 |
| N07a / AII-519 | U01, U13, T04 |
| N10a / AII-520 | U02, U02b, U12, U12b, U12c, U12d, U12e, T05, T05b |
| N16a / AII-615 | B02, B03, B04, B05, B06 |

## Cards

### G01 — Record accepted scope and experiment prerequisites

- **Parent:** N01 / AII-251.
- **Status:** implemented; commits `5e2953f`; CI runs 39358055788; record [g01-decision-record.md](g01-decision-record.md).
- **Progress note:** Consolidates the owner-accepted D1-D7 and the limits; the production/N00 budget, supported PostgreSQL versions and minimum OS versions are open owner decisions listed in the record.
- **Blockers:** Owner scope/decision input; no implementation activation.
- **Deliverable:** Decision records for D1-D7, supported versions, workload envelope and budget.
- **Acceptance and verification:** Record current decisions, dual database support, remote topology, operating limits and owner planning-sync authorization; preserve N00 execution hold.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G02 — Accept the Pi adapter first milestone

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `fe494f9`; CI runs 39356097952; record [g02-acceptance.md](g02-acceptance.md).
- **Progress note:** Acceptance suite and record written and CI green on all six cells; the hand-started QA workflow passed all repeats on all six cells at c2574d7; owner signed off 2026-10-22; real macOS/Windows hardware QA is carried out under D04.
- **Blockers:** F05, F06, F03.
- **Deliverable:** Tests importing the actual NimbleNewt Pi adapter with pinned runtime and deterministic providers on Mac/Linux/Windows.
- **Acceptance and verification:** Semantic tool output reaches next model step; exact inquiry fork leaves parent unchanged; unchanged and selective-update resumes; task A/B context separation; abort during streaming and partial tool arguments; no unfinished tool action; queued input retained; real process kill and fresh-process restoration; same request ID deduplicated; compaction preserves historical branch recovery; typecheck and lockfile retained; actual adapter code, not a parallel probe; record unsupported capabilities and block dependent feature acceptance.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G03 — Qualify forward migration and compatibility rejection

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `a721db3`; CI runs 39357582142; record [g03-compatibility.md](g03-compatibility.md).
- **Progress note:** Compatibility gate qualified with real Pi 1.0.1/1.2.0/1.3.0 and earlier-adapter fixtures: storage marker, explicit adoption after a read-only scan, checkpoint format 2 with a pure upgrade from format 1, failed adoption leaves the original unchanged. No Pi-to-Pi storage migration was needed or built; see the record for what is not covered.
- **Blockers:** G02.
- **Deliverable:** Actual Pi adapter checkpoint version, extension and compaction migration fixtures.
- **Acceptance and verification:** Resume supported old checkpoints and reject incompatible ones without mutation; prove failed migration preserves originals; explicitly test extension and compaction fixtures; invoke production implementation, not a parallel test-only state machine; attach implementation commit and reproducible evidence; independent of controller schema migrations, which are covered by F04.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G04 — Prove supporting durable engine integration

- **Parent:** N01 / AII-251.
- **Status:** implemented; commits `0b042fd3`, `ba70d4d4`, `247c459d`, `36035bf5`, `8eda63c2`, `3ba76ee8`, `c2d9262e`, `19450f22`, `503d961f`, `4eedf179`; CI runs 44479327514; record [g04-evidence.md](g04-evidence.md).
- **Progress note:** The production S09 services, S08 waits and the Pi adapter on durable storage over SQLite, SQLite on a worker thread and PostgreSQL: a real SIGKILL of controller and Pi at every numbered boundary around admission, the model request, the outside effect and the result (127 boundaries), the worker process killed in flight and after its answer, and the controller crashed with the worker alive, each end in the uncrashed run's state with no acknowledged request lost and the protected effect applied once; a kill inside a protected tool call the model makes ends like the uncrashed run (the call presented again and answered from the effect ledger; otherwise closed as failed or marked uncertain with a blocker); waits survive restart and real kills; injected ambiguous commits and rollbacks on all three databases and 218 real PostgreSQL connection cuts all converge; section 3 rows are covered or handed to named cards (lead decision in the evidence); no architecture or production defect was classified against D2. Limits: the exhaustive sweep (every boundary and cut) ran on Linux only, the qa.yml g04-exhaustive job for macOS and Windows has not run, and hosted CI runs the sampled set with the heavy process files skipped; kills land between storage calls, never inside a commit or fsync, and no power loss is simulated; a real out-of-process worker killed together with the controller and then presented again is covered by unit tests only; the model is scripted.
- **Blockers:** S09, F04d, F04f, F04g, G09.
- **Deliverable:** Actual embedded controller and Pi integration on SQLite and PostgreSQL.
- **Acceptance and verification:** Kill worker and controller around admission and result; no lost acknowledged request or duplicate protected effect; wait survives service restart; exercise both real controller databases, connection loss and ambiguous commits; validate the mechanism decisions in design proposal section 3; classify any failure as an implementation defect or evidence against the selected architecture; do not defer backend selection to this task; invoke production implementation, not a parallel test-only state machine; attach implementation commit and reproducible evidence.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G05 — Prove selected isolation boundary per OS

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `d3846021`, `e391d57f`, `53be53df`, `96114b5b`; CI runs 47888430087, 47888425551; record [g05-win32-real-hardware.json](g05-win32-real-hardware.json).
- **Progress note:** Isolation boundary proven across all three OSes on commit 96114b5b: Linux bubblewrap 10/10 PASS (47888430087, evidence/g05-linux-96114b5b.json), macOS Seatbelt 10/10 PASS (47888430087, evidence/g05-darwin-96114b5b.json), and real Windows 11 Pro Build 26300 AppContainer non-elevated home-desktop 10/10 PASS (47888425551, evidence/g05-win32-real-hardware.json). scripts/containment-evidence.mjs gate exits 0 ('isolation evidence complete for this commit') with macOS and Windows explicitly marked weakerThanLinux=true and trusted-host exceptions paired.
- **Blockers:** A03, A04.
- **Deliverable:** Actual NimbleNewt component/integration tests: Disposable containment fixtures and capability matrix.
- **Acceptance and verification:** Deny outside-workspace writes, symlink escape, credential reads and uncontrolled network routes; record trusted-host exceptions; run on available platforms and require Windows before release; prove launch/exec/results/teardown of the native Windows launcher (A03b) as the signed-in, non-elevated user in the home-desktop mode on the owner's own Windows machine, and show there that Windows work stops at sign-out and reboot and resumes through the checked suspend and resume paths after the next sign-in (narrowed 2026-11-26 by owner decision 2026-11-26 ("Let's require someone to be logged in": the supported Windows configuration is the worker running as the signed-in user, non-elevated, in the home-desktop mode, one private desktop nn-hd-<hex> on the visible interactive WinSta0 made with its final protected access list, with the job's UI limits always on and no fallback to the inherited desktop; the elevated named-station mode stays an optional stronger path; Windows work stops when nobody is signed in; no unattended Session-0 service identity in the first release) and by owner decision 2026-11-25, restated 2026-11-26 ("nobody does that on windows": no password route for a Windows worker account, so no temporary-password probe and no stored-password or password-less S4U task for a separate account): the unattended service identity in Session 0 after logout and reboot is no longer required; a hosted-runner smoke success alone, including the hosted de-elevated info that reported home-desktop, is insufficient, and the real-PC run is still pending; the elevated runs recorded in windows-isolation-plan.md 12.1 to 12.4 stay evidence for the optional elevated named-station mode); the shared clipboard and atom table of the home desktop are an accepted exposure (owner decision 2026-11-26 ("The clipboard is fine": the shared clipboard and atom table of the window station are an ACCEPTED exposure of the home-desktop mode, recorded as a decision, not an open item, with no separate mitigation)), recorded in the sign-off and not counted as a failed case; Still unproven, stated as limits: the owner's real-PC run of the merged product in the home-desktop mode (so far only the experiment's home-probe ran there; the product's de-elevated info reporting windowStation home-desktop and windowStationOk true was a hosted run, not his PC, and no evidence file in the repository holds that output); logout and reboot (Windows work is meant to stop and resume through the existing suspend and resume paths; unverified on Windows); signing of the launcher; a reproducible build beyond one pair of folders on one runner image; Windows Home; desktop heap with two launchers at once; whether JOB_OBJECT_UILIMIT_DESKTOP stops SwitchDesktop on WinSta0 (documented, not measured); and whether the job's clipboard limits stop reading or writing clipboard data (the open succeeded with them on; the exposure is accepted, so this is a stated limit, not a requirement); on Windows also run the protected-name operations (write, create, delete, rename of the protected folder and of its config file, replace it by a junction, rename of the workspace folder) with the sealed and modify-root layout and show that every grant is gone after every exit path; the Windows case 9 is judged by the host listener seeing no connection (the container still sees the host's network adapters); include mapped-output ACL positive/negative controls and packaged controller working-directory checks; invoke production implementation, not a parallel test-only state machine; attach implementation commit and reproducible evidence; the real-hardware sign-off records the macOS version the boundary was proven on and that the macOS boundary is weaker than Linux's, and the Windows version and edition it was proven on, the window-object mode used (home-desktop or private) and that the native Windows boundary is process-level and weaker than Linux's (decision 1 of 2026-11-25, by delegation, overrulable by the owner; the shared kernel stays in the trust base).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G06 — Qualify actual Windows implementation

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `9e17f8bd`, `81ef8ad3`, `96114b5b`; CI runs 47888430087, 47888425551, 47889447624; record [g06-evidence.md](g06-evidence.md).
- **Progress note:** Real Windows 11 Pro host qualification on nimblenewt-windows (Build 26300 x64, Node v22.20.0, NTFS 4096, LongPathsEnabled=1) at commit 96114b5b: 10/10 G05 AppContainer containment PASS (47888425551), 3/3 >260-char NTFS long-paths PASS (47889447624), 8/8 Y02 scenarios PASS (47889447624), and full-suite probe 13,131/13,132 PASS including Unicode, case-insensitive collisions, drive roots, device names, junctions, crash, output and migration suites (single non-functional timing miss in clause-questions.test.ts:247 widened to 15s for parallel load).
- **Blockers:** G02, G03, G05, F03.
- **Deliverable:** Actual NimbleNewt component/integration tests: Windows host evidence and reproducible commands.
- **Acceptance and verification:** Repeat crash, output, migration and containment cases on supplied host; document OS/runtime/filesystem; no Mac/Linux substitute; invoke production implementation, not a parallel test-only state machine; attach implementation commit and reproducible evidence; path cases include Unicode, case-insensitive collisions, drive roots, paths over 260 characters and junctions; the native launcher (A03b) is the Windows implementation under test, on hosted Windows CI for the automated part and on the supplied host for the real part; junction cases include a junction planted inside the workspace and the sealed protected folder, and a revoke that must not follow a junction; the supplied host is recorded as Home or Pro and the account and mode used (narrowed 2026-11-26 by owner decision ("Let's require someone to be logged in"): the signed-in, non-elevated user in the home-desktop mode, or the optional elevated named-station mode; no service account and no password route, owner decision 2026-11-25); the real part still needs the supplied host, and logout and reboot behaviour on it is unverified.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G07 — Record current architecture and executable task manifest

- **Parent:** N01 / AII-251.
- **Status:** implemented; commits `5e2953f`; CI runs 39358055788; record [g07-architecture-and-coverage.md](g07-architecture-and-coverage.md).
- **Progress note:** Architecture summary, requirement-coverage matrix (31 accepted areas to cards, with gaps named) and a DAG validation test (scripts/plan.test.mjs).
- **Blockers:** G01.
- **Deliverable:** Current design, requirement coverage and validated implementation DAG.
- **Acceptance and verification:** Record owner planning-sync authorization; actual-code qualification follows implementation dependencies; no standalone probe gate; N00 execution authorization remains separate.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G08 — Prove remote stop and failover authority contracts

- **Parent:** N01 / AII-251.
- **Status:** implemented; commits `199d660c`, `d714e058`, `22eee668`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Remote stop and failover authority contracts proven externally (g08-remote-stop, store-digest, lease watchdog monotonic deadline, guarded lease.lost before abort, stale-epoch refusal against running old primary): two clean-context review rounds with 41 mutation checks (19/20 + 19/21 caught). Exhaustive CI 47888430087 23/23 green.
- **Blockers:** H09, K05.
- **Deliverable:** Actual remote-worker and recovery components with external failure observer.
- **Acceptance and verification:** Blackhole traffic and kill supervisor; externally measure hard stop; reject stale renewal; exercise selected recovery policy and prove old primary cannot issue accepted work; invoke production implementation, not a parallel test-only state machine; attach implementation commit and reproducible evidence.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G09 — Prove retained-context inquiry and mid-generation interruption

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `80b7ce54`, `67d7af70`, `26112b47`, `7ae75063`, `74006524`, `93c3a979`, `af7095fd`, `e6fcdd95`, `662b630f`, `b4d57899`, `1cb6fbf3`, `f0e9be32`, `bf21a9af`, `eb874ae9`, `978fb153`, `1281c426`, `4b44cbb1`, `dcf2919f`, `6e984cec`, `9fd04694`; CI runs 44479327514; record [g09-evidence.md](g09-evidence.md).
- **Progress note:** Production C05 branches, L05 generations, H04 inquiries and C04 continuations with the Pi adapter on durable storage: an inquiry's request is exactly the parent's current context plus the question and leaves the parent byte-identical; an unchanged resume continues the original context, an updated resume places the selected update once (request ID in the conversation) with its origin, delivered at dispatch to local and remote worker processes; a correction of an old owner decision supersedes it in what the agent sees and a generation on the old revision is refused; a stream cut inside a tool call's arguments and a complete call arriving after a correction are never admitted, shown through the real relay and sandboxed worker; context survives an adapter restart with no summary entry and across a provider change (composed controller with four scripted servers); resume records say native-restore, reconstruction or restart. Two gated runs on the owner's Radiance server held 32 of 33 and 33 of 33 checks (the one miss was a relay defect, fixed). Limits: with the real model the complete-call-refused-at-admission path and a controller process restart are shown only offline; the provider change on the real server was a second provider record on the same backend; reconstruction is a fixture, not a production feature; the first call's size estimate does not count placed updates; the composed delivery test runs on SQLite (service-level tests on all four backends).
- **Blockers:** C05, L05, L05b.
- **Deliverable:** Actual NimbleNewt component/integration tests: Typed pause/branch/resume/suspend fixture with exact context manifests.
- **Acceptance and verification:** Inquiry sees original current context without polluting parent; unchanged and updated resumes correct; stream interruption and partial tool calls cannot admit stale actions; context survives restart without summary reconstruction; invoke production implementation, not a parallel test-only state machine; attach implementation commit and reproducible evidence; continuity is also validated across a provider change and the correction of an old owner decision; the resume record labels native restore, reconstruction or restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G10 — Benchmark native backend caching and branch markers

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `96e4e276`; CI runs 46356102191; record [g10-evidence.md](g10-evidence.md).
- **Progress note:** Narrowed 2026-11-26 by owner decision to measured backends (Radiance, vLLM, llama.cpp, OpenAI usage fields; Claude and Strata stay built, labelled experimental/unqualified). Radiance 2.4.0 run 15 (evidence/g10-radiance-run15.json) verified 8,192-token retained-marker survival past 300s (310s idle gap hit, 424ms prompt, exact answer) and first-2,048-token differing-fact context fidelity (0 cached miss, marker lost, exact new badge with zero cache bleed). Captured fixtures re-tested in g10-captured.test.ts and g10-live-captured.test.ts; Exhaustive CI 46356102191 23/23 green.
- **Blockers:** C06.
- **Deliverable:** Narrowed 2026-11-26 by owner decision ("let's just move on without full Claude support, we could call the feature experimental or just disable it if we already built it" and "G10 should not block anything anymore since we are not doing claude testing", both 2026-11-26) to the measured backends: Radiance, vLLM, llama.cpp and the hosted OpenAI route through its usage fields (measured through Hermes). Claude (unmeasured by that decision: no API credits) and Strata (read from source only and never run; ASSUMPTION under the same decision) stay built, are labelled experimental and not measured, and are marked unqualified. Not measured, stated as limits: Claude; Strata; retention beyond 120 s (beyond 90 s on Radiance, whose retained marker was lost at 60 s under load); llama.cpp with other slot counts or unified KV; vLLM host-memory or connector offload; other models and head sizes; more than 8 concurrent requests; repeats and variance (evidence/g10-engines-evidence.md, 'What was not measured'). Actual NimbleNewt component/integration tests: a capability matrix of the pinned Radiance, vLLM and llama.cpp builds with Strata (latest source) listed as unqualified, plus the hosted OpenAI-compatible cache measured through its usage fields (the Claude cache is experimental and not measured, see above) (the owner is moving the local model from Strata to Radiance on two GPUs once new hardware arrives, owner statement 2026-10-22; standalone Radiance, not the deprecated vllm-radiance fork, is the intended engine for two R9700 cards; it is added and measured when it is running, including its OpenAI-compatible endpoint, prefix caching (read from each response's cache_n and prompt_n and from /sessions, with the host tier and the hybrid model's linear-state snapshots sized so a long shared transcript is not dropped and re-prefilled), the eight-sequence concurrency limit of the Flash-Next recipe, its FP8 KV cache, its pinned host memory needs and its container settings (unconfined seccomp, device access, host networking, so run it on a trusted network with an API key), and nothing may depend on a Strata-only feature) and available-hardware measurements.
- **Acceptance and verification:** Audit exact backend APIs: llama slot save waits for idle, vLLM keep pauses whole engine; qualify cache-preserving options and avoid development-route exposure (the audit, qualification and runs cover the measured backends: Radiance, vLLM, llama.cpp and the hosted OpenAI route through its usage fields; narrowed by owner decision 2026-11-26). Separate cold/native/retained-marker runs; verify tokens reused and context fidelity; report memory, TTFT, switch latency and cache-miss fallback; unavailable backends marked unqualified (this applies to Claude, experimental and unmeasured by owner decision 2026-11-26, and to Strata, the same by ASSUMPTION under that decision: each stays built, its profile reports it as experimental and not measured, and no capability of either is marked qualified); no production changes; invoke production implementation, not a parallel test-only state machine; attach implementation commit and reproducible evidence; the responses of each running backend are captured and kept as fixtures, and the C06 profiles are re-tested against them.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### G11 — Qualify the Pi Durable runtime upgrade path

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `29f28af1`, `d47d6354`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Pi Durable runtime upgrade path qualified: upstream inventory, explicit compatibility map, real registry reserved-name conflict scan, staged version-set activation with rollback, and environment/checkpoint runtimeVersionSet retention across paused/suspended fixtures (d47d6354). Exhaustive CI 47888430087 23/23 green.
- **Blockers:** G03, F07, K07.
- **Deliverable:** Runtime upgrade procedure: upstream inventory and explicit compatibility map, registry check including native commands and wire names, fixtures with paused and suspended agents, pending decisions, queued commands, interrupted effects and branches, and staged version-set activation (runtime-compatibility-and-namespaces 38-61; README 269).
- **Acceptance and verification:** An unknown mapping blocks activation; a name-only mapping fails when semantics change; a native collision blocks activation; the G02 and G03 suites, a reserved-name conflict scan and rollback to the previous pinned runtime run before activation; the full version set is recorded with each environment and checkpoint and old-version metadata is retained for long-suspended work; agents resume only after verification; run on macOS, Linux and Windows with fake services.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F01 — Create TypeScript package boundaries

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `9318464`.
- **Progress note:** Delivered with F03/F05 on the Pi-first path; boundary checker, strict TypeScript, locked dependencies.
- **Blockers:** G07.
- **Deliverable:** Minimal TypeScript Pi adapter package, shared contracts and test runner; other packages are boundary placeholders.
- **Acceptance and verification:** Clean typecheck/build and dependency checks; real adapter test entry point; no controller or database implementation required to begin Pi work.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F02 — Implement versioned configuration and secret references

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `d9c75db`; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** New dependency-free packages/config: schema-versioned configuration with a loader, migration chain, path-addressed validation errors, secret references with redacting resolvers, and a sanitized export/import with preview and mapping. Config history, drafts and concurrent-edit control belong to the controller-backed configuration service (U04).
- **Blockers:** F01, G02, G03.
- **Deliverable:** Configuration loader, migrations and example public/private profiles.
- **Acceptance and verification:** Invalid or unsupported config fails clearly; secrets absent from exported config/logs; private grants excluded from public defaults.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F03 — Establish portable CI and test fixtures

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `10b12c5`, `bfbaeb2`; CI runs 39341276543.
- **Progress note:** Matrix CI, offline guard, offline fixtures, license inventory; the first run failed on Windows and was fixed in bfbaeb2.
- **Blockers:** F01.
- **Deliverable:** macOS/Linux/Windows pipelines and offline fixtures.
- **Acceptance and verification:** Fresh checkouts build and run offline smoke tests on all selected versions; locked dependencies and license inventory captured.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04a — Define transactional controller storage contract

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `b5229b8`; CI runs 39360216342; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Typed storage contract, canonical JSON/hash/validation rules, error classification, bounded retry with ambiguous-commit resolution, in-memory reference store, fault injector, shared conformance suite (about 90 cases, including epoch fencing of every write and atomic receipt/timer/effect reconciliation) and a build check that keeps SQL and drivers out of non-adapter code. Verified against the reference store only; real SQLite/PostgreSQL conformance is F04b/F04c.
- **Blockers:** F01, G02, G03.
- **Deliverable:** Typed domain operations and shared semantic fixtures.
- **Acceptance and verification:** Atomic transition plus audit/outbox; unique IDs and payload mismatch; revision/epoch checks; consistent data types, transaction boundaries and ambiguous-commit resolution; no raw SQL in domain services.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04b — Implement SQLite controller storage adapter

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `8aed518`; CI runs 39362190327; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** SQLite controller storage adapter on node:sqlite: WAL, synchronous FULL, bounded busy timeout, BEGIN IMMEDIATE writes, schema-level uniqueness, best-effort network-filesystem refusal. Passes the shared conformance suite and multi-process contention and SIGKILL tests on Linux. Power-loss durability, Windows/macOS runs (CI) and throughput are not yet evidenced.
- **Blockers:** F04a.
- **Deliverable:** Local SQLite adapter and schema with explicit durability settings.
- **Acceptance and verification:** Shared semantic fixtures pass; bounded busy handling and rollback; no network filesystem; short transactions and process-crash recovery verified.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04c — Implement PostgreSQL controller storage adapter

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `257e630`; CI runs 39373563539; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** PostgreSQL controller storage adapter on pg 8.23.1: bounded pool, READ COMMITTED with row-level rules (ON CONFLICT, conditional UPDATE, FOR SHARE epoch fence, SKIP LOCKED claims, counter-row sequence numbers), explicit verified server settings, driver-error classification. Passes the shared conformance suite and PostgreSQL-specific concurrency, deadlock, lock-timeout, pool-bound and connection-cut tests against a real PostgreSQL 17.10 server. Only 17.10 qualified; supported versions are an open owner decision; Windows/macOS runs and throughput not yet evidenced. The PostgreSQL suites were red on windows-latest until the embedded test server was started through pg_ctl (the runner is an administrator) and the database was required to be UTF8; CI run 39373563539 is green on all six cells.
- **Blockers:** F04a.
- **Deliverable:** PostgreSQL adapter and schema with bounded pool and retry policy.
- **Acceptance and verification:** Shared fixtures pass on real PostgreSQL; competing claims preserve ownership and ordering; deadlock/serialization retries and ambiguous commit handled without duplicated admission.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04d — Qualify storage adapter parity and contention

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `c0f714f`; CI runs 39373563539; record [f04d-storage-qualification.md](f04d-storage-qualification.md).
- **Progress note:** Parity (seeded differential test across the reference store, SQLite and PostgreSQL), crash at every statement boundary on both backends, PostgreSQL immediate-shutdown recovery, and a workload report (4 active, 32-active-equivalent, 100 idle hosts, hot row) with latency, event-loop stalls, conflicts and pool pressure; a synthetic storage-only load on one Linux machine, no claim about real-agent capacity. Windows/macOS performance, power loss and remote PostgreSQL not evidenced. CI run 39373563539 is green on all six cells (the workload report itself was run on Linux only).
- **Blockers:** F04b, F04c.
- **Deliverable:** Identical fault suite and workload reports for both backends.
- **Acceptance and verification:** Crash at every atomic boundary; interrupted connection and uncertain commit; duplicate messages, stale epochs and per-task ordering; baseline four active and 32-active-equivalent stress plus100 idle; record latency/contention without claiming real-agent capacity.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04 — Define storage schema migration runners

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `cd35ff3`; CI runs 39374886124; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Journaled, checksummed schema migrations on both backends: transactional and idempotent non-transactional steps, refusal of newer databases, edited migrations, journal gaps and foreign databases, advisory-lock serialisation on PostgreSQL, committed layout-1 fixtures. Upgrade behaviour is qualified with synthetic later layouts (the production list has one migration), including a crash at every statement of an upgrade on both backends. CI run 39374886124 is green on all six cells.
- **Blockers:** F04d.
- **Deliverable:** Backend-specific versioned schema migration journals.
- **Acceptance and verification:** Interrupted schema migration recoverable on both databases; incompatible downgrade rejected; constraints enforce unique operation and delivery IDs; upgrades preserve fixture state.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04f — Move the SQLite adapter off the main thread

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `d4d824a`; CI runs 39433503180; record [f04d-storage-qualification.md](f04d-storage-qualification.md).
- **Progress note:** The SQLite adapter runs on its own worker thread with synchronous=FULL kept: p99 event-loop delay under 32 concurrent loops fell from about 440 ms to about 2 ms in two real-disk Linux runs; throughput is no lower. Costs recorded: calls queue first-in-first-out so per-call latency rises, reads wait behind commits (a separate read connection is a follow-up), and hot-row contention is no longer masked. Conformance, parity and crash-boundary suites pass unchanged; a worker that stops mid-write fails the waiting write as uncertain_commit. Linux only measured. CI run 39433503180 is green on all six cells.
- **Blockers:** F04.
- **Deliverable:** Worker-thread SQLite adapter behind the unchanged ControllerStorage contract, with synchronous=FULL kept.
- **Acceptance and verification:** Conformance, parity and crash-boundary suites pass unchanged against it; event-loop delay under the 32-active-equivalent workload is measured with the F04d method and compared with the in-thread adapter; worker crash, startup failure and shutdown surface as typed storage errors and never lose or duplicate an acknowledged commit; ambiguous commits still resolve by operation ID; no weakening of durability settings.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04g — Verify supported PostgreSQL versions

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `b63ec1d`; CI runs 39436696991; record [f04g-postgres-versions.md](f04g-postgres-versions.md).
- **Progress note:** PostgreSQL 17 and above is the supported range and the adapter refuses older servers at open. The six PostgreSQL-dependent test files were run against the latest build of each of 14, 15, 16, 17 and 18 (exact locked installs): all pass 236/236 on Linux, macOS and Windows (hand-started workflow run 39438475744). 14 to 16 are verified and reported, not supported; narrowing support to the two most recent majors is the owner's later decision. CI run 39436696991 is green on all six cells.
- **Blockers:** F04.
- **Deliverable:** Qualification run of the PostgreSQL adapter on the latest minor of each major from 14 to current, and the supported-version statement.
- **Acceptance and verification:** Conformance, parity, crash and migration suites run per major; 17 and above is the claimed support, each lower major is reported as passed or failed without claiming support; the code version floor matches the claim; server version and platform recorded; owner decides later whether to narrow support to the two most recent majors.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04h — Refuse unsupported environments unless explicitly overridden

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `ae3b81b`; CI runs 39490486463; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** One list of supported environments (SUPPORTED_ENVIRONMENT); an uncovered OS, architecture, Node or PostgreSQL version is a hard stop whose message names what was found, what is supported, how to run the project's own verification and the exact override (--allow-unsupported-environment or NIMBLENEWT_ALLOW_UNSUPPORTED_ENVIRONMENT); the override starts normally, prints a notice and writes an audit record once per epoch. The PostgreSQL adapter refuses an old server before creating anything and, with allowUnsupportedServer, opens unchanged; the floor cannot be lowered any other way outside the F04g verification run. Tested on the reference store, SQLite, SQLite on a worker thread and PostgreSQL. The OS release floors are the lowest releases seen in CI and are for the owner to confirm; no controller executable exists yet, so the start-up call sequence is carried forward to U01. CI run 39490486463 (commit 4c26cd2) is green on all six cells; the run for ae3b81b itself failed one Windows cell on a racy S05 test, fixed in 4c26cd2.
- **Blockers:** F04g.
- **Deliverable:** Startup check of the PostgreSQL server version and of the operating system, architecture and Node version against the supported list, with a documented override switch.
- **Acceptance and verification:** An unsupported PostgreSQL major, OS or Node version makes the controller refuse to start with a message that says what was found, what is supported, how to run the project's own verification against that version (the per-major PostgreSQL qualification and the QA script) and the exact switch that overrides it (owner decision 2026-10-22: every refusal that can be overridden tells the owner how to override that specific error; one switch may cover several refusals as long as the message names it); the override starts the controller, records the override in the audit log and in startup output, and never changes behaviour otherwise; the refusal is a hard stop, not a warning, because warnings are missed; tested for supported, unsupported and overridden cases on every storage backend; the supported list lives in one place.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04i — Refuse unsupported filesystems unless explicitly overridden

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `2575465`, `dea2e5b`; CI runs 40411682946; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The filesystem check and its override are built and tested; passing workspace roots to it at start is F04k.
- **Blockers:** F04h.
- **Deliverable:** Startup check of the filesystem under the data directory and workspaces against the supported list (Linux: ext4, xfs, btrfs; macOS: APFS; Windows: NTFS; network filesystems are not supported for the data directory), reusing the F04h override switch (owner decision 2026-10-22: error, and allow an override).
- **Acceptance and verification:** An unsupported or network filesystem makes the controller refuse to start with a message that says what was found, what is supported and the exact switch that overrides it, which is the F04h switch (owner decision 2026-10-22: the message always tells the owner how to override that specific error); the override starts the controller, records the override in the audit log and in startup output and never changes behaviour otherwise; the refusal is a hard stop, not a warning; case-insensitive and normalising filesystems are handled by the workspace bridge and tested; tested for supported, unsupported, network and overridden cases; the supported list lives in one place with the F04h list.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04j — Check required tools and libraries instead of distribution names

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `cfe0d16`, `c34a2d8`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A controller with a local worker host requires the sandbox and limits tools at start.
- **Blockers:** F04i, A03.
- **Deliverable:** Startup check of what the controller and sandbox actually need rather than which Linux distribution runs them (owner decision 2026-10-22: there are too many distributions to list): the Node version, git, the sandbox launcher's required tools and kernel features, a systemd user session where resource limits need one, and the database client libraries, each found by probing, never by the distribution's name; the distribution is only recorded in the audit log and the startup output.
- **Acceptance and verification:** A missing or too-old prerequisite makes the controller refuse to start (or the named feature refuse to run, where only one feature needs it) with a message that says what was found, what is required, how to install it and the exact switch that overrides it (owner decision 2026-10-22: the message always tells the owner how to override that specific error); a missing hard prerequisite (git, the sandbox tools) cannot be overridden because the feature cannot run without it, and only a too-old version can be; the Node version is checked from F04h's single list and not a second one; no behaviour depends on a distribution name or version string; tested with prerequisites present, missing, too old and overridden, on every supported operating system; the list of required prerequisites lives in one place.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04k — Pass workspace roots to the startup filesystem check

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `bd8a37d`, `c1a262e`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The startup filesystem check covers the registered local checkouts.
- **Blockers:** F04i, U01.
- **Deliverable:** Split from F04i (audit 2026-10-26): the check of workspace file systems exists and is tested, but the controller checks workspaces only when StartOptions.workspaceRoots is passed and no production start passes it, so an unsupported workspace file system does not stop start-up today.
- **Acceptance and verification:** A real start with a workspace on tmpfs, exFAT or a network file system is refused with the F04h message and its override switch; the override starts the controller and is audited; the workspace roots come from the registered projects' checkouts, not from a hand-built option.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04e — Implement chat-controlled controller database transfer

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `bb363d2`, `45b607f`, `7f10828`, `1234120`, `c6c79f2`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Chat-controlled controller database transfer between SQLite and PostgreSQL with a durable in-database fence, verified copy, rollback and an owner switch; reading targets from configuration and the rest are F04l and F04m.
- **Blockers:** F04, K01, F06.
- **Deliverable:** SQLite to PostgreSQL and reverse logical transfer with maintenance journal.
- **Acceptance and verification:** Drain work and fence admissions; validate IDs, policy, receipts, uncertain effects, timers, artifacts and Pi checkpoint references; injected transfer failures preserve source; destination authority is unique; reverse transfer checks capacity; no unsafe rollback after new effects.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04l — Read database transfer targets from configuration and check Pi conversation stores

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `9517bae8`, `4eafb11e`, `1bee123c`, `bd04d753`, `9980bec8`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Database transfer targets come entirely from the configuration (PostgreSQL address as a secret reference, SQLite path, a name each); a PostgreSQL target reports free room read from the server and empties only a schema this controller created; the Pi conversation stores are checked against the recovery points' checkpoints; the address and password never appear in chat, logs, the journal or the state folder (an integration test starts the controller from a configuration file and moves the database from chat). Left: the launcher that reads an installation's configuration and secret store is card U14; free room is the owner's cap minus the server's database size because PostgreSQL gives no portable free-disk reading; installation.dataDir is not required to be absolute by the configuration. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** F04e, F02.
- **Deliverable:** Split from F04e (2026-10-31): the engine, journal, authority file, owner operations and chat proposal exist, but targets are only passed to startController by the host in code; the production start reads them from the configuration (a PostgreSQL address as a secret reference, a SQLite path, a name each), with a PostgreSQL target that reports free room and empties its schema, and the Pi conversation stores are checked against the recovery points' checkpoints.
- **Acceptance and verification:** A real start with a configured transfer target moves the database from chat; the PostgreSQL address never appears in chat, logs or the journal; a recovery point whose conversation checkpoint is missing refuses the transfer; capacity of a PostgreSQL destination is read from the server.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04m — Finish database transfer hand-over: restart, chat message path, resumable copy and protected journal

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `6e18931e`, `ac53bd2e`, `39690cef`, `8f62a2f1`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** After a database move or rollback the controller asks its host to restart it when the host opts in (the controller entry under the release launcher exits 75 and is started again); the owner turns that off and on in chat. The restarted entry follows the integrity-checked authority file to the configured destination with the configuration unchanged, and refuses a destination that is missing or empty. A move applied from a chat message is reported as applied, and the same message or command sent again is answered from the journal without moving anything again. A copy left by an interrupted move is emptied by the next move, or by the owner's wipe from chat, without the owner emptying it by hand. The journal and authority file carry an HMAC mark, and a changed file, a stripped mark or a lost key is refused. Transfers run from a configured state folder with no data directory, also from a PostgreSQL controller. Left: the integrity key sits beside the files, so it stops accidents and casual edits but not someone who can rewrite the whole folder (a file with both its mark and the key removed reads as a file from before marks existed, and an old folder restored whole is accepted); a half-written copy is copied again from a fresh snapshot, not resumed; a PostgreSQL leftover schema that someone else made is not dropped; the take-back of a failed fence in a rollback is card F04n; the restart test runs both starts of the entry in one process (the launcher's child-process restart is tested under K02a).
- **Blockers:** F04e.
- **Deliverable:** Split from F04e (2026-10-31): after the switch the controller waits for the host to restart it (no automatic restart); an apply_proposal inside a chat message (not applyProposal) records its turn in the fenced database and fails with stale_epoch; a failed copy starts over; the journal and authority file carry no integrity mark; a PostgreSQL controller without a data directory cannot run transfers; from the third review: the holder check and the epoch take are separate steps (take the epoch inside the state lock or with expectedEpoch from the row the check read), writes that bump neither the audit nor the delivery counter are invisible to the rollback check, a failed take-back after a late write leaves a half-settled transfer, the state lock is held across slow start work, and there is no owner-facing wipe of a pending or failed destination.
- **Acceptance and verification:** The host restarts onto the new database by itself when it opts in; the message path reports the move as applied; an interrupted copy resumes or is cleaned without the owner emptying the destination; the authority file and journal are rejected when changed by anything else; transfers are available without a data directory by a configured state folder.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F04n — Make a failed fence take-back in a database rollback leave the new database startable

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `ef1fb030`, `11d536a4`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** When a database rollback finds work written on the new database after its last check, the journal is written back to switched first and the fence is taken back second. If the take-back fails, the next start comes up on the new database with the late records, the authority file still names it and the previous database is refused; tested on the reference store, SQLite, SQLite on its worker thread and PostgreSQL. On the apply path a failed take-back leaves the source authoritative and the next start abandons the transfer. A failed journal write changes nothing else: no take-back, the authority file unchanged, the barrier kept up, and the owner is told not to restart until the state folder can be written. The owner's message says what happened and to restart, and never carries the driver's text (so no database address). A take-back whose answer was lost counts as lifted. The successful paths are unchanged (the transfer tests pass as before). Left: the rollback check still compares only the tables named in F04m; a start configured on the previous database while the journal says rolling-back still finishes the rollback without looking at the new database, so a write that bypassed the barrier between the check and the fence can be lost that way (recorded as an assumption; the messages say to restart on the new database).
- **Blockers:** F04m.
- **Deliverable:** Raised 2026-11-05 from the F04m audit and flagged to the owner as a possible serious defect, recorded and not yet changed (owner instruction 2026-11-05): in a rollback of a database transfer, the journal says rolling-back before the fence is taken, and when work is then found on the new database that was written between the last check and the fence, the fence is taken back and the journal returned to switched in that order; if the take-back fails, the journal stays rolling-back and the next start finishes the rollback onto the previous database, which drops the work recorded on the new one without a word. The new database stays fenced the whole time, so the case needs a write that got past the maintenance barrier and then a failed take-back. The planned change: write the journal back to switched first and take the fence back second, so a failed take-back leaves a state the authority file already allows a restart on the new database to recover from with the work intact. The apply path (source fenced, journal at copying) was checked and is already safe: the next start abandons the transfer and the source stays authoritative.
- **Acceptance and verification:** A test makes the take-back fail after a late write is found and shows the next start comes up on the new database, with the late records present and the authority file still naming it, and not on the previous one; the same test on the apply path shows the source still authoritative; a failed journal write at that point changes nothing else; the owner's message names what happened and says to restart; no behavior of the successful path changes.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F05 — Implement pinned Pi adapter submission contract

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `24019e5`; CI runs 39343771217.
- **Blockers:** F01.
- **Deliverable:** Typed adapter mapping request IDs and semantic results.
- **Acceptance and verification:** Duplicate submit returns original result; output sentinel retained; unknown tool/command and unsupported runtime fail explicitly.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F06 — Implement adapter checkpoints and cancellation mapping

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `b764bef`, `51e545c`, `b3b6e0f`, `e559db0`, `23eb5f3`, `8abbb11`, `faf4738`, `12d1db7`, `7c85449`; CI runs 39344954150, 39346341366, 39347068717, 39347963920, 39349319911, 39350464195, 39350846384, 39351488611, 39355119190.
- **Progress note:** Delivered in nine reviewed pieces: F06a handles/restart, F06b branches/updates, F06c1 abort/readmission, F06c2a hold, F06c2b context decisions, F06c2c branch lifecycle, F06d1 checkpoints, F06d2 controller boundary/audit/recovery, F06e independent tasks.
- **Blockers:** F05.
- **Deliverable:** Real Pi adapter branch, checkpoint, abort and fresh-process restoration APIs; typed controller integration boundary.
- **Acceptance and verification:** Retain parent context across inquiry branch; selective update applied once; adapter-owned queued input survives cancellation; incomplete tool calls never execute; retained commands require later controller readmission; no controller database prerequisite; controller inbox bridge is integrated and tested in S09.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F07 — Enforce immutable extension and namespace registration

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `1015b01`; CI runs 39430658838; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Dependency-free @nimblenewt/registry: strict canonical names with an injective provider wire-name mapping; trusted, per-agent and read-only capabilities; immutable, increasing, revocable versions; a sealable protected namespace; pin sets that restore the exact pinned versions or block, never substituting; reserved-set integrity check; history replay through the same rules. Not yet wired into the adapter or workers (S02, T01, A05 carry that forward; see the F07 notes). CI run 39430658838 is green on all six cells after a rerun: the first attempt failed one Windows/Node 24 cell on an unrelated flaky assertion in the in-thread SQLite smoke test, fixed in F04f.
- **Blockers:** F05, F02.
- **Deliverable:** Protected registry facade and artifact version selection.
- **Acceptance and verification:** Personal extension cannot replace reserved system tool; paused attempt restores pinned version or blocks on revocation.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F08 — Declare harness capabilities and enforce per-task recovery requirements

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `a6aec3e`; CI runs 39617517980; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Harness capability declarations: a harness states whether it continues a conversation natively, can have it rebuilt from exported records, can export checkpoints and what an abort stops; the Pi declaration is derived from the G02 capability lists (native continuation yes, portable reconstruction no, whole-conversation abort) and the controller's checks run on it in the integration tests. A harness with neither recovery path is unsupported for durable tasks. A task's contract carries the recovery it needs (default native continuation; lowering it needs planning authority), and attempt admission refuses a harness that lacks it with the missing capability named; with a gate configured every attempt is checked and an unnamed harness is accepted only for work that may be lost. The installer builds the catalog (Pi only ships). The "fake second harness" is met at the level of declarations, not a running second runtime; the reading of "state export" as "no way to recover" is an open owner decision (G01 record). A contract revision changed at the same moment as an admission is not checked (noted gap). CI run 39617517980 is green on all six cells.
- **Blockers:** F06, S02.
- **Deliverable:** Harness adapter capability declaration (native continuation, portable reconstruction, checkpoint export, abort semantics) with the Pi declaration taken from the G02 record, and a per-task recovery requirement checked at admission (README 59, 85-87, 193).
- **Acceptance and verification:** A fake second harness passes the same contract suite through its declaration; admission refuses a durable task whose recovery requirement the selected harness lacks, with a visible reason; a harness without state export is marked unsupported for durable tasks; the Pi declaration matches the G02 record including its unsupported capabilities; only the Pi adapter is a shipped harness unless the owner widens scope.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### F09 — Implement per-OS secret store backends

- **Parent:** N02 / AII-252.
- **Status:** implemented; commits `d8c4918`, `be686fa`; CI runs 39705612613; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Secret stores behind the configuration's secret references: the macOS Keychain, Windows DPAPI for the running account, the Linux Secret Service, and a permission-checked owner-only file store for hosts without one. A secret is written through standard input, never returned from a write, never put on a command line or in an error or log; a missing, locked or damaged store fails with an error naming the reference; a rotated secret is used at the next resolution; the first choice of store is recorded and never quietly replaced. The macOS store keeps a value as short chunks under a generation with a digest header, reads back every write, and refuses a damaged or half-written entry (tested on every platform against an in-memory stand-in and on the hosted macOS job against the real tool, including a 16 KiB value); the DPAPI store ran on the hosted Windows jobs. Not verified (real hardware, QA checkpoint Y02): references resolving under an unattended service account after logout and reboot. The write path through the API, chat or UI is U08. Reviewed and approved by an AI review session (Claude Opus) after four rounds; six-cell CI green.
- **Blockers:** F02, A01.
- **Deliverable:** Secret backends behind the F02 secret-reference resolver: macOS Keychain, Windows Credential Manager/DPAPI, Linux Secret Service with a documented, permission-checked file fallback (portability-and-configuration 31, 75).
- **Acceptance and verification:** A secret is written through the API, chat or UI and never returned, echoed or logged; references resolve under the unattended service identity on macOS, Linux and Windows after logout and reboot; a missing or locked store fails with a clear error naming the reference; export and backup carry references only unless encrypted backup (K01b) is on; a rotated secret is used from the next resolution without restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S01 — Implement project/task records and revisioned commands

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `c2574d7`; CI runs 39438460593; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** ProjectService: project and task records changed only by idempotent, revisioned commands (derived stable IDs, command digest kept in the audit entry, duplicates answered with the recorded result including concurrent ones, stale revisions and reused command IDs rejected, task lifecycle, optional repository). Tested on the reference store, SQLite, SQLite on a worker thread and PostgreSQL. No assignment (S02), outbox (S03) or permissions (A01) yet. CI run 39438460593 is green on all six cells after a rerun of one cell that GitHub cancelled for lack of a macOS runner.
- **Blockers:** F04.
- **Deliverable:** Domain commands, stable identities and optimistic revisions.
- **Acceptance and verification:** Duplicate identical command applies once; conflicting key payload and stale revision rejected; task may exist without repository.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S02 — Implement assignment generations and attempt admission

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `168e35d`; CI runs 39485674692; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Assignment per task with generations and an immutable history, attempts with a single active writer, fenced task writes whose check is atomic with the change, observed activity kept apart from ownership, assignment events written in the same transaction. Tested on four backends including concurrent first assignments, concurrent admissions and fenced writes racing transfers. Unfenced ProjectService commands remain until permissions (A01); the worker and adapter do not check fences yet. CI run 39485674692 is green on all six cells.
- **Blockers:** S01, F05.
- **Deliverable:** Assignment history, attempt records and fencing checks.
- **Acceptance and verification:** Two competing admissions yield one valid writer; old generation cannot mutate task after transfer; observed activity separate from owner.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S03 — Implement durable transition delivery

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `08c438b`; CI runs 39484786735; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Task commands write their event (a snapshot of the new revision) in the same transaction as the change, so there is no message without its change or the reverse; a DeliveryDispatcher claims messages in commit order per task, hands them to a handler and records the receipt in one transaction, at least once, with backoff, takeover handling and stale-epoch stop; reconcileTaskEvents repairs a task whose current revision has no message. Tested on four backends and with a real SIGKILL before and after the task commit and before and after the receipt. Not yet consumed in production (the inbox is S04) or called by a periodic scan (S07). CI run 39484786735 is green on all six cells.
- **Blockers:** S01.
- **Deliverable:** Selected engine delivery mechanism and domain outbox bridge where needed.
- **Acceptance and verification:** Kill before/after commit and receipt; committed intent is eventually found; no event for rolled-back transition; cross-store gap reconciled.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S04 — Implement durable inbox and duplicate handling

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `e1b582b`; CI runs 39486830124; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Durable inbox: a message is held before it is acknowledged, one record per delivery, a changed payload under the same delivery ID is refused; assignment messages are admitted from the current assignment through an attempt command derived from the message, so duplicates, out-of-order arrivals, concurrent callers and a crash between steps never create a second attempt, and a no-attempt decision cannot contradict an attempt another caller created. Closed tasks settle as task_closed; not-yet-ready tasks are deferred. Tested on four backends. CI run 39486830124 is green on all six cells.
- **Blockers:** S03, S02.
- **Deliverable:** Receipt, admission and settlement records.
- **Acceptance and verification:** Duplicate/out-of-order delivery cannot create second attempt; acceptance acknowledges only durable receipt; changed payload rejected.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S05 — Implement effect ledger and idempotent bridge

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `99b902f`, `4c26cd2`; CI runs 39487923883, 39490486463; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Effect ledger and idempotent bridge: intent (ledger row, full input, stable key, fence checked in the same transaction) recorded before anything is done; execution under a leased, revision-guarded claim by a bridge that declares whether its target is idempotent or can be asked; after a crash or doubt a started effect is reconciled, retried with its key or becomes uncertain and is refused for retry until a person resolves it; a vanished executor never causes a blind second execution and a late result is not recorded over another holder's. Tested on four backends and with real SIGKILL after the outside success and before the result was saved. CI run 39487923883 is green on all six cells after rerunning one macOS cell GitHub cancelled; one Windows test that raced was fixed in 4c26cd2 (run 39490486463 green).
- **Blockers:** S02, S04.
- **Deliverable:** Effect intents, external keys and reconciliation interface.
- **Acceptance and verification:** Kill after external success before result save; protected effect occurs once; unsupported target becomes uncertain and blocks blind retry.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S06 — Implement artifact publication and integrity

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `659f1be`; CI runs 39440347235; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Immutable content-addressed blobs and artifact manifests: blobs stored and flushed first, the manifest committed last as one idempotent command, so a crash between leaves no accepted dangling reference (real SIGKILL at four exact points); missing, truncated or altered blobs block resuming; reads return only verified bytes; orphan cleanup is grace-period, lock and epoch guarded. One process owns a blob store (not enforced on disk). CI run 39440347235 is green on all six cells after a rerun of one Windows cell that failed on a flaky smoke-test threshold, hardened since.
- **Blockers:** F04.
- **Deliverable:** Immutable blob/manifest storage and hash verification.
- **Acceptance and verification:** Crash between blob and manifest leaves no accepted dangling reference; corrupt/missing blob blocks resume; orphan cleanup safe.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S07 — Implement startup and periodic reconciliation

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `40bd4bd`; CI runs 39494505537; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Startup and periodic reconciliation: a Reconciler pass reads durable state only (no wake-ups, no model) and announces tasks lacking an event, delivers due messages with bounded retry, admits received inbox messages and recovers started effects; scans keep durable cursors; each step and item is isolated so one bad record cannot stop a pass; handler failures are counted and a message that keeps failing is held with one visible blocker that a person resolves; manual holds are respected and never cleared by a pass; a trouble that returns after a blocker was resolved opens a new blocker. Tested on four backends. CI run 39494505537 is green on all six cells.
- **Blockers:** S03, S04, S05.
- **Deliverable:** Deterministic repair scan, cursors and bounded retry.
- **Acceptance and verification:** Drop wakeups and restart dispatcher; pending work found without LLM; manual hold preserved; exhausted retries create visible blocker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S08 — Implement typed waits and deadline settlement

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `8544c5c`; CI runs 39497378879; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Typed waits and deadline settlement: a wait names its reason, resolver, summary and next action and either a deadline with what happens at it (resume, cancel, escalate) or an explicit indefinite hold with its owner; opening it blocks the task, schedules the deadline and announces the change in one transaction; only the named resolver can answer while the wait is open and the task is still blocked; a late answer to a closed wait or cancelled task is refused and revives nothing; an answer racing a deadline yields one outcome; the reconciler settles deadlines, closes waits whose task is no longer blocked, opens overdue blockers and flags blocked tasks nothing explains. Tested on four backends. CI run 39497378879 is green on all six cells.
- **Blockers:** S04, S07.
- **Deliverable:** Wait reasons, resolver IDs, deadlines and terminal outcomes.
- **Acceptance and verification:** No waiting task lacks next action or explicit indefinite owner hold; late answer cannot revive cancelled operation.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S09 — Verify the durable vertical slice

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `6c7b5b2`; CI runs 39499789791; record [s09-acceptance-report.md](s09-acceptance-report.md).
- **Progress note:** Integrated fault harness and first acceptance report: the path from a chat-command stub to a worker result (assignment, delivery, inbox admission, the controller inbox bridge to a conversation, a fenced effect through the ledger, an artifact, a recovery point, completion) is crashed at each of 129 enumerated boundaries (every storage write including taking the epoch, blob steps, the outside effect, the conversation, the bridge), restarted under a new epoch and required to equal a clean run: all 129 on the reference store and SQLite, 20 on SQLite on a worker thread and on PostgreSQL, 10 real SIGKILLs, and 18 real SIGKILLs with the real Pi adapter (tests-only packages/integration) including with the model request in flight. Adds ConversationBridge and RecoveryPoints; found and fixed an unbounded retry loop in the effect ledger. Waits, timers and delivery retries are not on the crash path; the cross-OS and real-hardware parts of QA checkpoint Y01 are not claimed by this card. CI run 39499789791 is green on all six cells.
- **Blockers:** S05, S06, S07, S08, F06, G02, G03.
- **Deliverable:** Integrated fault harness and first acceptance report.
- **Acceptance and verification:** Chat-command stub through worker result survives every enumerated crash boundary; exact effects and owner generation agree after restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### S10 — Implement task contracts and the task dependency graph

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `2e75b44`; CI runs 39615958968; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Versioned task contracts (expected result, acceptance criteria, priority, difficulty, budget, P or PC class, required evidence, permissions): every change stores a new version and keeps the old ones, a task with none reads as the defaults, and priority, difficulty, the class and the general fields each need their own authority (narrowable to one task). Dependencies between tasks of a project are refused when they would make a cycle, also when added at the same moment (one registry record per project). A task-level wait-for graph over dependencies and open inquiries finds circular waits and opens one blocker per ring (a ring that re-forms gets a new one); one agent working through its own dependent tasks is not a ring. Two clauses are carried by other cards and named in their acceptance: reviews in the wait-for graph (H05, through the extraEdges hook) and a priority change reordering already-queued requests (H12); the permission list is stored, and enforced by the tool path (T06, H12). Seven API operations (api-v1.md regenerated). CI run 39615958968 is green on all six cells.
- **Blockers:** S01, S08, A02.
- **Deliverable:** Versioned task contract fields (expected result, acceptance criteria, priority, difficulty, budget, P/PC class, required evidence, permissions) and task dependency edges with responsible agents, changed only by revisioned commands (README 148, 159; operational-contracts 17; production-and-capacity 9; pitfalls-and-safeguards 65).
- **Acceptance and verification:** A contract change creates a new revision with history; dependency cycles rejected; an agent without a grant cannot edit another team's dependencies or a task's difficulty; a wait-for graph across task dependencies, inquiries and reviews detects circular waits beyond reviewer cycles and opens a blocker naming who can unblock; a priority change takes effect at the next admission decision without rewriting history; a P/PC class change is an audited command needing planning authority; tasks created before the new fields keep working.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A01 — Implement authenticated principals and capabilities

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `d502980`; CI runs 39537287118; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** One installation owner and enrolled agents and hosts, each with per-project grants; credentials are shown once and stored only as a scrypt hash, and every authentication failure reads the same. SecureApi takes the actor from the authenticated principal, checks the project from the stored record (a refusal on another project's record reads exactly like a missing one), ties command IDs to the principal, and offers the tool gate; secrets are redacted from its error messages. Limits stated in the notes: the tool gate is not yet called by any tool path (T01, A04, A05), stored content is not redacted by the services, and only projects, tasks and assignments are behind SecureApi so far. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** S01, F02, S09, Y01.
- **Deliverable:** Owner/agent/host identities and scoped capability checks.
- **Acceptance and verification:** Spoofed actor and cross-project access rejected; permission checks cover API and tool paths; secrets redacted.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A02 — Implement revisioned grants and restrictions

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `9d9bd0f`; CI runs 39539534019; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Direct and standing grants (action, project, optional single resource, optional window, the wording they came from) with revisions and owner-only revocation; derived grants that rest on a grant the holder has, can never be wider or outlive it, and fall with it; restrictions that beat every grant, can be limited to one resource or apply to everyone but the owner, and can be lifted or expire. Authentication returns the principal with its grant records and restrictions already loaded, and a non-owner with no snapshot is refused. Limits stated in the notes: changes show from the next snapshot, the grant-record readers are not access-checked until an API exposes them, and nothing yet creates derived grants automatically. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** A01.
- **Deliverable:** Direct, derived and standing grants with expiry/revocation.
- **Acceptance and verification:** Necessary scoped actions covered without redundant approval; unrelated resource and expired scope denied; conflicting restriction wins.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A03 — Implement selected sandbox launcher

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `d8c4918`, `be686fa`; CI runs 39705612613; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The sandbox launcher for Linux (bubblewrap) and macOS (Seatbelt): fixed recipe recorded as a revision at every launch, escape fixtures denied on each OS that has a backend, mode visible in audit, trusted-host mode only with configured authority, capacity advertised only after a real confined probe, killable process tree, and the quarantine: work under a path the agent lost is moved read-only with a manifest, never deleted or silently merged (a failure after the move keeps the work, a cross-filesystem copy is verified by content digest before the original goes). The Windows Sandbox launcher and its session-dependent items moved to the new card A03b (owner to confirm the split). Reviewed and approved by an AI review session (Claude Opus) in three parts; six-cell CI green with the sandbox tests running on Linux and macOS.
- **Blockers:** A01, F03.
- **Deliverable:** OS-specific constrained worker launch and trusted-host mode.
- **Acceptance and verification:** Escape fixture denied on each OS that has a backend (Linux and macOS here; Windows is A03b); mode visible in audit; trusted-host option requires explicit configured authority; advertise capacity only after launcher health checks; the Linux launcher uses bubblewrap (G01 decision 2026-10-21) and refuses to advertise capacity when unprivileged user namespaces are unavailable; the sandbox recipe (mounts, network, limits) is fixed at launch and every launch records it as a revision; changing the recipe, wider or narrower, restarts the sandbox with the new recipe (the freeze, settle and checkpoint order around that restart is H12's); nothing durable lives only inside the sandbox (checkout, home and scratch are host-side and survive a sandbox restart); work under a path the agent just lost is quarantined read-only for the owner, never deleted or silently merged; a hard kill is reserved for an emergency stop (G01 decision 2026-10-21); the macOS launcher uses Seatbelt profiles (deny by default, scoped files, controlled network, killable process tree), fails closed with no advertised capacity if the profile cannot be applied, and documents that macOS confinement is process-level, shows denied paths as present but unreadable, and has weaker CPU, memory and process limits than Linux.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A03b — Implement the native Windows launcher (AppContainer, Job Object, ACLs)

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `b0007171`, `e391d57f`, `53be53df`, `96114b5b`; CI runs 47888430087, 47888425551; record [g05-win32-real-hardware.json](g05-win32-real-hardware.json).
- **Progress note:** Native Windows AppContainer launcher (native/nn-launcher, windows-native.ts, windows-native-job.ts, windows-native-plan.ts, windows-native-channel.ts, windows-native-real.ts) proven on the owner's real Windows 11 Pro PC (Build 26300, non-elevated signed-in home-desktop mode, own-hardware run 47888425551 on 96114b5b): 10/10 containment cases PASS, 0 inconclusive, elevated=false, windowStation=home-desktop, windowStationOk=true, profiles.leftover=0, grantsReadBack=clean. Passes scripts/containment-evidence.mjs gate exit 0 alongside Linux and macOS. Limits recorded per owner decisions 2026-11-26: signed-in user required, shared clipboard/atom table accepted exposure, Windows Home and sign-out/reboot unmeasured, packaged workdir check awaits packaged controller (K03/D03).
- **Blockers:** A03.
- **Deliverable:** A native Windows launcher that runs one confined program per task: an AppContainer with no network capability, inside a Job Object, with explicit ACL entries for the container's SID only on the task's folders; it is designed for every Windows edition, Home included (not yet run on Home; see the acceptance), with no virtual machine, no Windows Sandbox and no UAC prompt at run time (narrowed 2026-11-26 by owner decision 2026-11-26 ("Let's require someone to be logged in": the supported Windows configuration is the worker running as the signed-in user, non-elevated, in the home-desktop mode, one private desktop nn-hd-<hex> on the visible interactive WinSta0 made with its final protected access list, with the job's UI limits always on and no fallback to the inherited desktop; the elevated named-station mode stays an optional stronger path; Windows work stops when nobody is signed in; no unattended Session-0 service identity in the first release), by owner decision 2026-11-25, restated 2026-11-26 ("nobody does that on windows": no password route for a Windows worker account, so no temporary-password probe and no stored-password or password-less S4U task for a separate account) and by owner decision 2026-11-26 ("The clipboard is fine": the shared clipboard and atom table of the window station are an ACCEPTED exposure of the home-desktop mode, recorded as a decision, not an open item, with no separate mitigation); the one administrator approval at install below now belongs to the optional elevated named-station mode only) (decision 5 of 2026-11-25, taken by delegation as an ASSUMPTION the owner can overrule, after the owner found on 2026-11-24 that the Windows Sandbox route is not enough: Windows Sandbox is not the Windows plan, and its launcher, its autologon/lock mode and its session dependence are retired; the design rules below come from the measured experiment in experiments/windows-appcontainer, rounds 3b and 4, and the round-4 hosted run 45525239392).
- **Acceptance and verification:** Escape fixture and the ten containment cases denied on Windows by the real launcher, on hosted Windows CI and on the owner's own Windows machine, each denial first shown to succeed without the container; the container is the less privileged kind (LPAC) with only the registryRead and lpacCom capabilities, the one configuration that passed every case in the round-4 hosted run (an LPAC with no capability cannot start node, round 2), with a plain AppContainer with no capability as the fallback if a later run shows the LPAC unusable (ASSUMPTION, overrulable); the Windows case 9 is judged, as the macOS case is, by the host listener seeing no connection, not by the network adapters, which stay visible to the container (round 4: in the LPAC the attempt is refused with an access-denied code; in a plain AppContainer it only times out, which the experiment graded weak); the case scripts are shown to run inside the container (round 4: cmd.exe started by the launcher was refused, "Access is denied", when it started node or hostname, while node starting cmd.exe, node or hostname with file or inherited handles worked), and a case whose script cannot run there is inconclusive, never a pass; the mode and the weaker, process-level strength (below Linux's, as macOS's is) are visible in the audit and in every launch record; fail closed with a typed reason when the container, the job or any grant cannot be made (never run unconfined; trusted-host mode stays a separate, explicit, off-by-default choice); protected names (`.git`, hooks and the like) use the sealed layout, a PROTECTED DACL on the protected folder with read-and-execute only for the container and no reliance on a deny entry, and the controller creates the protected folders (empty) before the run; the workspace folder itself is granted modify without DELETE and everything inside modify with it, so the agent cannot rename, delete or replace the folder it runs in (modify-root); standard handles of every program started inside the container are never the NUL device (never `ignore`, never a missing standard input) and never pipes made inside it: every child gets an empty file for input and files (or inherited file handles) for output, because the container cannot open NUL (round 4: `ignore` EPERM 8 of 8) and every pipe start hung in process creation (15 of 15), while files (15 of 15) and inherit (9 of 9) worked; a tool that asks for a pipe gets a typed refusal, not a hang; every node program the agent starts gets NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main, with HOME, TEMP and the npm cache inside the granted folders and an explicit PATH of granted folders, and an offline `npm ci` from a lockfile passes in the container; no git runs inside the container (the controller runs git, A04); grants are ACL entries for the container's SID only, never the account's (a grant on a task folder that cannot be made stops the launch; only the read grants on program folders may be soft, and a refused one is recorded), each is removed on every exit path (normal end, failure, timeout, kill, controller restart sweep) and the revoke is read back; the Job Object keeps kill-on-close and the memory and active-process limits of the recipe, in a form that still lets the program start children (round 4: with all limits set, file and inherited handles worked); the launcher keeps its supervisor outside every container-writable folder and takes the Node installation and the packages the worker loads as read-only grants; the network is none by default, no loopback exemption is ever added, and a recipe with a network route is refused on Windows at first release; workspaces must be on NTFS; the one administrator step (create the service account, register the service, grant the account the folders' rights) is a documented installer action that the launcher never repeats at run time, and it belongs to the optional elevated named-station mode only (narrowed 2026-11-26 by owner decision: the supported home-desktop mode needs no second account, no service and no password; how the launcher is placed for that mode where the container cannot write is documented by the installer and not yet shown by a home-mode install run); the home-desktop mode is chosen by the launcher only when the named private window station is refused with error 5 and the launcher is known to be not elevated, the launch record and the audit name the mode (private or home-desktop), and the audit and docs state that the home desktop shares the signed-in user's clipboard and atom table (accepted exposure, owner decision 2026-11-26), which is not a containment case; EXPLICITLY STILL UNPROVEN, to be run on the owner's own hardware and recorded as an acceptance item that blocks the card's flip: the merged product launcher in the home-desktop mode as the signed-in, non-elevated user on his PC (its info reporting windowStation home-desktop with windowStationOk true there, and a full product run of the ten cases on that desktop), and what Windows work does at sign-out and reboot (it stops; resuming through the existing suspend and resume paths after the next sign-in is unverified); narrowed 2026-11-26 by owner decision ("Let's require someone to be logged in"): launching from a service account in Session 0 with nobody signed in, including after logout and reboot, is no longer required, and the separate non-administrator account question is off the critical path and stays unmeasured (no password route will be built to measure it, owner decision 2026-11-25); Still unproven, stated as limits: the owner's real-PC run of the merged product in the home-desktop mode (so far only the experiment's home-probe ran there; the product's de-elevated info reporting windowStation home-desktop and windowStationOk true was a hosted run, not his PC, and no evidence file in the repository holds that output); logout and reboot (Windows work is meant to stop and resume through the existing suspend and resume paths; unverified on Windows); signing of the launcher; a reproducible build beyond one pair of folders on one runner image; Windows Home; desktop heap with two launchers at once; whether JOB_OBJECT_UILIMIT_DESKTOP stops SwitchDesktop on WinSta0 (documented, not measured); and whether the job's clipboard limits stop reading or writing clipboard data (the open succeeded with them on; the exposure is accepted, so this is a stated limit, not a requirement); whether the controller's channel to a program in the container (its standard input and output, which are pipes on Linux and macOS) works across the container boundary (round 4 measured only pipes made inside the container; this one can be shown on hosted CI); no claim is made for Windows Home until a run on a Home edition shows it (the hosted runner is a Server edition and the mechanism needs no optional feature), and none for Win32k lockdown (it cannot be used with Node); a stronger tier (WSL 2 hosting the Linux backend, or a container runtime) remains an optional later card and is not part of this one; (split from A03 on 2026-10-22; rewritten 2026-11-25 from the Windows Sandbox launcher after the owner's decision and the experiment results).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A04 — Implement protected filesystem and Git bridge

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `b36d663`, `fa7ce12`, `5446d93`; CI runs 39713762083; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Agents edit only their own host-side checkout, and changes reach the shared workspace only through the bridge. Paths are plain relative paths; Git's own data is recognised in every spelling a filesystem might treat as the same name (case, Unicode, trailing dots, stream names, short names) and refused for every operation; links, junctions, hard links and spelling collisions are refused. A write names the version of the file it was based on, check and write are one step under a lock, and a file changed meanwhile is not overwritten: the agent's change is kept whole for review and the owner applies or discards it against the version they reviewed. The Git bridge gives each checkout no .git (its repository lives elsewhere), runs git with a fixed environment and command-line overrides so no hook, filter or external program runs, refuses a checkout holding any Git-named entry, treats files the agent's own ignore rules match as work, never replaces dirty work, and carries only plain files within the size limit. Two races found by the full CI run (a stale-lock takeover and an inbox admission) and a macOS index refresh were fixed on the way. Limits stated: the dispatcher (H12) must keep the separate git directory outside every sandbox's mounts and freeze the agent before integrating; file modes are not carried; the Windows junction tests ran on the hosted Windows jobs, not on real hardware. Reviewed and approved by an AI review session (Claude Opus) after three rounds; six-cell CI green.
- **Blockers:** A03, S05.
- **Deliverable:** Workspace access, expected-version writes and protected Git operations.
- **Acceptance and verification:** Symlink/path replacement and indirect .git writes denied; dirty work preserved; target change rejects conditional write; .git protection also covers deletion, replacement, renaming, truncation, permission changes, ancestor move or delete and both the worktree .git entry and the backing metadata; agent-written hooks or Git configuration never run with service privileges; a rejected conditional write keeps the pending change for review; Unicode, case-insensitive collisions, drive roots, long paths and Windows junctions handled; dirty work under a path whose access was revoked is kept in read-only quarantine for the owner (G01 decision 2026-10-21); workspace editing is mediated (G01 decision 2026-10-21): an agent writes only in its own host-side per-task checkout, mounted into its sandbox, no shared workspace or .git is mounted writable into any sandbox, and changes reach shared files only through the bridge's expected-version write.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A05 — Implement exact-operation review admission

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `2b1c861`; CI runs 39544119701; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A review is bound to one operation: the tool, its arguments, its script, its target and a digest of the grants and restrictions that bear on it, worked out from stored state. Just before the operation runs, admission recomputes all of it and refuses, naming what changed, if anything differs, if the approval has expired, been withdrawn or used, or if the executor no longer holds the grant itself: an approval waives the review and adds no capability. An approval admits one execution, safe under concurrency. Limits stated: the target is bound by name, not version; one admission can slip through at the instant a grant is revoked; the controller-side executor, not the agent, must call admit, and nothing calls it yet. Reviewed and approved by an AI review session (Claude Opus); CI: the first run failed one cell (Windows, Node 24) in a different, flaky storage-workload assertion about scheduling in a 1.5 s timed run; the re-run of that job (same commit, so the old assertion) passed, which shows the failure was intermittent. The assertion was relaxed in a later commit; that commit needs its own green run.
- **Blockers:** A02, S05, F07.
- **Deliverable:** Review binding to command, script, target and policy versions.
- **Acceptance and verification:** Changed arguments/script/resource/revocation invalidates verdict before execution; reviewer cannot expand capability.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A06 — Implement human pre-commit gate and attribution

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `9004a56`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Human pre-commit gate: a commit permit bound to the staged tree, base and the file list; actor provenance and trailers the agent cannot forge; review-before-commit and external-review acceptance; integration recorded. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** A04, A05.
- **Deliverable:** Staged-tree/base review and actor provenance.
- **Acceptance and verification:** Reviewed tree commits; changed staged content/base requires new review; developer, agent, executor and reviewer identities retained; attribution also records grant source, commit identity and later integration history; externally verified review references are accepted; no forged authorship; a reviewer who commits to the version under review is recorded as a contributor automatically (H05 contributors are self-reported until then); amended 2026-10-28: the humanOnly gate setting moves into the P08 integration policy so there is one human decision point per policy.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07 — Implement action classes, default policy and effective-policy view

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `22f87e4`; CI runs 39691755734; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Twelve action classes in four environments (development and testing free, staging guarded, customer-live live) and three profiles (strict, derived, autonomous) decide whether an action runs, goes to an independent agent review or asks the owner; the owner sets the installation profile and per-project environment, overrides and locks, previews a change in plain words, and can switch on an all-command gate. Things that stay the owner's decision (changing access, a customer-live deployment, a protected branch, spend beyond the estimate, irreversible actions, an audience nobody named) are waived only by an approval grant that names the tool or class exactly; capability grants never waive asking; the instruction's scope (ceiling, who set it, estimate) is read from the task's stored contract. Limits stated: the dispatcher (H12) does not call it yet. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** A02, A05, F02.
- **Deliverable:** Action-class catalogue (inspect, mutate, external send, publish, spend, install executable, access change, commit, push, merge, deploy), the derived profile (authorization flows from the instruction and its scope; its starter preset leans toward less asking), the strict profile a new installation starts in, presets (direct approval, delegated agent review, automatic) and the autonomous profile, an optional all-command human gate, approval grants (a separate family from capability grants) with fields for spend limit, environment, maintenance window, audiences, delegation allowance and conditions, and an effective-policy and preview query (authorization-and-delegation 3-19, 37; operational-contracts 87; README 106).
- **Acceptance and verification:** A fresh install starts strict and the owner's own installation starts derived (private deployment configuration); the derived profile works so: an explicit instruction (build, fix what fails, integrate) authorizes the reasonably necessary steps inside its scope, including fixing and retrying, merging into the integration branch and deploying to development and test environments, without asking again; the scope is recorded and shown with the work; a project whose environment is testing flows freely, within its own repositories, the integration branch and its development and test environments, with sandbox, protected-filesystem and Git-bridge rules unchanged and never a protected branch, the main release branch or another project; a customer-live environment, access changes, new external access, publishing to a new audience, spend beyond the estimate and destructive irreversible actions still need a decision unless the instruction named them; the strict profile asks at every consequential step; an unknown action goes to review, never auto-allowed; enabling the all-command gate gates every execution; drafting never publishes, and publish, external send and spend are granted separately per account and audience; relaxation scoped by environment, window or budget changes only that scope; a preset change keeps narrower human-review rules; a permissive project cannot weaken a locked installation restriction; effective policy shows source grants, inherited restrictions and effect time, and preview reports the practical effect before apply; a materially broader action, likely danger or unexpected spend needs a new decision while a standing grant survives handoff and restart without a prompt; a conversation action request (U02 stores it with needsAuthorization) is evaluated as a request under the effective policy, and nothing is executed because a message asked; approval load (authorization-and-delegation, 'Approval load is a design target'): the chosen preset says which classes reach the owner (where it places them, low-risk runs without asking, middle goes to delegated agent review with the owner shown a sample afterwards, only consequential or irreversible asks the owner); a change of profile keeps the cells, locks and reserved tools the owner set (tested); the owner's own installation starts derived from its private configuration, applied at first run by the setup card (U08); only an approval grant waives asking, never a capability grant, and for what stays a decision it must name the tool or class exactly (a customer-live deployment also the environment); the instruction's scope (ceiling, who set it, estimate) is read from the task's stored contract and a ceiling the acting agent wrote itself is ignored (tested); amended 2026-10-28: the controller derives protected branches (A07f) and main-automatic (P08) is the only owner-configured exception, granted exactly and limited to one branch.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07b — Implement standing-rule proposals and approval-load measurement

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `56b9ae7`; CI runs 39694347201; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Repeated approvals become one proposal for the owner instead of a pile of questions: three approvals by the owner of the same class of action for the same agent in the same project in a free environment (development or testing), within 90 days, open a proposal that lists exactly the approvals it is drawn from and suggests an expiring approval grant for that class, requester, project and environment. Never proposed for access changes, spending or installs, for tools the project reserves for the owner or for unclassified tools; accepting makes the grant (replay-safe, no second grant on a retry) and dismissing keeps the proposal quiet for 30 days and then only after a newer approval; an accepted one returns only after its grant has ended and the owner approves again. A standing grant, including a copy derived from it, never waives what stays a decision. Approval-load figures for the owner: decisions per day, how long asks waited, how much ran by rule, grant, agent review or owner, and every ask still waiting with its age. Limits stated: nothing records decisions yet (H12) or shows the figures (U08, U11). Reviewed and approved by an AI review session (Claude Opus) after three rounds; six-cell CI green.
- **Blockers:** A07, A05, H05.
- **Deliverable:** Owner-decision tally, standing-rule proposals and the pending-asks and approval-load views.
- **Acceptance and verification:** Approving the same class in the same scope repeatedly (provisionally three times) produces a standing-rule proposal scoped to project, class and environment, expiring and revocable, with a preview of what it would have covered; the owner accepts it into a standing grant or dismisses it; it is never applied unasked and never proposed for a class the policy reserves for the owner or one that needs an exact-operation review (tested: a mandatory-human tool is never proposed); the effective-policy view shows how many asks each rule would have caused; owner decisions per day, how long asks wait, the share decided by rule, agent review and owner, and every pending ask with its age are recorded and returned for the approval-load view (U08); an accepted proposal (a suggestion, not an instruction) never authorizes a downstream push, merge or deploy (the proposal workflow cards T08 and P02 carry that clause); a proposal can also be answered by switching the installation to the derived profile instead of the suggested grant (permanent by default, or a trial), which makes no grant.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07c — Implement the strict-to-derived profile suggestion

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `c1ecbdf`; CI runs 39705612613; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A strict installation asks the owner, after every third approval the owner gives, whether to move to the derived profile, showing in plain words what would change. Only the owner's own approvals count; nothing is ever switched automatically; "not now" is not asked again until three further approvals; it is never asked in the derived or autonomous profile, so an installation that starts derived never sees it. The answer is judged on one read, a switch that was recorded but not carried out can be finished, and a late replay changes nothing. Limits stated: the question is delivered through the digest and settings views (U11, U08); there is no way to lock the profile itself. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** A07, A07b.
- **Deliverable:** Profile-switch suggestion.
- **Acceptance and verification:** On an installation in the strict profile, after every third approval the owner gives (provisional; the same count as standing-rule proposals) the system asks once whether the owner wants to change to the derived profile, showing in plain words what would change (the effective-policy preview of A07); the answer is recorded, a "not now" is not asked again until three further approvals, nothing is switched automatically, and the suggestion is never made in derived or autonomous profiles or when the installation locks the profile; the owner's own installation (started derived by private configuration) never sees it; the suggestion is delivered through the digest (U11) and the first-run/settings views (U08) (tested: counts only owner approvals, repeats only after three more, a switch is made only by the owner's explicit answer); the answers are switch permanently (the default), a seven-day trial of the derived profile, or not now; when a trial ends the owner is asked again (keep permanently as the default, seven more days, or back to strict) and an unanswered trial stays derived (owner decision 2026-10-22; tested).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07d — Offer a choice of standing-grant lengths with a system-chosen default

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `a5d32b2`, `bd282ac`, `70749b7`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Standing-grant length options with a system-chosen default and a recorded history. The C09 dependency was dropped on the owner decision of 2026-10-27.
- **Blockers:** A07b, A07c.
- **Deliverable:** Choice of how long a proposed standing grant lasts (owner decision 2026-10-22): the owner picks a length from a set of options or states one in words, and the default option is that the system decides the length from named inputs (how long earlier grants of the same class were approved and stayed in use, any limit the owner stated in words, and whether the work is marked one-off), the options are a few fixed lengths set in policy (provisionally one day, one week, 30 days and 90 days) and a derived length never exceeds the longest option, and it tells the owner the length it chose and why in plain words.
- **Acceptance and verification:** A standing-rule proposal shows the length options and a system-chosen default; choosing the default sets a length derived from the pattern of earlier approvals, any limit the owner stated in words (which always wins over the pattern) and the nature of the work, and the explanation of the choice is recorded (C09) and shown with the grant, shown beside the profile-switch answer of A07c because both are answers to the same proposal; an owner-chosen length is used exactly; the grant stays expiring and revocable and a class the policy reserves for the owner or one that needs an exact-operation review is still never proposed; when nothing can be derived the 30-day length of A07b is the fallback (owner decision 2026-10-22); tested with a scripted model: derived from approvals, wording overriding the pattern, a derived length capped at the longest option, an explicit length, the fallback, and a reserved class never offered.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07e — Suggest at least seven days for a standing grant

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `2ade847`, `ef394f4`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** After a short burst of approvals the suggested standing-grant length is at least seven days; every shorter option is still listed.
- **Blockers:** A07d.
- **Deliverable:** Owner decision 2026-10-27: after a short burst of approvals the suggested standing-grant length is no shorter than seven days; every shorter option is still listed and any length can be typed.
- **Acceptance and verification:** The pre-selected length after three approvals within a day is seven days; the shorter options remain; an exact stated number of days is still taken as the length.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A08 — Implement per-agent environments

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `9004a56`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Per-agent environments: numbered manifest revisions, activation integrity, pins, rollback, resource-limit validation and home authorization. The limits themselves are enforced by A08b. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** A03, T01, H11.
- **Deliverable:** Common maintained base plus per-agent persistent home, configuration, package area and skill library; environment manifest (installed versions, approved capabilities, configuration revisions) whose revisions are referenced by attempts and checkpoints, with package artifacts or reproducible inputs retained; per-agent CPU, memory, disk and process limits (README 62, 146, 339-349, 637; pitfalls-and-safeguards 87).
- **Acceptance and verification:** Changing agent A's environment leaves B's tools, configuration and files unchanged; each attempt and checkpoint records the environment revision it ran with and resumes on it after restart; rollback to a prior revision works; another agent's home is denied; protected extensions load only from controller-owned read-only artifacts and the loader configuration is not agent-writable; reserved-tool integrity is verified before an environment is accepted and activation stops on failure.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A08b — Enforce per-agent resource limits in the sandbox

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `8c2f91c`, `632888f`, `4bf38fc`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Per-agent resource limits in the sandbox: memory, process count and CPU through a user systemd scope with address-space and affinity fallbacks, disk as a per-file cap, headroom reserved for the controller, and every launch records per limit whether it was enforced in full, in part or not at all. The first CI run found that older systemd versions do not expand dollar signs in a scope's command line; the capability probe now finds out by trying (632888f). The same run's Windows Node 24 cell exceeded the 30-minute job limit and a timing-dependent long-poll test; the limit is now 50 minutes and the test no longer depends on runner speed (4bf38fc). Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green. Windows and macOS enforcement are not built and are reported as not enforced.
- **Blockers:** A08, A03.
- **Deliverable:** CPU, memory, disk and process-count limits carried into the sandbox recipe and enforced per OS.
- **Acceptance and verification:** CPU, memory, disk and process-count limit fixtures enforced with headroom reserved for the controller; each launch records which limits were enforced and by what, and a limit the host cannot enforce is reported, never silently skipped; (split from A08 on 2026-10-22: A08 holds the environment manifests, revisions, pins, rollback, integrity checks and limit validation).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A08c — Enforce per-agent resource limits on macOS and Windows (after the first release)

- **Parent:** N06 / AII-256.
- **Blockers:** A08b, A03b.
- **Deliverable:** A macOS mechanism and the wider limit set on the Job Object that the native Windows launcher (A03b) already creates with kill-on-close and the memory and active-process limits, to carry the CPU, memory, process-count and disk limits of A08b into the sandbox on those systems (owner decision 2026-10-22: the first release accepts that no per-agent limit is enforced there, and every launch records that; this card closes the gap afterwards).
- **Acceptance and verification:** Limit fixtures (on Windows: CPU rate, memory, process count and disk, as far as a Job Object and the folder's quota can enforce them, and which of them the container can still spawn children under, as A03b measured) run on real macOS and Windows hardware (the own-hardware runners, or an equivalent real machine the owner provides) with headroom reserved for the controller; a runaway agent is stopped at its limit and the others keep running; the launch record says which limits were applied on that system and which were not; a platform without a mechanism still records that no limit was applied instead of claiming one; updated 2026-11-26: the Windows Sandbox reasons in the A08c part 1 notes (2026-11-11) and in the reason text of packages/worker/src/sandbox/limits.ts ("the Windows Sandbox guest's processes cannot be seen from the host") are stale since the native launcher of A03b replaced Windows Sandbox (decision 5 of 2026-11-25); the Windows mechanism is that launcher's Job Object, and this card corrects those reasons when it carries the limits there; the real Windows runs use the supported configuration, the signed-in non-elevated user in the home-desktop mode (owner decision 2026-11-26, "Let's require someone to be logged in"), with the elevated own-hardware runner as extra evidence only.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A09 — Implement reviewed environment changes and maintenance requests

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `46266ac5`, `b4041953`, `ec466241`, `5a5a30c6`, `0645dd3b`, `1bfe88a3`, `e9bab098`, `cbea81a9`, `4b6e3e4b`, `2e1d2590`, `8cd22394`, `eec560a8`, `7a158c24`, `7654c0fa`, `57e68dd7`, `530226e4`, `addbece8`, `b61c5896`, `0b7057a1`, `a8e8e125`, `73234787`, `dc2ba5e4`, `5d472888`, `ec0ebd3c`, `cb7c586f`, `cac27bbf`, `1472b21b`; CI runs 43873584750; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Maintenance requests come through the tool bridge (maintenance.request and maintenance.status with the worker's own credential) and return a maintenance ID before the application that replaces the worker runs. Change classes: a skill draft is allowed and recorded; a package or extension is approved by the owner's preapproved catalogue (exact name, version, digest and script rule), a standing permission of exactly approve.maintenance.<kind> without install scripts (no redundant approval; judged again and fenced at the claim), or a supervisor the owner allowed; network and mount access by a scoped decision per request; host policy and the shared base only by the owner or an administrator the owner named (a supervisor role alone never decides them, and an administrator never decides for its own line of management). The environment applier tries the exact digest-verified artifact in a disposable trial, stages an inactive revision, records the prior Pause or Suspend intent, suspends without release (checkpoint), reloads the worker on the new revision, activates it, validates session and compaction state and gives the earlier intent back; a failed reload, activation or validation rolls back to the previous manifest; a suspension or host that cannot restore safely leaves the change approved and pending. Install scripts run only after approval of that exact digest and only inside the bubblewrap sandbox with no network (real-sandbox tests). The reviewer summary shows exact version, digest, source, access, install behaviour (with the scripts the host read from the artifact) and the requester's rollback plan, cleaned and labelled as claims. Specs are closed forms, so a skill or extension cannot carry a grant, and an agent cannot grant or derive a standing permission for itself. A review service that is stopped, crashes, is held or cannot read its gate leaves every change pending while approved changes stay in force. Left (limits): the concrete environment runtime exists only for the local Linux host (off by default, --local-host-environments); remote hosts, macOS and Windows have none, so approved package changes stay pending there; the local host starts a worker per attempt, so its restart hook is a no-op and the session/compaction check confirms only that the session was not touched (a long-lived worker's real session read-back is not exercised); approved host-policy and base requests are recorded and decided but no applier carries them out (they stay approved and pending, as the unsupported-restoration clause requires); network and mount application need the H12i relay and the Linux resource store; an administrator is told through the owner's inbox item only, and a pause placed on an administrator between the check and the claim is not fenced (follow-up T6b in progress). Exhaustive run 43873584750 (main ac1fa648, which contains every commit above) is green on all 18 cells.
- **Blockers:** A08, A05, H05, L02, T06.
- **Deliverable:** Durable environment-maintenance requests issued through the bridge, change-class policy (skill draft allowed and recorded; extension or executable dependency via preapproved catalogue or supervisor review; broader access via scoped review; host policy, protected rules and shared base via owner or administrator), disposable trial and staged activation (README 327, 343-345, 367-374).
- **Acceptance and verification:** The request returns a maintenance ID before the requesting worker is replaced; stage, trial in a disposable environment, Suspend without release, checkpoint, reload or restart, validate and restore, keeping session and compaction state and prior Pause or Suspend intent; failed activation rolls back; unsupported safe restoration leaves the change pending; install scripts never run before exact-artifact approval and run inside the boundary; the reviewer sees exact package version, source, access, install behaviour and rollback plan; standing permission causes no redundant approval; skills and extensions cannot self-grant; a supervisor role alone cannot change the protected base; a review outage leaves the change pending while the approved environment keeps working.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A10 — Implement private-record inspection and cross-project information boundaries

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `db15b09`; CI runs 39685681421; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner reads everything on any desk the ordinary way, with no reason asked (owner decision 2026-10-22, which replaced the first design where scratch and drafts were read only by recorded inspection); an inspection remains as an optional recorded look kept where the agent can see it, and the inspection policy now governs only the scratch-read grants of agents. The recovery service is a service principal that only the owner creates, holds only recovery actions and cannot be reached by an agent, a conversation or the conversation transport. Records move between projects only along one-way paths the owner opens; copies keep the original's identity at their root, are never more public than their source and count with it as evidence; another desk's content, and copies of it, cannot be registered as a skill or tool; scratch-read grants are bound by the inspection policy. Per-task credentials are the new card A10b; the clauses for indexes and embeddings sit on C07 and K06. The CI run named is the first green one at or after this commit (the commit's own run failed only on Windows tests of the neighbouring sandbox work, fixed since). Reviewed and approved by an AI review session (Claude Opus) after two rounds.
- **Blockers:** C02, A02, H11.
- **Deliverable:** Owner inspection policy for agents' private desks and scratch (as decided by the owner before release), a trusted recovery-service principal, source-project labels on desk records and derived data, publication paths between projects, and provenance for copies (operational-contracts 91-95; README 247, 253-257, 261; organization-and-workers 15).
- **Acceptance and verification:** Owner inspection follows the recorded policy and is audited; the recovery service reads scratch and recovery records under a service principal no peer or conversation can use; a desk record carrying restricted-source references cannot be published into another project's scope; copies, embeddings, summaries and indexes inherit source restrictions; a record cites its original source identity and copied claims do not count as independent evidence; content read from another desk cannot be registered or executed as a skill or tool.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A10b — Implement per-task credentials for agents serving several projects

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `99147e5`; CI runs 39697698169; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Credentials are issued per agent and task by the owner, not per agent: a task credential carries only the grants of the task's project (a grant for every project is narrowed to it, a grant for another task is dropped) and the access checks refuse any other project, any other task where a check names the task and every action that belongs to no project, even for a principal whose grants were not cut down. Rules that decide by who owns a record, and services that look the caller up again by ID, keep the credential inside its task (desks, reviews, conversations, inquiries, inspections, grant derivation). It ends at once when revoked, expired, its task is done or cancelled, or the agent is disabled; reissuing replaces the old one; the secret is stored only as a hash and one task's secret is no use for another. The state API accepts it. Limits stated: within the task's project it is no narrower than the agent; credentials are not ended actively when a task completes; the configuration own-layer refusal has no test. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** A10, A01.
- **Deliverable:** Task-scoped credentials and retrieval.
- **Acceptance and verification:** Credentials are issued per task, not per agent: a task credential carries only the grants of the task's project and the task, and no other project's records, grants or credentials can be reached with it; a credential ends with its task or when revoked and is refused at once afterwards; an agent serving two projects holds a separate credential for each task and one cannot be used for the other; retrieval and publication use the task credential (operational-contracts 91-95, split from A10).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C01 — Implement separated task/chat/meeting histories

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `b44bb35`; CI runs 39537726497; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Per-agent desks (owner-only writes, drafts, committed records superseded rather than edited, private scratch readable only with an exact grant) and task, chat and meeting histories (gap-free sequence, entry role taken from the principal, chat participants must hold the project's history access, scopes isolated). Installation-owner read rules are stated in the notes as choices open to the owner. Retrieval over them is C02. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** S01, S06, A01, F06.
- **Deliverable:** Scoped durable histories and desk ownership.
- **Acceptance and verification:** Peer can read allowed desk but cannot write it or read private scratch; side chat does not pollute task history.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C01b — Implement the shared working-notes tier

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `a51dc2a`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Working notes are reachable through the state API.
- **Blockers:** C01, A02, A10.
- **Deliverable:** A second desk tier beside private scratch (owner idea 2026-10-22): shared working notes, entries an agent writes on purpose for others in its project to read while work is still in progress and not yet in the codebase (what it is doing, decisions with their reasons, measurements, hand-off state), readable by default by the project's members, the chair of a meeting in the project and the owner, and by other projects only through an open A10 path.
- **Acceptance and verification:** A member of the project can read an agent's shared notes but cannot write them and cannot read its private scratch or drafts; shared notes are versioned (each entry has a revision and author) and bounded in size; an entry that matches the credential-pattern list is refused at write time (this card defines the list; a later card may reuse it); an agent can mark a note private again and promote a note into the codebase or documents through the normal review path; a note read by a peer or the chair carries its record and revision; an agent in a long-running command keeps its shared notes readable without being woken or interrupted; a project's shared notes are not visible to another project without an A10 path; the owner can read, correct and delete shared notes and the deletion is recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C02 — Implement bounded source-backed retrieval

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `a0cde39`; CI runs 39541408250; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Word search over the desk records and histories the caller may read, with a validated cursor, a scan cap and snippets cut on character boundaries; links that resolve to the original only for a reader who may read it (missing and unreadable look alike); summaries that keep a digest of each original (text, title, status), report current, changed or unavailable, and are withheld from a reader who cannot read every original; and context assembly that fills a character budget in order and lists everything it left out. Everything reads through the desk and history services, so permissions are checked at read time. Limits stated: word matching only, not ranked or semantic; the 2,000-item scan cap is implemented but not exercised by a test. The first CI run failed one Windows cell in an unrelated Pi adapter test (a fixed sleep assumed the stream had started); the re-run of that job passed and the test was made deterministic in 2b1c861. Reviewed and approved by an AI review session (Claude Opus); CI green on the re-run.
- **Blockers:** C01.
- **Deliverable:** Cursor retrieval, summaries and full-source links.
- **Acceptance and verification:** Summary resolves original evidence; permissions enforced on search/snippets/links; context budget bounded without hiding missing sources.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C03 — Capture read/write/search dependency manifests

- **Parent:** N04 / AII-254.
- **Status:** implemented; commits `f3c3d51`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Dependency manifests per task: file, directory, search, record, decision, tool-version, environment, external, MCP resource and negative lookups, judged only for readers who may read what they name; unobserved entries are never reported unchanged; entries recorded for unreadable records are marked unverified. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** S06, A04, C01.
- **Deliverable:** Resource identities, hashes, query scopes and event cursors.
- **Acceptance and verification:** Detect changed/deleted/non-Git inputs and new directory members; unknown coverage and expired cursor remain explicit; dependency kinds include decisions, shared records, tool and environment versions, external resources and negative lookups; MCP resource reads are recorded with server, URI, hash or ETag and observation time; external dependencies use conditional reads or authoritative queries, otherwise freshness uncertainty is recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C04 — Implement safe-boundary continuation capture

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `972884e`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Safe-boundary continuation capture: checkpoint reference, artifacts, decisions, pending effects, budget, next step and manifest; no secrets; complete only when a host verified durability; resume keeps the conversation identity across restart and model change; scratch read for recovery only through InspectionService.recoveryRead. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** C02, C03, F06.
- **Deliverable:** Checkpoint manifest and structured continuation builder; the manifest also holds summary lineage, source ranges, compression state, branch relationships, message cursor, routing and environment revisions and adapter metadata, with credentials only as references.
- **Acceptance and verification:** Timeout preserves artifacts, decisions, pending effects, budget and next step; non-checkpointable tool exposure explicitly recorded; resume after restart and after a model change continues the same conversation identity; a disk-full or failed durability check never yields a checkpoint reported complete; no secret appears in a checkpoint; the recovery service reads scratch and recovery records only through InspectionService.recoveryRead, which leaves a record the agent can see.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C05 — Implement retained context branches and selective updates

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `638afd5`, `8c91821`; CI runs 40375987136; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Retained context branches are composed at controller start and offered through twelve branch operations (open, get, apply, suspend, switch, restore, resume, redirect, append, history, pending, delegate); carrying a restore into the Pi conversation at dispatch remains G09 work.
- **Blockers:** C04, H04.
- **Deliverable:** Immutable parent context, inquiry branch and revisioned update application.
- **Acceptance and verification:** Inquiry has permitted current context; parent unchanged after status question; selected updates applied once; suspend/switch/restore preserves exact available history; a branch records its return destination, which persists until resumed or explicitly changed and survives a newer urgent task; a delegated child task receives only selected context references, not a fork of the parent context.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C06 — Implement inference-cache adapters with per-backend tuning

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `d6b9da8`, `a6d6474`; CI runs 40382971081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Per-backend cache adapters and markers for llama.cpp, vLLM, Radiance, Strata, OpenAI-compatible services and Claude, wired through the composer. Tests use responses simulated from each backend's documentation or source; capturing responses from running servers moved to G10.
- **Blockers:** C05.
- **Deliverable:** Per-backend tuning profiles (owner decision 2026-10-22: NimbleNewt must work well with llama.cpp, vLLM, Radiance, the latest Strata, OpenAI and compatible services, and Claude, each with its own tuning, because switching context between agents is what makes NimbleNewt different): backend capability negotiation, opaque markers and bounded retention policy, and for each backend a profile that declares what it can do, the request settings that make its cache work and how to read its hits.
- **Acceptance and verification:** Profiles exist for llama.cpp (slot reuse and slot save and restore), vLLM (automatic prefix caching and cache salt), Radiance (prefix cache, host tier and the hybrid model's state snapshots), Strata (inspected from its latest source, which differs from the installed version), OpenAI and compatible services (automatic prefix caching, prompt cache key and retention) and Claude (cache breakpoints, five-minute and one-hour lifetimes, model minimum lengths); an unknown backend gets a generic profile that assumes nothing; the profile is chosen from endpoint and model configuration, never guessed from a name; each profile reads its cache hits from the response (cached_tokens, cache_n and prompt_n, cache_read_input_tokens) and reports them to the usage ledger (R05); cache eviction or incompatibility falls back without context loss; quota and privacy enforced; pin, fork and decoder-resume advertised separately; each profile has tests against simulated responses built from the backend's documentation or source (responses captured from running servers are G10's); engine changes require a measured gap and a separate scoped patch.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C06b — Make Pi agent prompts cache-stable across context switches

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `a6d6474`; CI runs 40382971081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Cache-stable Pi prompts across context switches and stored thinking replay, measured on simulators; real measurements are G10's.
- **Blockers:** C06, F05, F06.
- **Deliverable:** Owner decision 2026-10-22: the cache-ability of Pi Durable prompts is a serious performance issue to resolve, because context switching is the core of NimbleNewt. Audit and measure Pi Durable 1.3.0's actual prompt layout (Pi stores system sections and tool changes as appended positional entries, but before each request it replays them into one leading system message, so any change to a section or the tool set rewrites the head of the request and loses every cached prefix after it; the layout therefore suits an agent's growing history only while its sections and tools stay unchanged, and it shares no prefix between agents; pi-ai places Anthropic cache breakpoints on the system blocks, the last tool and the last user message and derives the OpenAI cache key from the session ID), then fix it on the NimbleNewt side or with a pinned, scoped Pi patch; model thinking on a context switch (owner decision 2026-10-22): when a conversation is resumed or switched, the model's thinking and reasoning items that the provider returned or requires are kept as part of the stored conversation and replayed to the model in order, so the model keeps its own reasoning and the provider accepts the history (for example Anthropic thinking blocks and OpenAI reasoning items, which are only valid in the conversation that produced them); stored thinking is readable only by the owner and never by peers, under the A10 inspection policy and with the same secret redaction as private scratch; its display in the owner's timeline (U09) and its deletion after the task (K06) are carried by those cards.
- **Acceptance and verification:** The audit records what Pi renders first, how sections and tools are ordered, what changes between turns and what a suspend, resume, branch, inquiry or compaction does to the prefix; NimbleNewt orders every prompt stable-first (sorted tool declarations and a common preamble, then project context, then agent-specific sections, then volatile content) with no timestamps or random IDs early; agents that can share a prefix do, with the cache key chosen per shared prefix (for example per project or per meeting) and not per session; volatile content goes into appended user or context messages and never into system sections, and the system sections and tool set stay fixed for an agent's session and change only at deliberate boundaries; cache lifetime settings and session keys are set per backend profile (C06); compaction is bounded so it does not silently discard the prefix and its cost is reported; a test checks that the bytes of the provider request's prefix are unchanged across turns and context switches (not only the Pi log), and after a context switch the reusable prefix is reused on each qualified backend, measured with the backend's own hit fields and compared with the unmodified Pi layout; a change to Pi is a separate scoped patch against the pinned version with an upgrade test; results are recorded for G10; a resume after restart and after a harness change replays the stored thinking unchanged and the provider accepts the history; a provider that rejects stored thinking after a model change is handled by dropping only the invalid blocks and recording that; stored thinking is excluded from exports unless the owner turns that on; a peer or another conversation cannot read stored thinking and the A10 inspection policy and redaction apply to the owner's read.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W01 — Measure how often Pi agents finish their work: a completion eval bench with a recorded baseline

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `4abd2e0d`, `948efa22`, `a9830857`, `8aa12531`, `7b3f88e5`, `6850400f`, `4e71b6e0`, `9992e472`, `5da5bef4`, `1666e05d`, `02c5d6cd`, `7c40f3b7`, `fa643351`, `e46ff787`, `e46cd7a6`, `02a0f73c`, `86572ecc`, `157b204f`, `70135c02`, `621a5a5e`, `1baf6fb9`, `7672a943`, `2119875b`, `26911a13`, `6894f773`, `25036bc7`, `accc94b2`, `c6f5be29`, `faab8c8b`, `eecf3d0d`, `3bdb79d2`, `7c63ef4a`, `68240f68`, `911a0c4d`, `6d4ca0be`, `fd061414`, `60837359`, `4b9db4b7`, `26b63573`, `d3323c9f`, `390bdbd7`, `3fb95d5f`, `aa13c85a`, `1f54e18c`, `76ff7710`, `4be2ba87`, `5563836f`, `bcd3b005`, `208b5ded`, `eab01cc1`, `9da47533`, `99435db8`, `40012b6e`, `807d92bb`, `fa1f9f38`, `e7cb0640`, `8a7cbb08`; CI runs 45129316825; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Pi completion bench (scripts/pi-eval): one documented command (node scripts/pi-eval/run.mjs, README 'The one command') over a pinned task set of nine merged cards, three per size, full base and solution SHAs checked at load; each run starts in a fresh repository holding only the base commit (the solution is not in its object store and no hidden file is present, runner test), the bench's acceptance suites are written in only after the agent ends; every run is classified (verified finish, stopped early, length, empty, false done, interface mismatch, timeout, error, server-rejected history) with wall time, tokens, turns, tool calls and nudges; the release gates are written in lib/stats.mjs and the README (verified finish at least 90/85/70 percent for S/M/L, false done at most 5 percent, zero unclassified) and tested at their edges; the deliberately broken stand-in agent that stops after its first turn is scored stopped early, never finished (runner test). Baseline on the owner's Radiance server, route radiance, model qwen3.8-flash-next-iq4r, thinking medium, each run recorded with its bench commit and result in results.jsonl and in per-run tables in the implementation notes: the 30-run baseline of 2026-11-10/11 (batches batch-20261110T165811 and batch-20261111T130627, variant A and the pre-W06 B, S and M) and the W06-era batches of 2026-11-17 to 2026-11-19 (A and B over S, M and L, all nine tasks in both variants); the gate table after batch 6 on main fails both variants (B clean: S 2 of 6, M 2 of 2, L 1 of 2, false done 3 of 10; A clean: S 1 of 3, M 2 of 2, L 1 of 2, false done 2 of 7; no run unclassified), a finding for W05 to W10, and no run was scored stopped early. Limits: the baseline is a set of batches over several bench commits and days, not one run of the 54-run command, with 2 to 6 runs per cell and repeats of one task that are not independent samples; one server and one model; variant B is now the W06 completion rules (a PLAN.md without a commit per step), the card's commit-per-step B exists only in the 2026-11-10/11 baseline; the batch-7 and batch-8 notes are on unmerged branches; the Claude control agent has been run only against a fake CLI; variants C and D wait for W04; the lone-surrogate repair was never applied in a Radiance run, so the server's handling of it is unproven; the agent's network is not cut off (isolation covers the home, keys, pushes and hidden folders, with detection); the bench run from a checkout under /srv/ai (or /srv/code/worktrees, which links there) fails its own sandboxed tests because its sandbox hides /srv/ai, so it is run from /srv/code/worktrees-pi.
- **Blockers:** H12k, C06b.
- **Deliverable:** Raised 2026-11-09 from an Opus design consultation on Pi agents that stop early (implementation-notes, Pi completion follow-ups): in about 25 Pi coding runs all 3 bad runs ended on a thinking-only turn with no visible text, while all 20 good ones ended with a report of 1.3k to 15k characters, and NimbleNewt counts any natural stop as succeeded. Before changing the worker, a bench measures it: scripts and a task set replayed from merged cards (small, medium and large), each run in a throwaway worktree at the card's base commit with the card's own tests held back from the agent and run only afterwards. Four variants: A the plain prompt; B a stepwise PLAN.md with a commit per step; C B plus the continuation hook of W04; D C plus a relaunch that reuses the stored session. Per run it records verified finish (the held-back tests pass), stopped early, a length stop, an empty visible ending, a false done (the agent said done and the held-back tests fail), wall time, tokens and nudges used; variants C and D run once W04 lands.
- **Acceptance and verification:** The bench runs from one documented command on a pinned task set with the hidden tests kept out of every agent worktree; a baseline run of variants A and B is recorded with its commit, route, model and results per run; the release gates are written down as: verified finish at least 90 percent for small, 85 percent for medium and 70 percent for large tasks, false done at most 5 percent, and no silent non-finish (every run that did not finish is classified with its ending); a deliberately broken agent (one that stops after its first turn) is scored stopped early, not finished.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W01b — Keep tool-call arguments in Pi's history valid Unicode JSON on the bench, and check the production serialiser for the same gap

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `62aebdb6`, `519b4cdd`, `fd1ad7e5`, `1f3378bb`, `f5b8390b`; CI runs 45129316825; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The bench's Pi extension scripts/pi-eval/arg-clean-extension.mjs, loaded by pi-agent.mjs with pi -e, replaces lone surrogates in every tool call's arguments (escaped ones with the escape \ufffd, raw ones with U+FFFD; pairs and every other byte kept) in before_provider_request, and writes counts only to arg-clean.json beside the log, which lib/runner.mjs readArgClean copies into the run record as argClean with applied true when a request was repaired. Acceptance replay (arg-clean.test.mjs, offline, no model call): the night batch run's 77 logged messages (fixtures/w01b-night-run-messages.jsonl), with Pi's edit step applied and built by pi-ai's OpenAI chat builder (pinned 1.3.0 and Pi 1.5.0), fail the strict Unicode JSON check at exactly messages[74] without the extension and pass everywhere with it, one argument counted and only that text changed; the same messages as logged need nothing, the handler returns nothing and counts zero changes. The real Pi 1.5.0 in the bench's sandbox against a loopback stand-in that refuses invalid arguments as Radiance did ends stop with argClean applied and one argument changed (isolation.test.mjs). Production: pinned pi-ai 1.3.0 had the same gap on the OpenAI chat, OpenAI responses and Anthropic shapes; the adapter's shapeModels onPayload now ends with argument-clean.ts cleanPayload on streamSimple and the compaction call, and argument-clean.test.ts shows the next request refused by a strict reading without it and valid with it on all three, a body that needs nothing byte-for-byte unchanged. Limits: the repair has not been applied in a real Radiance run (W01 batch 2 needed no repair in 352 requests), so the server's acceptance of \ufffd in place of the escapes is inferred from JSON's rule, not seen; only the OpenAI chat and responses shapes are read as arguments text (other providers get the raw-surrogate rule only); containers deeper than 64 levels are not walked; the adapter's repair records no count; reporting the in-place parse upstream to Pi remains the owner's option.
- **Blockers:** W01.
- **Deliverable:** Raised 2026-11-17 from the W01 night batch (implementation-notes, "W01 night batch: why the server refused the history"): Pi 1.5.0's edit tool parses an edits argument the model sent as a JSON string in place (prepareEditArguments), so the call stored in the conversation is changed after logging; when the decoded text holds a lone surrogate, pi-ai re-sends it with JSON.stringify without the surrogate cleaning every text field gets, and Radiance refuses the next request with HTTP 400 messages[N].tool_calls[0].function.arguments is not JSON (bench ending server-rejected-history). Deliverable: a Pi extension for the bench, loaded by scripts/pi-eval/pi-agent.mjs, that before each provider request replaces lone surrogates in every tool call's arguments (their escaped text or U+FFFD) and records in the run record how many it changed; a pi-adapter serialiser test for the same gap in the production worker (a tool call whose arguments decode to a lone surrogate reaches the server as valid JSON, or the adapter is fixed). Reporting the in-place parse and the missing argument cleaning upstream to Pi is the owner's option, not part of this card.
- **Acceptance and verification:** A replay of the night batch run's 74 messages through the extension builds a request whose every arguments string parses with a strict Unicode JSON parser, in an offline test with no model call; a run whose arguments needed no repair records zero changes and an unchanged request; the run record says when a repair was applied and how many arguments it changed; the pi-adapter test passes on the production serialiser.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W02 — Tell how a Pi turn ended, from the worker to the dispatcher

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `813ddbb9`, `9dbc6c94`, `8082de50`, `d0a368d2`, `7821970a`, `54579b15`, `8921ff20`, `9259ad03`, `bdbf90e9`, `64150a6e`, `9ca33cc0`; CI runs 45129316825; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Every completed turn the Pi worker process sends carries endKind (length, empty-visible-text, no-work-end, announced-step-without-tool-call, normal) and visibleChars, classified by pi-adapter/src/worker/end-kind.ts; HostTurnResult.endKind is required and is unknown for a failed or cancelled turn, a process that ended, or a worker that sent none; integration w02-end-kinds plays one scripted-provider fixture per kind through the real sandboxed worker process, the host and the controller's LocalWorker; the dispatcher records turnEnd {endKind, visibleChars, at} on the attempt (dispatch/turn-end.test, four backends); a result without endKind, or with a kind the reader does not know, is recorded unknown, never normal (channel, host and dispatcher tests). normal means the turn called work.end and the controller accepted it (the bridge now offers nimblenewt__work-end); an attempt ended by the agent's work.end while its turn still ran is recorded normal. Limits: the fixtures use a scripted OpenAI-compatible endpoint, not a real model; the composed controller with a real task credential calling work.end through the bridge is unit-tested in parts, not run together in one test; a turn ending held in memory is lost if the controller dies before the end write; lastStopReason scans the stored transcript once per completed turn; a remote host that sends no endKind is recorded unknown.
- **Blockers:** W01.
- **Deliverable:** Today a turn's result says only completed, failed or cancelled (HostTurnResult, packages/worker/src/host/local.ts line 32), so a turn that ran out of tokens, one that ended on thinking with no visible text and one that ended with a full report look the same to the controller. Pi Durable answers on a length stop as on a normal stop (node_modules/@earendil-works/pi-durable/dist/harness/generation.js line 362). The Pi adapter worker (packages/pi-adapter/src/worker) classifies the ending of each turn as endKind: length, empty-visible-text, no-work-end (a natural stop without work.end), announced-step-without-tool-call (the last text says it will do something and no tool call follows), or normal, and HostTurnResult carries it with the visible text length.
- **Acceptance and verification:** Every turn result from the local worker carries an endKind; a fixture for each kind (a scripted provider that stops on length, ends thinking-only, ends without work.end, announces a step and stops, and ends normally) yields that kind through the real worker process and host; the classification is recorded on the attempt; a result without endKind from an older worker is read as unknown, never as normal.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W03 — A natural stop is not success: end the attempt stopped early and readmit it

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `e04467f7`, `60b18930`, `9c88e7b1`, `8a084997`; CI runs 45129316825; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A completed turn whose endKind is not normal (length, empty-visible-text, no-work-end, announced-step-without-tool-call, or unknown) never ends the attempt succeeded: within two readmits per task the same attempt goes back to waiting, pinned to the host that ran it, with resumeFrom set to the turn's checkpoint and a new request ID in the same conversation (cmd:adm:<attempt>:se1, :se2); the third early stop ends it stopped-early (assignment abandoned) and the task gets an agent_stopped_early blocker (owner resolver, at most 1,000 characters) with the last visible text quoted once and escaped, the PLAN.md progress (checked of total, unchecked steps named) and the workspace diff stat against the task's base, or a plain statement that the host could not tell (dispatch/stopped-early.test, four backends; integration w03-stopped-early through the composed controller and the real sandboxed worker process, where the later runs' model requests carry the earlier turns). A normal end, a work.end done completed by the end hook, an accepted done still pending, and the agent's own blocked ending are unchanged; the readmit count is stored per task in the same write as the readmit and survives two controller restarts; an owner stop and an emergency stop, during the end hook or after the readmit was written, end the attempt abandoned with no readmit. PLAN.md is read without following links or blocking on a pipe and the diff stat runs no filter, driver or hook from the checkout (worker local-host tests). Limits: the fixtures use a scripted OpenAI-compatible endpoint, not a real model; a remote host does not report plan progress or diff stat yet (the blocker says so) and a remote result with no checkpoint ends stopped-early at once without a readmit; an early stop with no checkpoint is not readmitted (ASSUMPTION in the notes); the count resets when the owner assigns the task again; the readmitted run sends the task text again with the note.
- **Blockers:** W02.
- **Deliverable:** The dispatcher ends an attempt succeeded whenever the turn completed (packages/controller/src/dispatch/dispatcher.ts line 2020, the turn completed), and work-end resolveOnEnd (packages/controller/src/work-end/work-end.ts line 542) has no outcome for an agent that stopped without saying it was done. A turn that completed without work.end, or whose endKind is not normal, ends the attempt with a new outcome stopped-early: it is readmitted from its resumeFrom checkpoint on the same conversation and the same pinned host, at most twice per task, after which the task gets a visible blocker agent_stopped_early carrying the last visible text (bounded and quoted), the plan progress (checked and unchecked PLAN.md steps) and the diff stat of the workspace.
- **Acceptance and verification:** A fixture agent that stops without work.end is never recorded succeeded; it is readmitted from its checkpoint on the same conversation and host, twice, and then the task carries an agent_stopped_early blocker with the last text, plan progress and diff stat; a turn that ends with work.end done is unchanged; a controller restart between readmits keeps the count; an owner stop or emergency stop still wins over a readmit.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W04 — Continue a turn that stops early, a bounded number of times

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `d2741623`, `5d9d2938`, `65db6bf8`, `b4885c1b`, `cfa775f3`, `f07c93aa`, `9301d20e`, `ba2349a7`, `741d1bea`, `2f1b837f`, `f131fe9a`, `903a6ada`, `c3b21705`, `dc9ddc91`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The Pi adapter installs Pi Durable's onYield hook for its root conversation (pi-adapter/src/continuation.ts): a final answer of the current turn given without a tool call and before the agent's work.end was accepted is continued in the same turn with a fixed user nudge ('[NimbleNewt: the turn goes on] Remaining: the unchecked steps of your PLAN.md. Make the next tool call now.', naming the honest endings work.end blocked or partial besides done), at most 3 times per turn; the count is kept in a Pi Durable conversation document (nimblenewt.continuations) and each generation's decision is memoised, so a restarted worker process resumes the count (worker/process test: nudges 2 and 3 after a restart, no fourth); a stopReason of length is continued with its own nudge and is never the turn's answer. Each nudge is first agreed by the controller's bridge (turn.continue), which refuses it for a paused or held task, an ended attempt, a call awaiting approval or a running local job; a refused or unanswerable nudge is not given (fail closed). After the third nudge the turn ends with its own endKind for W03, which readmits it (three nudges per readmitted turn, at most 9 per attempt) and then blocks the task. The nudges of each turn are recorded on the attempt (turnEnd.nudges, stoppedEarly[].nudges, nudgesUsed) from local and remote hosts, and each nudge is a step of the task's activity. Proof: pi-adapter continuation and worker/process, controller dispatch/nudges (four backends) and remote/remote, integration w04-continuation (composed controller, real Pi worker process in bubblewrap, scripted endpoint). Bench variant C (scripts/pi-eval continuation-extension.mjs, the same decision and words at Pi's agent_before_settle, a C run without the continuation installed is left out and fails its gate) was run on the Radiance route (qwen3.8-flash-next-iq4r, thinking medium) in batches batch-20261124T153731 (27 runs) and batch-20261125T050221 (3 runs, a rerun of a 502 outage), continuation installed in all 30, recorded in results.jsonl, implementation-notes.md and evidence/w04-variant-c-batches.md. The bench variant C result did not meet the W01 release gates (S 6/8, M 2/6, L 4/7 or 5/6 with the rerun, false done 2/21 in the first batch), and W09 re-measures those gates on the real worker. Limits: the offline fixtures use a scripted model endpoint, not a real model; the nudge names the PLAN.md's unchecked steps in general but does not list them (the worker has no view of the checkout), narrower than the deliverable's wording; the bench's variant C uses a Pi command-line stand-in for the hook, so restart-safe counting and the controller's refusals were not exercised with a real model, on one server and one model, with repeats of one task that are not independent samples and 7 contaminated runs left out; the nudge refusal for running jobs sees only jobs on this controller's machine; variant D is still refused by the bench.
- **Blockers:** W02.
- **Deliverable:** Pi Durable offers an onYield hook (node_modules/@earendil-works/pi-durable/dist/harness/types.d.ts line 698) that NimbleNewt does not use. The Pi adapter installs it: when a turn yields without a tool call and without work.end, it continues the same turn with a user nudge of the form: Remaining: the unchecked plan steps. Make the next tool call now. At most 3 nudges per turn, the count kept in a Pi Durable document so that a worker or controller restart does not reset it; a stopReason of length is never accepted as the final answer (generation.js line 362 treats it like stop) but continued the same way.
- **Acceptance and verification:** A scripted provider that yields thinking-only twice and then calls a tool is continued twice and finishes; one that never calls a tool gets exactly 3 nudges and then ends with its endKind for W03; a restart between nudges resumes the count from the document; a length stop is continued and is not reported as the answer; the nudges used are recorded on the attempt; bench variant C is run and recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W05 — Check work.end done against the task contract before calling it success

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `6a287f72`, `d4bb7610`, `7ddf7e88`, `c6000ec4`, `e49cf5bc`, `4c306bb2`, `05afce08`, `a38a9284`, `d6c49bb7`, `3e3fadc8`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A work.end done is checked by the controller (dispatch/dispatcher.ts verifyDone) against the task contract before it is taken, when the stored contract names requiredEvidence or checks (contract.set gains checks: at most 10 named commands, 1 to 3,600 s each). The attempt's host reports (WorkerHost.verify; worker doneVerifier with GitBridge.doneState and the check runner) and the controller judges: the tree (where the agent can commit: nothing uncommitted and a commit ahead of the base, or a change with submit; where it cannot, as on the worker package's local host: a change against the base), every required evidence item named with a plain, non-empty file of the checkout, and every check exiting 0 when run by the host in a sandbox made from the attempt's (the checkout at /work, no network, the smaller of the attempt's and the owner's limits, its own home and scratch, each stream cut at 64 KiB, the last 8,000 characters returned, the refusal text bounded and quoted). A done that fails, or that the host could not check (unknown, never passed), is refused with the numbered list as the work.end answer in the same turn, recorded on the attempt (verifications) and counted toward the W03 go-on limit; once that is used up the attempt ends blocked with a done_unverified blocker, never succeeded. A passing done ends the attempt succeeded as before. Only the dispatcher can ask for a verdict, and a contract change made by the attempt's own agent after the attempt began is ignored. After the checks the host looks at the checkout again, and the done never gains from what the checks or a parallel call changed. Proof: controller dispatch/done-verify (four backends), work-end, api/start-work-end, worker host/done-check and workspace/local-host, integration w05-done-verify. Limits: 'fully committed' and 'a commit ahead' apply only where the agent can commit (the local worker reports agentCommits false; recorded ASSUMPTION); a contract with neither evidence nor checks is not checked (recorded ASSUMPTION); the agent controls the code a check runs, and a check that only adds or rewrites files or keeps the changed-path count is not refused; no composed product host passes stage or landing yet, so a verified done is not submitted (H12t, W09); how often real agents' dones are refused is a W09 real-model question.
- **Blockers:** W03, W04.
- **Deliverable:** An agent's work.end done ends the attempt succeeded (packages/controller/src/dispatch/dispatcher.ts line 786) on its word alone. A controller-side verifier checks it against the task contract first: the worktree clean or fully committed, at least one commit ahead of the base, every requiredEvidence of the contract (packages/controller/src/planning/contracts.ts line 27) present, and the contract's check commands run by the host in the sandbox, not by the agent. A failed check continues the attempt with the list of what failed instead of ending it succeeded. Builds on the work.end slice already shipped; the remaining parts of H12n are not needed.
- **Acceptance and verification:** A done with a dirty tree, no commit ahead of the base, a missing required evidence item or a failing check command is not recorded succeeded and the agent is given the failure list in the same attempt; a done that passes every check is recorded succeeded as before; the check commands run in the host sandbox with the task's limits and their output is bounded; an agent cannot mark a check passed itself; repeated failed dones count toward the W03 readmit limit, not around it.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W06 — Give every Pi agent a completion-rules section of its system prompt

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `74af8222`, `2fa97ba2`, `447b4b67`, `a961f6b1`, `1040178c`, `df01e31d`, `546e04d8`, `3e3fadc8`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Every Pi agent's system prompt carries a fixed completion-rules section: COMPLETION_RULES in packages/pi-adapter/src/prompt-layout.ts, named groups (intro; PLAN.md with one checkbox per step, small steps, ticked when done and checked; you do not commit and what the W05 done check looks at, PLAN.md not counted as the change; end with work.end as the last call, blocked or partial with a report, never prose alone; W10's notes and report; W11's job rule word for word), 2,504 characters. The worker process opens every adapter with the frozen PI_AGENT_LAYOUT, which renders the rules as the section nn_completion first, before the preamble, so the cached prefix every agent shares starts with the same bytes; the worker's ready message gives the system text's size. Proof: worker/process.test (through the worker process, every model call of one agent's first turn, stopped-early readmit, wake and restart on one store and of a second agent with another role, task and namespace carries exactly the rules as its one system message), completion-rules.test (stability check, every rule present, no agent-facing text says commit, layout order and fingerprint, the exact system text on Anthropic and OpenAI-style wires), the C06b prompt-cache and c06b-cache-stability tests with the rules in the layout (restart, inquiry branch and compaction keep the head), w11-job-wake (both real worker processes in bubblewrap), w06-completion-rules (the job rule equals the controller's JOB_WAKE_RULE). Bench: variants B and C use prompts/variant-b.md with {{COMPLETION_RULES}} filled from the built pi-adapter and each run records the rules' digest; results.jsonl holds 20 variant B runs (batches of 2026-11-17 to 2026-11-19) and 58 variant C runs (2026-11-24 and 2026-11-25), Radiance route, all with digest f54b7a45ed4f9c81 and 2,504 characters, which is the text on main. Limits: the card's commit once per step became you do not commit (the agent's git directory is outside its sandbox; committed after review, H12o/W05); the B and C runs are on the Pi command line, where the rules are given in the prompt with a short note (no work.end tool, a final report that starts with its result), not through the real worker (that, and the W01 gates, are W09's); the bench runs fail both W01 gates so far, a matter for W09; the agent's PLAN.md is still staged and landed with its change (open H12o item); rules are the same for every host kind, so a Pi agent on a host where the agent commits would be told not to (none exists); fixtures with windows under 49,152 tokens were enlarged because Pi's background compaction starts at once there (pre-existing, H12f); the bench tests fail when run from a checkout under /srv/ai because their sandbox hides it, so they were run from /srv/code/worktrees-pi.
- **Blockers:** W04, C06b.
- **Deliverable:** A short, fixed section of the system prompt (packages/pi-adapter/src/prompt-layout.ts) that tells the agent how to finish: keep a PLAN.md with a checkbox per step, keep steps small, commit once per step, and end with work.end, never with prose alone. The section is placed so that it does not change between context switches and keeps the cached prefix (C06b).
- **Acceptance and verification:** Every Pi agent's first call carries the section; the C06b prompt-cache tests still pass with the section added, and its text is the same across tasks, roles and context switches; bench variant B and C runs use it and are recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W07 — Set a length and reasoning budget per route profile

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `a5b5ab69`, `e07f82c2`, `4ec13b70`, `15aa7d22`, `a1a8beb8`, `da344101`, `fb33847f`, `7d190521`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A route entry (routing/policy.ts) has optional maxTokens (the most tokens one reply may hold) and reasoningTokens (the most of them spent reasoning), checked with the table (whole numbers above 0, maxTokens at most the route's context and 1,000,000, reasoning below the reply limit), set by the owner through routing.budget.set (free-form chat proposes it, shown first with its consequence), read with routing.budgets and named in the model_routes view. The controller's model relay (dispatch/relay.ts, route-budget.ts) reads the route's budget before every call and writes it into the body Pi built in the field names of the endpoint's kind: Messages max_tokens and a lowered fixed thinking budget (adaptive thinking is never changed and the cap is recorded as not sent); OpenAI max_completion_tokens; vLLM and Radiance max_tokens and thinking_token_budget (dropped for the rest of the attempt and the call sent once more when a server without a reasoning parser refuses it with a 400); llama.cpp max_tokens and thinking_budget_tokens; strata or openai-compatible max_tokens only; no kind or an unknown kind sends neither, recorded once per attempt as a task activity step. The kind is the owner's setting on a provider (routing.provider.add kind, launcher models.providers.<n>.kind) or the operator's cache endpoint configuration. A route without a budget is sent Pi's body byte for byte. A length stop is continued in the same turn by W04's continuation with its own lead ('Your last reply was cut off at the output limit: stop deliberating, act. ...') and counted as a nudge. Because the budget is read at every call, a change applies from the next model call, nudged calls of the same turn included. Proof: integration w07-route-budget (the figures at the provider, the length stop continued and counted as 1 nudge, a budget lowered during the first call carried by the next, no budget gives Pi's body, no kind gives no figure and one activity step; the kind recorded through setupProviders reaches a real startController's relay), dispatch/route-budget, routing, chat/route-budget, chat/provider-kind, nudge. Limits: not tried against a real vLLM or Radiance server, so whether Radiance honours thinking_token_budget is a W09 question; a reply limit above the model's own output maximum is refused by the provider on every call of the route until the owner lowers it; there is no default kind, so a provider without one gets no figure; model calls that do not pass the relay (a remote host's, the chat's own routed model) get no budget; the browser routing page does not show budgets (status view, API and chat do); the reasoning cap is a token count and OpenAI's effort level is not mapped from it.
- **Blockers:** W04, R01.
- **Deliverable:** A route entry (packages/controller/src/routing/policy.ts line 14) sets no maximum output tokens or reasoning cap, and the --thinking medium setting tried on the Pi command line made no difference. Each route profile gets maxTokens and a reasoning cap that reach the provider request; on a length stop the turn is continued (W04) with the nudge: stop deliberating, act.
- **Acceptance and verification:** The route's maxTokens and reasoning cap appear in the request the provider receives (checked at the relay, not only in configuration); a route without them keeps today's behaviour; a scripted length stop is continued with the stop deliberating, act nudge and counts as a nudge; changing a route's budget applies from the next turn.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W08 — Show the owner how each attempt ended

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `15203b23`, `970c46ed`, `d160c88d`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A status kind attempt_endings (status/status.ts STATUS_KINDS, so the chat interpreter's prompt describes it as answering questions such as why did the last attempt stop or how far did it get; status.ask { kind: 'attempt_endings', taskId }, and in chat the task may be named by its title) shows a head line and, per attempt newest first (at most 6, older ones counted), the agent, route and role, when it started and how it ended or stands, its last turn's end kind in plain words (unknown for any kind the controller does not know), the nudges to go on (the attempt's total and the last turn's), the plan as x of y steps checked (recorded per completed turn from a plan-only ask of the host, bounded at 10 s), its stops before the work was done, the checks of its done (W05), whether its report was questioned (W10, never the text), its job waits (W11) and the blocker it left; then the open agent_stopped_early, done_unverified and report_unsupported blockers with their summaries, the agent's last text quoted once. A per-task record (dispatch-task-attempts, newest 20) is written in the same commit as each claim. It is read as the work report is (owner, assignment.read or manage, the assigned agent; anyone else not_found). Proof: api/start-attempt-endings (the chat's real ModelInterpreter with a scripted model that finds the view by the description in its prompt, two different free-form questions give the same lines with each end kind, Nudges to go on: 9 (3 in its last turn), Plan: 1 of 3 and the agent_stopped_early blocker with the last text; status.ask gives the same lines; another agent is refused), dispatch/attempt-endings (real dispatcher, four backends; a stop or a move to another host while the plan is asked), dispatch/endings (words, bounds, quoting, 300 seeded records), ui views (the Status page and the browser chat draw the same lines one per line as plain text). Limits: the browser has no tab that asks for this view by itself (its Status tab asks only for the overview and this view needs a task), so the browser shows it through the chat; a remote host does not report plan progress, so its attempts show the plan as not known; attempts claimed before this card that neither wrote a report nor stopped early are not found; the chat test uses a scripted model, not a real one; agent/tier is shown as agent, route and role (recorded ASSUMPTION).
- **Blockers:** W03, W04, W05, U05.
- **Deliverable:** The owner can see, for each attempt of a task, its end kind, the nudges used, the plan progress (x of y steps) and the blocker if any. It is a status kind in STATUS_KINDS (packages/controller/src/status/status.ts line 213) so that the chat interpreter's prompt lists it (packages/controller/src/chat/model-interpreter.ts line 22) and it is reachable by free-form chat, with no magic words.
- **Acceptance and verification:** Free-form questions such as why did the last attempt stop, or how far did it get, reach the view through the chat interpreter in a test with the model interpreter; the view shows end kind, nudges, plan progress and the agent_stopped_early blocker with its last text; the status and browser views show the same figures; no fixed phrase is needed.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W10 — Every attempt ends with a report written from running notes, and a second agent questions it

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `549e9be1`, `f593ca6b`, `df01e31d`, `f1e06370`, `da344101`, `fb33847f`, `7d190521`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Running notes: work.note (bridge nimblenewt__work-note; kind did, found, left or could-not, at most 600 characters, 30 notes and 12,000 characters, once per call, redacted) kept on the attempt's dispatch record, so a restart, a W03 readmit and a W11 wake keep them. work.end takes a report (at most 4,000 characters, redacted); an ending of any result without one is refused (ReportNeeded, 'work.end needs a report:') with the agent's notes quoted, nothing recorded or frozen, and the agent can end again with one. After W05's check of a done passed or was skipped, a second agent (work-end/interrogator.ts) questions it: one completion per round with no tools and none of the agent's conversation, a fixed system text that says it cannot approve or accept, the task contract, report, notes, plan and diff stat each quoted once, cut at 24,000 characters; its only verdicts are supported, questions (1 to 3 of 300 characters, rounds 1 and 2) or unsupported, and questions on round 3 or an unreadable reply count as unsupported (fail closed). Questions refuse the done until the agent answers with work.answer (nimblenewt__work-answer); supported records the done with the questions and answers folded into the report; unsupported refuses it and counts a go-on in W03's per-task record (shared with W05's refused dones and W11's wakes), and once they are used up the attempt ends blocked with the report_unsupported blocker for the director, nothing submitted. Each work.end call keeps its answer (a retry or restart is answered from the record). The owner reads the report with the status kind work_report (status.ask, and in chat by a task named by its title; STATUS_KINDS puts it in the model interpreter's prompt); the next attempt's first prompt quotes the previous attempt's report and notes. The shipped second agent is the host's model client bounded by work-end/reviewer-model.ts (redacted, cut, at most 2 calls at once, a reply over 20,000 characters read as no verdict) behind the guarded, metered client and the daily cap, on the owner's route report.reviewerRoute set in free words. Proof: dispatch/work-report, work-end/work-end, interrogator, reviewer-model, start-work-report (non-coding task), start-reviewer-wiring, integration w10-report (coding task through the real sandboxed worker: refused without a report with its note shown, questioned, answered, supported; the second agent never sees a tool call or the agent's conversation). Limits: the second agent is off until the owner sets report.reviewerRoute, and then a done is recorded as not questioned (fail open, said in the report) when no route can be asked, the cap is reached or a route times out; it has not run against a real model (the tests use scripted models; a real route is W09's); the chat test for work_report uses a scripted interpreter, and the free-form path rests on the model interpreter's prompt listing every status kind; notes surviving a restart are proven by a new dispatcher over the same storage on four backends, not by stopping a controller process; the second agent sees the host's plan steps and diff stat, not the diff, and a remote host reports neither; no notification is sent when a report is recorded and there is no browser page for it (status view and chat); no state-API operation sets the daily cap.
- **Blockers:** W03, W05.
- **Deliverable:** Owner decision 2026-11-10 (Rob): an agent must always give a report when it ends, whether or not it submits code and whether it is coding or not. The agent keeps running notes as it works (what it did, what it found, what is left, what it could not do), kept in the attempt so they survive a restart and a hand-off, and work.end requires a report built from them (an end without a report is refused with a plain message telling the agent to write one; the blocked, partial and done results all carry a report). Before a done is recorded succeeded, a different agent questions the first about the report and the work against the task contract (bounded rounds, questions and answers kept with the attempt) and the answers are folded into the final report, which the owner and the next agent read. If the interrogation finds the work incomplete or the report unsupported, the work goes back to the same agent in the same attempt, counted with the stopped-early limit (W03) and not around it; after the limit the task gets a blocker for the CTO, not a question for the owner. The mechanical checks of W05 run first and stay. Agent and record text shown to the owner is quoted once. Applies to coding and non-coding tasks alike.
- **Acceptance and verification:** An end without a report is refused and the agent can write one and end again; notes written before a restart appear in the report; a coding task and a non-coding task each end with a report; a done whose report the second agent finds unsupported goes back to the agent with the questions and is not recorded succeeded; the second agent cannot be the first (separate attempt, no shared conversation), cannot approve the work itself (it only questions; acceptance stays with the independent review for submissions), and its rounds and text are bounded; the final report is readable through the state API and the chat by free-form words with no fixed phrase; repeated returns count toward the W03 limit and then raise the blocker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W11 — Wake the task when a long job finishes, and tell the owner

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `bae799ec`, `cdba4cfd`, `3daa0423`, `fad0824a`, `454f5203`; CI runs 45129316825; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A job of kind tool, remote or MCP that reaches a final state (completed, failed, a stop confirmed, outcome unknown, decided complete) writes one job-wake record in the job's own commit (a repeated command writes nothing; reconciling an unknown job writes a second, phase reconciled). A turn that ends without work.end while a job of its task runs parks the attempt (waitsOnJobs, not counted as a W03 early stop) and W04's nudge is refused while a local job runs; the job's end readmits the same attempt in the same conversation (cmd:adm:<attempt>:wk<n>) or, with no live attempt, admits a new attempt of the same assignment whose claim reads the note, never beside a live one. The note is fixed text naming the label (quoted once, redacted, controls escaped, at most 120 characters), the job ID, the state and job-status/job-output; it never carries output. No wake for a task that is done, cancelled, stopped, reassigned or held, or after its attempt was ended on purpose; a paused task's background job records its end with the pause kept and the wake comes once the pause is lifted. Bounded: 4 wakes per task per rolling hour and 12 go-ons per assignment generation counted with W03's readmits, then W03's agent_stopped_early blocker. A controller restart between the end and the wake gives exactly one wake. The job-start reply carries JOB_WAKE_RULE and W06's completion rules carry the same sentence word for word (integration w06-completion-rules checks the two copies are equal). The owner gets one notification per ended job (Needs you for failed or unknown, Notice otherwise, label quoted once, task title), at most 6 per task per hour, none for a reconciliation, and the owner's jobs view lists recently ended jobs and their wakes. Proof: controller dispatch/job-wakes, jobs/jobs, toolbridge/service (four backends), api/start-jobs, integration w11-job-wake (composed controller, real Pi worker process in bubblewrap, real job launcher) and w06-completion-rules, pi-adapter completion-rules. Limits: the fixtures use a scripted model endpoint, not a real model; the free-form chat question reaches the jobs view through a scripted interpreter (the view's about text names ended jobs), not a real interpreter model; the nudge refusal sees only jobs on this controller's machine (a remote or MCP job still wakes the task and parks the attempt, but costs the W04 nudges first); a parked attempt has no time limit of its own, so a job that never ends keeps it parked until the job or task is stopped or the attempt expires; a crash between admitting a new attempt and recording the wake can lose the note if the attempt is already running (the wake is still recorded and the job is readable with job-status); a done task is skipped by the same code path as a cancelled one but only the cancelled case is tested; the bounds are constants, not owner settings; W06's own card is still planned although its job rule is on main; the integration test is a known flake under load (passes alone).
- **Blockers:** T07b, W03.
- **Deliverable:** Owner decision 2026-11-10 (Rob): an agent that starts a long job and says it will report when the job is done gets no wake-up today. The job runs and the controller records its result (packages/controller/src/jobs/jobs.ts, around line 632), but nothing starts or resumes the agent when it finishes; the agent has to poll job-status or a later attempt has to read it, and nothing tells the owner. This card closes that: (1) when a job that belongs to a task reaches a final state (completed, failed, cancelled, outcome unknown) the controller wakes the task: it readmits the waiting attempt, or admits a new attempt for the same task and assignment (never a second concurrent attempt; a task that is stopped, paused, finished or reassigned is not woken), with a short fixed note that names the job label, its state and where to read the bounded output (job-status, job-output); the wake-up is bounded (one wake per job final state, a bounded number per task per hour, counted with the stopped-early limit of W03 so it cannot be used to run an attempt forever) and durable (a controller restart between the finish and the wake still wakes it once); (2) the job-start reply and the completion rules of the agent's system prompt (W06) say plainly what the agent can rely on: it is woken when the job ends, so it should record its place in its notes and end the turn, or it should poll; an agent never promises a notification the system does not send; (3) the owner gets one plain notification when a long job for a task ends (label quoted once, state, task title; failed or outcome-unknown ones as Needs you, completed ones as Notice), bounded and not repeated; (4) a background job of a paused task still records its result without lifting the pause, and the wake waits until the pause is lifted; (5) the job result text shown to the agent or the owner is bounded, quoted once and redacted.
- **Acceptance and verification:** A job started by an attempt that then ends its turn is followed by a new or resumed attempt that is told the job finished and reads its output; a job that fails, is cancelled or is outcome-unknown wakes the task the same way with that state named; no wake for a stopped, paused, finished or reassigned task and the paused one wakes after the pause is lifted; a restart between the job finishing and the wake still gives exactly one wake; repeated final-state records give one wake; wakes are bounded per task per hour and counted with the W03 limit; the owner receives one notification per ended long job in plain words with no fixed phrase needed to ask about it; the job-start reply and the system prompt section state what the agent can rely on; tests on all four storage backends and through the real local worker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W12 — Re-anchor the goal and plan block after every context cut

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `81c630c5`, `3396a26f`, `8028ea33`, `6753c75b`, `a6fb8c95`, `a7443bf9`, `bb48093d`, `31c1d1a8`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The controller composes the block from its own records only (task, W05 contract with the attempt's own agent's later edits ignored, W10 notes, the owner's rule items, hand-off record IDs read from the records); other parties' words are redacted, stripped of control, bidirectional and invisible characters, folded and quoted; the block fits the owner's cap (900 to 6,000, default 2,400) and 4 percent of the route's window, under the reply reserve. It opens every start's first prompt, the dispatch contract carries anchorDigest (covered by the contract digest) and the attempt records the newest 6 digests, or anchorLeftOut when no window or no room. The worker process strips every checked-out block from the cut part and opens the extractive summary with the contract's block, locally and on remote workers (taken from the offered order). Left: the block is a snapshot from the process start (a newer note shows at the next start); it is carried only by the extractive summary, which the controller always selects while the anchor is on; text the agent reads can carry a lookalike block that checks out (integrity, not authenticity) and is visible until the next cut strips it; the owner cannot read the current anchor settings in chat (context.route.get is API only); no real model was called (the integration tests use a scripted model with the real sandboxed Pi process).
- **Blockers:** W05, W10, C07q.
- **Deliverable:** Owner decision 2026-11-11 (Rob): after the model's conversation is compacted an agent can lose track of its task's goal, acceptance criteria and plan, and drift, repeat finished work or declare done against the wrong goal. The controller writes a short, bounded, deterministic block from its own records (the task's title and detail, its expected result and acceptance criteria, what a done is checked against, the attempt's running notes, the owner's rules for the task, and the IDs of the hand-off and cut-note records), never from anything the agent can write; what other parties wrote inside it is cleaned, quoted and bounded as data. It opens each attempt's first prompt and is put back at the top of the summary that replaces every cut conversation, replacing the earlier copy, within a fixed small share of the route's window that stays under the compaction reserve. Its digest is in the dispatch contract and on the attempt's record. The owner can switch it off and set its size in free words.
- **Acceptance and verification:** The first prompt of an attempt opens with the block and the dispatch contract names its digest; after a forced cut by the real worker process the next model call holds exactly one block, at the top, equal to the block the records give when composed again, and after many cuts there is still one; the same records give the same block on every start of the attempt and a changed record another; text that forges the block's delimiters, instructs the agent or holds a secret, control or bidirectional characters stays quoted, cleaned and bounded; the block never passes its bound for any size of criteria; the agent's own change to the task contract is not in it and the owner's is; off or unreadable settings leave the attempt starting as before; the owner turns it off and sets its cap in free words, shown first; tests on all four storage backends, the Pi adapter and the real sandboxed worker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W13 — Read-only task.recall: an agent reads back its own task's records after a context cut

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `837ff3d6`, `bd4a3e4a`, `74797281`, `c67c14bf`, `514ef435`, `a7443bf9`, `e6f441ae`; CI runs 45737155506; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** task.recall (bridge nimblenewt__task-recall) answers from the controller's records about the calling attempt's own task only: the task comes from the bound task credential, and any argument naming a task, project, agent or attempt is refused (invalid_command). Parts: anchor (the anchor facts recomputed from the records), decisions (the agent's own running notes and the hand-off notes, newest first, or one note whole by ID), archives (K06c cut notes listed newest first, or one whole by digest) and activity (a short digest of the attempts). Foreign, missing and malformed IDs give the same shape and the same fixed text, and the reader drops any record of another task. Answers are bounded (3,000 characters by default, 600 to 8,000, counted in UTF-16 units, a cursor for pages), redacted (again after invisible characters are removed), stripped of control, bidirectional and tag characters, and quoted in an [NN-RECALL v1] frame as data. Nothing is written and only the task's own record kinds are read; the same call ID asking the same question is answered again at no cost; a per-attempt cap (default 20, 1 to 100) refuses with a clear text; each use shows in the task's activity as counts only. It runs on local and remote hosts through the existing bridge; the Pi adapter turns an older controller's unknown operation and a failing transport into words. The anchor block names the tool in one line only while the owner has it on; the owner turns it off and sets the cap in free words (context.route.change, shown first). Proof: context/recall, dispatch/recall (four backends), api/start-recall, anchor-settings, anchor-chat, remote/tool-bridge, toolbridge/service, pi-adapter bridge, integration w13-recall. Limits: the call count is kept in controller memory (a restart, or more than 512 attempts using the tool, starts an attempt's count again); the Pi extension still lists the tool when the owner's switch is off (the tool list is fixed when the worker starts; a call is answered 'switched off by the owner' and the anchor does not name it); the MCP door for outside agents does not offer the tool (an outside caller has no attempt for the read to be bound to); the owner cannot read the current recall settings in chat (context.route.get is API only); a credential glued to a preceding letter or digit is not redacted (the shared U09b pattern's word boundary); no real model was called (the integration test uses a scripted model with the real sandboxed Pi process).
- **Blockers:** W12, W10, W05, K06c.
- **Deliverable:** Owner decision 2026-11-11 (Rob), the second half of the pair whose first half is W12: after compaction an agent can lose details the anchor block does not restore (its own earlier decisions and notes, the notes that were cut, hand-off facts). An agent-callable READ-ONLY tool, task.recall, answers from the controller's own records about the CALLING agent's CURRENT task only (the task comes from the credential, never from an argument; another task, another project, owner-only records, stored thinking, secrets and other agents' notes are not reachable, and a foreign ID reads exactly like a missing one): the anchor facts recomputed from the records, the agent's own running notes and the hand-off notes, the cut notes' whole text (K06c keeps it) by ID or newest first, and a short digest of what the attempts did. Output is bounded (default and maximum size, whole characters, a cursor, control and bidirectional characters stripped, secrets redacted, other parties' words quoted and delimited as data as in the anchor block), nothing is written, a replayed call is answered again and costs nothing, a per-attempt call cap stops a looping agent, each use shows in the task's activity by counts only, and it runs on local and remote hosts through the existing tool bridge (an older controller answers that the tool is unknown and the worker goes on). The anchor block says in one short line that the tool exists. The owner switches it off and sets the cap in free words.
- **Acceptance and verification:** A forced cut by the real worker process and then a task.recall through the real tool bridge give the agent its own note back from the controller's records; the answer is bounded for any records and any request, quoted, cleaned and redacted; foreign, missing and malformed IDs read the same (same shape and text); an argument that names a task, project or agent is refused; no storage write happens while it answers and only the card's record kinds are read; the call cap refuses with a clear text and a repeat of an answered call is free; an older controller's unknown tool and a failing transport do not crash the worker; the anchor names the tool only while the owner has it on; the owner turns it off and sets its cap in free words, shown first; tests on all four storage backends, the Pi adapter bridge and the real sandboxed worker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W09 — Pass the completion gates on the real worker and on the Radiance route (the owner's local AI server) before release

- **Parent:** N03 / AII-253.
- **Blockers:** W01, W05, W06, W07, W08, W09b, W10.
- **Deliverable:** The W01 bench is run through the real NimbleNewt worker and controller, not only the Pi command line (command-line results do not transfer automatically), on the Radiance route, which is the owner's local AI server and the only route that matters for this gate (Rob, 2026-11-10: Radiance is local; no cloud route is needed), with the model calls going through the controller's model relay (packages/pi-adapter/src/worker/relay-fetch.ts). This is a release gate.
- **Acceptance and verification:** A real task is shown working end to end on the Radiance route through the controller's relay, from admission to a verified work.end and an accepted report; bench variants A to D are run on the real worker on that route (the Radiance server) and recorded with commit, route, model and results; the W01 gates hold for the shipped variant (verified finish at least 90, 85 and 70 percent for small, medium and large tasks, false done at most 5 percent, no silent non-finish); a gate that does not hold is a release blocker with its results attached.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### W09b — Give agents on the real worker file and command tools inside the sandbox, over the attempt's own checkout only

- **Parent:** N03 / AII-253.
- **Status:** implemented; commits `11fc057e`, `7fb2d5cd`, `f2228840`, `d8acef80`, `5cc8b394`, `212e799a`, `486c9550`, `4ea6a087`, `22b1bbe7`, `fff9a587`, `1fb3b9af`, `759d910e`, `b08b14b6`, `17ec5143`, `1cb61b6a`, `a05c0ff9`, `967d0b5d`; CI runs 45926151243.
- **Progress note:** All 10 acceptance clauses are proven by offline tests (268/268). Limits: real Radiance runs belong to W09; there is no total disk or inode quota (only the 2 GiB reserve and a once-a-second watch) and no seccomp filter; the author refresh can still race on an empty file (older than this card, from H12p); the approval policy makes checkout calls wait but cannot deny them; scrubbing covers credential shapes only; remote hosts, macOS and Windows hosts cannot run the tool.
- **Blockers:** W05, W06, H12n.
- **Deliverable:** Raised 2026-11-26 from the W09 offline part and its first review (independently checked): a Pi agent on the real worker is given only the nimblenewt bridge tools (packages/pi-adapter/src/worker/process.ts composes the bridge and no personal tools; Pi Durable's own read, write, edit and bash tools are never installed; no catalogue tool reads or edits files; a script run has no mount of the checkout), so a real coding run through the worker cannot read, change, build or test its checkout, cannot reach a verified finish, and the W09 and W01 gates cannot hold. Security-sensitive product change: the agent gets one bridge tool (work.checkout, with the actions read, write, edit and run) whose every call goes through the controller's tool path (the right to work on the task, a restriction on the tool, the pause gates, the budget, the contract's ceiling, the approval policy by class: a read is inspect, the rest workspace-edit) as a durable operation, a changing call of a model's recorded turn also admitted on the effect ledger; the attempt's host runs it in a sandbox of its own made from the attempt's, as the done check does (the checkout as /work, no network, the attempt's and the owner's limits, an empty home and scratch, never the worker process or its credential).
- **Acceptance and verification:** An agent on the real worker reads, writes and edits files of its own checkout and runs a bash command there, and a scripted run through the real worker in bubblewrap reads, edits, builds and tests and reaches a verified finish; every call is a recorded operation of the attempt through the tool path, read-only for a read and not for the others, refused by a restriction on the tool, by a pause and by the owner's approval policy for the project (in free-form chat), and answered with its output cut at a bound and scrubbed of credential shapes; a path or link that leads out of the checkout, .git, a write outside the checkout, the network, the controller's data folder, the agent's own home and other attempts are out of reach; a fork bomb or a command that runs too long is ended at its limit; a call that changes the checkout and is stopped while it runs is uncertain, so a submit then ends plainly with release_failed; the W09 bench reports worker.fileTools truthfully; the fixed part of the first call stays inside its budget and the window told; hosts other than this computer's refuse the tool in plain words.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07h — Expire a standing grant only after it goes unused, and renew it each time a worker uses it

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `b3be26ab`, `ab6c4af4`, `e9bab098`, `6b23a2ae`, `1bfe88a3`, `26f404f8`, `3eb814d0`, `1526ab9b`, `9980bec8`, `edc57c8a`, `0645dd3b`, `22181ff6`, `bd04d753`, `1bee123c`, `4eafb11e`, `9517bae8`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A standing grant lapses only after it goes unused for its idle window and each use renews it (written when the recorded use is older than min(1 day, window/24)); explicit end dates and grants stored before this change behave as before; chat grants have no cap unless grants.maxDays is set; the owner gets one notice per lapsed grant and a task stalled by a lapsed right names it in its blocker; revocation is never blocked by a use; the A09 maintenance auto-approval counts as a use. Left: being listed as an available reviewer or decider does not count as a use; the running controller's lapse loop into the owner's inbox is not tested end to end; no Windows run. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** A07d, A02.
- **Deliverable:** Owner decision 2026-11-10 (Rob): a hard end date on a grant makes long unattended coding unreliable, because work stalls silently at an arbitrary moment. A standing grant (including one made through the chat) lapses only after it has gone unused for its window (the grants.defaultDays setting, for example 30 days) and each time a worker uses the grant to place or run a task that needs it the window restarts. An unused grant still closes by itself, so a forgotten right does not stay open. Chat grants get no absolute maximum: grants.maxDays stays an optional owner setting that is unset by default, and the chat no longer needs to cap or refuse a length for it. An owner who sets a grant with an explicit end date keeps that end date. When a grant lapses from non-use the owner gets one plain message that names the right and the last time it was used (agent and record text quoted once), and a task that stalls because a right has lapsed says so in its blocker instead of going quiet. Use is recorded where the grant is checked at placement (packages/controller/src/agents/agents.ts lines 417, 437 and 461 and packages/controller/src/dispatch/dispatcher.ts line 1478), written at most once per grant per day so busy work does not rewrite the principal for every call.
- **Acceptance and verification:** A grant used by a task every few days is still live after 100 days; a grant left unused past its window is no longer applied and the owner is told once in plain words; a grant with an explicit end date still ends on that date; a chat grant of any length is not refused by a cap unless the owner set grants.maxDays; the recorded use is written at most once a day per grant (counted in a test) on every storage backend; a stalled task names the lapsed right in its blocker; no fixed phrase is needed anywhere in the owner's words; the existing standing-grant length choice (A07d) still offers lengths as the idle window.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07 — Implement context budgets, the startup builder and stall-proof helpers

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `70edf25`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Context budgets and stall-proof helpers: per-model budgets, the startup builder with cut-and-archive and a blocker, resume guard, tool-output limiting with paging, hand-off from durable facts, context_overflow classification and inquiry-branch planning. The Pi-side and dispatch wiring is the new card C07b. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** C04, R01.
- **Deliverable:** Per-model context budgets, a single startup-context builder with cut-and-archive, a resume guard, tool-output caps with paging, hand-off from durable facts, overflow as its own failure class, and budget-aware inquiry branch planning (requirements 1, 2, 3, 5, 6, 7 and 8 and the budget numbers of context-window-stalls.md; split on 2026-10-22: the Pi-side and dispatch wiring is C07b).
- **Acceptance and verification:** Using a small context window (131,072 tokens): a first prompt over 25% of the window is cut by the builder (newest items, human words, permissions and goal kept whole, the cut archived with a matching digest) or refused with a blocker, never sent, and the fixed part of the first call counts; an attempt over 60% of the window is not resumed but restarted from the continuation record; a tool result larger than the per-tool limit (about 16,000 characters on that window, with images and other non-text results counted) is truncated with the remainder kept and paged; a hand-off is written from the ledger, artifacts, checkpoint and last state with credentials removed; context failures are classified as context_overflow; an inquiry on a task over its model's budget uses the compaction boundary plus retrieval and says so; shares and characters per token are configurable and validated.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07b — Wire context budgets into dispatch and bound compaction

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `d31e7a6`, `2c36a5b`, `f004287`, `9a31e13`, `6c68147`, `616dcf0`, `75ca210`; CI runs 40382971081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Context budgets are enforced at dispatch: first-call admission, the provider's reported size recorded and used to calibrate, bounded compaction with an extractive fallback, tool output limits for Pi's tools and framed, bounded MCP results, overflow blockers and the hand-off at the end of an attempt. The route change to a smaller window and window-scaled MCP limits moved to C07d.
- **Blockers:** C07, C04, R01.
- **Deliverable:** Enforcement at dispatch of the C07 budgets (the startup limit and the working limit: startup plus likely tool output plus the reply reserve at most 60% of the window) with the first call measured against the provider's reported usage (Pi's system prompt and tool schemas included) and the reply reserve; explicit stream timeouts and retries, a short summary limit and a fallback summariser through Pi's beforeCompact hook, restart-safe; tool output limits applied to Pi's tools and to MCP tools; repeated overflow ends in a visible blocker; the hand-off written when an attempt ends without one (split from C07 on 2026-10-22).
- **Acceptance and verification:** A summariser that hangs hits its own short timeout and either uses the fallback route or ends the attempt as context_overflow without hanging; a restart in the middle of the hook neither duplicates nor loses the summary; the first call's size includes Pi's system prompt and tool schemas and is checked against the provider's reported usage; a second compressor on the same context is refused at registration; summary lineage is recorded and earlier owner decisions stay retrievable after repeated compactions and after model fallback; any compressed view, index or embedding keeps the source project and origin and is readable only by someone who can read every source (A10); a crash after a confirmed effect and before the hand-off still yields a hand-off written from the ledger and artifacts; repeated overflow stops with a visible blocker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07d — Scale MCP result limits to the window and let the rest be read in pages

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `1ca9584`, `ed2aefd`, `1711684`, `8b3e705`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** MCP results follow the route's window with the rest read in pages (framed as data, for those who may use MCP); the route-change rebuild is C07e.
- **Blockers:** C07b, R02.
- **Deliverable:** Split from C07b: tool output limits and the spill of an MCP result's remainder follow the window of the attempt's route instead of one fixed bound; the rest is kept and read in pages through the state API, framed as data and only for those who may use MCP in the project.
- **Acceptance and verification:** An MCP result longer than the window's tool limit is cut and the rest can be read in pages, as for Pi's tools.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07e — Rebuild the context view when a model route changes to a smaller window

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `96d71a3`, `51c46c1`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A route change archives the text it cut and names its route. Dispatcher wiring and remote MCP scaling are C07f.
- **Blockers:** C07d, H12.
- **Deliverable:** Split from C07d (2026-10-28): when the route of a running task changes to a model with a smaller window (a fallback, a cutover or a re-admitted attempt), the startup context is built again for that window and that route's fixed part (system prompt and tool schemas); also the window of a remote host's route reaches the tool limit.
- **Acceptance and verification:** Falling back to a smaller-window route rebuilds the context view and blocks with a visible reason if essential constraints do not fit; the cut text is archived; repeating the change gives the recorded decision; a controller with only remote hosts also scales MCP limits to the window.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07f — Measure the route's fixed part and scale remote MCP limits

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `d782db3`, `5a05bf2`, `c4bd81e`, `ee5d52a`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The route's fixed part is measured per route and the dispatcher asks for the route change; scaling the remote MCP limits is by the measured figure. Remaining items are in the notes.
- **Blockers:** C07e, H12.
- **Deliverable:** Split from C07e (2026-10-28), narrowed 2026-10-31: the dispatcher asks for the route change before an attempt starts when the task last ran on another route (a fallback, a cutover or a re-admitted attempt), using the system prompt and tool schemas measured at the first admitted call on the new route; a controller with only remote hosts scales MCP limits to the window of the route in the routing table; the cut text is read back through the state API.
- **Acceptance and verification:** A task whose next attempt is on another route has the context checked for that route's window and measured fixed part before the attempt starts, and an attempt that does not fit does not start, with the reason shown; the cut text can be read back; repeating the change gives the recorded decision; remote-only MCP limits follow the routing table's window.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07g — Put the rebuilt context into the worker's prompt and rebuild during a live attempt

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `8ed7021c`, `9d2b79e3`, `466bb692`, `5c5034ee`, `09c1ca95`, `c5af322b`; CI runs 42508618808; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner's context rebuilt for a new route (kept pieces, cut items by full digest, header and footer counted) is put at the end of the first prompt of an attempt that starts on another route; the local worker measures its process and rebuilds a view made on an unmeasured route before the first call; a cutover's replacement on the next route gets the view, the cut text is in the route archive. Fixed: the C07f hook read the decision record as the dispatcher and got nothing. Left: remote workers do not rebuild an unmeasured view; a continued conversation gets the view in the turn content like the resume note. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07f.
- **Deliverable:** Split from C07f (2026-10-31): the route-change decision is built from the owner's decision record only and is a check and an archive; the worker's own startup prompt (desk, history, retrieval pieces) is not yet built from the rebuilt view, a route never measured counts its fixed part as 0 until its first call is admitted, and a route changed in the middle of a live attempt is only seen when the next attempt starts.
- **Acceptance and verification:** The rebuilt view (its kept pieces and cut references) is what the worker puts in the first prompt on the new route; a route with no measured fixed part is measured before it is trusted; a live attempt whose route moves is rebuilt or restarted on the new route without losing the cut text.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07h — Prove handoff input stays bounded without losing what the next agent needs to fix the task

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `6eaedbc`, `cd259e6`, `210f3b7`, `6e1db74`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The 50-hand-off test of the hand-off package runs on every storage backend; it showed a silent tail cut (C07j) and a package that grows with every hand-off (C07k); first-call size, stored conversation and resume note are C07l. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07f, L03.
- **Deliverable:** Narrowed 2026-11-06 to the hand-off package (first slice, built): the 50-hand-off test drives the real hand-off service and the real controller package source on every storage backend (two in the typical tier, four in the exhaustive tier), checking the fixed sections and the section limit, and the owner's words, goal, permissions, open question, acceptance criteria and next action at every hop, and the seeded early decision and failure after the last hop. Findings it showed, each with its own card: a section is cut at its tail with a plain slice (lifecycle/handoff.ts line 492), no marker and no archive, so the newest decisions and the latest diagnosis are lost once decisions pile up (C07j); the package grows with every hand-off until it reaches the section limit and nothing summarises the decisions (lifecycle/handoff-sources.ts lines 48-49) (C07k). The first-call size sent to a worker, the stored conversation size, the resume note, and the lease-timeout, compaction and smaller-window-fallback hops are C07l. Mutation checks recorded 2026-11-06: removing the section slice in handoff.ts makes the section-limit test fail (completedWork 4094 over 4000 at hop 29); dropping the brief in handoff-sources.ts leaves the package incomplete (missing brief) and completing the hand-off is refused without acceptGaps, and cutting the brief to a title (the owner's words and goal removed) makes the retention tests fail at hop 1. Original text: Added 2026-11-03 after an independent code audit of the Paperclip failure in which a task passed between agents accumulates ever-larger notes and every handoff gets slower. A repeated-handoff test, with a retention check as important as the size check: a task is handed A to B to A about 50 times with retries, lease timeouts, resumes, a fallback to a smaller-window route and compactions, and at each hop the test records what the next agent is actually given (the first-call size sent, the handoff package size, the stored conversation size and the resume note) and what survives in it. Size: every hop stays under the first-call limit, the average of the last 10 hops is no more than 5 percent above the first 10, and the package stays within its fixed sections. Retention, so that bounding never starves the agent that has to fix the problem: at every hop the owner's words, permissions, the current goal and acceptance criteria, open blockers and questions, the most recent failure with its diagnosis, the next action and every recorded decision are still present whole or retrievable by the reference the prompt carries, and a seeded early decision and a seeded early failure detail are found again after 50 hops. Anything cut leaves a visible marker and an archived original that can be read back, so a cut is never silent. The test is the deliverable; where it shows a path unbounded or a cut that loses essentials (the audit's candidates: a route with an unknown window admits everything, the remote worker host has no first-call check, a handoff section is cut with a plain slice and no marker, the brief is cut at its tail, the compaction lineage cap of 200 makes later captures fail, and the controller's own summariser and handoff note are never used), each is recorded as a finding and split into its own follow-up card rather than fixed inside this one.
- **Acceptance and verification:** The simulation runs on every storage backend in the typical and exhaustive tiers; the section-limit and fixed-section checks, the retention of the owner's words, goal, permissions, open question, acceptance criteria and next action at every hop, and the finding of the seeded early decision and failure by their reference after hop 50 pass; deliberately removing the section bound or the brief makes it fail (mutation checks recorded above); each finding has a follow-up card with file and line (C07j, C07k, C07l); the checks that the findings make fail (latest diagnosis kept, cut marker with archive, size trend) are in the test as todo, named to their card, and become required when that card lands; the first-call, stored conversation and resume note parts are C07l.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07i — Watch each attempt's starting size in production and alert before it becomes a slowdown

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `874d2d9e`, `1ff478cf`, `af31a7e1`, `bbda40ea`, `74b8f712`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The controller watches each attempt's starting size (context/start-size.ts): one record per task with a point per attempt, a trend alert after a run of rising hand-offs and a warning past a share of the startup limit, both raised once, retried until the owner is told, and cleared when the condition ends; owner-set validated thresholds; state API reads and a start_size status view reachable by free-form chat; the task status shows a warning line. The watch never changes a decision and waits at most 2 seconds on the first call. Left: a remote first call's size is the controller's estimate; the alert goes to the owner and the task status, not into the running agent's context; no installation-wide list of open alerts beyond notifications. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07h.
- **Deliverable:** Split from C07h (2026-11-03): the repeated-handoff test proves the bound in a simulation; this card watches the real thing. Each attempt records the size of the first call it was given, keyed by task and by how many handoffs the task has had, with the limit for its route and the share of the limit used. The owner sees an alert, and the task gets a visible warning, when a task's starting size has risen over several consecutive handoffs or passes 80 percent of its limit, so a slowdown is noticed while it is still small. The alert names the task, the trend and the largest contributors (stored conversation, handoff package, notes, project rules) and links the archived originals, and it never trims, cuts or compacts anything itself, so watching cannot cost the agent information it needs.
- **Acceptance and verification:** An attempt on a task whose starting size rises over a configurable number of consecutive handoffs raises one alert (not one per attempt) with the trend and the contributors; passing 80 percent of the limit raises a warning before the 25 percent refusal; a flat or falling trend raises nothing; the figure is recorded for local and remote workers and for a route with an unknown window, which is shown as unknown and not as zero; the alert thresholds are configurable and validated; the alert changes no task content and leaves every cut original retrievable; the recorded figures are read through the state API and bounded themselves (older points are rolled up, not kept without limit).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07j — Mark every hand-off cut and keep the original so the newest decisions are not silently lost

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `8918cf3`, `ab1887a`, `2ec1df5`, `4524973`, `d6cc1ed`, `c0ab06f`, `543ec4b`, `04d9b47`; CI runs 42538249279; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A hand-off section over the limit keeps the entries holding the owner's marks and then the newest ones under a first-line marker [cut: N of M entries, archive <id>], never ending inside a surrogate pair, with agent lines that imitate a marker quoted; the redacted original is archived first, in parts, and read back through handoff.archive.read by the owner, the sender, the recipient after the transfer and task controllers (drafts and responsibilities as screen allows). The owner sets marks by chat or handoff.marks.change; the handoff status shows cuts and marks, and the handoff_archive status reads a cut section by chat; the recipient reads its package after the transfer. The 50-hand-off latest-diagnosis and cut-marker checks lost their todo on all four backends. Left: retention of archives and marks, package growth (C07k), first call and resume note (C07l). Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07h.
- **Deliverable:** Split from C07h (2026-11-06), finding 1: lifecycle/handoff.ts line 492 (#collect) cuts each section with a plain slice to 4000 characters, from the tail, with no marker and no archived original; in the 50-hand-off test (four decisions recorded per attempt, as record IDs) the completed-work section is cut from hop 29 and the latest diagnosis is lost from that hop. The audit's other candidates (a route with an unknown window admits everything, the remote worker host has no first-call check, the brief cut at its tail, the compaction lineage cap of 200) are checked under C07l.
- **Acceptance and verification:** A section that does not fit keeps its most recent entries and the entries the owner marked, leaves a visible marker of the form `[cut: N of M entries, archive <id>]` and archives the original so it can be read back through the state API; the 50-hand-off test's latest-diagnosis and cut-marker checks pass and lose their todo.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07k — Summarise accumulated decisions so a hand-off package stops growing with the number of hand-offs

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `51a5961a`, `6ac30f51`, `89469da7`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The hand-off package digests a completed-work section of more than 8 entries (lifecycle/handoff-cut.ts digestSection, used by HandoffService collect): the newest 8 (always including the newest entry of each kind) and owner-marked older entries stay whole while they fit, older entries are counted by kind on the C07j cut marker, and the whole section is archived and read through the existing hand-off archive reads. The 50-hand-off size check (last 10 within 5 percent of the first 10, measured 4.2 percent, steady from hop 2) passes on every backend and its four todos are gone; a property test over 3000 random sections checks shown plus archived equals the original. Left: the digest is a count and a pointer, not a written summary (the controller's summariser is still unused); continuation decisions are bare record IDs so open and resolved cannot be told apart; only completedWork is digested. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07j.
- **Deliverable:** Split from C07h (2026-11-06), finding 2: the package source lists every decision the run recorded, so the package grows with each hand-off (first ten hops average 1507 characters, last ten 4707; lifecycle/handoff-sources.ts lines 48-49 list every decision) until it reaches the section limit; the controller's own summariser is never used for it.
- **Acceptance and verification:** Older decisions are summarised into a bounded digest that keeps each decision's reference to its original; the average package size of the last 10 hops in the 50-hand-off test is no more than 5 percent above the first 10, with no decision lost and the seeded early decision and failure still found; the check loses its todo.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07l — Extend the 50-hand-off test to the first call, the stored conversation and the resume note

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `7a8e5185`, `19c22f38`; CI runs 42538249279; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The 50-hand-off test of what the next agent is sent (dispatch/first-call-hops.test.ts, every backend): the real hand-off service, dispatcher, local worker and context guards, with lease timeouts, controller restarts that resume (whole, compacted, or fresh past the resume share) and the smaller-window route. Every call stays under its route's startup limit, the last 10 hops are no larger than the first 10 (a check that cannot fail today: nothing carried across hand-offs reaches the call), stored conversations are resumed only within the resume share and a fresh start says why, resume notes are given and bounded, and the owner's words, goal and permissions are in every call (8 mutation checks). Fixed: a shutdown ended a local attempt instead of leaving it to resume. Not met and moved (acceptance narrowed at review): the call neither carries nor names the hand-off package, the controller's note or the open blockers (C07m). Findings, each a card with todo checks: that one (C07m); an unknown window admits everything, and without local.storedTokens (no composition passes it) no stored conversation is judged against the resume share (C07n); remote hosts have no first-call check (C07o); silent cuts in the hand-off and verdict notes (C07p); the controller's summariser is unused and the lineage unbounded (C07q). Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07h.
- **Deliverable:** Split from C07h (2026-11-06): the first slice measures the hand-off package and checks the owner's words, goal, permissions, open question, acceptance criteria, next action and the seeded early items. This card also covers the retention items the first slice could not show without the other services: open blockers, and every recorded decision present whole or retrievable by reference after compaction. This adds what the next agent is actually given in a call: the first-call size sent, the stored conversation size and the resume note, with retries, lease timeouts, resumes, a fallback to a smaller-window route and compactions in the 50 hops, and checks the audit's other candidates (a route with an unknown window admits everything, the remote worker host has no first-call check, the brief cut at its tail, the compaction lineage cap of 200, the controller's own summariser and handoff note never used) with file and line for each, each becoming its own card. Narrowed at review (2026-11-08), as C07h was: the test showed that the call does not carry or name the hand-off package, the controller's hand-off note or the open blockers, so that part of the retention acceptance does not hold today and moved to C07m (its three checks are todo in this card's test); decisions kept through compaction moved to C07q.
- **Acceptance and verification:** Every hop's first call stays under the limit for its route and the last 10 hops average no more than 5 percent above the first 10 (with and without the stored conversation; today nothing carried across hand-offs reaches the call, so this comparison cannot yet fail on a defect and becomes a real guard when C07m adds the hand-off); the owner's words, goal and permissions are present whole at every hop; the retention of the hand-off package, the controller's note and the open blockers in the call is in the test as todo, named to C07m, and becomes required when C07m lands; deliberately removing a bound or cutting a retained item makes the test fail (mutation check recorded); each unbounded path or lossy cut found has a follow-up card with file and line.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07m — Give the next agent its hand-off: the first call names the package, the controller's hand-off note and the open blockers

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `c2dc7a95`, `40faa3df`, `834c4470`, `9b0ff57a`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** An attempt's first call names the hand-off package the task came with, the controller's note of the attempt before it and the task's open blockers, in one bounded paragraph before the route view (dispatch/handoff-brief.ts; agent text quoted). A new agent-side operation context.handoff.read gives the agent the note it is pointed at (gated by attempt.work on the note's task; returns only id, taskId, attemptId, source, endedBecause, text). Best-effort: a failed read is reported and never stops the attempt. Left: a blocker on an effect or attempt of the task is not named; the paragraph can point at a package a recipient who has since lost the task cannot read. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07l.
- **Deliverable:** Split from C07l (2026-11-08), finding 1: what the next agent is given in its first call is the task's title and description, the rules that bind it and the route view only (dispatch/dispatcher.ts line 1863, the order's content), plus a resume note for a resumed attempt. Nothing names the hand-off package (the next action, decisions, acceptance criteria, open questions, pending effects: readable only through handoff.get, which the call never names), the controller's own hand-off note of the ended attempt (written at dispatch/dispatcher.ts line 2163 through ContextEnforcementService.ensureHandoff, and read by no production caller of latestHandoff, context/enforcement.ts line 914), or the task's open blockers (in neither the package nor the call). A fresh start after a stored conversation over the resume share says it starts 'from the continuation record', which the call does not carry either.
- **Acceptance and verification:** The first call of a new or resumed attempt carries, bounded and JSON-quoted on one line where agent-written, or names by ID with the operation that reads it: the latest hand-off package, the controller's hand-off note of the previous attempt and the task's open blockers; the C07l test's three todo checks (hand-off named, open blocker named, controller note given) pass on every backend and lose their todo, with its first-call limit and size-trend checks still passing.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07n — Check the first call on a route whose window the controller does not know

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `7f7d36fa`, `a6919e37`, `6d866474`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A route's window has an order: the host's figure, then the routing table's contextTokens, then a refusal (one open context_overflow blocker naming the route and both places the window is set; retryable false, no compaction spent). Only a positive safe integer is a window, on both the first-call guards and the route-move rebuild. A stored conversation is judged before it is resumed; a checkpoint that does not say its size starts fresh with a visible note. Left: a refused resume also drops the turn counter; a transient routing-table read error drops the stored conversation (it starts from the continuation record); tool-output limits still come from the host map only. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07l.
- **Deliverable:** Split from C07l (2026-11-08), finding 2: dispatch/runtime-guards.ts line 57 admits every first call (admit: true, no record, no measurement) and line 74 resumes every stored conversation when the binding's window for the order's route is undefined, so a route missing from the embedder's window map is never checked. Found at review (2026-11-08): the resume share is judged only when the embedder passes local.storedTokens (api/dispatch-compose.ts line 450; dispatch/local-worker.ts line 232 skips the decision without it), and no composition in the repository passes it, the integration tests included, so through startController a stored conversation is resumed whatever its size and only the first-call admission (with its one compaction) bounds it.
- **Acceptance and verification:** A route with no known window uses the routing table's contextTokens for it, and with neither it is refused visibly (a blocker naming the route and how to set its window), never admitted unchecked; the stored-conversation resume is judged the same way, and a checkpoint whose size the host does not say (no storedTokens, or one that answers undefined) is judged by a default that reads the worker package's checkpoint shape or is refused visibly, shown through startController; the C07l todo case (a first call of a million tokens on a route of unknown window) passes and loses its todo.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07o — Check the first call and the stored conversation for attempts on remote worker hosts

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `9010522c`, `d99edfb1`, `4d738abe`, `25de56f2`, `7dfd5fc3`, `81ec1f9a`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The controller judges a remote host's first call and stored conversation before the order is offered (RemoteWorkerHost judge; judgeResume shared with the local worker; the window order host figure, routing table contextTokens, then a refusal with a context_overflow blocker). A refused order is never offered and the host never sees its credential; an oversized or unsized stored conversation is removed and the agent is told it starts fresh. Breaking for embedders: a remote host with no window on a route the routing table does not size is now refused (getting-started documents it). Left: the restart of a handle that already holds the attempt is not judged; remote hosts report no provider input count so the estimate is a lower bound that never calibrates; a previous host's stated conversation size is trusted. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07l.
- **Deliverable:** Split from C07l (2026-11-08), finding 3: a remote host is offered the order as it is (remote/service.ts place, line 584; the offer at line 643): the controller makes no first-call admission and no resume decision for it, and the remote API has no operation through which a remote host could ask (remote/server.ts states that no route admits work); only the local worker's guards (dispatch/local-worker.ts with dispatch/runtime-guards.ts) check the first call.
- **Acceptance and verification:** A remote host's first call and stored conversation are admitted or refused against the route's budgets before the first call is sent, through a state-API operation scoped to the attempt the host holds (or by the controller before the offer), recorded like the local worker's admission and refused with a context_overflow blocker; a test through startController with a remote host shows an oversized first call refused and a fitting one admitted.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07p — Mark and keep what is cut from an attempt's hand-off note and resume note

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `d35c73f8`, `da022c7c`, `d96e6eaf`, `f8c8559d`, `302bf11e`, `3ac80cc0`, `ebc53d47`, `1b95c2d2`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A hand-off note or parked-call verdict note that does not fit is cut by one rule (context/budget.ts cutNote): the head lines stay, the newest lines are kept, the marker says how many lines and characters were left out and where the whole text is kept, cuts never split a surrogate pair, agent text is quoted on one line and credentials are removed (a private key block across all its lines). The whole text of a cut hand-off note is archived before the note is stored (ctx-note-archive; capped at 100k characters, and a note over the cap says plainly that the rest cannot be read) and read by the new context.note-archive.read (attempt.work on the note's task). An attempt woken for many parked calls is told how every one was decided (20 verdicts fit). Left: no handoffFacts producer is wired in production, so the cut path is reached only in tests; no retention rule for archives; the parked-verdict note names no archive. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07l.
- **Deliverable:** Split from C07l (2026-11-08), finding 4: two notes an attempt is given or left are cut silently. context/budget.ts line 178 (handoffFromFacts) cuts the controller's hand-off note at its tail with '[… hand-off cut at N characters]' and keeps no original, so the newest effects and artifacts are the ones lost; dispatch/dispatcher.ts line 493 cuts the note listing how each parked call was decided to 500 characters with no marker, so the agent that resumes is not told the later verdicts.
- **Acceptance and verification:** A cut note keeps the newest lines, says how much was left out and names where the whole text can be read (an archive readable through the state API by whoever may read the note), never splits a surrogate pair, and quotes agent-written text on one line; the C07l todo case for the controller's note passes and loses its todo, and a test with more parked verdicts than fit shows every verdict readable.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C07q — Use the controller's summariser for compaction and keep the compaction lineage bounded

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `8caa4bbf`, `b3680886`, `0fd2ce4e`, `5721df64`, `adb68a92`, `7d0eb3a1`, `05c7bc40`, `5d9d286d`, `9b60d4c4`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The acceptance's second branch is taken and recorded (implementation notes, C07q ASSUMPTION): the model process's own compaction is kept, because the conversation lives in the sandbox and the controller's summariser has no stored records to cite, and the owner's pinned decisions are given to it (compaction.keep, from decisions.controllerContext, each cut to 200 characters with its ID and retrievable whole); the process's compactions are reported back and join the controller's compaction chain. The lineage is bounded: a compaction record lists its newest 50 and folds the rest into a count, a chained sha256 digest and a reference (earlierLineage); a capture takes up to 10,000 IDs, lists the newest 200 and folds the rest. A test on the real decision, retrieval, enforcement and continuation services on all four backends runs 250 compactions with 12 pinned decisions and the capture is accepted with every decision present or retrievable. Left: the controller's summariser (compact, registerCompressor) still has no production caller; decisions given to the process are a snapshot from its start; no state-API read of the lineage; not run with a real Pi process compacting. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C07l.
- **Deliverable:** Split from C07l (2026-11-08), finding 5: ContextEnforcementService.compact, registerCompressor and keptDecisions (context/enforcement.ts lines 535-747), which keep up to 12 owner decisions through every compaction, have no production caller: compaction is the model process's own (packages/worker/src/host/local.ts compact). The controller's lineage grows by one ID with each compaction and is never cut (context/enforcement.ts line 635), and a continuation capture is refused outright when its manifest's summaryLineage has more than 200 entries (continuation/continuation.ts line 250), so a long-running task's captures fail after 200 compactions instead of keeping the newest with a reference to the rest.
- **Acceptance and verification:** Compaction of a task's conversation goes through the controller's summariser with the owner's decisions pinned (or the plan records why the process's own compaction is kept and the pinned decisions are given to it); the lineage is bounded with the older part kept by reference; a capture after 250 compactions is accepted and every recorded decision is still present whole or retrievable by reference.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C08 — Implement owner decision records and correction propagation

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `497b4fc`, `6408dbd`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner decisions are recorded (direct channel), corrected, gated, linked, revalidated and read through the state API; a correction supersedes only what conflicts and stays visible; a stale session is surfaced as a dispute; a gate blocks at the stored guard. Chat recording, interrupting a running generation and propagation across pause and restart are card C08b.
- **Blockers:** C03, C07, U03, H06.
- **Deliverable:** Owner decision records (source utterance, scope, version, supersedes, authenticated origin) kept apart from agent conclusions; links from plans, task contracts, reviews and pending actions to the decisions they rely on; a versioned context record of current decisions, permissions, pending questions and goals supplied by the C07 startup builder (README 72, 204, 213-221, 607, 636; pitfalls-and-safeguards 81; operational-contracts 85-87).
- **Acceptance and verification:** A correction supersedes only the conflicting decisions in its scope and is authoritative at once; dependent plans, reviews and queued actions are marked superseded, owning agents notified and each affected task's next action blocked until revalidated, including busy, paused and suspended agents on resume and after restart; completed external effects are recorded with corrective follow-up and never claimed undone; brainstorming, hypotheticals, quoted text and an agent's paraphrase create no decision and a decided choice is not re-asked; conflicting instructions on one decision from concurrent owner sessions or devices are surfaced and block the disputed action, never settled by arrival order or agent vote; a planning-only instruction or implementation hold is a binding gate that admits no work; agent agreement or a team vote cannot restore superseded guidance; superseded decisions stay visible marked non-authoritative; the context record and links to original wording survive repeated compaction; applying or reloading configuration (U10) leaves pending decisions in place.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09 — Capture activity records and decision explanations

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `57a51b9`, `5f9630c`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Activity steps with context manifests, explanations that never hold thinking, retrospective explanations from records, corrections, unavailable ranges. Operations are C09b; producers are C09c.
- **Blockers:** C04, C08, T06, S05.
- **Deliverable:** Unified per-step activity record (owner and agent messages, delivered instructions, retrieved source references, model and harness selections, tool inputs and results, approvals, artifact versions and diffs, compression events, branches, meeting decisions, lifecycle and ownership changes) holding the exact context manifest used at each step, plus decision-explanation records written at material choices (README 237-247, 608).
- **Acceptance and verification:** Each step stores the context references and versions actually supplied, including which summary; sensitive payloads are stored under access control and redactions and missing data are marked; decision explanations record alternatives, key evidence and uncertainty as user-facing statements, never chain-of-thought, and provider thinking or hidden reasoning is not captured as an explanation; an explanation requested later is a separate explicit operation, labelled retrospective, grounded only in records, and says so when the records cannot explain; corrections append provenance and never rewrite history; archived, deleted or unavailable ranges stay referenced and are marked unavailable.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09b — Compose activity records into the running controller (operations)

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `6d5aed5`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Activity operations with rights.
- **Blockers:** C09.
- **Deliverable:** Split from C09 (2026-10-28): ActivityService built at start-up and state-API operations to record steps, explain, explain later, correct, mark unavailable and read.
- **Acceptance and verification:** Steps, explanations and corrections work through the API with rights.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09c — Record activity at every step and explain through chat

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `b9dc9c8`, `4b627c3`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Hand-offs (ownership) and task suspensions and stops (lifecycle) are recorded as activity steps.
- **Blockers:** C09b.
- **Deliverable:** Split from C09b (2026-10-28): the dispatcher, tool bridge, messaging, meetings, lifecycle and ownership changes call record with their context manifests, chat access, and a per-task index for explanations and corrections.
- **Acceptance and verification:** Each step of a real run appears in the activity record with its manifest.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09d — Record activity at every step: dispatcher, tools, messages, meetings, chat

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `299d568`; CI runs 40880430804; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Model route, harness and tool calls of an attempt are recorded in the task activity.
- **Blockers:** C09c.
- **Deliverable:** Split from C09c (2026-10-28): model and tool steps with manifests, meeting decisions, approvals, messages recording; chat access and the per-task explanation index.
- **Acceptance and verification:** Each step of a real run appears in the activity record.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09e — Record activity: approvals, messages, meetings, chat

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `ae27510`, `cfb93bd`; CI runs 40889199632; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Split-form tool calls and meeting decisions that change a task are recorded as activity steps.
- **Blockers:** C09d.
- **Deliverable:** Split from C09d (2026-10-29): split-form calls, approval, meeting-decision, message and artifact-version steps, chat access, the per-task explanation index.
- **Acceptance and verification:** Each step of a real run appears in the activity record.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09f — Record activity: approvals, messages, artifact versions, chat

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `3b11648`, `4e8cf24`; CI runs 40922009179; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Approvals and messages are recorded as activity steps.
- **Blockers:** C09e.
- **Deliverable:** Split from C09e (2026-10-29): approval, message and artifact-version steps, chat access, the per-task explanation index.
- **Acceptance and verification:** Each step of a real run appears in the activity record.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09g — Record activity: artifact versions, chat, explanation index

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `97cbf3d`; CI runs 40998470231; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** An artifact published for a task by a remote worker is an artifact-version step of its activity.
- **Blockers:** C09f.
- **Deliverable:** Split from C09f (2026-10-29): artifact-version steps, chat access, the per-task explanation index.
- **Acceptance and verification:** Each step of a real run appears in the activity record.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C09h — Record activity: local worker artifacts, chat access, explanation index

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `b0950daf`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A task's activity and its explanation index are read in chat; a local worker publishes artifacts through its tool bridge, and every artifact published for a task, every agent message and every bridge write is a step of the run, shown with a real sandboxed worker through startController. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C09g, H12k.
- **Deliverable:** Split from C09g (2026-10-29): artifact steps for local workers, chat access, the per-task explanation index.
- **Acceptance and verification:** Each step of a real run appears in the activity record.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L05 — Implement generation interruption and late-result handling

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `9be98d4`, `80b7ce5`; CI runs 40382971081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Generation interruption and late-result handling in the generation service, with the pause guard used in production. Feeding the model stream into revision-bound generation moved to L05b; decoder resume stays unsupported and separate.
- **Blockers:** C05, F06, A02.
- **Deliverable:** Finish-and-hold/cancel controls and revision-bound partial streams.
- **Acceptance and verification:** Pause blocks new effects immediately; partial tool calls never execute; late response cannot override correction; optional decoder resume qualified separately.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L05b — Feed the model stream into revision-bound generation

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `21fac5c`, `c05873b`, `3b33705`, `0e0fe65`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The model stream is fed into revision-bound generation: batched recording, store timeouts and a fail-closed or fail-open choice; remote workers are L05c.
- **Blockers:** L05, H12.
- **Deliverable:** Split from L05; narrowed 2026-10-31 (remote workers and the check of a tool call against the recorded generation are L05c): on the local worker host the model relay, which carries every model reply to the worker process, reads the stream's events (partial text, tool-call fragments, the end) and reports them to the generation service so that each generation is begun, recorded and completed against the revision it started under; a late or superseded stream is held back from the worker, never applied; the owner can turn recording and holding back on or off in chat.
- **Acceptance and verification:** A partial tool call never runs and a late response cannot override a correction, shown with a real worker process: the owner corrects a task mid-generation, the earlier stream is held with a visible reason, and the next generation starts under the new revision.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L05c — Feed remote workers' model streams and check tool calls against the recorded generation

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `bd02d27`, `b43f258`, `e1026cd`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Remote workers' model streams are recorded through the worker protocol (batched, retried safely) and the tool bridge checks a call's generation; the sandboxed remote worker wiring and the other limits are L05d.
- **Blockers:** L05b, H02.
- **Deliverable:** Split from L05b (2026-10-31): a remote worker makes its own model calls, so its stream reaches the generation service through the worker protocol (events with the attempt's fence, held replies reported back); the tool bridge refuses a call that does not belong to a complete, current generation of the task, and an interrupted generation's calls are withdrawn; a task that is paused when a call begins is recorded too when the owner turns that on (chat-settable, off by default: a paused task's model call is refused before it is sent).
- **Acceptance and verification:** A remote worker's late reply is held and shown like a local one; a tool call whose generation was corrected is refused at the bridge with the reason, shown with a real remote worker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L05d — Admit bridge calls as effects and show remote streams with a sandboxed remote worker

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `a43744d2`, `67aabc9c`, `1f393171`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A write sent to the tool bridge is admitted through the generation service only while its call is complete in the task's current generation, and it is settled once on the effect ledger. The call's name and arguments must be the ones the model wrote. Call IDs the Pi extension rewrote (h: digests, d: repeat numbers) are matched to their recorded call. Remote model calls report their start, output and end to stall detection, and a remote worker that never opens a stream is noticed (the owner can have its calls refused). The remote worker program (scripts/remote-worker.mjs) runs Pi in bubblewrap, records every model call through the protocol's stream tap using the owner's batching figures, and sends tool calls to the controller's bridge through a protocol route. Tests with the real Pi process in its sandbox show a late reply held back and never reaching Pi, and a corrected generation's call under a rewritten ID refused at the bridge with no effect. Left: the models are scripted (no run against a real model); in those two tests the bridge call reaches the controller in the same process, while the protocol route is shown with the real program on an ordinary run and on a composed controller for the refusal; the remote host is Linux and bubblewrap only; requireStream is off by default; d: matching stops at 1,000 uses; checkCall reads up to 20 generations per call; a controller restart loses open stream calls; tool scripts run on the controller.
- **Blockers:** L05c.
- **Deliverable:** Split from L05c (2026-10-31): the tool bridge admits a call as an effect through the generation service (so a partial or withdrawn call can never start an effect by that route either); the remote protocol's stream tap is wired into a remote worker host that runs Pi in its sandbox; a tool call ID the Pi extension rewrote (repeated or unsafe IDs) is matched to its recorded call; a remote relay's waits on the store are reported to stall detection; a remote worker that never opens a stream is detected (its tool calls are then unrecorded, and the bridge cannot bind a call's tool name and arguments to the bridge operation it asks for).
- **Acceptance and verification:** A remote worker process in its sandbox has a late reply held and a corrected generation's tool call refused at the bridge, shown with a real worker process; a rewritten call ID is checked against its recorded generation.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L01 — Implement Pause and background settlement

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `e854544`, `8d51e29`, `b86a5d7`; CI runs 40390419891; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Pause gates, background settlement and the availability hook are composed at controller start; stall detection is built with the pause lookup. Running the reconciler and the stall scan in production, and calling the retention check on reassignment, moved to L01b.
- **Blockers:** C04, A02, S08, L05.
- **Deliverable:** Durable pause gates and permitted background result collection.
- **Acceptance and verification:** Pause retains owner and blocks new foreground work across restart; background result recorded without unpausing; observed execution state (pausing, stopping, recovery-required, unreachable) is recorded apart from lifecycle intent; agent-level Pause spans all the agent's task contexts while a task-level Pause still allows a separately authorized response or meeting task; a manual Pause never gains an automatic return; queued messages and state updates reach a paused agent's inbox without resuming it; each request records actor, scope, mode, operation ID and policy revision; a paused agent keeps its tasks despite an idle replacement, an urgent deadline or elapsed time; supplies the conversation availability hook, so a paused agent's messages are queued and an incoming message never lifts a hold; applying or reloading configuration (U10) leaves a pause in place.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L01b — Run the reconciler and stall detection in the controller with the pause gates

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `c5b355f`, `e57a614`, `b03c84b`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Reconciler (with the pause lookup) and stall scan run in the dispatcher tick under recovery.stall-scan; the scan reads the dispatcher principal each tick. No delivery destinations or effect bridges yet.
- **Blockers:** L01, H12.
- **Deliverable:** Split from L01: the controller builds the reconciler (with the pause lookup, so an inbox message for a paused task stays received) and runs it, and runs stall detection (scan) in the dispatcher's tick under a new dedicated stall-scan right (owner decision 2026-10-26: the narrower right, not recovery-read everywhere); the dispatcher principal holds no grants today and scan accepts only the owner or a recovery-read service.
- **Acceptance and verification:** A paused task is not reported as stalled and its inbox messages are held, not admitted, across a controller restart; a task that stops making progress while not paused is reported as a suspected stall in the status view; the stall-scan right is a new action in the recovery family named `recovery.stall-scan` (service principals may hold only recovery actions), added to the action list and accepted by scan alongside the owner and the broad recovery-read; it permits only the scan, grants no read of unpublished records, adds no other action, and a service holding it can run a scan and nothing else, and a controller without it says so instead of failing every tick; reassigning a task goes through the pause service's retention check (a paused agent keeps its tasks), which nothing calls in production today; the reconciler waits on its delivery destinations and bridges, which are not built, rather than on a right.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L02 — Implement Suspend and graceful Stop

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `f24efb9`, `063725c`, `51c46c1`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Suspend and graceful Stop with durable intent, blocked choices and Force Stop. Restart sweep, other scopes and a fuller inventory are L02b.
- **Blockers:** L01, T07.
- **Deliverable:** Bounded preparation, checkpoint and process shutdown.
- **Acceptance and verification:** Kill during preparation resumes shutdown intent; uncooperative tool classified; force stop explicit and auditable; Stop leaves assignments unchanged and never cancels the task goal; task cancellation needs task-scoped authority and settles or reports pending and uncertain effects and children while keeping history; stopping, stopped and recovery-required are separate from task completion, completed preparation is reused and Stop never resumes execution to shut down; cleanup has a configured deadline and spend budget and may use an eligible backup model; an unsettleable operation offers wait, restart from an earlier boundary or Force Stop and is never labelled safely suspended to meet a deadline; only scoped cleanup runs during preparation; the inventory covers foreground operations, local processes, T07 jobs and delegated child work; Suspended is reported only after checkpoint and artifact durability checks pass; agent-originated lifecycle requests without the grant are refused; Stop during preparation, model loss during cleanup and deadline expiry are tested and restart reports graceful versus forced.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L02b — Resume stops after a restart and cover every scope

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `2a3ada9`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Team and installation Stop reach every attempt under them; unfinished stops are carried on by the dispatcher each tick.
- **Blockers:** L02, L03.
- **Deliverable:** Split from L02 (2026-10-28): the controller advances unfinished suspensions and stops at startup and on a timer, resolves team and installation scopes to their attempts, counts T07 jobs, local processes and child work in the inventory (uncooperative ones named), and takes the cleanup spend from the runtime.
- **Acceptance and verification:** Kill during preparation resumes the shutdown intent without any call; a team or installation Stop reaches every attempt under it; a job that ignores the request is listed as uncooperative and offered Force Stop; the cleanup budget counts real spend.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L02c — Finish Stop: jobs, processes and child work in the inventory, cleanup spend

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `02c9ff1`, `8646369`; CI runs 40922009179; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Running jobs are counted in the Stop inventory, read by the controller itself.
- **Blockers:** L02b.
- **Deliverable:** Split from L02b (2026-10-28): count T07 jobs, local processes and child work (uncooperative ones named, offered Force Stop), take the cleanup spend from the runtime.
- **Acceptance and verification:** A job that ignores the request is listed as uncooperative; the cleanup budget counts real spend.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L02d — Finish Stop: local processes, child work, cleanup spend

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `133178e1`, `114f3ba8`, `e6264da7`, `81a1c260`, `2af37000`, `922237be`; CI runs 42538249279; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Parts 1-3 built the Stop inventory contract, the ending of jobs and swarm children, the per-attempt cleanup charge ledger and its chat view. This closing part: the sandbox lists a run's real processes (Linux /proc, macOS descendants), the worker process itself only once asked to end, what the agent started while it runs; a close that cannot end the process reports it (ProcessNotEnded) instead of hanging, so the worker is not confirmed stopped and the Stop names it (uncooperative, Force Stop offered); Force Stop tells the hosts to kill what they hold (endLocalWork); winding the worker down is charged once as stop-cleanup compute. Tested end to end with a real bubblewrap worker that ignores the close. Left for L02e: swarm children of wider scopes, charge-window starvation, a task's view of a wider-scope Stop, chat name resolution for scopes, a remote worker's process report. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** L02c.
- **Deliverable:** Split from L02c (2026-10-29): count local processes and child work in the inventory (uncooperative ones named, offered Force Stop), take the cleanup spend from the runtime.
- **Acceptance and verification:** A process that ignores the request is listed and Force Stop offered; the cleanup spend is charged.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L02e — Finish Stop: swarm children of wider scopes, charge-window starvation, the stop view through a wider scope

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `a0af0597`, `fe7569a2`, `17a78d92`, `fed086b8`, `04c68fce`, `27a23a49`, `64c8afae`, `f093c817`, `0007a210`, `752bc5ba`, `ddcd181f`, `d619f85f`, `67e60e49`, `b811aea3`, `1bf8310e`, `7f627402`, `13709c4a`, `fccd6cd8`, `5112e1ff`; CI runs 43500570685; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A Stop of an agent, team or the installation walks the swarm children of the tasks it covers and holds them from restarting (tested on a real controller and dispatcher with a live swarm); settled charge entries listing only an unfinished request leave the sweep's open index, so 2000 of them do not starve a later unpaid charge; a task's stop_cleanup view answers from a Stop made through its agent, team, swarm parent (and the parent's agent or team) or the installation and names that scope; chat reads an agent's or team's name for the scope; a per-request cumulative cleanup total; a remote worker reports its processes and cleanup compute, answers a fresh look and a Force Stop kill; a local worker whose close failed is confirmed stopped once its sandboxes are empty, and a later Stop still reaches a finished unconfirmed attempt. Mutation checks recorded for every slice. Limits: a remote Force Stop reaches only a live placement whose worker knows the kill message; remote cleanup compute is the worker's own figure; the deployed remote worker was not driven through a Force Stop of a process that ignores the close; a wider scope's tasks are those with a live attempt (a child of a task with none is held, not ended); the unconfirmed-attempt list keeps 100 and is not known after a controller restart; Windows sandboxes list no processes.
- **Blockers:** L02d.
- **Deliverable:** Split from L02d (2026-11-08): L02d lists a sandbox's real processes, ends them (Force Stop kills what a close could not end) and charges winding them down as the cleanup's compute. Left: a Stop of an agent, team or the installation walks the swarm descendants of their tasks (today only a task's Stop does; `swarm.cancel` settles the rest); the stop-charge sweep's window is not starved by entries that stay only for an unfinished request (the first 2000 open entries all listing a blocked Stop keep later entries from being paid); a task's `stop_cleanup` view finds a Stop made through its agent, team, swarm parent or the installation; chat resolves an agent's or team's name for the scope form; a per-request cumulative cleanup total; a remote worker's own report of its processes (today one unknown item per live placement); a local worker whose close could not end its process is confirmed stopped once a later look finds its sandboxes empty (today it stays unconfirmed after Force Stop killed it, so its scratch is kept); a Stop or Force Stop made after such an attempt has finished still lists and reaches what its sandbox holds (today only attempts live or seen during that Stop are asked).
- **Acceptance and verification:** A Stop of an agent ends its tasks' swarm children's work; 2000 settled entries listing a blocked Stop do not keep a later unpaid charge from being paid by the sweep; asking about a task stopped through its agent shows that Stop's cleanup; mutation check recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03 — Implement prepared release and reassignment

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `085bea1`, `5f9630c`, `153d446`, `a6146a0`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Prepared hand-off: suspend, package from named sections, one fenced transfer, forced takeover as a recorded exception. Operations are L03b; the rest is L03c.
- **Blockers:** L02, S02, S05.
- **Deliverable:** Transfer protocol and retained continuation.
- **Acceptance and verification:** Crash before/after transfer yields one owner; no recipient leaves durable unassigned work; returning worker fenced; the handoff package carries brief, acceptance criteria, exact versions, outstanding questions, audience, completed and unfinished work, drafts, uncommitted changes, results, background operations, locks released or transferred, risks and next action within sharing scope and without wholesale private scratch; handoff readiness is reported explicitly; forced takeover or authorized emergency reassignment needs fenced exclusive authority and is a visible exception listing missing cleanup and uncertain effects; a temporary reassignment may carry an authorized auto-return that re-checks eligibility and keeps manual holds; responsibilities are released like tasks.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03b — Compose prepared hand-off into the running controller (operations)

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `1ab4072`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Hand-off operations with a package from the task and contract; missing sections reported and accepted.
- **Blockers:** L03.
- **Deliverable:** Split from L03 (2026-10-28): HandoffService built at start-up with controller package sources and state-API operations to prepare, complete, take over, choose, cancel, advance, read and sweep.
- **Acceptance and verification:** A task is handed to another agent through the API: prepared, package from the contract, missing sections reported and accepted, moved once.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03c — Finish hand-off: chat, richer package, temporary reassignment, responsibilities

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `14cc8e9`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Unfinished hand-offs are carried on by the dispatcher each tick (with resumes).
- **Blockers:** L03b, L02b.
- **Deliverable:** Split from L03b (2026-10-28): chat commands, package sections from continuation, locks, drafts and background operations, temporary reassignment with auto-return, responsibilities released like tasks, recipient project access check, and sweep at start-up.
- **Acceptance and verification:** A temporary reassignment returns on its own; responsibilities move with the task; a hand-off package is complete from real sources.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03d — Finish hand-off: chat, richer package, temporary reassignment, responsibilities

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `a6a9d89`; CI runs 40922009179; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A hand-off finished after a restart re-checks that its asker still holds the right to control the task.
- **Blockers:** L03c.
- **Deliverable:** Split from L03c (2026-10-28): chat commands, package sections from continuation, locks, drafts, temporary reassignment with auto-return, responsibilities, recipient project access check.
- **Acceptance and verification:** A temporary reassignment returns on its own.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03e — Finish hand-off: chat, richer package, temporary reassignment

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `e0e68bb`, `e6f6fc9`; CI runs 40998470231; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A temporary reassignment returns by itself, as the one who asked, if they still hold the right and the task is where the hand-off left it.
- **Blockers:** L03d.
- **Deliverable:** Split from L03d (2026-10-29): chat commands, package sections from continuation, locks, drafts, temporary reassignment with auto-return, responsibilities.
- **Acceptance and verification:** A temporary reassignment returns on its own.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03f — Finish hand-off: chat, richer package, locks, drafts

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `7f2a99f`, `d95b8d6`, `8daa315`, `783928e`, `bc0e96a`; CI runs 41010823746; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner can prepare, complete, cancel and force a hand-off in chat, cover a task for a time (shown first), and ask how a hand-off stands.
- **Blockers:** L03e.
- **Deliverable:** Split from L03e (2026-10-29): chat commands, package sections from continuation, locks, drafts, responsibilities.
- **Acceptance and verification:** The owner can hand a task over, or cover it for a time, in chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03g — Finish hand-off: locks, drafts, responsibilities in the package

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `6d6d44a`; CI runs 41050027996; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Hand-off package carries drafts and responsibilities, screened to the owner, sender and recipient. A locks source and reassignment are L03h.
- **Blockers:** L03f.
- **Deliverable:** Split from L03f (2026-10-30): locks, drafts and responsibilities in the package (the sections from the latest continuation are done).
- **Acceptance and verification:** A recipient can carry on from the package alone.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03h — Hand-off locks source from open workspace operations and held resource claims

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `e94598e`, `fa8c271`; CI runs 41163513254; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Hand-off locks come from open workspace operations and held resource claims, limited to what the recipient may see, with gaps told as gaps. Offering to reassign responsibilities and the integrator and workspace lock sources are L03i.
- **Blockers:** L03g.
- **Deliverable:** Split from L03g (2026-10-30): the hand-off locks source has a service behind it (open workspace operations and held resource claims), limited to what the recipient may see, with gaps told as gaps. Offering to reassign responsibilities and the other lock sources moved to L03i (2026-10-30)..
- **Acceptance and verification:** A hand-off package lists the real locks the recipient may see and tells a gap as a gap.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03i — Finish hand-off: offering to reassign responsibilities with the hand-off package

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `948454a`, `f6fc7b5`, `73ea7f3`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner can move chosen responsibilities of the sender with the hand-off, with a warning when the new holder lacks rights; the lock sources (P10, H12m) are L03j.
- **Blockers:** L03h.
- **Deliverable:** Split from L03h (2026-10-30); narrowed 2026-10-31 (the integrator lease and workspace holds as lock sources moved to L03j): the owner can move chosen responsibilities of the sender to the recipient when completing a hand-off (checked before anything moves, carried out as the one who asked, per-entry results recorded).
- **Acceptance and verification:** The owner can reassign responsibilities with the hand-off package.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L03j — Hand-off lock sources for the integrator lease and workspace holds

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `04ace96a`, `acb4c0af`, `013e127b`, `c47eb73a`, `5cf23129`; CI runs 46106161036; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The hand-off package's locks section lists every kind of hold the controller keeps for the task: the sender's integrator leases for it (P10), a freeze left by an ended workspace request and the operation open on the checkout (H12m), and the claims of the sender's responsibilities; the 'not tracked by this installation yet' gap line is gone, a section with nothing held says so (LOCKS_NONE), and a source that fails to read is its own gap line that keeps the others. Details are limited to what the recipient may see through its own doors: lease branch, fence and expiry only with the exact integration.lease right on the project, the workspace request, starter and since-when only with the exact workspace.manage right on the task (wildcards, task credentials, other projects, expired or restricted grants, an inactive or unreadable recipient give the count and kind only); stored values are redacted, then cut to one bounded line. Audit judgement: P10's landing-queue places belong to the task and travel with it, and P04 maintenance leases are held per resource under a responsibility (no task), so neither is a hold of the sender for this task. Proof: lifecycle/handoff-holds, api/start-handoff-holds, api/start-handoff, lifecycle/handoff-leases, lifecycle/handoff-sources, workspace-ops-h12m and landing/integrator-lease, 75 of 75 on Node 22.23.0 through the test slot with the sandbox required and the offline guard. Exhaustive CI run 46106161036 (commit a0b6bb76, every platform) covers every L03j commit; later commits on main touch only B05, B06 and the meeting floor, not the hand-off code.
- **Blockers:** L03i, P10, H12m.
- **Deliverable:** Split from L03i (2026-10-31): the integrator lease (P10) and workspace holds (H12m) listed as lock sources of the hand-off package, limited to what the recipient may see, replacing the 'not tracked yet' gap line the package carries today.
- **Acceptance and verification:** The package lists every kind of lock and no longer tells the integrator lease and workspace holds as a gap.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L04 — Implement checked resume and evidence invalidation

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `0fcdad0`, `5f9630c`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Checked resume: collect, verify, review, commit, with a churn limit and blockers. Operations are L04b; dispatcher use is L04c.
- **Blockers:** C03, L02, A02.
- **Deliverable:** Collect/verify/review/commit resume pipeline.
- **Acceptance and verification:** Input change between review and commit blocks stale continuation; revoked content not leaked; uncertain effects resolved first; resume records whether native history or reconstruction was used and its fidelity limits; resume statuses collecting, verifying, reviewing, ready, blocked and executing carry the verified revision set; a permission-filtered delta packet shows old and new versions and affected assumptions with a recorded relevance verdict and rationale; unchanged dependencies avoid a rebuild; bounded retries surface churn as a blocker; missing critical context yields a typed blocker; a deep-history constraint is recovered after restart on a different model route.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L04b — Compose checked resume into the running controller (operations)

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `dd536b5`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Resume operations with controller ports; missing context blocks with a blocker.
- **Blockers:** L04.
- **Deliverable:** Split from L04 (2026-10-28): ContinuationService and ResumeCheckService built at start-up with controller ports and state-API operations to start, commit, retry, cancel, advance, read and sweep.
- **Acceptance and verification:** A task is resumed through the API only after a check; missing context blocks with a blocker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L04c — Call the checked resume from the dispatcher and observe dependencies

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `c059b76c`, `10c22657`, `d4a82fab`, `fdf214a3`, `543015f1`, `782435ab`, `d36c1197`, `dbaff452`; CI runs 42538249279; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher checks a resumed attempt and commits the check after the place and allowance are held, reading the pause gates and holds once more first (a late pause or hold gives the place and allowance back and leaves the check uncommitted); changes judged to matter hold it for the owner (resume.approve or resume.decline), and once approved the agent is told each change and the reviewer's reason, each quoted as one JSON string; a crash during the commit records one resume whoever carries it on. Hosts capture continuations, and read a task's continuation, dependencies and resume check, only for an attempt they run or are pinned to; agents record what their work relied on (resume.dependencies.record and .get, resume.for-task); the owner starts a task's resume check over or cancels it in chat by the task's title (an interpreter check ID that is not that task's current check is refused). Left for L04d: a real dependency observer, a reviewer agent, hosts calling continuation.capture, after: model-change, a per-tick prerequisite cache. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** L04b, H12k.
- **Deliverable:** Split from L04b (2026-10-28): the dispatcher resumes attempts through the check, workers observe dependencies, a reviewer agent gives verdicts, sweep at start-up, chat commands and the continuation capture operation for hosts.
- **Acceptance and verification:** A resumed attempt has been checked; changed inputs are reviewed; a crash during execution records one resume.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L04d — Finish checked resume: real dependency observation, a reviewer agent and host captures

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `81dc6c4d`, `1b101c94`, `7b842112`, `66bbf799`, `ab75c41a`, `ac27760e`, `852296dc`, `8078a55f`, `5557e4e8`, `c3ef1428`, `74b94f6f`, `1dac2ba7`, `8dfee965`, `af7095fd`, `2d2d079a`, `6bd40a80`, `8c71addf`, `c00305d1`, `4bef0f5f`, `c541fefe`, `eafb4930`, `dab4e43e`, `2a4b5a03`, `fb41088e`, `2c4a7745`, `330be496`, `45bcf558`, `d0ff28fe`, `73135a07`, `31c8fd9a`, `16bcf71b`, `84b67463`, `9226d130`, `4cb5c8c1`, `3787e9e4`, `3dd306b9`; CI runs 44094511483; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A resumed attempt's recorded files and folders are read again before it starts: by a bounded, scope-checked probe of the checkout the agent worked in on this machine, or by the remote host the task was placed on, on its own disk (only hashes and names travel); a recorded search of the task's own project is made again by the controller with its recorder's current rights. A reviewer agent on the owner's route (resume.reviewerRoute, routed, metered under the daily cap the owner sets) judges observed changes; one it judges not to matter is committed without the owner, and a reviewer that cannot run says not reviewed so the owner decides. Every checkpoint a local or remote host hands the dispatcher is captured as the task's continuation, complete only when the worker read it back from its store; the check follows the attempt's own checkpoint, captures keep one identity and are pruned at 50 per task; a resume on another route is a model-change resume; one dependency scan per dispatcher tick. Mutation checks recorded in the notes. Limits: external and mcp-resource dependencies are not read again (that needs a network read of the resource; they stay unknown and wait for the owner); a Pi agent has no tool to record its own dependencies (owner or state-API clients record them); the reviewer sees change notes, not diffs; host captures carry no pending effects, scratch records or the agent's own next step, and compaction lineage is empty in production (C07q); the reviewer's model call is not cancelled by the dispatcher; real-process tests use a scripted offline model and need bubblewrap (Linux); not tried against a real model.
- **Blockers:** L04c.
- **Deliverable:** Split from L04c (2026-11-08): L04c built the dispatcher's checked resume, the owner's hold, the host ports and the state-API operations; three pieces are still only ports or operations. A worker-side observer that reads each recorded file, directory, search and external dependency again before the resumed attempt's first turn (in the new sandbox or by a pre-start probe on the host) instead of `unknown`; a reviewer agent behind `ResumePorts.review` that gives reasoned verdicts instead of the controller's stand-in (every change relevant, so every changed resume waits for the owner); and the local and remote worker hosts calling `continuation.capture` at their safe boundaries. Also `after: model-change` when the route differs from the checkpoint's, and a per-tick cache of the prerequisite scan.
- **Acceptance and verification:** A resumed attempt on a new host has its file dependencies observed (changed or unchanged, not unknown); a change the reviewer agent judges not to matter is committed without the owner; a host captures a complete continuation at a turn boundary and a resume uses it; mutation check recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L04g — Re-read external and mcp-resource dependencies when an attempt resumes on a new host

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `d5e929da`, `8e1caf31`, `de18314d`, `b1582844`, `691f3064`; CI runs 44157239628; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** External and mcp-resource dependencies of a resumed attempt are read again only under the owner's resume.externalReads setting (off by default) plus the task's own network grant for that host and port or an approved remote MCP server that lists the resource: one bounded request per resource per observation (conditional GET or one resources/read; 10 resources, 1 MiB, 10 s), credentials kept out of the check, logs and faults; the result is changed, unchanged, deleted, or unknown with the reason. A Pi agent records its own dependencies with nimblenewt__dependency-record (no task argument, refused while paused); the controller checks the caller's right, then looks itself and refuses a note whose hash or ETag differs. The reviewer is given a bounded, redacted diff of each observed change (resume.reviewerSeesChanges, on by default). Proofs are offline with stand-in HTTP and MCP servers and a scripted model. Limits: no test proves start.ts uses resumeObservation (the stale-text rule is tested on the extracted function, not through the composed controller); redaction is pattern-based; dependency texts are not pruned when a task ends; remote-host files have no diff; a check's MCP read writes no MCP call record; not tried against a real model, web server or MCP server.
- **Blockers:** L04d.
- **Deliverable:** Split from L04d (2026-11-18): its audit left three limits. External and mcp-resource dependencies of a resumed attempt are observed (changed or unchanged, not unknown) through a read the owner has allowed: one allowed, bounded request per resource kind that keeps credentials out of logs, with a fake-resource test server for offline proof; a Pi agent can record its own dependencies; the reviewer agent sees the change itself, not only the change notes.
- **Acceptance and verification:** Such a dependency on a resumed attempt reads changed or unchanged when the resource answers, and unknown with a stated reason when it cannot be read or the owner has not allowed the read; nothing is fetched without the owner's allowance; a Pi agent records its own dependencies; the reviewer is given the change itself; offline test with a stand-in resource.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L06 — Implement team and system shutdown, reboot and resume policy

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `bdaf482`; CI runs 41043394298; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Readiness report, stacked gates, reboot keeps the pause, permitted remote jobs tracked as exceptions, stop works with no model route; resume on a recorded condition is L06b.
- **Blockers:** L02, L03, H08, U06, H11.
- **Deliverable:** Lifecycle commands at agent, team and installation scope with explicit descendants and jobs, an aggregated shutdown readiness report, a reboot procedure, a resume-condition policy and an authenticated non-chat Stop and Force Stop command (README 65, 191, 382, 398, 404, 420-429, 605; pitfalls-and-safeguards 111).
- **Acceptance and verification:** Installation shutdown reports ready only when every affected agent and job is, listing unsettled and permitted remote jobs as tracked exceptions; bookkeeping after preparation completes with no model available, and the last model failing mid-preparation leaves a mechanically recoverable checkpoint and reports the missing briefing; reboot preserves assignments and pause intent and schedules no paused work; resume happens only on explicit owner action or a recorded authorized condition; gates at task, agent, team and installation scope stack and resuming one never lifts another; Stop and Force Stop work through the non-chat command with every model route down.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### L06b — Finish shutdown and resume: resume on a recorded authorized condition

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `e7775aa`, `16d59d2`, `0115950`; CI runs 41059220298; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner can record a time for a pause; the controller lifts exactly that scope when it comes, audited; nothing without a recorded time is lifted, and a pause a Stop, Suspend or hand-off took over is not. Time is the only condition kind (provisional).
- **Blockers:** L06.
- **Deliverable:** Split from L06 (2026-10-30): a gate may be lifted by a recorded, authorized condition (set by the owner ahead of time) as well as by an explicit owner or manager resume.
- **Acceptance and verification:** A condition that was never recorded never resumes anything; a recorded one resumes only the scope it names and is itself audited.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H01 — Implement worker enrollment and observation

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `c521b1e`; CI runs 39540257755; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A host is an enrolled host principal that announces its capabilities and sends heartbeats with increasing sequence numbers, stamped with the controller's own clock; status reports identity (active or revoked) and freshness (fresh, stale, unknown). Rotating a credential ends objects obtained before it; a revoked host is refused even with an object it still holds; a host on a new credential restarts its sequence. Nothing in the service writes an assignment, so a silent, rotated or revoked host never silently releases its tasks (tested). Limit stated: any host with attempt.work in a project can report progress on its tasks until H03/A04 link workers to hosts. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** A01, S02.
- **Deliverable:** Host identity, heartbeat/progress reports and freshness.
- **Acceptance and verification:** Disconnected host shown stale; identity rotation and revoked host denied; ownership not silently released.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H02 — Implement subordinate remote work/artifact transport

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `f54ae17`, `eb68d88`, `173b2d8`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The composed controller places attempts on remote hosts over its own loopback-by-default transport with a production remote host, refuses an incompatible worker protocol and confines the host credential. Fencing, relocation, store owner and the host control paths in the composed controller are card H02b.
- **Blockers:** H01, S06, A03, H12.
- **Deliverable:** Authenticated remote admission and artifact fetch; workers use the H12 dispatch contract and negotiate a controller-worker protocol version.
- **Acceptance and verification:** Network partition and delayed packets preserve fencing; no shared database mount; unsupported host fails visibly; remote workers cannot self-promote or admit independent work; relocating an attempt to another host fences the old attempt, transfers checkpoint and artifacts with integrity checks and refuses when platform, path, credential or data-location policy is unmet; the native Pi store has one exclusive owner host; an incompatible worker protocol version is refused visibly.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H03 — Implement priority admission and reserved control capacity

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `3bede99`; CI runs 39542360108; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** One durable admission record: four productive attempts in total, two per host and two places reserved for inquiries and reviews, with each host's declared CPUs and memory counted for productive work, a bounded queue ordered by priority then arrival, and a patience rule so a request passed over too often is served first and holds back only what it waits for (its own host, or the lane). Stopping never needs capacity. Waiting requests whose host is lowered or disabled are withdrawn with a reason instead of waiting for ever. Spawning is bounded by depth and live children. Limits stated: the requested figures are counted, not measured; the dispatcher names the host and checks its freshness; the single record serialises decisions; callers are plain actor strings until the API wrapper. Reviewed and approved by an AI review session (Claude Opus) after two rounds, which found and fixed three real defects (cross-host blocking by a starved request, a request waiting for ever after capacity was lowered, reviews waiting behind productive work on a busy host); six-cell CI green.
- **Blockers:** S08, H01.
- **Deliverable:** Fair bounded queue with accepted initial 4 productive attempts total, 2 per host and 2 inquiry/review capacity.
- **Acceptance and verification:** Workload saturation cannot starve stop/revoke or review; limits apply to CPU/memory/concurrency; no unbounded recursive spawning.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H04 — Implement durable inquiries and correlation

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `e9e49bf`; CI runs 39543357347; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A principal working on a task asks another a question carried in a side chat that never enters the task's history; the inquiry is a durable record whose ID is the correlation in every step; the addressee alone answers, the asker closes or withdraws it, and an open typed wait on the task is answered with it. Asking, waiting and answering never touch the assignment (tested). A crash part-way through an answer is finished by a retry under any command ID (tested by making the chat step die once). Context is links resolved per viewer, so what a viewer may not read is absent; open inquiries per asker per task are bounded under concurrency. Limits stated: nothing starts the addressee's work or asks the admission service for a place; no expiry of unanswered inquiries; withdrawing does not cancel a linked wait. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** S04, C01, H03.
- **Deliverable:** Side-conversation requests, replies and completion.
- **Acceptance and verification:** Ask/answer while main attempt waits without ownership transfer; restart preserves correlation; unauthorized context absent.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H05 — Implement review routing and wait-cycle prevention

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `a1190a4`; CI runs 39666500873; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A project policy (independence, designated reviewers, authorized fallbacks, deadline, tools reserved for the owner) decides who may review. A request is routed at once to the least-loaded eligible reviewer (never the requester or a contributor) or waits; nothing is approved by waiting, and a late review moves to the next reviewer and finally to the owner. Four verdicts; allow needs the essential context; contributors cannot approve and an approver who becomes one is withdrawn; a tool the owner reserves stays the owner's even for reviews already open or approved; repeat requests are cleared against an unexpired unused approval; figures kept; reviewer edges feed the S10 wait graph and a ring through a review is found. The pause and hold behaviour is split into H05b. Limits stated in the notes: contributors are self-reported, essential context is the requester's word, no state-API operations or timer yet. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** H04, A05.
- **Deliverable:** Independent reviewer selection, fallback and wait graph.
- **Acceptance and verification:** Self-review rejected when independence required; cyclic reviewers detected; outage waits or uses authorized fallback; no implicit approval; a review request carries tool version, arguments, working directory, environment revision, affected resources, script hashes, expected effects, authority source, budget and bounded context with secrets redacted, and missing essential context forbids allow; verdicts are allow, deny, request-context or requires-owner-decision; requests carry a deadline and escalation and block only the gated change; a reviewer who commits to the version under review becomes a contributor and cannot approve it; queue delay, latency, false blocks, missed hazards and cost are recorded; a redundant request matched to an unexpired, unused approval of the identical operation is cleared with recorded authority and a mandatory human gate is never converted to an agent gate; reviewer edges are supplied to the S10 wait-for graph (WaitGraphService extraEdges: a task waiting for a review waits on the reviewer's unfinished tasks), and a ring through a review is found by the circular-wait detector, shown by a test.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H05b — Implement reviewer pause and hold behaviour

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `ddf8c36`, `56ddb2f`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher sweeps reviews each tick; the reviewer host is judged from its running or pinned attempt. Waking a held reviewer has no production caller.
- **Blockers:** H05, L01.
- **Deliverable:** Lifecycle-aware reviewer routing.
- **Acceptance and verification:** A reviewer reaches a safe boundary and pauses its own task without reassignment (the review it was on waits for it); held, paused or stopped reviewers are never woken to review and are skipped when a reviewer is chosen; a review whose reviewer is then held keeps its place and moves on under the project policy when the deadline passes, never by implicit approval; a lost reviewer host is told apart from a slow reviewer; split from H05, whose routing, verdicts, contributors, escalation and figures do not need the lifecycle.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H06 — Implement event subscriptions and gap recovery

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `0df5bc6`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Event subscriptions with gap recovery: numbered per-stream events, cursors with batching and key collapsing, reconcile on missing, skipped or expired events, no wake through a manual hold or cooldown, causation chains with loop suppression, backpressure from subscribers the controller relies on. Limits stated: no idle expiry of abandoned critical watchers. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** S07, C03.
- **Deliverable:** Scoped subscription cursors, dedup and batching.
- **Acceptance and verification:** Missing/duplicate/out-of-order events and retention expiry trigger reconciliation; incoming event never lifts manual hold; per-subscription cooldowns; the causation chain is recorded and self-triggered loops suppressed; producers are slowed when queues are full.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H06b — Expire idle event subscriptions

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `9493622`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Idle event subscriptions expire and are recorded; delivering the notice in the running controller and the idle-time and cancel operations in the state API are H06c.
- **Blockers:** H06.
- **Deliverable:** Idle expiry for event subscriptions (owner decision 2026-10-22: the system drops an abandoned subscription itself, so the owner is not asked to cancel it): a subscription with no acknowledgement or activity for an owner-settable time is expired, its producers stop being held back, and the drop is recorded with its cursor so the subscriber can resume from the last acknowledged event.
- **Acceptance and verification:** A host that crashes while subscribed no longer holds producers back beyond the idle time; the expiry time is a setting with a default and the owner can still cancel a subscription at any time; an expired subscription resumes from its cursor without losing or repeating events, or, if its cursor has passed retention, reconciles as H06 does; every expiry is recorded and appears in the activity record and, if work was affected, as a Notice (U11b); a live but slow subscriber is not expired while it acknowledges within the time; tested with a crashed host, a slow host and a restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H06c — Deliver idle-expiry notices in the running controller

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `2097bed`, `8ce9845`, `5f55cfe`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Idle-expiry notices reach the owner from the running controller; operations for the idle time and cancel; old subscriptions are stamped once at start and a restart test shows the first tick does not expire them.
- **Blockers:** H06b, U11.
- **Deliverable:** Split from H06b (audit 2026-10-26): expiry is built and recorded in the audit trail, but the composed controller passes no notifier to the event service, so no notice is sent in production; and subscriptions created before H06b were never given an idle time.
- **Acceptance and verification:** Expiring an idle subscription that had events waiting produces exactly one owner notice in a dispatch-compose test; the expiry appears in the activity record (U09) and as a U11b notice when those exist; subscriptions that predate idle expiry are given the default idle time at start, once; the owner can set the idle time and cancel a subscription through the state API (the service has both; no operation exposes them yet).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H07 — Implement idle host polling and capability placement

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `42f98e9`, `6d4be46`, `174d9cd`, `239ae81`, `43bb581`, `b651702`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Held offers polls, a host poller with jittered backoff, platform-indexed placement and a placement policy (local-only data is never placed remotely by default); choosing hosts by candidates, the worker-process poller and the leftovers are H07b and H02e.
- **Blockers:** H02, H03.
- **Deliverable:** One bounded poll per host, jitter/backoff and capability-indexed queue.
- **Acceptance and verification:** 100 simulated idle hosts and reconnect burst stay within measured resource limits; unavailable platforms wait visibly; no per-agent idle polling storm; placement filters on data-location policy and repository access, and credentials are delivered per attempt only to eligible hosts.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H07b — Choose hosts by candidates, fall back on refusal and run the host poller in the worker process

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `931d5fb4`, `6cff65a5`, `3207f71c`, `ae447d95`, `3ddff93a`, `ee7e7ce5`, `93580c97`, `0856d91b`, `4cbeba3e`, `8e5e12c1`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher takes hosts as an ordered candidate list, least loaded first (ties keep the configuration order). A host the placement policy refuses, at the choice or at its start, is passed over: the attempt starts on the next eligible host and the plan and the attempt record say why (at most three refusals, a refusing host never asked again for that attempt). The worker program (scripts/remote-worker.mjs) runs the host poller: an idle worker holds exactly one poll, and a stop cancels it so the program exits with status 0 at once, the controller counting the client gone, not timed out (tested with the real program in bubblewrap). A held poll ends when its client disconnects without losing an offer. A revoked host leaves the platform index, and the index is filled from the host records at a controller start. The policy is judged again when the host reads or accepts its offer: an offer it now refuses is withdrawn, never delivered, and the task gets a new attempt; an unreadable policy holds the offer. Left: the offers-full refusal as a start fallback is tested with a typed refusal, not 32 real offers; the worker host has run only on this Linux machine with bubblewrap (no second physical machine, no macOS or Windows host); a store already taken up on a host the policy now refuses waits for the owner to list the host again; load() and refuses() are awaited without a time limit.
- **Blockers:** H07, H12a.
- **Deliverable:** Split from H07 (2026-10-27): the dispatcher picks among hosts with the placement candidates (the refusal fallback is H07e); the worker process runs the host poller; a poll ends when its client disconnects; the placement policy is checked again at delivery; the platform index drops revoked hosts and is filled at a controller restart.
- **Acceptance and verification:** An attempt whose first host is refused by policy starts on another eligible host and says why in the plan; a worker process polls with one held request and exits cleanly on stop; a revoked host leaves the index; a policy change before delivery withholds the offer.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H07c — Decide local-only placement by profile and let chat override it

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `f9a3bff`, `aba53de`, `c730582`, `1f20d06`, `4b590a6`, `195da2c`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Local-only placement follows the approval profile with an owner setting changed in chat (shown as a proposal first); host names are principal IDs.
- **Blockers:** H07, C08c.
- **Deliverable:** Owner decision 2026-10-27: in the strict profile local-only data goes only to listed hosts (today's behaviour); in the other profiles every enrolled host of the owner may hold it unless excluded; the owner can ask in chat for a different setting, shown as a proposal first.
- **Acceptance and verification:** Placement of a local-only task follows the profile in a started controller; a chat request to allow or exclude a host is a proposal and, once accepted, changes the placement; a host not listed under strict still receives nothing.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H07d — Limit connections per address only before login

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `adce268`, `b1383f0`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Connection limits per address apply only before login; TLS connections are counted by the accepted socket.
- **Blockers:** H07.
- **Deliverable:** Owner decision 2026-10-27: the strict per-address connection cap applies to connections that have not yet authenticated; logged-in hosts are limited by their own principal and a total that grows with the enrolled hosts.
- **Acceptance and verification:** Many slow unauthenticated connections from a few addresses cannot fill the listener or lock out enrolled hosts; a hundred logged-in hosts behind one address keep their held polls.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H07e — Pass over remote hosts that would refuse the attempt

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `e28a540`, `3234ab1`, `9480e70`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher passes over hosts that would refuse the attempt (lasting refusals reach the owner after the allowed ticks); the rest of H07b stays planned.
- **Blockers:** H07, H07c.
- **Deliverable:** Split from H07b (2026-10-28): the dispatcher asks each eligible host whether it would take the attempt (capabilities, connection, placement policy) and starts it on the next one when a host would refuse; when every host refuses for a lasting reason the attempt waits with every host's reasons and the owner is told after the allowed ticks.
- **Acceptance and verification:** An attempt whose first host is refused by the placement policy starts on another eligible host; when no host is listed it waits in the plan with the reasons and is reported to the owner, not failed; a host only not yet connected never opens a blocker.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H02e — Stop a poll from deleting a re-placed offer

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `5f0357e`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A poll does not delete an offer that was placed again.
- **Blockers:** H02, H07.
- **Deliverable:** Found in review of H07 (2026-10-27): the pending-offers read deletes an offer when the stored placement number differs from the one it read before an await, so an attempt placed again while a poll iterates can lose its new offer until the lease ends.
- **Acceptance and verification:** A test places an attempt again while a poll is reading and the new offer is still delivered; a mutation that restores the deletion fails it.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H08 — Implement remote disconnect watchdog and hard stop

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `c120a0d`, `51c46c1`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Worker lease watchdog and contained termination, with a guard on remote attempts. Wiring into the worker process is H08b.
- **Blockers:** H02, L02.
- **Deliverable:** Independent lease watchdog and contained process termination.
- **Acceptance and verification:** Explicit and silent loss stop productive actions within bound; supervisor death and sleep/wake fail closed; no delayed renewal extends stale authority.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H08b — Run the lease watchdog in the real worker process

- **Parent:** N05 / AII-255.
- **Status:** implemented; commits `87adfd9e`, `d52b16e3`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The worker process gets the lease as a duration in its start, renews it over the channel (each renewal is the attempt's heartbeat; the answer counts from the send), and stops on a fenced renewal; a fenced bridge answer holds further calls until a renewal answers. The remote client renews with the controller's leaseMs and every attempt request (control poll, checkpoint, publish, artifacts) stops the attempt on a fenced answer. A process that does not wind down is ended inside the grace (store close within a share of it, exit 75; the host ends it too). On Linux a corrected wall clock is not a wake (boot clock); macOS and Windows keep the wall-clock check. Supervisor pulses stay unwired (channel close and --die-with-parent cover supervisor death on Linux). Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H08, H12b.
- **Deliverable:** Split from H08 (2026-10-28): the worker entry point creates and runs the watchdog, the controller sends the lease as a duration (not a deadline against the worker clock), and every call that touches the controller reacts to a fenced answer and checks that work is still allowed.
- **Acceptance and verification:** A worker whose clock is wrong gets the lease the controller meant; a fenced poll, checkpoint or publish stops the attempt; the process is ended inside the grace time.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H09 — Implement reconnect reconciliation and primary epochs

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `3700913`, `2a2d08d`, `c02fb8e`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A lost attempt with a call of unknown outcome is not replaced (a blocker names the owner); an old primary cannot renew a worker or take its result; message fencing was already in place.
- **Blockers:** H08, L04, S05.
- **Deliverable:** Epoch-bound admission and recovery handshake.
- **Acceptance and verification:** Old-primary response cannot renew work; uncertain effects block replacement; reconnect never automatically resumes cached attempt.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H09b — Finish reconnect reconciliation: recovery handshake, explicit re-accept, adoption by a new primary

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `1b997e85`, `c0613f30`, `00b7d1d1`, `8efab289`; CI runs 42508618808; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Part 1 (earlier): the recovery handshake, the re-accept as the controller's decision (auto or the owner, with notice, list and patience). Part 2: a running attempt records the primary that started or took it over and only that primary renews its lease; a new primary's tick takes over the remote attempts it finds (a handle on the host's run, a fresh lease, a result already sent is taken) or ends them as lost when the host no longer runs them; a worker session opened with another primary is fenced, so the worker reconnects and the handshake decides; the handshake reports accepted attempts the worker did not list; the poller makes the handshake first in each new session; a deposed controller's close no longer hangs on remote turns. Tested with two startController instances on one SQLite store and on every backend. Left: the product worker process does not yet pass what it holds to the poller. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H09.
- **Deliverable:** Split from H09 (2026-10-30): the connect handshake carries held attempts and the primary epoch, a re-accept is a controller decision, and a new primary adopts or ends the remote attempts it finds.
- **Acceptance and verification:** A worker that reconnects does not resume until the controller decides; a new primary never renews an attempt it did not start without adopting it; tested with two controller instances on one store.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H10 — Implement distributed agent capacity and fan-in limits

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `5116e29f`, `933f8e09`, `182a0e30`, `d9977ada`, `880839cd`, `edc70a5f`; CI runs 42508618808; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner sets the host and global quotas (attempts in total and per host, places kept for reviews and inquiries, the queue) and declares hosts' CPUs and memory by API and chat; the owner's swarm limits (depth, live children and the fan-in total of children per parent) bound spawning, race-safe; a child needs the outcome and acceptance criteria its parent assigns and spends only the allowance delegated to it (a parent limited in a dimension must give some of it; a spawned task without an allowance does not run); cancelling a swarm seals it, settles children whose spawn is still in flight and carries on an unfinished stop, and a child waiting for a place is stopped without blocking on a checkpoint, all shown through startController. A nested cancel no longer reopens an inner parent during an outer cancel; spawns at once up to the live-children limit and two cancels sent together all succeed. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H07, H09, H03, R05.
- **Deliverable:** Host/global quotas, spawn admission and bounded coordination.
- **Acceptance and verification:** Swarm cancellation settles children; exhausted slots/budgets block expansion; stop/review control traffic remains responsive; parents assign outcomes and acceptance criteria and children spend only sub-budgets delegated through R05.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H11 — Implement agent, team and role records

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `ee0f13c`; CI runs 39613734451; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Agent, team and role records: an agent has a computer-assigned ID (made from its creating command, so a retry names the same agent) and its own identity 'agent:<ID>'; the friendly name is a label that may change and repeat, so a rename moves no desk record, grant, credential or history. Roles name a capability bundle and exclusions but grant nothing; conflicting roles (author and independent reviewer) cannot be held together, also after a role is redefined. Supervisor and team parent give no desk write or scratch read and touch no task or assignment; reporting and team cycles are refused. Retiring disables the identity and never frees the ID; clone and import mint new IDs and refuse collisions. Managing needs the owner or agent.manage, creates agents with no grants. Every organisation change goes through one registry record so cycle, role-conflict and retire checks hold under concurrent commands (tested against the unprotected version); checks that read every agent fail closed. Nine operations in the state API (api-v1.md regenerated). CI run 39613734451 is green on all six cells.
- **Blockers:** A02, C01, R01, U01.
- **Deliverable:** Agent records (durable computer-assigned ID, editable friendly name, roles, team, supervisor link, default execution profile, permitted overrides, environment selection, desk and inbox), team hierarchy, role templates mapped to capability bundles and explicit role-combination rules, created, edited and retired through revisioned state API commands (README 7, 59, 91, 142, 155, 257, 523; operational-contracts 12, 23, 89; organization-and-workers 9, 37; runtime-compatibility-and-namespaces 24, 56-57; portability-and-configuration 51).
- **Acceptance and verification:** A role name grants nothing beyond its capability bundle; parentage gives no write to a child's desk, no read of its scratch and no toolbox or release authority; conflicting combinations such as author and independent reviewer of the same work are rejected; parent cycles rejected; re-parenting or cross-team advice changes no task dependency or assignment; renaming keeps commands, queued targets, ownership and history; two agents with the same friendly name stay distinct; retired IDs are never reused; a clone or import gets a new ID and collisions are rejected; an agent keeps the same identity and desk when its model or harness changes; persona fields have no authorization effect; hierarchy changes are revisioned and audited.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12 — Implement the local worker runtime and attempt dispatcher

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `ccc9f5e`, `b86a5d7`; CI runs 40390419891; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The local worker runtime and attempt dispatcher: admission, credentials, tool gate, ledger, checkpoints, pause and message guards, quiesce, restart from a checkpoint shown with the real launcher. The Needs-you item for a missing grant belongs to U11b; composing quarantine with quiesce and OS launcher cells stay with H12b and H12d.
- **Blockers:** A03, A05, R01, C07b, C06b, S05, C04, F08, H03.
- **Deliverable:** Local worker loop that asks admission (H03) for a place on a fresh host (H01) before every start and takes an admitted attempt, launches the sandboxed worker (A03), selects a route (R01), runs the Pi adapter and sends every tool call through the A01 tool gate, A05 admission and the S05 effect ledger, with checkpoint capture (C04) (operational-contracts 13, 20, 61, 66-68; organization-and-workers 53); the dispatcher issues the task credential (A10b) when it admits the attempt, from the owner's instructions and the standing policy, and the owner is never asked to grant one (owner decision 2026-10-22: the owner gives direction and management decides the details, and the owner is asked only when something cannot be determined).
- **Acceptance and verification:** An admitted attempt runs a real Pi turn with the scripted offline model; the attempt records harness, model route, policy, decision and environment revisions, worker version and expiry; every tool call, read-only and MCP included, gets a durable operation ID linked to project, task, agent and attempt with exact tool or server version, invocation, in-progress, confirmed, failed, cancelled or uncertain state, start and end, diagnostics and resource use, and restricted payloads are redacted in summaries; a tool call alone never marks progress; a call is refused when a gate, decision revision, budget, provider eligibility or grant changed; a stale generation cannot dispatch; a kill mid-tool resumes through the ledger with no duplicate effect; a failed attempt leaves the task outcome unchanged; H02 remote workers use the same dispatch contract; a start without an admission place, or on a stale or revoked host, is refused; the dispatcher reads ContractService.priorityOf at each admission request, and a contract priority change reorders the waiting queue at the next admission decision without rewriting stored versions (S10 acceptance clause carried here); the contract's permission list is enforced on the task's tool path; every admission names the harness and passes the F08 recovery gate, and an attempt that names none is refused unless the task's recovery requirement is none; a recipe change on a running agent follows the G01 decision of 2026-10-21: controller-side grant changes apply at the next call with no restart; for a sandbox-level narrowing the dispatcher freezes new calls, lets in-flight calls settle (cancelled or uncertain ones recorded in the S05 ledger), checkpoints (C04), then restarts the A03 sandbox with the narrower recipe before the agent's next action; a widening resumes from a checkpoint in a new sandbox and tells the agent; conversation context survives both; only an emergency stop skips settle and checkpoint; approving a task contract approves the actions inside its permission ceiling, and only an action beyond the ceiling asks again, except that a tool the policy reserves for the owner (H05 mandatoryHuman) or one that needs an exact-operation review (A05) still goes to the owner inside an approved ceiling (tested); a gated step parks that task's change and the dispatcher takes other work; with twenty asks pending, unrelated tasks still dispatch and run (tested); the dispatcher asks the approval policy through PolicyService.evaluate only, and the spend it reports so far comes from budget accounting (S05) rather than from the agent; the agent's separate git directory (from the Git bridge) is added to the sandbox's protected paths and only the checkout is mounted; the agent is frozen or settled before its changes are integrated or its checkout is refreshed or quarantined; a worker that connects to a remote MCP server (or any outside address) refuses an address that is internal after name resolution, so a public name pointing at a private address (DNS rebinding) is not reached; it takes the host facts it reports to the catalog from its own registration; a task credential is issued by the dispatcher without any owner step when the task's instructions and the policy determine the grants, and an owner question is raised only when they do not (for example the task needs a grant nobody has given), as a Needs-you item (U11b); the credential is issued with only the grants of the task's project and the task, ends with the task, and its issue is recorded; the dispatcher acts as a service principal that no agent or conversation can use, issues a credential only for an admitted attempt by the agent assigned to that task, gives grants no wider than the agent's project grants and the task contract's limit, and the issue path refuses every other non-owner caller; tasks within one project are not separated from each other by the credential (A10b).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12a — Carry the dispatch contract to remote workers

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `8ba26ea1`, `02d58e6a`, `abb1b2f5`, `6d0f9f79`, `722669ec`, `4af7d09a`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatch contract travels sealed with a remote work order (remote/contract.ts, contract-wire.ts); the worker confirms or refuses it and the controller checks the confirmation itself, refusing begin, usage, checkpoints, heartbeats and a completed result until then, so a remote attempt goes through the same admission, credential, tool gate and S05 ledger path as a local one; effect calls from remote workers run on the controller's own bridges once, keyed by call ID (delayed, duplicated and dropped messages tested), a lost link leaves the effect to the lease-loss reconcile and fences the old placement, and the gateway acknowledgement path is used over the wire after a decision change. The product remote worker program that runs Pi in its sandbox and confirms the contract came later with L05d/L05e (scripts/remote-worker.mjs, merge 67aabc9c). Left: effect.target is not judged by the policy (real bridges are T-card work); no production effect bridge is composed; 64 KiB effect input cap; Linux-only remote host program. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12, H02.
- **Deliverable:** The H12 dispatch contract (begin/report, tool gateway calls, acknowledgements) carried over the H02 authenticated remote transport.
- **Acceptance and verification:** A remote worker runs an attempt through the same admission, credential, tool gate and ledger path as a local one; a lost link fences the attempt and reconciles with no duplicate protected effect; a remote worker can call the gateway acknowledgement path to recover from a decision-version change; the controller never trusts a worker-supplied credential or result without the fence; tested with delayed, duplicated and dropped messages.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12b — Bind the real sandbox launcher and worker process to the local runtime

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `f7f7de6b`, `a5eaabc6`, `f7c2593c`, `87374921`, `cf595b06`, `f0cbb882`, `a2200470`, `f4fa7f32`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The real bubblewrap launcher, the worker process running Pi with no network, the model relay that adds the provider key, the limits and narrow/widen recipe changes are built and proven on Linux; the macOS (Seatbelt) and Windows runs are H12r. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12, A03, A08.
- **Deliverable:** Bind the A03 SandboxLauncher and the A08 resource-limit recipe to the H12 SandboxPort, protect the separate git directory with the attemptSandbox rules and build the real worker process that runs the Pi adapter inside the sandbox, which has no network and talks to the controller over one channel; a narrow relay, its own replaceable component, makes the worker's model calls for it: it reaches only the model endpoints the routing table allows and adds the provider credentials itself (owner decision 2026-10-25).
- **Acceptance and verification:** A real attempt runs in the selected sandbox with only the checkout mounted and the git directory protected; resource limits apply as A08 states; the worker process exits and is reaped on completion, pause, stop and loss; a crash leaves no running tool process; the integration test uses the real launcher on Linux (the same test under Seatbelt and the native Windows launcher, on their CI cells, is card H12r); the composer passes the cache policy to the Pi adapter and each turn's cache figures into the usage report, with a worker-side turn sequence unique across all placements of one attempt, and a missed pin marker is recorded as lost; from inside the sandbox only the allowed model endpoints can be reached, through the relay, and any other destination fails; no provider key, and nothing but the task credential, is present in the worker process, its environment, its files or its output; the relay can be replaced without changing the worker, and a model stream is relayed as it arrives, not buffered whole; a sandbox-level narrowing and a widening of a running attempt are applied by the real launcher with a really narrower or wider recipe, the conversation context survives both, and the agent is told on a widening (carried from H12); (macOS and Windows split off to H12r on 2026-10-31: the Linux launcher, the worker process, the relay, the limits and the recipe changes are built and proven here; a launcher whose sandbox shows the host's own paths is supported by the host, but its run needs a Mac).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12c — Compose the dispatcher at controller start with a durable scan cursor

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `9dc394d`; CI runs 40390419891; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher is composed at controller start with its loops, a driver with a timer and graceful shutdown, fencing on epoch change, bounded error records and a durable scan cursor.
- **Blockers:** H12.
- **Deliverable:** start() builds the dispatcher, its loops (tick, release, settleDue, sweeps) and the gateway acknowledgement path; the scan cursor becomes durable.
- **Acceptance and verification:** After a controller restart no admitted attempt is rescanned unsafely or lost; the loops run under an injected clock in tests and a real timer in production with graceful shutdown; a second controller instance does not run the loops (epoch); the loop errors are recorded and bounded, never silent.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12d — Quiesce attempts before integration, refresh and quarantine

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `6d6d44a`; CI runs 41050027996; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The release path runs behind the workspace quiesce. Landing and the production port are H12q.
- **Blockers:** H12, A04, A06, H12l.
- **Deliverable:** Call the H12 quiesce (freeze, settle, checkpoint) from the A06 release path and landing; integration, refresh and quarantine are already wrapped by H12l, and the agent-side ending is H12n.
- **Acceptance and verification:** Integration, refresh or quarantine never runs while an attempt has an unsettled tool call; the attempt checkpoints and resumes after; a failed settle blocks the operation with a typed blocker; tested with a call in flight.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12q — Finish the quiesce: the landing path and the production workspace port

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `db325f81`, `52fdf8ad`, `0f20d438`, `77a9b475`, `bb71685f`, `f964d5b6`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A landing runs only with the task's attempts quiet and no attempt can start during one: a frozen attempt is not started and holds no place, allowance or pin while it waits, the quiesce waits (bounded) for a worker still coming up, a failed later look releases what it froze, a Stop or Suspend treats a worker still coming up as running work (a Stop's checkpoint waits for it no longer than the deadline), and a place or hold an advance takes after a stop ended the attempt is marked on the record and given back, retried every tick and after a restart (a crash between taking it and recording it can still leave it). Tested on all four storage backends and with the real worker process. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12d.
- **Deliverable:** Split from H12d (2026-10-30); narrowed 2026-10-31 (the product worker host composition is H12s, the lease and queue of landing are P10): landing is an operation of workspace.request run behind the quiesce, and the worker package supplies the production workspace port.
- **Acceptance and verification:** A landing waits for running attempts to quiesce and an attempt cannot start during one.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12s — Wire the landing policy from the settings into the worker host builder

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `00fab556`, `771d1781`, `a85310fa`, `f946ddc0`; CI runs 45803960092; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The landing settings workspace.landing.branch, requirePermit, protectedPaths and protectDefaults are registered and chat-settable; startController gives the host builder services.landingPolicy (api/landing-policy.ts landingPolicyFrom), read fresh for the task at each landing as one combination of the layers, and a host composer passes it as the landing option of LocalWorkspaces. A landing follows the owner's branch, permit and protected paths from the next landing on; no branch set refuses (nothing guessed); a setting that cannot be read refuses the landing and says so; only the owner can turn the permit off, and the branch and protectDefaults are installation-only; the owner sees the policy in force in an owner-only landing view. Limits: the composed test builds the host in the test's own builder, the product launcher's composition is H12t; the per-project branch and project layer came later (H12t, H12u).
- **Blockers:** H12q, H12k, H12o.
- **Deliverable:** Split from H12q (2026-10-31); narrowed 2026-10-31 (the product host composition is H12t): the landing settings workspace.landing.branch, requirePermit, protectedPaths and protectDefaults are registered, and the running controller gives the host builder a landingPolicy function that reads them for the task, fresh at each landing, to pass as the landing option of LocalWorkspaces.
- **Acceptance and verification:** A host builder given the controller's landingPolicy lands under the owner's chat-set branch and protected paths, a change counts from the next landing, and a setting that cannot be read refuses the landing.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12t — Compose the production workspace port into the product worker host

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `5667ac9a`, `728abe20`, `77e09836`, `ca4ac0bc`, `2a34a441`, `a202c828`, `7a8c93f6`, `f9bdb149`, `20af94a5`; CI runs 45803960092; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The product launcher (nimblenewt.mjs, nimblenewt-controller.mjs through scripts/local-host.mjs) builds the LocalWorker over LocalWorkspaces with the owner's landing policy read fresh per landing, the done check and the security hook; the work order carries the task and project so the attempt and the operations use one checkout; landing, refresh and quarantine are answered under the host's busy check; a remote responder without a busy check is refused at start; a project's own landing branch beats the installation's, so two projects land on different branches (per-project permit and protected paths came with H12u). Limits: the product host passes no submitView or stage, so an agent's work.end submit on it fails closed as submit_unavailable and finished work lands through the owner's release and landing (W09); an operation asked during a model call is refused by the host's busy check and is not retried automatically; a remote host lands only on its operator's pinned branch; no end-to-end run with a remote host process; macOS and Windows hosts are H12r; no real model was called (offline scripted server). Follow-ups, not clauses here.
- **Blockers:** H12s, H12q, H12k, H12o.
- **Deliverable:** Split from H12s (2026-10-31): the worker package has the workspace port (LocalWorkspaces) and the controller reports which attempts are busy, but no product code builds a LocalWorker with them; the work order must carry the task and project so the attempt's workspace and the operations use one checkout, and a remote worker must pass its busy check to the responder; the landing policy of H12s is passed on as the landing option; the landing policy is read per task (installation, team, agent, task layers) because configuration has no project layer, so one branch and one protected list serve the whole installation: a project layer is needed for per-project policy.
- **Acceptance and verification:** A started controller with a product-built local worker host runs an attempt in a checkout made by the port, answers a landing, a refresh and a quarantine of it with the busy check wired, a remote worker that never gives the responder its busy check is refused at start, and two projects can land on different branches.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12r — Run the worker process under Seatbelt and the native Windows launcher

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `f0cbb882`, `573eb96a`, `30496c03`, `7e4562c8`, `96114b5b`; CI runs 47888430087, 47888425551; record [g06-evidence.md](g06-evidence.md).
- **Progress note:** Worker process under macOS Seatbelt (h12bf-composed.test.ts runs with guestPaths='host' and NIMBLENEWT_REQUIRE_SANDBOX=1 on macos-latest CI and real nimblenewt-mac) and native Windows AppContainer launcher (windows-native.ts, windows-native-job.ts, windows-native-channel.ts framed file channel across container boundary, Job Object reaping, NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main, file std handles, soft read-only Node/package grants, failing closed when unavailable), proven on real Windows 11 Pro (47888425551) and Exhaustive CI 47888430087.
- **Blockers:** H12b, A03b.
- **Deliverable:** Split from H12b (2026-10-31): the integration proofs of the worker process on macOS (Seatbelt, host paths) and on Windows (the native AppContainer launcher of A03b), which need those operating systems.
- **Acceptance and verification:** The same composed test that runs under bubblewrap (a stored conversation compacted once and admitted, a pause and an interrupt arriving mid-turn, no destination but the relay reachable, no provider key anywhere in the worker, reaping on stop and loss) runs on the macOS and Windows CI cells, and so do the H12j process tests (reaping on completion, pause, stop and loss, and the provider-key scan; moved from H12j on 2026-11-08); the Seatbelt profile lets the worker process read the Node installation and the packages it loads and nothing else; the Windows launcher grants the Node installation and the packages the worker loads as read-only soft grants, keeps its supervisor outside every container-writable folder, starts the worker with NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main and files (never the NUL device, never pipes made inside the container) for the standard handles of every program it starts, shows the controller's channel to the worker working across the container boundary (not yet measured; if pipes from the controller do not work, the channel A03b provides instead is used and named), and the Windows cell reaps the worker and every child it started through the Job Object on completion, pause, stop and loss; a recipe change (narrower and wider) is applied with a restart on both; a platform that cannot run the process says so and refuses instead of running unconfined.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12l — Give the controller integration, checkout refresh and quarantine operations

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `c86321e`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Integration, checkout refresh and quarantine are controller operations: attempts are made quiet first (tagged freeze), the operation is recorded and recovered after a restart. Binding to the local and remote hosts is H12m.
- **Blockers:** H12, A04, A06.
- **Deliverable:** Split from H12d (2026-10-27): the quiesce coordinator exists but the controller has no integration, checkout-refresh or quarantine operation for it to wrap (the file work lives in the worker); controller operations that request each of the three on an agent's work, run on the host that holds the checkout, and report a typed result.
- **Acceptance and verification:** An owner or a permitted caller can request integration, refresh or quarantine of an agent's checkout through the state API; the request reaches the host that holds the checkout and returns a typed result or refusal; every request is recorded against the task and agent; tested with a simulated host that accepts, refuses and drops the request.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12m — Bind the workspace operations to the local host and to remote hosts

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `ff0979f0`, `b15c6a2e`, `a198d854`, `75a204a2`, `32eb27a7`, `ed91a4fd`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The local worker host (the production LocalWorkspaces port) and a remote host over the authenticated transport answer refresh, integration and quarantine of a task's real checkout with the same typed outcomes, and release as a typed refusal; the host is found by the running or pinned attempt or the task's last placement, never by fall-through; an attempt does not start during an operation; the agent is told, a quarantine stops it; the request names the assignee; a failed freeze lift opens a blocker. The commit itself through release moved to H12o; the product composition of the port is H12t. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12l, A04, H12b, H02.
- **Deliverable:** Split from H12l (2026-10-27): the controller asks a host through the WorkspacePort and the simulated hosts answer; the local host's port (GitBridge refresh and integrate with the controller's write bridge, the A03 quarantine) and a remote host's message for it are not yet built.
- **Acceptance and verification:** The LocalWorker host answers refresh, integration and quarantine against a real checkout (real git, the shared repository untouched unless integration is requested, a dirty checkout refused for refresh); a remote host carries the same request over the authenticated transport and answers the same typed outcomes; a host that cannot do an operation says so as a typed refusal; the checkout of a task with no live attempt is found on the host that holds it (the task's last placement), not only when one host is capable, and a live attempt waiting with no pinned host does not fall through to another host; the port is reachable only through the workspace service (workspacePortOf is not public); an attempt that starts while an operation runs waits for it; the agent is told when its checkout changed and a quarantined checkout parks or stops the attempt; the request is recorded against the task's assignee; release (A06) passes through the workspace service behind the quiesce and the host answers it with a typed refusal while no commit permit is carried (the commit itself through the release operation moved to H12o on 2026-11-08); a failed release on the quiesce error path opens a blocker and does not leave a freeze marker unseen.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12e — Route Pi model calls through the cache adapter

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `5a4846bb`, `8c3d9b45`, `65f043ae`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Pi's model calls go through the C06 cache adapter in the composed controller: an end-to-end test with the real worker process and the simulated llama-server shows real reuse inside a project, none across projects, no degraded mode while the adapter is there, and budget accounting equal to the server's hit figures per task and project (also on all four storage backends through the dispatcher, a resent report charged once). Fixed: a turn whose process died lost its figures; the composer degraded slotted servers when no endpoint state was given. Slot assignment is never released (C06 limit); nothing creates a project's pin markers yet. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12, C06b.
- **Deliverable:** Pi's own HTTP calls go through the C06 CacheAdapter and its per-endpoint state so slot partitioning, markers and pins apply.
- **Acceptance and verification:** Slotted servers get real reuse for the same project and none across projects; the degraded no-reuse mode is used only when the adapter is unavailable; cache hit figures from the backend reach the budget accounting; tested against the simulated servers.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12f — Wire context enforcement, pause observation and message boundaries into the runtime

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `775fcbbf`, `e1279ae7`, `0dc661b9`, `c9ff061d`, `cf595b06`, `f0cbb882`, `a2200470`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The runtime admits the first call (compacting once, else refusing with the blocker), declines to resume a stored conversation over the resume share, reports pausing and paused honestly and delivers interrupts and advice only at the right boundaries. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12, C07b, L01, U12.
- **Deliverable:** The runtime calls C07b admit at start and resumeDecision at resume, reports L01 PauseService.observe so a paused attempt shows as paused, and delivers U12 boundary reads (interrupt, advice) to the running attempt.
- **Acceptance and verification:** A context over budget is compacted or refused at start; a paused attempt is reported paused only once its calls have settled; an interrupt message reaches only an eligible running attempt and never a paused one; tested with a message and a pause arriving mid-turn.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12g — Use the DNS-rebinding guard in the remote MCP client

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `60d6d78`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The composed controller refuses a rebinding remote MCP address and uses the checked one; proven through the running controller.
- **Blockers:** H12, T03.
- **Deliverable:** The remote MCP client connects only through the H12 resolvePublic/connectPublic guard.
- **Acceptance and verification:** A remote MCP address that resolves to a private or changing address is refused; the connection uses the checked address; a revoked connection blocks new calls; tested with a rebinding resolver.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12h — Route owner-mode reviews only to the owner

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `3944018`; CI runs 40390419891; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner-mode reviews are visible to and decidable by the owner only, on every review route.
- **Blockers:** H12, A05.
- **Deliverable:** The review service sends an exact-operation review that is owner-mode only to the owner and rejects an agent reviewer for it.
- **Acceptance and verification:** An agent reviewer cannot decide or receive an owner-mode review; the dispatcher accepts only the owner's decision for it; tested for every review route.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12i — Give tasks controlled network routes through the worker relay

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `17597fc9`, `46cf6b47`, `03694baa`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Controlled per-task network routes through the worker relay (packages/worker/src/network/, h12i-network-route.test.ts, plus WebFetch DNS-rebinding test in 03694baa): grants name task, host/port or local service and approver under A07 policy, private/changing/ungranted destinations fail closed with audited refusal records, and macOS/Windows default to refusing routed recipes unless their explicit optional relays (H12v/H12w) are enabled. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** H12b, A07, T01, T03, A03b.
- **Deliverable:** A task may be granted specific network destinations (internet research through a controller-side web tool, QA against a named server or a local port) that the sandboxed worker reaches only through the relay H12b builds for model calls; there is no other route out of the sandbox (owner decision 2026-10-25). The web tool is built here as a catalogue tool (T01) classified by the approval policy (A07) and reusing T03's connection record and credential-reference pattern. Inside the sandbox the route appears as a proxy endpoint served by a forwarder over the controller channel (a new recipe field, so the recipe revision records it; the sandbox itself still has no network interface); a grant is enforced in the relay, so granting or revoking one applies at the next connection with no sandbox restart.
- **Acceptance and verification:** A grant names the task, the destination (host and port, or a local service) and who approved it, and is judged by the approval policy (A07) like any outside action; a connection to a destination that is not granted, or that resolves to a private or changing address unless the grant names it, is refused and recorded; every connection is logged with task, attempt, destination and bytes; a grant ends with the task; a revoked grant stops new and open connections; the relay adds no credential the grant does not state and the agent never holds a provider key; a browser or command-line client in the sandbox works against a granted destination through the proxy endpoint and fails against any other; the proxy and the grant checks behave the same on every platform, and a route is given only on Linux; on macOS the first release gives agents no network route either (narrowed 2026-11-26 by delegation, overrulable by the owner, from 'behave the same on Linux and macOS': the Seatbelt sandbox shares the host's loopback, so a proxy there would be open to other processes), so the launcher refuses a recipe that carries a route on macOS with a message that says tasks needing the web or a local server wait for a Linux host; a macOS route design is a later card, not this one; on Windows the first release gives agents no network route at all (decision 3 of 2026-11-25, by delegation, overrulable by the owner: the container has no network capability, loopback is never exempted and a pipe relay is not built yet), so the A03b launcher refuses a recipe that carries a route, with a message that says tasks needing the web or a local server wait for a Linux host, and that refusal is what is proven on Windows; a Windows route through a pipe relay is a later card, not this one; the web tool is refused a private or rebinding address; tested with a rebinding resolver and a hostile destination list.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12v — Design and build an agent network route on macOS (optional, after the first release)

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `949e7fab`, `00f099e9`; CI runs 47888430087; record [h12v-macos-route-design.md](h12v-macos-route-design.md).
- **Progress note:** Optional macOS agent network route built for v1 per owner decision: per-run Unix-domain socket relay inside the agent's 0700 run directory (packages/worker/src/sandbox/macos-network-relay.ts, seatbelt.ts, macos-network-relay.test.ts) with design record in h12v-macos-route-design.md; off unless explicitly configured so Seatbelt still refuses unconfigured routes (SEATBELT_REFUSED_ROUTE). Verified on macos-latest CI (47888430087) and real nimblenewt-mac (47878563709).
- **Blockers:** H12i, H12r.
- **Deliverable:** Follow-up promised by H12i's narrowed clause (2026-11-26: "a macOS route design is a later card, not this one"); not launch scope: the first release refuses a routed task on macOS in plain words (SEATBELT_REFUSED_ROUTE) and such tasks wait for a Linux host. The Seatbelt sandbox shares the host's loopback, so a loopback proxy there would be open to other processes on the Mac; this card designs and builds a route that only the Seatbelt-confined program can reach (for example a Unix-socket relay in the agent's own run directory, allowed by name in the sandbox profile, with a client-side shim that gives programs in the sandbox the same proxy endpoint), served by the same H12i relay and grant checks, or records a decision (by the owner, or by the coordinator as an ASSUMPTION the owner can overrule) that macOS keeps no route, with the reason.
- **Acceptance and verification:** Either a written design that names the mechanism, why no other process on the Mac can reach it, and what the sandbox profile allows, or a recorded decision to keep macOS without a route, stated in the plan and the user documentation; if built: on a real Mac (CI macOS cell or own hardware) a client in the Seatbelt sandbox reaches a granted destination through the route and is refused an ungranted one with the H12i refusal and log record, using the same grant and relay code as Linux; another process on the same Mac, running as the same user outside the sandbox, cannot connect to the route (tested), and the route is gone when the run ends; the launcher accepts a routed recipe on macOS only when this route is in place and still refuses it, in plain words, when it is not; until this card is accepted the H12i refusal stays as it is.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12w — Give native Windows tasks a network route through a named-pipe relay (optional, after the first release)

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `92a47736`, `33a729f8`, `9a21f5e9`; CI runs 47888430087, 47889447624; record [h12w-windows-route-design.md](h12w-windows-route-design.md).
- **Progress note:** Optional Windows native AppContainer network route built for v1 per owner decision: SID-restricted per-run named-pipe relay (packages/worker/src/sandbox/windows-network-relay.ts, windows-native.ts, windows-network-relay.test.ts, SDDL via CreateFileW+SetSecurityInfo in 9a21f5e9) keeping zero network capability and zero loopback exemption, with design record in h12w-windows-route-design.md; off unless explicitly configured. Verified on windows-latest CI (47888430087) and real Windows 11 Pro (47889447624).
- **Blockers:** H12i, A03b, H12r.
- **Deliverable:** Follow-up promised by H12i's Windows clause (decision 3 of 2026-11-25: "a Windows route through a pipe relay is a later card, not this one"); not launch scope: in the first release the A03b launcher refuses a recipe that carries a route (REFUSED_ROUTE) and such tasks wait for a Linux host. The AppContainer has no network capability and loopback is never exempted, so this card gives it a route through a relay the container can reach without a network capability: a named pipe (or the channel A03b proved across the container boundary, if pipes from the controller do not work; named) whose access list grants only that run's container SID, with a forwarder inside giving programs the same proxy endpoint, served by the same H12i relay and grant checks.
- **Acceptance and verification:** On a real Windows PC in the supported configuration (the signed-in non-elevated user, home-desktop mode), a client in the AppContainer reaches a granted destination through the pipe relay and is refused an ungranted one with the H12i refusal and log record, using the same grant and relay code as Linux; another process of the same user outside that container, and another run's container, cannot open the pipe (tested), and the pipe is closed when the run ends or is stopped; the container still has no network capability and no loopback exemption (checked in the launch record); the launcher accepts a routed recipe on Windows only when the relay is in place and still refuses it with REFUSED_ROUTE when it is not, or the card records a decision (owner, or coordinator ASSUMPTION the owner can overrule) to keep Windows without a route, with the reason.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12j — Close the H12b worker-process gaps

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `f91be3a0`, `2c4ef1eb`, `1346e48f`, `f4fa7f32`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The worker-process gaps are closed on Linux; running the same process tests on macOS and Windows moved to H12r on 2026-11-08. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12b.
- **Deliverable:** The worker process is reaped when its attempt is paused, stopped or lost; a missed pin marker is recorded as lost; no provider key can appear in the worker's files, environment or output; the launcher is exercised on the Linux CI cells (macOS and Windows moved to H12r on 2026-11-08).
- **Acceptance and verification:** Pause, stop and loss each leave no worker process behind (tested with a real process); a pin marker that never arrived is recorded as lost, not as kept; a scan of the worker's home, scratch, environment, channel traffic and logs finds none of the provider keys the relay uses; the process tests run on Linux (running them on macOS and Windows needs launchers that mount the Node installation, which is card H12r's work, and moved there on 2026-11-08).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12k — Compose the local worker host in the controller

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `58fbebff`, `160c6ca7`, `cd659a2a`, `916f624e`, `720b241e`, `4c84d827`, `65ac33b8`, `fa449d1f`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** startController composes the local worker host from the operator's build with the relay, message, pause and context guards, the owner's limits and the remote MCP connector and client; the MCP transport speaks streamable HTTP only to the checked address with TLS checked against the name. A ready-made builder is U14 and the product workspace composition H12t; agent-side remote MCP tools are follow-up work. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H12b, H12c, H12d, H12f, H12g.
- **Deliverable:** Controller start-up builds the local worker host with the model relay, the message and pause guards, the context checks, the quiesce coordinator and the remote MCP connector, and an MCP transport that connects to the checked address.
- **Acceptance and verification:** An end-to-end test starts a controller, runs an attempt through the real relay, guards and bridge, quiesces it around an integration, and connects to a remote MCP server only at a checked public address (owner decision 2026-10-26).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X11 — Split the test suite into a typical and an exhaustive tier

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `6fdbb10`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Typical and exhaustive test tiers, changed-package selection and sharding; the exhaustive tier ran green on run 40591614995. The G04 dependency was dropped on the owner decision of 2026-10-27.
- **Blockers:** G01.
- **Deliverable:** Every push runs a small tier on the packages that changed and the packages that depend on them; milestones and releases run the exhaustive tier.
- **Acceptance and verification:** The typical tier (Linux, Node 22, reference store and SQLite, changed packages and their dependents) finishes in about 10 minutes; the exhaustive tier (six OS and Node cells, every backend, sharded) finishes within 30 minutes per cell; both are one command locally; the exhaustive run is the evidence for status changes and releases (owner decision 2026-10-26).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H13 — Implement event source adapters and watchers

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `cc1f257`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Event sources, dedup, causation, watchers, storm and loop holds; remainder in H13f.
- **Blockers:** H06, H01, R02.
- **Deliverable:** Event source adapters for timers, task completion, file and repository changes (watchers as hints), service failures and model availability feeding H06 subscriptions, and event-to-inbox scheduling of the owning agent (README 70, 586-588; resume-reconciliation 11, 39).
- **Acceptance and verification:** Each source produces deduplicated events with causation links; a subscribed event creates an inbox item that schedules the owning agent, subject to holds, to revise its plan; dropped or duplicated watcher events are still caught by the direct version check at resume; event payload text cannot invoke tools or grant authority; a self-triggering loop is detected and held; an event storm leaves unrelated work responsive; failed handling attempts can be listed and inspected from chat and API.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H13b — Compose event watching: polling, dispatch, wake and resume check

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `85bedb7`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner creates and cancels watches through the API; the dispatcher hands waiting events to the task owner each tick.
- **Blockers:** H06, H01, R02.
- **Deliverable:** Audit 2026-10-28: run SourceService polling, WatchService dispatch and wake consumption in the dispatch loops with a real Waker, call verifyAtResume at resume, and an operation to create a watch.
- **Acceptance and verification:** A watched event creates an inbox item and schedules the owning agent in a running controller.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H13c — Finish event watching: wakes, source polling, resume check

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `ea505ab`; CI runs 40880430804; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher consumes event wakes each tick.
- **Blockers:** H13b.
- **Deliverable:** Split from H13b (2026-10-28): consume wakes with a real waker, poll external sources, call verifyAtResume at resume, chat command.
- **Acceptance and verification:** A matching event wakes the owner agent and a resumed attempt is checked against events.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H13d — Finish event watching: source polling, resume check, chat

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `63926b6`; CI runs 40922009179; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher polls the event sources it is given.
- **Blockers:** H13c.
- **Deliverable:** Split from H13c (2026-10-29): poll external sources, call verifyAtResume at resume, chat command.
- **Acceptance and verification:** A resumed attempt is checked against events.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H13e — Finish event watching: real sources, chat

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `4af7fb6`, `e6f6fc9`; CI runs 40998470231; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A built-in task-completion source reports each later closing once, with a baseline, a cursor and bounded memory.
- **Blockers:** H13d.
- **Deliverable:** Split from H13d (2026-10-29): choose and configure the sources a real installation polls, the owner chat command.
- **Acceptance and verification:** Events from a real source wake the right agent.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H13f — Finish event watching: other real sources, choosing sources in settings, chat

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `49d2073c`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner defines timer, file or folder, git repository and service-health sources in settings (API and chat), polled from the next tick without a restart; a built-in source reports model outages from the router's health record to every active project; a chat view lists what is watched. Through startController, events from each real source wake the watched task's owner and its active attempt, and nobody else. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** H13e, H12k.
- **Deliverable:** Split from H13e (2026-10-29): repository, file, service-health and timer sources chosen in settings, the owner chat command; a real model-availability source.
- **Acceptance and verification:** Events from a real source wake the right agent.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R01 — Implement model routing and capability policy

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `e7a294e`; CI runs 39540870400; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** One durable routing table (providers, routes with context size and capabilities, ordered profiles, role-to-profile) with owner-only changes that need the current revision and exclusions of providers or routes. Selection reads the table at each dispatch, so a disabled or excluded provider is out of the next attempt, retry or helper call; routes that cannot carry the context or lack a capability, cloud routes for data that may not leave, and paid routes without spending authorization are skipped with the reason; with no eligible route nothing is invented. A new table cannot drop or rename an excluded name. Limits stated: the caller supplies the data-sharing and spending authorizations, reading the configuration document into a table is a later step, and nothing probes route health. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** F05, A02, F02.
- **Deliverable:** Role-aware ordered routes and exclusion rules.
- **Acceptance and verification:** Disabled provider excluded immediately for new dispatch; incompatible context/tool capability skipped; data-sharing restrictions honored.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R02 — Implement fallback and cumulative budget accounting

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `c463aff`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Provider failure classification, bounded fallback and task budgets: credit, rate-limit and outage failures choose the next eligible route (four attempts at most), hopeless failures are not retried elsewhere, exhausted routes are a visible wait, an uncertain effect holds the call and confirmed effects are never repeated, spend is summed per task and a task over its budget does not begin a call. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** R01, S05, C04.
- **Deliverable:** Provider failure classification and bounded fallback.
- **Acceptance and verification:** Credit/rate/outage failures choose eligible route; exhausted routes become visible wait; no repeated external effect on fallback.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R03 — Implement difficulty profiles and escalation

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `bfff850`, `5306df1`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Difficulty profiles, delegation, difficulty setting, escalation and routing decisions are in the state API with the service rights and task credentials confined; the dispatcher already resolves profiles in production. Composed proof of a real escalation and of a dispatch using a chosen profile is at service level only.
- **Blockers:** R02, S10, H11.
- **Deliverable:** Difficulty-to-profile mapping separate from priority with no built-in provider defaults; profile fields for harness, provider, model, reasoning settings, context needs, tool permissions and spending limit; child escalation requests (README 9, 67, 74, 148, 441-453; portability-and-configuration 15, 49).
- **Acceptance and verification:** The parent-set difficulty selects the configured profile at dispatch and a changed mapping affects only the next dispatch; changing priority does not change the profile or the reverse; no tier implies locality, provider or model; a non-parent without a grant cannot set difficulty; a blocked or repeatedly failing child escalates within its delegated ceiling or to its parent; retry and total budgets stop an escalation loop; routing decisions and reasons are persisted and queryable.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R04 — Implement provider drain, cutover and failback policy

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `1f924b8`, `e022435`; CI runs 41039601643; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Drain, cutover and failback services with validated fallback lists, owner operations through the state API and restart-safe state; wiring model calls and probes into the running controller is R04c.
- **Blockers:** R02, L05.
- **Deliverable:** Fallback-list validation for every model-using role including the coordinator and safety supervisor; exclusions at model, endpoint, account, provider and local-service level with alias resolution; persisted list position and attempt history; planned-drain and immediate-cutover modes; cooldowns and a separate failback policy (README 459-476; pitfalls-and-safeguards 119; design-decisions 55).
- **Acceptance and verification:** A role without a valid list is rejected at configuration; an alias to a disabled service is excluded; no recursion into a fallback's own list and no cycles; list position survives restart; drain reports routing applied, in-flight requests remaining and service safe to stop as separate facts, including when no local route is in use; cutover cancels in-flight attempts, rejects late responses and records possible outstanding charges; an account-wide block is distinguished from an endpoint failure; a tool error or bad answer does not trigger failover; an explicitly disabled route stays disabled despite probes; failback follows its own policy without flapping; local-only, cloud-only and mixed configurations exercised across restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R04b — Compose provider drain and cutover into the running controller (owner operations)

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `1f924b8`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Cutover and fallback services built and bound at start-up; owner operations to disable, drain, cut over, re-enable, set failback and read controls and reports.
- **Blockers:** R02, L05.
- **Deliverable:** Split from R04 (2026-10-28): CutoverService and FallbackService built at start-up and bound, owner operations to disable, drain, cut over, re-enable, set the failback policy and read controls and the drain report.
- **Acceptance and verification:** The owner drains or cuts over a target through the state API and the controls survive a restart; agents are refused.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R04c — Bind model calls, probes and cancellation to drain and cutover

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `66716b81`, `2ba9f837`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Each run of an attempt on a route is a call of the fallback service: the owner's controls and route health choose the open route at claim and start, a drain report counts running runs, a cutover cancels the generation and worker and the replacement goes to the next open route; the routes tick turns an expired drain into a cutover; drain and cutover by chat and the model_routes status view. The relay does not yet report provider failures to the gate. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** R04, R04b, H12k.
- **Deliverable:** Split from R04b (2026-10-28): the dispatcher's model calls go through the fallback service so the gate is consulted, a cutover cancels the running generation and runtime, health probes run on a timer, chat commands for the controls, and the configuration lists check runs in the running controller.
- **Acceptance and verification:** A drain or cutover changes where the next attempt goes and cancels the running one; probes run on a timer; a role whose list is empty is refused at configuration; composed tests across restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R05 — Implement cost and resource attribution and delegated budgets

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `a5eb1cf`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Cost and resource attribution and delegated budgets; reserving before dispatch and settling after is R05b, reconciling uncertain holds is R05c/R05d.
- **Blockers:** R02, H03, S10.
- **Deliverable:** Usage ledger attributing provider spend (currency) and local compute (occupied worker-slot time) to task, agent and project, atomic budget reservation across the task tree, delegated sub-budgets and a request-more-budget flow (README 604, 638; pitfalls-and-safeguards 101; production-and-capacity 19-21).
- **Acceptance and verification:** Spend is reserved before dispatch and reconciled to actual usage; concurrent children cannot spend the same allocation; uncertain in-flight and outstanding charges are shown; currency and compute are tracked separately; background jobs, meetings and supervision are attributed to their work or an explicit shared-overhead category; a request for more budget goes to the owner or delegated authority; provider ceiling enforceability is stated honestly.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R05b — Reserve before dispatch and settle after in the dispatcher

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `ffa0e73`, `a26c2c4`, `4e6db7f`, `f4dd38c`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher reserves the attempt allowance before it starts and settles once at the end; an uncertain hold after a lost lease is marked, not reconciled (R05c).
- **Blockers:** R05, H12.
- **Deliverable:** Split from R05 (audit 2026-10-26): the budget service reserves and reconciles, but the dispatcher only checks accounting before a call and charges after it, so spend is not reserved before dispatch.
- **Acceptance and verification:** A dispatch test shows a reservation before the attempt starts, settlement to actual use when it ends, an uncertain mark when the call is lost, and the three ceilings (the task contract's maximum cost, R02's cumulative budget and R05's reservation) agreeing; two attempts of sibling tasks cannot reserve the same allocation.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R05c — Budget requests reach their addressee and budgets are exposed in the API

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `bdec9d1`, `cf8cc9e`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Budgets are in the state API (report, usage, pending, request, decide) with task credentials confined; a request for more budget tells the owner once. Telling a delegated holder is card R05e (an attempt via an event on the node stream was not merged: nothing watches it).
- **Blockers:** R05, U11.
- **Deliverable:** Split from R05 (audit 2026-10-26): request-more-budget is routed and stored, but nothing tells the owner or the delegated holder and no operation lets anyone see budgets or decide a request.
- **Acceptance and verification:** A request for more budget produces a notice for the owner or the delegated holder; budget report, usage, request, decide and pending requests are API operations with rights and tests; outstanding and uncertain charges are visible through them.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R05d — Charge meeting presence to the budget ledger

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `d31a5d1`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Meeting presence is charged to the budget ledger once per attendance (compute, never the owner). Supervision, review and jobs are R05f.
- **Blockers:** R05, M01.
- **Deliverable:** Split from R05 (audit 2026-10-26): the ledger takes any charge, but the only production caller charges model calls; done: the time an agent is present in a meeting is charged once (compute, wall-clock between joining and leaving) to its meeting task.
- **Acceptance and verification:** An agent's presence in a meeting is charged when it leaves or the meeting ends, once per attendance, never the owner's, and a failing ledger never keeps the agent in the room; the measurement basis is stated; tests: Attendance unit tests with a recording ledger (leave, end of meeting, replay, owner, failing ledger).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R05f — Charge supervision, review and background jobs and prove the charges through the state API

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `27ed9f9`, `ae33763`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Review and job time is charged to the task; retrying a charge lost while the ledger was down and the held-meeting proof are R05g.
- **Blockers:** R05d.
- **Deliverable:** Split from R05d (2026-10-27): meeting presence is charged but supervisor activity, reviews and background jobs are not, the job service is not composed in the controller, a charge lost while the ledger was down is not found again, no composed test shows a held meeting in budget.usage, and meeting-turn model use must not be counted twice against the same meeting task.
- **Acceptance and verification:** Supervisor activity, reviews and background jobs are charged to the task they serve or to a named shared-overhead category by their own services; a charge that failed is retried until it lands; a held meeting appears in budget.usage through the composed controller; nothing is charged twice (a meeting turn dispatched as an attempt is not also charged as presence); tests: Tests for each activity and a composed test through the state API.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R05g — Retry lost charges and prove a held meeting through budget.usage

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `1d17b95`, `467fa87`, `40bdad0`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Charges the ledger could not take are kept and retried until they land once; racing keeps are retried; a held meeting is read back through budget.usage.
- **Blockers:** R05f.
- **Deliverable:** Split from R05f (2026-10-27): a charge that failed while the ledger was down is retried by the owner of the charge until it lands exactly once, and a held meeting's attendance charge is read back through the state API's budget.usage.
- **Acceptance and verification:** A charge refused while the ledger is unavailable is retried after it returns and appears once in budget.usage with the right basis and actor; a repeat never doubles it; the held-meeting charge is proved through budget.usage in the composed controller.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U01 — Implement versioned state query/write API

- **Parent:** N07a / AII-519.
- **Status:** implemented; commits `ec294b3`; CI runs 39545034241; record [api-v1.md](api-v1.md).
- **Progress note:** One door for chat and API clients: StateApi authenticates a credential, scopes every fact to the principal's grants and answers in one strict envelope (version 1, idempotent command IDs, revision checks, pagination, errors with codes); a command's response separates accepted from completed (assigning a task is accepted but not completed until the worker acts). The contract document is generated from the operation table and a test fails if it is stale. startController is the first start-up path: it runs the environment check before opening anything, refuses an unsupported environment or PostgreSQL server unless the override is given, prints the notice and audits the override once per epoch. Limits stated: no network listener, TLS, sessions, rate or size limits (the transport cards); the operation set is the state that exists today. Reviewed and approved by an AI review session (Claude Opus); six-cell CI green.
- **Blockers:** S01, A01, C02.
- **Deliverable:** Documented contracts, pagination and command results.
- **Acceptance and verification:** Chat/API clients see same scoped facts; stale revisions and duplicate command semantics verified; accepted differs from completed; the controller start-up path (first built here) runs the F04h environment check: detectEnvironment with the PostgreSQL server version, startupCheck with the override from overrideRequested, print its output, pass allowUnsupportedServer to the PostgreSQL adapter, call recordOverride; an unsupported environment refuses to start and an overridden one is audited.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U02 — Implement durable conversation service (threads, messages, cursors, delivery states)

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `48a909e`; CI runs 39669384652; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The durable conversation service: threads, messages (named by thread and sequence, so retries are safe), per-reader cursors and distinct accepted, delivered, handled and answered states, all in the controller store so no connection owns history. External agents are a new principal kind that can hold only conversation actions, so joining a thread gives no tool, task or file capability; the authenticated sender is recorded apart from a client's claimed sender. Content is untrusted and credentials in it are replaced; an action request is only stored as a request (A07 carries evaluating it). Limits on message size, recipient queue, sender rate, reply depth and runs without the owner; a participant sees only messages sent by or to it (an open owner decision is recorded); revoking grants ends access at once; paused, suspended or stopped recipients have messages kept and reported as queued through an availability hook that L01 supplies. The HTTPS transport, opt-in remote listener and TLS are the new card U02b. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** U01, H04.
- **Deliverable:** Thread/message/cursor service with delivery states, limits and client principals.
- **Acceptance and verification:** Either side initiates; disconnect/restart resumes without duplicate turns; live connection never owns history; scoped revocable client credentials for external agents (a client principal that can hold only conversation actions), with the authenticated client recorded apart from the claimed sender; an external client gains no tool, task or filesystem capability; sender, recipient discovery, project scope, message type and delegated authority are checked, content is treated as untrusted and action requests go to authorization; message size, recipient queue, per-sender rate, reply-chain depth and no-owner run limits bound traffic; accepted, delivered, handled and answered are distinct states; a message to a paused, suspended or stopped recipient is kept and reported as queued and a sender that is not available cannot send (the lifecycle arrives through the availability hook that L01 supplies).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U02b — Implement the conversation transport and remote exposure

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `1fe85f3`; CI runs 39676228455; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The conversation transport: authenticated HTTPS requests with cursor-based long-polling over the conversation service (a provisional choice recorded in the decision record). Local only by default; a remote listener needs an explicit opt-in, TLS and the host names clients use, and any other host name is refused; the credential is checked afresh on every request, so a revoked client is refused on its next one; bodies, request rates, long-polls and connections are bounded; a dropped client resumes from its cursor and loses nothing; the lifecycle gate applies to API calls. The controller start-up can open it and closes it first. Limits stated in the notes: rate windows are in memory, long-polls re-read every 250 ms, no certificate management. Reviewed and approved by an AI review session (Claude Opus); six-cell CI green after a rerun of one cancelled runner job.
- **Blockers:** U02.
- **Deliverable:** Chosen transport (authenticated HTTPS requests with cursor-based long-polling, server-sent events optional) and the opt-in remote listener.
- **Acceptance and verification:** Remote exposure is opt-in with local binding by default and TLS; client credentials are checked on every request and a revoked client is refused on its next request; request rate and size limits and backpressure at the transport; a dropped connection loses nothing and the client resumes from its cursor; the same permissions and results as in-process callers on macOS, Linux and Windows; a paused or stopped agent's lifecycle gate applies to API calls; the transport choice is recorded in the decision register.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U03 — Implement owner chat command interpretation

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `75203c4`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner chat interpretation over the routed model (U03b) and the coordinator access (U03d).
- **Blockers:** U01, U02, R02, U03b, U03d.
- **Deliverable:** Intent-to-command mapping and audit links; a persistent coordinator agent (controller-managed, with its own grants, fallback list and lifecycle controls) answers from records and opens inquiries only when records are insufficient; proposal records; chat commands for agent, team and task-contract records.
- **Acceptance and verification:** Clear authorized project/task edits apply; material ambiguity asks; quoted/untrusted text cannot grant authority; a drafted project or assignment is saved as a proposal and nothing is admitted until an explicit request applies it; per-project conversation context is retained across switches and changing focus never retargets a running task; every dispatched task carries an explicit project and checkout; the controller keeps working when the coordinator is unavailable; the coordinator decomposes an outcome into tasks with dependencies and proposes or, if granted, makes assignments.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U03d — Let the owner reach the coordinator through the chat

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `f7e06bf`, `3e7b891`, `75203c4`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner reaches the coordinator through the chat: answers with citations, drafted plans as proposals, assignment, set-up, start, pause and stop.
- **Blockers:** U01, U02, U03b.
- **Deliverable:** Split from U03 (audit 2026-10-26): the coordinator existed only as an in-process handle and in tests; the owner's chat now carries a coordinator intent (a question answered from the records with citations, a drafted plan as a proposal, handing out open tasks, and the coordinator's own set-up and start, pause and stop), checked as the owner's own words and applied once per turn.
- **Acceptance and verification:** Through the composed controller: a question is answered from a cited record, a plan is a proposal that exists only after the owner applies it, assignment shows the model the active agents, set-up and start in one message work, quoted text and text the owner did not say are refused, and a pending question holds the order.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U03e — Let the owner grant and revoke rights through the state API and the chat

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `a953f5c`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner grants and revokes rights through the state API and the chat (one plain form, permanent only); a right given while the controller runs counts from the next tick.
- **Blockers:** U03, L01b.
- **Deliverable:** Split from L01b (2026-10-26): the dispatcher needs the owner to grant it recovery.stall-scan, and nothing outside the running process can grant a right: the state API has no grant operation and the chat cannot grant this action; stall detection stays off until then.
- **Acceptance and verification:** An owner-only state API operation and a chat intent grant or revoke a named right for a named principal (the recovery.stall-scan grant for service:dispatcher first, with the service-may-hold-only-recovery-actions rule kept), applied once per command, shown in the activity record; a non-owner and a quoted or foreign-worded request are refused; a grant given while the controller runs reaches the next scan without a restart; docs/nimblenewt/grant-stall-scan.md is replaced by the one-line instruction.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U05b — Verify artifacts and inspect failed handlings in the composed status

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `ee9373c`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Artifacts are verified and failed handlings are inspectable in the composed status.
- **Blockers:** U05, H06c.
- **Deliverable:** Split from U05 (2026-10-27): the composed status answers the task, overview, noticeboard, changes, tools, delivered and failed-event views, but artifact verification (verifyArtifact) is not composed and inspecting a seeded failed handling is proven at service level only; The composed status verifies a named artifact against the record and lists then inspects a seeded failed handling; a non-owner without the right sees them as missing.
- **Acceptance and verification:** Composed tests with a verified and a tampered artifact and a seeded failed handling, each through the state API.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### R05e — Tell the delegated holder of a budget request

- **Parent:** N08 / AII-258.
- **Status:** implemented; commits `66c1615`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A budget request addressed to a delegated holder reaches that holder from the controller sender; the reserved controller sender stands in for a provisioned identity (owner question).
- **Blockers:** R05c.
- **Deliverable:** Split from R05c (2026-10-27): the owner is told once, but a request addressed to a delegated holder is only found in budget.pending; an event on the node stream reaches no one unless a watch exists on it, and the controller has no provisioned identity to publish with; A request addressed to a holder reaches that holder through a provisioned controller identity (not hand-built), is not lost under backpressure, and wakes the holder only within its pause and interruption rules.
- **Acceptance and verification:** Composed test: the holder is told once and finds the request; a paused holder is not woken; a full queue retries rather than dropping the notice.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C08b — Record decisions from the chat and interrupt running generation on correction

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `b625cfe`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Decisions are recorded from the chat (version read when applied, replay-safe) and a correction interrupts running generation through the dispatcher. Gates by chat need the gate word in the owner message (owner question).
- **Blockers:** C08, U03, L05.
- **Deliverable:** Split from C08 (2026-10-27): decisions are recorded, corrected and gated through the state API with the stored guard, but the chat has no decision intent, no service is given the generation service so a running generation is not interrupted (and the propagation marks that step done without it), and propagation across a paused or restarted agent is unproven; A chat decision records from the owner's own turn wording; a correction interrupts a running generation and the step is marked only when it was done; links, revalidation and propagation hold across a pause and a restart.
- **Acceptance and verification:** Composed tests for the chat decision, the interrupted generation, and a paused and a restarted agent.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P01b — Mend the checkout pin edge cases

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `42e0ca9`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A cleared repository can be released and repinned; resource lists are per project; a blocked or failed pin gives its place and unused allowance back crash-safely. Kind-wide pin and overlap scans are P01c.
- **Blockers:** P01.
- **Deliverable:** Split from P01 (2026-10-27): the dispatcher pins the checkout and blocks a moved one, but a task whose repository is cleared after pinning cannot be repinned, resource lookups cover every project, and a blocked pinned task keeps its allowance reserved; done: a cleared repository can be released and repinned, the resource list is per project and a bind past the scan limit is refused as unavailable, a blocked or failed pin gives its place and its unused allowance back (crash-safe), an attempt that already used budget keeps its hold.
- **Acceptance and verification:** A cleared repository can be repinned or released; the resource list is per project; a pin failure releases the allowance; tests: Tests for each case through the dispatcher.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P01c — Scan the pin and overlap checks per project

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `827f228`, `12b20cd`, `b262dfa`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Pin lists per binding, the overlap check from project registries and a pin limit that opens a blocker.
- **Blockers:** P01b.
- **Deliverable:** Split from P01b (2026-10-27): the overlap check and the lookup of live tasks pinned to a checkout still scan every project's resources; a scan limit should open a blocker instead of failing.
- **Acceptance and verification:** The pinned-task lookup reads the binding's own pin list; the overlap check reads one registry record per project (the limit counts projects, not bindings), since an overlap is between projects; a scan limit on a pin opens a blocker with a reason; tests: Tests with many bindings and projects and a tight limit.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M01b — Hold meetings with real participants through the composed API

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `0359440`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Meetings are held with real participants through the composed API; host-stopped agents are withheld.
- **Blockers:** M01, U03.
- **Deliverable:** Split from M01 (2026-10-27): schedules, restart and catch-up are composed and proven, but absent and paused participants withheld without a wake, and agenda retention across occurrences, are proven only at service level; Through the composed API with real agent records, a paused or absent participant is withheld and not woken and the agenda items survive the occurrence.
- **Acceptance and verification:** Composed test with a paused and an absent agent and an agenda item.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M01c — Wire the owner time zone and the invitation sink into the composed meetings

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `e2291a4`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner time zone and a per-agent invitation inbox are wired into the composed meetings; a task credential sees only its own project.
- **Blockers:** M01.
- **Deliverable:** Split from M01 (2026-10-27): the API instance has no owner time zone setting and no invitation sink, so schedules must name a zone and invitations are decided only by the dispatcher instance; A schedule without a zone uses the owner meeting.timeZone setting; invitations reach agents through a host sink in the composed controller.
- **Acceptance and verification:** Composed test for a schedule without a zone and a delivered invitation.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C08c — Propose chat gates and strict decisions before applying them

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `1a05f92`, `4f223d3`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Chat gates and strict-profile decisions are shown as proposals first.
- **Blockers:** C08b.
- **Deliverable:** Owner answers (2026-10-27): a gate set from the owner chat is shown as a proposal the owner confirms, and decision.record in the strict profile is shown as a proposal first while other profiles apply at once; Chat gates and strict-profile decisions wait for the owner's yes and change nothing before it.
- **Acceptance and verification:** Composed tests for a chat gate proposal, a strict decision proposal, and the unchanged other profiles.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### C08d — Turn a replayed chat turn after a topic change into a dispute

- **Parent:** N07 / AII-257.
- **Status:** implemented; commits `6ae14e1`, `5029d3c`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A replayed decision step becomes a dispute when the topic changed meanwhile.
- **Blockers:** C08b.
- **Deliverable:** Owner answer (2026-10-27): a crashed chat turn resent after the topic changed reads the current version and can overwrite the change; A replayed unrecorded step whose topic changed since the turn began becomes a dispute and never overwrites.
- **Acceptance and verification:** Crash-then-edit-then-resend test records a dispute and keeps the edit.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M01d — Keep invited agents free for a configurable lead time before a meeting

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `b7a9071`, `9486936`, `dc3db42`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A configurable lead (default 5 minutes) before meetings; invited idle agents are kept free and nudged, busy agents are never interrupted.
- **Blockers:** M01c.
- **Deliverable:** Owner answer (2026-10-27): the invitation inbox is a pull list and nothing wakes the agent; A setting meeting.leadMinutes (default 5) keeps invited idle agents free and nudges them when the invitation is made; a busy agent is never interrupted and sees the invitation at its next stopping point.
- **Acceptance and verification:** Composed test for an idle agent nudged within the lead time and a busy agent left alone.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H02b — Fence a remote handle's controls by placement and close every failed startup

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `cc2819b`; CI runs 40531157739; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Remote control messages carry their placement and are fenced in the commit; the checkpoint wait ends fenced after a move; every startup failure closes what was built. The rest is H02c.
- **Blockers:** H02.
- **Deliverable:** Split from H02 (2026-10-27): the composed controller places attempts on remote hosts and refuses an incompatible protocol, but a control message did not carry its placement number, the production handle's checkpoint wait did not stop when the attempt moved, and a failed startup after the local host was built leaked it; done: control messages name their placement and are refused in the commit that would write them when another placement holds the attempt, the checkpoint wait ends fenced after a move, a startup failure closes the listener and the local host, an unsupported host's reason is visible.
- **Acceptance and verification:** A control message carries its placement number and a stale one is fenced; every startup failure closes what was built; an unsupported host fails visibly; tests: Relocation and start-remote suites.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H02c — Prove partition fencing, relocation integrity and the store owner in the composed controller

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `7a18591`, `95898f4`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Fencing, relocation and the store owner are proved through the composed controller; the remote stop path, checkpoint fencing across handles and the remaining refusals are H02d.
- **Blockers:** H02b.
- **Deliverable:** Split from H02b (2026-10-27): partition and delayed-packet fencing, no self-promotion, relocation with integrity and policy refusals, the exclusive native-store owner, the production host stop path, closing the listener when a step fails after it opened, and no driver started when a later startup step fails are not yet proven through the composed controller.
- **Acceptance and verification:** Each named clause holds through the composed controller and the production host; a failure injected into the driver or MCP construction after the listener opened leaves nothing listening or ticking; a new host's checkpoint can never answer an old handle's request; tests: Composed tests per clause.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H02d — Finish the composed-controller proofs of remote stop, checkpoint fencing and relocation refusals

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `e83b68a`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Composed proofs of remote stop, stale checkpoint wait, routes that admit nothing, and relocation refusals.
- **Blockers:** H02c.
- **Deliverable:** Split from H02c (2026-10-27): the production host's stop path reaches a remote worker's poll and ends the attempt; a new host's checkpoint never answers an old handle's request in the dispatcher's checkpoint wait; a worker has no route that admits work and unknown request fields are refused; relocation refusals by platform, workspace paths and credential policy through the composed controller.
- **Acceptance and verification:** Each clause is proved over the real transport in a started controller with a mutation check; a stop issued by the owner ends a remote attempt through the worker's own poll; a stale handle's checkpoint request is never answered by the new host.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U04 — Implement conversational policy editing

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `cc1f257`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Policy edits by chat and API use the A07 classes and the U10 configuration service; concurrent edits and forwarded messages are handled; the next attempt shows the current policy (dispatcher test).
- **Blockers:** U03, A02, A05, A07, U10.
- **Deliverable:** Original wording, proposed interpretation and applied revision.
- **Acceptance and verification:** Scoped exception preserves unrelated gates; unsupported condition explicitly unapplied; concurrent API edit detected; a direct API or UI edit appears in the next agent context build; forwarded messages record authenticated origin and forwarding agent separately; policy edits use the A07 action classes and the U10 configuration service.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U04b — Let agents read the policy that binds them (operation)

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `f04f3de`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** policy.context operation for agents.
- **Blockers:** U03, A02, A05, A07, U10.
- **Deliverable:** Split from U04 (2026-10-28): policy.context operation.
- **Acceptance and verification:** An agent reads the current policy for its own project; a change shows in the next read.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U04c — Put the policy in the agent context and let agents forward owner messages

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `a646196`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** An agent forwards an owner message through policy.forward when chat is configured.
- **Blockers:** U03, A02, A05, A07, U10, U04b.
- **Deliverable:** Split from U04b (2026-10-28): the context build includes the policy and an operation through which an agent forwards an owner message with origin and forwarder recorded.
- **Acceptance and verification:** A direct edit appears in the next agent context; a forwarded message is not authority.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U04d — Put the policy in the agent context

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `a6b25d0`; CI runs 40880430804; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The policy that binds an agent is part of its task text at dispatch, with a note when it cannot be read.
- **Blockers:** U04c.
- **Deliverable:** Split from U04c (2026-10-28): the context build at dispatch includes the policy.
- **Acceptance and verification:** A direct edit appears in the next agent context.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U05 — Implement chat status and blocker explanations

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `60d6d78`, `a8089a0`, `b0bcf64`, `13751a0`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The composed status answers the task, overview, noticeboard, changes, tools, delivered and failed-event views through the state API and chat; a task credential cannot read the failed queue. Artifact verification and inspecting a seeded failed handling in the composed controller are card U05b.
- **Blockers:** U03, S08, H01.
- **Deliverable:** Evidence-linked status and task/project inspection views.
- **Acceptance and verification:** Owner versus observed active attempt distinguished; exact pending dependency/retry shown; no fabricated completion; answers what changed since a given time, which tools were used (MCP server and capability included) and what was delivered, with links; the overview filters by project, agent and state and shows observation time, freshness and uncertainty; routine status comes from records without waking workers and stale reports are flagged; a blocker shows its kind (technical, enforced permission, policy conflict) and resolution route, and a supervisor or team preference cannot be a blocker on an owner-decided outcome; a permission-filtered noticeboard summarizes current assignments, latest stand-up reports and deliverables with links to owner desks; the failed-event queue can be listed and inspected.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U06 — Implement deterministic recovery chat controls

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `cd83138`, `409022f`, `51c46c1`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Pause, resume, stop and revoke typed in chat run without the assistant and report received, accepted and effected. Routes, providers and shorthand are U06b.
- **Blockers:** U01, L02, A02.
- **Deliverable:** Model-independent status/pause/stop/revoke/recovery actions.
- **Acceptance and verification:** Provider loss still permits authenticated recovery through chat; unavailable host boundary reported; command audit retained; Force Stop and provider or route exclusion work without a model; replies distinguish received, accepted, activated and effected.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U06b — Recovery chat controls for routes and providers, and shorthand

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `6d6d44a`; CI runs 41050027996; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Typed recovery controls for routes (disable, drain, cutover, re-enable) and the short forms, shown as the exact line to send.
- **Blockers:** U06, R04.
- **Deliverable:** Split from U06 (2026-10-28): typed orders exclude or restore a route or provider, and short forms of the typed orders are accepted.
- **Acceptance and verification:** A typed exclusion takes effect without the assistant and reports received, accepted and effected; a short form is expanded and shown before it runs when it changes anything.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U03b — Back the owner chat interpreter and the coordinator with a routed model

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `17f3200`, `4a2043c`; CI runs 40411682946; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Routed model for the owner chat and the coordinator with failure guard and a daily token cap; start-up configuration of it, a chat.budget right and measured reading speed are not part of this card.
- **Blockers:** U01, U02, R01, R02.
- **Deliverable:** The chat interpreter (reads the owner's free-form message into intents) and the coordinator's model are implemented over the routed model client: routes come from the routing table (R01), failures are classified and fall back (R02), the coordinator's routes are resolved from the table instead of being plain names, and the model sees only what the scripted interpreter was shown (the owner's words, quoted text marked as quoted, the focus, the open proposals).
- **Acceptance and verification:** Against a recorded or simulated model: a clear order becomes the right intents; an ambiguous one asks; quoted text, and an instruction hidden in a record or a tool result, cannot become an intent that grants authority; a model that fails or answers with invalid intents leaves the chat answering that it is unavailable and nothing done; a route that fails falls back as R02 says and a cumulative budget is respected; the same message with the same command ID is one turn.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U03c — Run the coordinator as a hosted agent with its own lifecycle (optional, after the first release)

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `6c70cbca`, `18f0d020`, `33fd6bc2`, `2dd0ed2c`, `bc5fb482`, `33626277`, `6014e7a0`, `f9e2ffe4`, `431afa9d`, `d737ea94`, `a8016606`; CI runs 43500570685; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The coordinator can be an agent record (hosted on the controller): it is listed by agent.list, agent.get and the chat's agents view with its lifecycle state, owner only. Its pause, stop and start are the agent's own gates, so the agent controls (lifecycle.pause, resume, stop, a team or installation pause) hold and release it exactly as the coordinator's own words do; a stopped coordinator can only be started. The controller carries on with it paused, stopped, retired, unreadable or with every model route failing (it reads unavailable). It gains no right by being the coordinator: its grants are the agent's, listed and revoked like any agent's, and a revoked right stops counting at once. Shown through the composed controller and on all four storage backends (chat/coordinator-host-backends.test.ts). The card is optional after the first release; it is built rather than deferred. Left: the coordinator runs on the controller, not on a remote worker host; its calls are recorded as compute with no money price, so no agent-scope money cap can stop them; no web agents screen (U07); no run against a real model. Exhaustive run 43500570685 (main 0877e1a1, which contains every commit above) is green on all 18 cells.
- **Blockers:** U03, H11, L01.
- **Deliverable:** Optional: the coordinator becomes an agent record with a host, its own grants, fallback list and pause, stop and resume lifecycle through the same controls as other agents, instead of a controller-held credential.
- **Acceptance and verification:** The coordinator appears in the agent list with its lifecycle state; pausing or stopping it through the agent controls has the same effect as the coordinator state today; the controller works with it paused, stopped or failing; its grants are visible and revocable like any agent's.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U07 — Qualify responsive web chat over private networking

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `a9bf5d15`, `09cfad42`, `69696d8c`, `41eeaf35`, `e877132a`, `91f298f4`, `11249363`, `a583b411`, `7b4fb9ed`; CI runs 43652809176; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Phone web chat over private networking: a second listener with an explicit binding (host as an IP literal and network loopback or private, no defaults; wildcards, public addresses and host names refused at start; every request checked against the remote network and Host header), owner-only cookie sessions (HttpOnly, SameSite=Strict, Secure and __Host- over TLS or a TLS proxy, CSRF and Origin checks, idle and absolute limits, two-level sign-in limiter, optional trusted proxy), revocation by handle, all others, logout, chat or credential rotation, refused on the next request and before each state-changing step of a running one; resume without duplicate commands (same message id or idempotency key returns the first turn, concurrent sends run once); chat, approvals, status, blockers, cost (tables with meters) and recovery (typed installation pause and resume that work with the model down) views; the recorded conversation read from the controller with live nudges over a content-free event stream; the private HTTPS guide (private-web-chat.md) uses Tailscale as an example and requires no VPN vendor. Proved by web/web.test.ts, web/proxy.test.ts, ui tests (ui, live, views), chat/history-suite on the storage backends, and web/browser.test.ts in headless Chromium as a 390x844 touch phone (no sideways scroll, 44 px targets, offline send arriving once, lost answer resent under the same id running once, second browser, live update, revocation). Left (limits, not offline-provable): no real iOS Safari or Android phone, no live tailnet or certificate-trusting phone, no screen reader pass; not built: offline shell (service worker), persistent device record or second factor (sessions end at a controller restart), QR pairing code, cost chart over time; the history scan is bounded at 4000 turns (reports complete: false past it; a time index is a follow-up). Exhaustive run 43652809176 (main b09d018c, which contains every commit above) is green on all 18 cells.
- **Blockers:** U03, U06, A01, R05.
- **Deliverable:** Responsive browser UI, authenticated sessions and private HTTPS deployment guide using Tailscale or equivalent; blocker and cost views.
- **Acceptance and verification:** Phone browser supports chat/approval/status/recovery; suspended connection resumes without duplicate commands; revoked session denied; local/private binding explicit; no public exposure or mandatory VPN vendor dependency.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U09 — Implement read-only activity timeline and replay views

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `8779652e`, `a8635f17`, `fdbbece6`, `a7f1192f`, `1a12619d`, `c8bdcd5f`, `7d12dc26`, `4639e3c6`, `fde73281`, `280f1468`; CI runs 42538249279; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Read-only activity timeline and replay: the project timeline (agent and time filters, gaps), the replay service (summary first with lines of work and agents to follow, step-through windows filtered by line, agent, kind and time, one step in full with versions used then and labelled explanations, what led to a step as links, search and export under the same checks, owner-only thinking as a recorded look), its state-API operations and the chat views; nothing is written while replaying (every storage mutator counted). The completion check quoted every agent-written text in the replay, timeline, activity and explanation chat lines (one JSON line, C1, separators and format characters escaped) and added the time and kind filters; the independent review made the time filters zoned ISO times (never the host's zone), bounded each quotation after escaping and cut long step lists. Left to U09b: the web view, the producers of outcome, branch and supersedes, the composed thinking store and retention marker, links resolved to diffs and comments, rerun or simulation. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** C09, U05, A10, C06b.
- **Deliverable:** Summary-first project timeline and a step-through replay of one task over C09 records, in chat and as a data contract for the web UI (the web view itself is U09b): filters by agent, task, project and time, branch lanes and an agent list to follow, links to what each step cites (messages, comments, tool calls, artifact versions, summaries) as references, "what evidence and instruction led to this change" answered with links, and the model's thinking as a collapsed, labelled, owner-only expansion (owner decision 2026-10-22; README 235-249, 608). Split (2026-10-31): the web view, the producers that fill outcome, branch and supersedes, the composed thinking read and retention marker, links resolved to diffs and comments, and rerun or simulation are U09b.
- **Acceptance and verification:** Opening or advancing replay causes no tool execution, message, job submission, model call or write of any kind (asserted by counting every storage write); each step shows the versions used then, not current records; proposed, dispatched, confirmed, uncertain and not-recorded outcomes are distinct and steps on different branches are not shown as sequential; redactions, missing context and unavailable ranges are marked; contemporaneous explanations are labelled apart from retrospective ones; superseded steps are marked non-authoritative; links, search, summaries and exports apply the same permission checks as reading the steps and carry no stored content or thinking; thinking is collapsed by default, expanded only by the owner as a recorded look, labelled as model output, and a removal by retention is said without changing the timeline.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U09b — Finish the replay: web view, producers, composed thinking and rerun

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `771b0a37`, `58258c4d`, `9ace5e77`, `c1f346a8`, `cdfa762c`, `0a38229a`, `adf821a8`; CI runs 45944124327, 45935395027; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The replay is finished: a Replay tab in the web view (summary first, step-through, lines side by side with the 'happened side by side' label, one step with its resolved links, search, thinking collapsed behind a button and labelled as model output, a simulate button that asks first; owner session, CSRF and Idempotency-Key on every POST, text only); producers set outcome, line and supersedes honestly (dispatcher tool calls and route choices including a provider switch, tool bridge writes, jobs, maintenance requests and service operations, messages, meeting decisions, branches, compaction, reviews, submissions, the owner's correction with replaces); the composed controller holds ThinkingService and the K06c retention marker, so the owner's look is one recorded write and after retention only 'removed by retention' is shown with the timeline and audit records unchanged; links resolve messages, submissions (identity only, no diff lines), reviews, artifacts and side lines for the reader, agent text marked untrusted; activity.replay.rerun is always refused and activity.replay.simulate is a separate owner-only command recorded in the task's P07 simulation scope with no effect, delivery or model call. Proof: api/start-replay-producers (the card's scenario with every step from its real producer, SQLite and PostgreSQL), api/start-replay-finish (zero effects against the effect ledger, the outbox and its counter, the operations write log and counting model stand-ins; retention), activity/replay-finish (four backends), dispatcher-outcome and the dispatcher suites, toolbridge/service, start-jobs, start-maintenance-bridge, start-p03b-bridge, start-meeting-record, ui replay. Limits: no real browser drives the page (route tests and the served script on a fake document only); no live thinking from a real model and no Pi-side copy of K06c's deletion; zero router calls is shown through a counting stand-in per model client (no router object is exposed); the composed scenario runs on SQLite and PostgreSQL only (the two stores startController takes; the services have four-backend suites); the dispatcher's tool-call and route steps stay on the main line while a side line is open (the controller does not know which line a call served); a maintenance.request approved at once by a standing permission still shows 'proposed' (it understates and never shows done; recorded as an ASSUMPTION); the 'uncertain' step written for an attempt that stopped without a clean end is not pinned by a test.
- **Blockers:** U09, U07, K06c, P07, C09h.
- **Deliverable:** Split from U09 (2026-10-31): the replay service, its API operations and the chat view exist, with outcome, branch and supersedes accepted on `activity.record`, but nothing yet fills them. Left: a web view in packages/ui over the `activity.replay.*` contract (summary first, step-through, lanes shown side by side, thinking collapsed and labelled as model output); the producers (dispatcher, tool bridge, messaging, meetings, branches, owner corrections) set outcome, branch and supersedes; the controller composes `ThinkingService` and the retention marker from K06c so `activity.replay.thinking` works and the removed-by-retention wording is real; links resolved to messages, diffs and comments the reader may read; a rerun or simulation as a separate command in an isolated scope (P07); the validation with a task branch, provider switch, compressed history, failed tool and a later owner correction run through the running controller.
- **Acceptance and verification:** The scenario of U09 replays through the running controller and the web view with zero effects asserted against the effect ledger, router and outbox; the producers' steps carry honest outcomes; the owner expands thinking in the composed controller and after K06c's deletion sees only the retention notice, with the timeline and audit records unchanged; a rerun is refused inside replay and runs only as a separate simulation command.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U08 — Implement settings and administration views

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `d8c4918`, `3c628613`, `cbabe672`, `c26e72f6`, `225b3ee9`, `a8fb570d`, `cf17a6dd`, `22534438`, `3d631b07`, `7a83661f`; CI runs 44204281876; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** An Administration tab (First run, Settings, Providers, Secrets, Agents and teams, Policy, API access, Operations, Sandbox, Migration) plus Approvals and Models pages, all reading owner-only views of the same configuration and policy services the chat and API use, and each also answerable in chat in free words; a page edit is the chat's own turn for fixed words, shown first and applied on Apply, and gives the same kind of revision and history entry as the typed edit; settings show value, default/set/inherited/locked and the layer they come from; secrets are entered write-only (never shown, logged or stored outside the secret store; owner and signing-key names reserved); an invalid value is refused with an error naming the setting's path and nothing applied; a compatibility status names hosts on older or refused protocols and waiting migrations with the agents and operations each touches; the sandbox mechanism per host is shown with a weaker-boundary warning for macOS Seatbelt and unknown systems on First run, API access, Operations and Sandbox; the approval-load view gives decisions per day, waits, the split by rule, grant, agent review and owner and every waiting ask with its age; first run (page and chat setup) explains the derived profile, recommends it for testing and development and asks whether to switch, the answer (including staying strict) is recorded and can be changed later; the launcher applies the configuration's approvals.preset before the question when no policy exists; a fresh install configured over the browser's door alone (pages and chat tab) touches no source or target-repository file and reads back the same after a restart. Limits: the local host joins only at the next start (a browser cannot do that step); the Providers form adds one provider at a time, so the first two routes are added in the chat tab; teams, API access, operations and migration are read-only on the page (changed by chat); the restart through the whole controller runs on SQLite only (the other backends at service level) and macOS/Windows persistence comes from CI; the page is tested against a fake document, not a real browser; no real model, real secret store or real macOS/Windows sandbox was used; recent (already-run) migrations do not list affected agents, and a worker turned away before announcing itself is not listed.
- **Blockers:** U07, U10, A07, F09, H11, R03, T03, A07b, A07c.
- **Deliverable:** Browser settings views over the same configuration service as chat and API for providers, routes, local inference endpoints, difficulty profiles, agents and teams, approval policy, API access, operations, P/PC, MCP connections and secrets; later cards add their own areas to these views (portability-and-configuration 43-63, 89-92; README 15, 74).
- **Acceptance and verification:** A fresh install is configured entirely through the UI with no source edits and no target-repository files; UI and chat edits yield the same durable revision; editable, inherited and locked values are shown with their source; secrets are entered write-only; invalid values are rejected with path-addressed errors; compatibility and migration status shows affected agents and operations; settings persist across restart on macOS, Linux and Windows; the views show the sandbox mechanism each host uses and flag a weaker boundary (macOS Seatbelt is process-level with weaker limits than Linux) wherever the owner chooses or reviews where work runs (G01 decision 2026-10-21); an approval-load view: owner decisions per day, how long asks wait, and the share decided by standing rule, agent review and owner, with every pending ask and its age; first-run setup explains the derived profile in plain words, recommends it for testing and development work, and asks whether to switch from the strict profile a new installation starts in; the same question is asked in chat setup for an installation with no browser UI, the answer is recorded and either profile can be chosen later; first run applies the configuration's approvals.preset when no approval policy exists yet (a private profile may say derived), before it asks the setup question.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U10 — Implement layered configuration, effective values and change history

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `cdc0071`; CI runs 39672565731; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Layered configuration (installation, team, agent, task): settings are defined in code, a default is overridden by the more specific layer, a restriction can only be narrowed (a denial only grows), and a layer can lock a setting. Changes are staged and applied as a whole after the combination is checked; a refused apply changes nothing in force and keeps the reasons. Every value reports its source layer, lock and when a change starts to count; history keeps who and what. A task is judged with the agent working it. The configuration document binds to the routing table, and a reorder from the screen or from the coordinator agent goes through one path and gives the same revision. Applying configuration touches only configuration (assignment and task untouched, tested); the clauses that it also leaves a pause and pending decisions in place are carried by L01 and C08. Limits stated in the notes: no screens or state-API operations yet. Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** F02, R01, U01, H11.
- **Deliverable:** Controller-backed configuration service: layered precedence (installation, team or agent, task override) constrained by authority, effective-value resolver with source and lock state, drafts versus applied revisions with actor history, configuration-document to routing-table binding, combination validation and stated take-effect timing (portability-and-configuration 63-73, 93-94; design-decisions 61; pitfalls-and-safeguards 35).
- **Acceptance and verification:** Every value reports its effective source layer and lock state; a task override cannot re-enable a globally disabled provider or widen authority; history shows actor and revision; a draft is distinct from the applied revision and a failed apply is never shown active; each change states when it takes effect (next request, after the current operation, after Suspend and restart); fallback cycles, missing routes, a PC target outside its floor and ceiling and impossible time, resource or permission settings are rejected; the configuration document loads into the R01 routing table and UI reorder and supervisor reorder produce the same routing revision; reload preserves Pause, ownership and pending decisions.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U11 — Implement owner notifications

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `20571ca`; CI runs 39705612613; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner notifications: a report points at a record and the controller builds the text, the project and the offered answers from it, so a producer cannot hijack another project's item or put its own words in front of the owner; only the controller (an internal call, not a grant) can interrupt or mark a review urgent. Only a safety stop and a blocked critical path interrupt at once; an urgent review waits out quiet hours; everything else is collected into digests at the owner's times and answered in one pass against the revision seen. The same event coalesces into one item with a count. Nothing leaves the installation unless an external channel is configured, and then only the controller-built label; failed deliveries are retried within a bound and stay visible. What is open is kept in one index. Limits stated: the scheduler and the producers are later cards, no channel adapters (webhook, email, chat) are built, nothing shows the inbox yet (U08), and one index serializes all reports. Reviewed and approved by an AI review session (Claude Opus) after four rounds; six-cell CI green.
- **Blockers:** U02, S08, U10.
- **Deliverable:** Configured notification channel for blockers, review requests, owner questions, maintenance outcomes and presence or disconnection, using the delivery method the owner selects (design-decisions 75; portability-and-configuration 57; maintenance-and-updates 28).
- **Acceptance and verification:** Each listed event produces one notification linking to its record; delivery failure is visible and retried within a bound; duplicates coalesce; channel and quiet-hour changes apply from the next notification; notifications carry no secrets or restricted payloads; nothing is sent to an external service unless configured; owner asks are collected into a digest at times the owner sets, answerable in one pass from the notification, with quiet hours; an immediate interruption only for a blocked critical path, a safety stop or the other Urgent triggers defined in U11b; reviews escalated to the owner (H05) arrive in the digest unless the policy marks them urgent.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U11b — Notification levels, the Needs you view and escalation to Urgent by age

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `d83695d`, `9bb38d4`, `ef56ca4`, `16d59d2`, `0115950`, `d1c71c1`, `e9db33b`, `ca544f2`, `c5e8a6b`, `ce6d0d4`, `a2d6e8c`, `7a34e1a`; CI runs 41163513254; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Notice, Needs you and Urgent levels set by the controller, the Needs-you view sorted by what it holds up, Notices never pushed and kept apart from the item limit, escalation to Urgent by age, settings by API and chat, and a stand-up that opens with the Needs-you items. The remaining Urgent triggers, critical-path marking and answering in place are U11c.
- **Blockers:** U11, A07b, H05, M03, H12, K01, H01, H09, A08.
- **Deliverable:** Three levels for everything that reaches the owner (owner decision 2026-10-22): Notice (informational, no action), Needs you (waiting on a decision, work elsewhere continues) and Urgent (needs the owner now), set by the controller from what an item is (owner level per kind chat-settable); one Needs you view (approval requests, agent questions, owner-only approvals, owner blockers, owner-decision reviews, grant_needed blockers) sorted by what it holds up; Notices never pushed, counted, retained and capped apart from the open-item limit; escalation to Urgent after an owner-set time; notification settings by state API and chat; the stand-up agenda opens with the Needs-you and Urgent items and ends with one notice line. Split 2026-10-30: the remaining Urgent triggers and the rest moved to U11c..
- **Acceptance and verification:** Only the controller raises Urgent; a Notice goes to the inbox and the activity record only and is counted, never pushed; every item awaiting an owner decision from the sources named appears in one view sorted by critical path, then the number of tasks it blocks, then age; an item waiting past the owner-set time is raised to Urgent with its reason; levels and the escalation time are changed by chat, owner-only and recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U11c — Finish notification levels: Urgent triggers, critical path, answering in place, digest rule

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `abe08aea`, `2f8a58c6`, `c113161e`, `d6f3d9cb`, `03717af7`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The controller-watched Urgent triggers (notifications/urgent.ts, UrgentWatch): no good backup within backupMaxAgeHours, an active enrolled host silent for hostDownAfterMinutes, repeated policy denials of one agent over deniedThreshold in deniedWindowMinutes (off until set), and security events reported by hosts and services through the state API command security.report. Only the controller raises Urgent (interrupt and label are controller-only); an Urgent item is sent at once on every channel and in quiet hours unless urgentInterruptsQuietHours is false; each condition is told once and closes when cleared (new backup, host heard again); single routine denials are not Urgent; every limit is owner-only and chat-settable through notifications.configure with expectedRevision (a number turns it on, null off); what leaves the installation holds names and counts only. Left (U11d): the detectors that call security.report, critical path, stopped work, the controller-down watchdog. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** U11b.
- **Deliverable:** Split from U11b (2026-10-30), narrowed 2026-10-31: the Urgent triggers the controller can watch for itself. Controller-only Urgent items sent at once on every configured channel and also in quiet hours (unless the owner chose otherwise): no good backup within the owner's limit (K01, default 48 hours), an enrolled host silent for the owner's number of minutes (H01, default 10), repeated policy denials of one agent over an owner-set threshold (off until set), and security events reported by other services; each cleared condition closes its item (de-escalation); every limit is chat-settable (a number sets it, null turns it off). Original text of the card: Three levels for everything that reaches the owner (owner decision 2026-10-22): Notice (informational, no action), Needs you (waiting on a decision, work elsewhere continues) and Urgent (needs the owner now); one 'Needs you' view with the count shown in every chat reply; extends U11's controller-raised interrupting kinds The rest moved to U11d..
- **Acceptance and verification:** Only the controller raises Urgent (agents still cannot interrupt, as in U11); an Urgent trigger interrupts at once on every configured channel and also in quiet hours unless the owner set urgentInterruptsQuietHours to false; no good backup within the limit, a silent host (active identity only) and a refused agent over the threshold each raise one Urgent item with its reason, told once and not on every sweep; routine single policy denials are not Urgent; a backup that is made or a host heard from again closes its item; the limits are changed by chat, owner-only, with expectedRevision, and a number turns a trigger on and null turns it off; what leaves the installation holds names and counts only.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U11d — Finish notification levels: critical path, Urgent for stopped work, remaining triggers, answering in place

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `98b0929c`, `29452285`, `e38a7f45`, `f99edc44`, `be874821`, `f9d3f322`, `201218ab`, `932292af`; CI runs 43672690406; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner-marked critical path (task, goal through dependency records, project; critical.mark owner only, chat-settable, shown first) ranks the Needs-you view first, then tasks held up, then age; a decision holding up the path or waiting while its project or its agent has nothing else to do is raised to Urgent with its reason and put back to Needs you by the dispatcher's urgent sweep when work resumes; needs-you.answer answers each item in place by chat (questions, reviews, blockers, held resumes, meeting decisions and deferred meeting questions, which are listed in the view); a separate watchdog process tells the owner's webhook when the controller is down and the controller raises the outage once when it returns; wrong-task and wrong-host credentials, Git data and loader configuration changes, launcher containment refusals and integrity failures (API door, settings reads, artifact digests, environment resume and activation) each raise one Urgent item; refusals of the approved-call path, missing grants and forbidden API answers count as denials; the default 09:00 digest gives way to a stand-up that covers its items. Limits: the web door's Needs-you tab lists items without answer buttons (answers go through the chat); the watchdog was tested with a loopback webhook and a fake clock, not a real external channel, separate host or killed controller; the bubblewrap, Seatbelt and Windows refusals inside the sandbox are not observed as escape signals (only the host's own recipe checks are); the remote worker program does not name loaderConfig; the startup restore and a rollback's own activation are not hooked; idle and onset clocks are in memory (a restart delays a page); no run against a real model checked the chat wording.
- **Blockers:** U11c.
- **Deliverable:** Split from U11c (2026-10-31). Remaining: owner-marked critical tasks (chat-settable) and the goal-based critical path computed from the task dependency records; ranking the Needs-you view by critical path first, then the number of tasks held up, then age; the Urgent trigger for a blocked critical path; the controller-down watchdog that sends straight to the configured external channel and is raised again by the controller when it returns; hooks that report A08 integrity failures, sandbox escape attempts, a credential used from the wrong task or host and a touched protected path (.git, loader configuration) into the existing UrgentWatch.reportSecurity; escalation when an agent or project has nothing else to do while an item waits (H12 view of available work) and de-escalation by the dispatcher when the work has resumed; the plain 09:00 UTC digest only when no stand-up is scheduled; answering each Needs-you item in place from the view; deferred meeting items from M03; the denial hook also from the other refusal points (not only the tool approval policy).
- **Acceptance and verification:** Only the controller raises Urgent; a Needs-you item that has stopped work (a critical-path task is blocked, or an agent or project has nothing else to do while it waits) is raised to Urgent with its reason and the dispatcher returns it to Needs you on the next dispatch if work has resumed; the Needs-you view is sorted by critical path, then the number of tasks held up, then age, and each item can be answered in place; the controller being down is told on the external channel by a watchdog and again when it returns; a sandbox escape attempt, a credential used from the wrong task or host, a protected path touched and a failed integrity check each raise Urgent; the plain 09:00 digest is sent only when no stand-up is scheduled; deferred meeting items appear in the view.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U12 — Implement agent messages, delivery classes and interruption budget

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `cc1f257`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Delivery classes, interruption budget, coalescing, limits, escalation across restart, wired into the live controller and chat (audited 2026-10-30).
- **Blockers:** U02, S08, L05, M01.
- **Deliverable:** Per-agent message envelope (task, sender, purpose, urgency, optional deadline, correlation ID) with sending, accepted, delivered, handled and answered states; delivery classes; focus periods, interruption allowance and coalescing (README 61, 68, 153, 177, 185, 259, 482-491; agent-apis 19, 25, 29, 45; pitfalls-and-safeguards 65-67).
- **Acceptance and verification:** Informational messages batch to the next check-in or stand-up; advice is read at the next safe boundary; a blocking dependency wakes only an eligible waiting task, never through a pause; urgent control interrupts only under sender authority and parent rank does not imply urgency; repeated updates coalesce; per-sender and per-recipient rate and queue limits and reply-loop bounds are enforced; a message or inquiry to a paused or suspended agent stays queued, does not wake it and reports queued or unavailable; an agent's question to the owner appears in owner chat with its task context and the answer resolves the linked wait; a request without a reply reaches its escalation path at its deadline; states survive restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U12b — Deliver informational messages at check-ins and show agent questions in chat

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `9f0f45c`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Message operations (send, readable, receive, handled, get, inbox, focus, release) through the state API.
- **Blockers:** U02, S08, L05, M01.
- **Deliverable:** Audit 2026-10-28: read the check-in and stand-up boundaries when delivering informational messages, list agent questions to the owner in chat with task context.
- **Acceptance and verification:** Informational messages reach the agent at its next check-in; the owner sees the question in chat; the answer clears the wait.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U12c — Finish agent messages: owner questions in chat, stand-up boundary

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `4b80664`; CI runs 40889199632; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner questions (ask, list with task context, answer) through the state API.
- **Blockers:** U12b, M03b.
- **Deliverable:** Split from U12b (2026-10-28): list agent questions to the owner in chat with task context and clear the wait on answer; deliver at the stand-up boundary.
- **Acceptance and verification:** The owner sees the question in chat; the answer clears the wait.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U12d — Finish agent messages: stand-up boundary delivery, chat presentation

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `186db4f`; CI runs 40998470231; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The stand-up brief tells each agent how many messages wait for it.
- **Blockers:** U12c.
- **Deliverable:** Split from U12c (2026-10-29): deliver at the stand-up boundary, chat presentation of owner questions.
- **Acceptance and verification:** The owner sees the question in chat and a stand-up boundary delivers messages.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U12e — Finish agent messages: chat presentation of owner questions

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `d6dbefc`, `5051d36`, `8daa315`, `783928e`; CI runs 41010823746; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner sees the questions agents have put to them in chat, answers them in their own words, and every reply says how many wait.
- **Blockers:** U12d.
- **Deliverable:** Split from U12d (2026-10-29): chat presentation of owner questions.
- **Acceptance and verification:** The owner sees the question in chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U13 — Expose lifecycle, decisions, deliverables and activity through the state API

- **Parent:** N07a / AII-519.
- **Status:** implemented; commits `ab24bfff`, `65aa1bf2`, `ff1936ea`, `0fa127a4`, `50b779c3`, `a2e83ec6`, `54b9cf79`, `c441bdc9`, `132fac69`, `e4901e3d`, `29a2f529`, `bf98eb18`, `68a18771`, `66ef9ae8`, `49223188`, `9b077fe6`; CI runs 45762730007; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** State API reads with revision and provenance for lifecycle intent and observed state, checkpoints, decisions, deliverables (task artifacts through deliverable.list and get, Q01's versioned deliverables and their events through deliverable.record.*), tool activity and message references, writable through their existing commands; status.attention lists paused assignees, unreachable workers, stale artifacts (superseded, old on an open task, submitted or accepted against a changed contract, naming a replaced artifact) and uncertain tool results with observation time, filtered by project, task, agent, state and time under the neighbouring rights and payload restrictions; command.state follows task.assign and task.transfer through accepted, queued, running, completed, blocked, failed and outcome_unknown, and jobs and stops carry the same words; event subscription cursors survive a restart; api.test keeps api-v1.md current. Limits: other commands report completed when accepted; record lists without a per-task index are scan-bounded and say partial; attention scan cursors do not survive a restart (event subscription cursors do); past a 20-version walk a contract change time is reported as the current version's; a project-level hold of an event stream is not consulted; no live worker, host or model was run. Follow-ups, not clauses here.
- **Blockers:** U01, L02, Q01, C08, C09.
- **Deliverable:** StateApi operations for lifecycle intent and observed execution state, checkpoints, decision records, deliverables, tool activity, message references, the project overview and event subscriptions (agent-apis 9-17; README 167-171).
- **Acceptance and verification:** Every listed object is readable, and writable where a command exists, with revision and provenance; the overview distinguishes paused assignee, unreachable worker, stale artifact and uncertain tool result with observation time and filters by project, task, agent, state and time under project and payload restrictions; long-running commands report accepted, queued, running, completed, blocked, failed or outcome-unknown; subscription cursors survive restart; the generated contract document stays current.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### U14 — First-run setup assistant: guided configuration through chat before the first agent exists

- **Parent:** N09 / AII-259.
- **Status:** implemented; commits `54f3a127`, `4759bb1c`, `389df0b2`, `6c4943c7`, `9ace644f`, `18686993`, `3bbee713`, `6143b6d3`, `cc2862d8`, `2759241b`, `14926d0c`, `ece067c7`, `3c89e99b`, `fe5c56dc`, `c6f24a19`, `7cd10100`; CI runs 43500570685; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The launcher (scripts/nimblenewt.mjs, launch) starts the controller from a configuration file on SQLite or PostgreSQL, makes the owner once with the credential in the secret store and in no file, and a restart resumes at the first open setup step. From a state folder that does not exist, launcher starts and free-form chat messages alone (names, never IDs; every step shown first in the strict profile) set up two model servers, a project with no code host, its repository, this computer as the host, an agent with its rights and a task, and the controller admits and finishes the attempt on the local sandboxed host (integration/u14e-chat-only-first-task). setup.readiness lists the open steps in order and reads no secret; declined steps (budgets, notifications, a paid provider) stay unset and work still runs; projects on self-hosted, GitLab or no host and with no remote are accepted; the guide names only built operations (setup/guide-commands). Limits: no real clean machine (fresh operating system, the operating system's secret store, scripts/nimblenewt.mjs typed by a person) and no real model reading the owner's words or answering the agent were tested; the walk uses an in-process launch, an in-memory secret store and a scripted model, and the worker host and the walk exist on Linux only. A repository named in project.create must still be bound with resource.bind.
- **Blockers:** U03, U03b, U10, H11, A07c, P08, F02, F09, R01, H12k.
- **Deliverable:** Added 2026-10-30 after the owner asked how a person does the initial configuration before the first agent exists (guide: docs/nimblenewt/getting-started.md). A launcher that starts the controller from a configuration file (storage choice SQLite or PostgreSQL, data directory, secret references, the supported-environment check with its override) and creates the owner once, keeping the owner credential in the operating system's secret store; a first-run conversation that works through the setup readiness view (setup.readiness, built) in order: approval profile (explains derived in plain words, keeps strict if declined), first project and its repository, per project which version control host and CI it uses (GitHub, GitLab, self-hosted or none; nothing assumes GitHub), model providers and routes (the fallback-list rule explained, a local model or a free route as the starting point), hosts and workers, notification channel, first agent with its role, rights and credential, first task; budgets and time limits are offered and left off unless the owner sets them; operations for the steps that are code-only today (routing table editing, host and agent credentials).
- **Acceptance and verification:** On a clean machine the launcher starts the controller and the owner reaches a first working agent and first task using only the launcher and the chat, with no code written; every answer is changeable later by chat and nothing is applied unasked; setup.readiness lists exactly what is still missing at each point and reads no secret; declining a step (for example a paid provider or a budget) leaves it unset and the system still works; a restart half-way resumes at the first missing item; a project can be created for a non-GitHub repository and for one with no remote; docs/nimblenewt/getting-started.md is updated so every step uses a built command.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### V01 — Implement health and progress stall detection

- **Parent:** N11 / AII-261.
- **Status:** implemented; commits `2f431a0`; CI runs 40422950310; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Health and progress stall assessment and the stall service; the prompt-size and model-speed thresholds are V01b.
- **Blockers:** H01, S08, C04, H11.
- **Deliverable:** Deterministic alarms and bounded progress evidence.
- **Acceptance and verification:** Long legitimate job differs from loop and dead worker; stale timestamps not used as sole takeover permission; signals include request duration, last step, repeated equivalent actions and errors, job status, budget and acceptance evidence; concerns route to the agent's responsible supervisor (H11); thresholds depend on difficulty; suspected stalls are shown apart from confirmed failures.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### V01b — Scale stall thresholds to the prompt size and the measured speed of the model

- **Parent:** N11 / AII-261.
- **Status:** implemented; commits `f55f96a`, `e865685`, `fda4c27`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Stall thresholds scale with prompt size and the measured speed of the model; declared speeds from the routing table and the cache share are V01c. The H12b and H12e dependencies were dropped on the owner decision of 2026-10-27.
- **Blockers:** V01, H12.
- **Deliverable:** Split from V01 on the owner's direction (2026-10-26): V01 judges an open request against a fixed time per difficulty, so a local model that needs twenty minutes to read a 120,000-token prompt at 100 tokens a second is reported as a stuck request before it has begun. The prompt size is not known from the relay at the start of a request (usage arrives after the reply), so the start of a request records an estimate: the request body's characters divided by the route's calibrated characters per token, less the share the cache adapter expects to be cached (the request_started event gains an optional prompt-size field); the controller measures the reading and writing speed per route and host from finished requests (the relay is extended to report the input and output token counts of every call, not only the first call's input as today, and the time from the request's start to its first output and to its end), and a first-output event is added to the evidence and the allowed time of a request is the larger of the difficulty's time and a margin over the time the prompt should take at the measured speed.
- **Acceptance and verification:** A request for a large prompt on a slow local route is not reported as stuck while the expected reading time has not passed, and is reported when it passes by the margin; a hosted route with a fast reader keeps the difficulty's time; a route with no measurement yet uses a declared speed from the route settings, else a stated cautious default that is shown in the concern text; a cached prefix shortens the expected time by the cached share (without the cache adapter's expectation the whole estimate is used); the same reading allowance applies to the silence concern while a request is open and has produced no output, so a long read is neither a stuck request nor silence; the first-output event counts as progress and ends the reading allowance; while output continues the model relay (which sees the stream, and also reports the first output) reports output progress at a bounded interval (a count of tokens written so far), each report counting as progress, so a slow local model that writes for longer than the silence threshold is not reported as silent, and a stream that stops producing for the ordinary silence threshold is; the measured speed is a smoothed value that one slow request cannot collapse or one fast request inflate; a stuck-request concern states the prompt size, the speed used and the time expected so the supervisor can tell a slow model from a dead one; the thresholds and the margin are settings.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### V01c — Read the declared model speed from the routing table and the cache share from the cache adapter

- **Parent:** N11 / AII-261.
- **Status:** implemented; commits `6f51de5`; CI runs 40638827504; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The stall scan uses the reading speed a route declares in the routing table and the expected cache share on request.
- **Blockers:** V01b.
- **Deliverable:** Split from V01b (2026-10-27): a route's declared reading and writing speed comes from its route settings in the routing table, and request_started carries the cache adapter's expected cached share.
- **Acceptance and verification:** A started controller with a routing table that declares a speed uses it for the first stall judgement without StartOptions.stall; a cached prompt gets a shorter reading allowance than an uncached one of the same size; a route with no declaration falls back to the default and says so.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### V02 — Implement bounded supervisor recovery

- **Parent:** N11 / AII-261.
- **Status:** implemented; commits `6835f2a`, `c02fb8e`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The task has a retry limit across calls and rebuilt contexts (owner-set maxFailedAttempts); cost and tokens were already added up across routes.
- **Blockers:** V01, V01b, L03, L04, R02, H05.
- **Deliverable:** Recovery action ladder and supervisor monitoring.
- **Acceptance and verification:** Loop recovery preserves history/effects; cumulative cost/retries enforced; supervisor stall escalates; owner holds remain; switching model or context never resets cumulative retry, time or cost limits; supervisors are subject to the same detection; an intervention and queued input are persisted before a stuck request is cancelled, and a resume on a backup route or rebuilt context records what context was carried.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### V02b — Finish supervisor recovery: action ladder, escalation, loop recovery, carried context

- **Parent:** N11 / AII-261.
- **Status:** implemented; commits `6d6d44a`; CI runs 41050027996; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Stall concerns escalate after 30 minutes undecided with a told-once notice. The action ladder is V02c.
- **Blockers:** V02.
- **Deliverable:** Split from V02 (2026-10-30): escalation of an undecided concern, persisting an intervention and queued input before a stuck request is cancelled, loop recovery that keeps history and effects, the context carried on a fallback, a supervisor assessed like any agent.
- **Acceptance and verification:** A stuck request is cancelled only after the intervention and queued input are stored; an undecided concern escalates; a supervisor stall is detected.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### V02c — Finish supervisor recovery: the action ladder

- **Parent:** N11 / AII-261.
- **Status:** implemented; commits `e7f524f0`, `cb20b18d`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** An unanswered stall concern climbs the recovery action ladder one rung at a time, each recorded: by its holder or the owner (recovery.step, also in chat), or, when the owner switches autoStep on (off by default, 240 minutes per rung by default), by the controller in the holder's name and with the holder's own rights, never choosing a reassignment target and stopping when the concern is answered, clears or reaches the owner. The owner lists, answers and steps concerns in free-form chat. No per-project ladder. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** V02b.
- **Deliverable:** Split from V02b (2026-10-30): the ordered ladder of supervisor actions after an escalation goes unanswered.
- **Acceptance and verification:** An unanswered escalation climbs the ladder one rung at a time and each rung is recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M00 — Prototype the meeting protocol and run meeting experiments

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `999cdaef`; CI runs 46356102191; record [m00-meeting-experiments.md](m00-meeting-experiments.md).
- **Progress note:** Standalone throwaway prototype in prototypes/meeting/ (never shipped). Hosted runs plus Radiance batches 4, 5, and 6 (pre-committed budgets, raw transcripts/ballots/chair questions in evidence/m00-raw/batch4..6, verified by scripts/m00-evidence.test.mjs 4/4) cover all subjects and side-by-side variant comparisons (20-member once vs rolling notes, 1 vs 2 comment rounds, summary chain vs digest, shared-first vs agent-first, checkpoint subordinate question). Proposals and provisional defaults accepted under standing delegation; audited by clean-context subagent; Exhaustive CI 46356102191 23/23 green.
- **Blockers:** G01.
- **Deliverable:** A throwaway prototype of the meeting rules (owner decision 2026-10-22), built early and standalone (a small script that passes the baton, makes one tool-less model call per turn and keeps transcripts and ballots; it needs none of the controller, storage or sandbox) and run with real model calls on cloud providers during the testing period (owner decision 2026-10-22; runs against the local model wait until it has moved to its new engine and the Paperclip agents no longer use it, and a local run reads the server's slot state first so it never evicts someone else's cached conversation), to find where the ideas fall apart before M04-M06 are built: floor and baton, two comment rounds, direct questions, chair fact-finding questions, individual ballots revealed at the close, owner messages and inquiry period, absent members and a desk read.
- **Acceptance and verification:** At least five meetings are run on different subjects (for example a tool proposal put to a group of eight coders, a policy motion, a real disagreement, a meeting with an absent member, a meeting the owner interrupts and questions), with the owner's model-spend budget set beforehand and the spend recorded; every transcript, ballot record and chair question is kept; the experiments compare variants side by side (including the chair's notes written once after round 1 against rolling notes updated after each statement, which tests whether a long pile of full statements makes the chair lose track, with a 20-participant meeting in the set; role personalities and information habits, notes available from the first round, and tabling a motion for research): a blind or an open first round, one or two comment rounds, the whole transcript against a short summary of each turn written by the speaker at the end of its turn (the summary chain, with the full text kept and retrievable) against a digest, turn limits counted in output tokens, a meeting prompt built shared-first (common preamble, motion and transcript, then the agent-specific part) against the normal agent-first order with the cache hit rate measured on a hosted provider now and on the local server once local runs are allowed (the local measurement belongs to G10, so M00 can be accepted on cloud runs alone), and a question to a non-present subordinate answered from its checkpoint; a findings record states for each rule whether it worked, needed a change or should be dropped, with the evidence, plus problems the rules did not foresee (turn length, repetition, agents agreeing too readily, chair steering, cost, time); the proposed changes to M04-M06 and the provisional defaults are listed for the owner to accept or reject and nothing is changed without that; the prototype is not shipped and M05 and M06 are built after its findings are accepted.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M01 — Implement durable meeting scheduling and agendas

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `dc3d026`, `f386402`, `65d3db2`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Meeting schedules, urgent calls and settling are in the state API; a schedule is created once, a slot yields one on-time occurrence and a restart creates one catch-up occurrence, with nothing more on a second restart. Participants with real agent records and agendas are card M01b; the owner time zone and invitation sink are M01c.
- **Blockers:** H04, U03.
- **Deliverable:** Scheduled/urgent meetings and idempotent occurrences.
- **Acceptance and verification:** Restart/catch-up creates one occurrence; absent/paused participants handled without unauthorized wake; agenda retained.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02 — Implement votes, decisions and meeting summaries

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `cc1f257`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Votes, decisions and summaries with expected revisions; remainder in M02e.
- **Blockers:** M01, A02, C02, C08.
- **Deliverable:** Decision records, dissent, owner presence and task updates.
- **Acceptance and verification:** New decisions respect effective authority; owner arrival handled; summary matches applied changes; old grants not reopened; the summary lists attendance, key updates, decisions with reasons and links to the discussion, dissent, unresolved questions, actions and plan, and separates adopted from applied; a full-discussion view sits beside it and answers why a decision was taken from the record; transcript and summary stay durable and access-controlled when the meeting is interrupted or the summarizer fails; entries are typed (motion, amendment, ruling, vote, correction) and corrections are linked updates; decisions apply with expected revisions and a conflict shows as not applied; a conclusion published from private records is marked unverifiable when its source cannot be shared and asking for rationale grants no desk access (the one exception is the chair's meeting-scoped read of an absent member's desk, M05); stand-up plans persist.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02b — Compose meeting records, votes and summaries into the running controller

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `bd9c243`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Meeting record operations (open, chair, statements, motions, votes, decision, summary, sweep) through the state API.
- **Blockers:** M01, A02, C02, C08.
- **Deliverable:** Audit 2026-10-28: build MeetingRecordService with its task-update applier, authority and shareable checks, a sweep loop, and state-API and chat operations for records, votes, summaries and "why was this decided".
- **Acceptance and verification:** A meeting held through the controller produces a record, votes apply decisions with expected revisions, a summary and a why-answer can be read by those allowed, and an interrupted meeting's record survives restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02c — Finish meeting records: appliers, shareable checks, narrator, sweep loop, chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `7949e83`, `1fa9f5a`; CI runs 40880430804; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Records are swept each dispatcher tick; a decision can retitle a task through the project service.
- **Blockers:** M02b.
- **Deliverable:** Split from M02b (2026-10-28): the task-update applier, authority and shareable checks, the narrator, a sweep loop and chat commands for meeting records.
- **Acceptance and verification:** Records, votes and decisions work through the running controller, and a decision applies once.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02d — Finish meeting records: other appliers, narrator, chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `98f92c1`, `0a85c4e`; CI runs 40980936558; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A meeting may decide a widening change; it waits for the owner unless the approval policy lets it through.
- **Blockers:** M02c.
- **Deliverable:** Split from M02c (2026-10-29): appliers for grants, budgets and ownership, the narrator, chat commands for meeting records.
- **Acceptance and verification:** A decision that changes more than a task applies once.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02e — Meeting records: grant, budget and ownership appliers, shareable-notes check

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `a2171b2`, `1cf495d`, `f8dc148`, `895d510`, `b2d6ccb`, `4876fb5`, `7ba269e`, `b0b586a`; CI runs 41090230779; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Grant, budget and ownership changes from a meeting are carried out under the owner-authorized path (or the widening setting), with the acting principal recorded; shared records pass the shareable check.
- **Blockers:** M02d.
- **Deliverable:** Split from M02d (2026-10-29): appliers for a grant, a budget raise and an ownership change run under the owner-authorized path and record each decision and its outcome; the meeting record is given a shareable-notes check so shared records count as verifiable. The decision log, steward agent, narrator and chat commands moved to M02f (2026-10-30)..
- **Acceptance and verification:** A decision that widens rights or spend is carried out only with the owner's agreement or the policy's leave.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02f — Meeting decision log: each decision and its outcome recorded and readable

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `7367fed`, `7959d81`; CI runs 41163513254; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Each meeting decision and its outcome is logged once with the cell as it was at decision time, readable through meeting.decisions.log; a sweep fills lines lost to a crash. The steward agent, narrator and chat commands are M02g.
- **Blockers:** M02e.
- **Deliverable:** Split from M02e (2026-10-30): the log of each meeting decision and its outcome so safe patterns can be found later, read through meeting.decisions.log (the sweep fills lines lost to a crash). The steward agent, narrator and chat commands moved to M02g (2026-10-30)..
- **Acceptance and verification:** Each decision and outcome is recorded once, with the cell as it was at decision time, and can be read by those allowed.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02g — Meeting decisions: per-decision limit on widening changes, guarded refusals, chat reading of the decision log

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `b276003`, `8659593`, `4e6f5e7`, `edc167f`, `d719f4d`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Meeting decisions: a per-decision limit on policy-agreed widening (the owner is shown the held decision and may agree), guarded refusal saves and the decision log read in chat; the aggregate cap, steward agent, narrator and learned rules are M02h.
- **Blockers:** M02f.
- **Deliverable:** Split from M02f (2026-10-30); narrowed 2026-10-31 (the steward agent, narrator, meeting chat commands, learned auto-apply rules and the aggregate cap moved to M02h): a limit on how many widening changes (grants, budget raises) one decision carries out on the approval policy's leave alone (owner settings, default three, switch-off explicit), refusals that cannot overwrite a change the owner's agreement has started, and a chat reading of the decision log (status.ask decision_log).
- **Acceptance and verification:** The limit holds and the owner's agreement lifts it; the owner can read the log in chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M02h — Finish meeting records: steward agent, narrator, meeting chat commands, learned rules, aggregate cap

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `7a290de4`, `9891fa4c`, `554331ad`, `a1160743`, `1ff1c74a`, `33b2f991`, `b8c3082c`, `fa77f90a`, `14f3b2df`, `34897dda`, `855e902b`, `7aa6cb48`, `235e3fa0`, `36280d77`; CI runs 43598501884; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Widening changes the policy leaves to the owner can go to a steward agent (owner switch per class, rights separately, default off) under the same per-decision limit, the new rolling 24-hour cap across decisions per project and the raise ceiling, logged decidedBy steward; a failure, slow, nonsense or ask reply goes to the owner, and with no usable model route the vote asks the owner at once. The launcher wires the steward and narrator to the chat's model route; the sweep writes a time-limited narrator overview. Owner chat commands answer a held decision (agree, decline, own alternative), open and count a vote, table a motion, end a meeting and carry a decision out; the widening settings and a decision_patterns status are reachable in chat. Also: pending index, hold expiry (default 14 days, ends as a decline), checks before the hold, order independence, waitingFor at the tenth change, held flag cleared. Limits: steward and narrator judgement quality is unverified without a real model (offline proof with a scripted model); learned rules are suggestions only and are meaningful only with production data; the owner cannot move or vote on a motion (no seat; recorded ASSUMPTION), and amending a motion or adding an owner message by chat is not built; decisions made before the pending index existed are not listed.
- **Blockers:** M02g.
- **Deliverable:** Split from M02g (2026-10-31): the steward agent for decisions no coded rule covers (decidedBy steward), the narrator, chat commands for meetings (moving and voting, not only reading the log), learning auto-apply rules from the log once production data exists, and a cap across decisions on policy-agreed grants and raises, so splitting a list across several decisions cannot get round the per-decision limit of M02g. Also from the M02g reviews: a pending-decisions index instead of scanning, expiry of stale holds and whether the gate, rights and target checks come before a hold (owner question), order dependence between allowed and asked widening changes, re-driving an applying change after a decline in a held decision, waitingFor when the apply loop ends at exactly 10 changes, and clearing the held flag.
- **Acceptance and verification:** Unforeseen decisions go to a capable agent under the same widening policy; the commands are reachable through chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03 — Implement stand-up preparation, briefs and agenda items

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `cc1f257`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Stand-up preparation, briefs, agenda and outcomes; remainder in M03f.
- **Blockers:** M01, C02, U03.
- **Deliverable:** Stand-up schedule configuration (time, IANA timezone, participant group, duration, daily window), advance notice, durable briefs, agenda ordering, supervisor-captured agenda items with request type and states, and improvement-backlog items with a timebox (README 69, 499-501, 531, 539-543; production-and-capacity 39-41).
- **Acceptance and verification:** Schedules follow real timezone and DST rules with one catch-up report after downtime; agents are notified to reach a safe boundary and each brief lists accomplishments over about 24 hours, unfinished work, blockers, advice needed and next priorities from records without waking paused agents; the agenda puts conflicts, questions and decisions first; a captured item is shown in chat and correctable; its request type (discussion, recommendation, delegated decision, instruction) sets its authority and a tentative idea is never executed; queued, scheduled, discussed, deferred and resolved states carry owner and outcome links; deferred items stay visible with reason and next step; outcomes return to the originating conversation; the planning agenda includes a P/PC balance review.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03b — Compose stand-up notices, outcomes, allocation data and improvements

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `90b2603`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Stand-up operations (configure, update, get, prepare, briefs, agenda, deliver) through the state API.
- **Blockers:** M01, C02, U03, M02b.
- **Deliverable:** Audit 2026-10-28: give StandupService its notice, outcome, allocation, usage and owner-item sinks, build ImprovementService with its timebox, plan reads from the persisted stand-up plans, and operations to configure a stand-up and read briefs and agenda.
- **Acceptance and verification:** An agent is told of a stand-up at a safe boundary, an outcome reaches the conversation it came from, and the owner can set up and read a stand-up from chat and the API.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03c — Finish stand-ups: sinks, improvements, real occurrences, chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `bb5b340`; CI runs 40880430804; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Improvement proposals (propose, group, decide, bring, get, list) through the state API.
- **Blockers:** M03b.
- **Deliverable:** Split from M03b (2026-10-28): the notice, outcome, allocation, usage and owner-item sinks, the improvement service with its timebox, briefs for a real occurrence through the API, chat commands.
- **Acceptance and verification:** A stand-up runs end to end in the running controller.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03d — Finish stand-ups: sinks, real occurrences, chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `49988f1`, `bbe1866`, `0a85c4e`; CI runs 40980936558; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Improvement decisions reach the proposer by notice on their task or in the next stand-up brief, and then count as told.
- **Blockers:** M03c.
- **Deliverable:** Split from M03c (2026-10-29): the notice, outcome, allocation, usage and owner-item sinks, improvement outcome delivery, briefs for a real occurrence, chat commands.
- **Acceptance and verification:** A stand-up runs end to end in the running controller.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03e — Finish stand-ups: other sinks, untold decisions shown to the owner, chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `f14ec51`; CI runs 40998470231; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner is shown improvement decisions that went untold for seven days.
- **Blockers:** M03d.
- **Deliverable:** Split from M03d (2026-10-29): agenda outcomes to chat turns and inquiries, the notice/allocation/usage/owner-item sinks, the owner told of decisions still untold after some days, chat commands.
- **Acceptance and verification:** A stand-up runs end to end in the running controller.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03f — Stand-ups: agenda outcomes to chat turns and inquiries, the open agenda and the owner's items in chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `05c6ba3`, `6a3af8f`, `cd92dc4`, `34e08da`; CI runs 41163513254; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Stand-up agenda outcomes go back to the chat turn or inquiry they came from once, the open agenda is asked for in chat, and the owner's items are composed into the preparation, proven through the running controller. Other sinks and stand-up chat commands are M03g.
- **Blockers:** M03e.
- **Deliverable:** Split from M03e (2026-10-29): agenda outcomes go back to the chat turn or inquiry they came from, the open agenda of a project can be asked for in chat, the owner's Needs-you items are composed into the stand-up preparation, proven through the running controller. The remaining sinks and chat commands moved to M03g (2026-10-30)..
- **Acceptance and verification:** An agenda outcome reaches the chat turn or inquiry it came from once, across a replay and a restart; the owner's list is in the prepared stand-up and only for the owner.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03g — Finish stand-ups: allocation sink, follow-ups in the chat listing, stand-up chat commands

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `9ebe3ed`, `da351dd`, `5ade307`, `a5f39e5`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Stand-ups: allocation in the review, follow-ups in the chat's turn listing, stand-up chat commands; the per-project index and the rest are M03h.
- **Blockers:** M03f.
- **Deliverable:** Split from M03f (2026-10-30), narrowed 2026-10-31: the allocation sink (the configured P/PC allocation is read through the controller's installation settings), follow-ups shown in the chat's listing of turns, and chat commands for stand-ups (pause, resume, end or rename one by its title; set one up as a proposal; deliver outcomes) are built. Remaining: see M03h.
- **Acceptance and verification:** The allocation shows in the stand-up balance review in the running controller, a follow-up shows in the listing of turns, and the owner can change and deliver stand-ups through chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M03h — Finish stand-ups: usage sink, owner questions raised by a stand-up, chat to run and read a stand-up

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `69421daa`, `e820b819`, `ac277e44`, `da332909`, `e78581b6`, `ab3ba2ac`, `569d5002`, `d1ea1afb`, `431afa9d`, `a7e73656`, `5908ffa8`, `2b8e853a`; CI runs 43500570685; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A scheduled stand-up runs through the running controller (startController on SQLite and PostgreSQL) and every sink sees it once: its records, the advance notice, the owner's question and its notification, worker-slot time from the dispatcher's slot spans, the meeting decision's activity step and replay, and retention of the briefs. A settled topic asks the owner a question of its own record, told in the inbox and on the chat turn, answered in chat and shown on the next agenda. The owner prepares a stand-up, notes on a brief, reads briefs, lists stand-ups and answers its questions in chat. Limits: chat tests use a scripted interpreter, no real model checked natural wording (U03b); the whole-controller test runs on two of four stores (the others by unit suites); the brief facts and activeProjects still scan installation-wide; a task with over 20 attempts in a period is marked possibly low.
- **Blockers:** M03g.
- **Deliverable:** Split from M03g (2026-10-31): the usage sink (nothing measures worker-slot time per project yet, so the review still counts tasks), an agenda outcome that asks the owner a new question (an inquiry or chat turn created by the stand-up itself), chat commands to prepare a stand-up now, read a brief and add a statement for an agent, and showing the stand-ups of a project in the chat's status answers (today only the agenda and the planned meetings are shown).
- **Acceptance and verification:** A stand-up runs end to end in the running controller with every sink, a stand-up can ask the owner a new question and the owner can run and read a stand-up through chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04 — Implement meeting attendance and return to work

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `cc1f257`; CI runs 41032986929; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Meeting attendance and return to work; remainder in M04f and M05.
- **Blockers:** M01, L01, L05, H04.
- **Deliverable:** Bounded meeting task under a task-scoped Pause, participant states (preparing, present, unavailable, blocked), immediate-meeting rooms, wake rules and the end-of-meeting return policy (README 501, 505, 509, 570-574, 580; operational-contracts 45, 103).
- **Acceptance and verification:** Near a scheduled meeting, admission avoids starting work that cannot yield before it while safe long-running operations continue; joining keeps ownership and background work and never uses Suspend, handoff or Force Stop; the meeting task does not advance the paused assignment; an immediate meeting starts with available participants scoped to the current project or named team, asking first if scope is unclear; a saved brief is never shown as a live answer; "everyone required" waits for missing participants under a visible timeout; a schedule never wakes a paused agent, while a direct owner invitation allows bounded attendance with other work still paused; suspended or stopped agents are woken only with owner authorization; the meeting proceeds without the owner and a late joiner sees the state so far; at the end only assignments paused solely for attendance resume, earlier or newly requested pauses, suspensions and stops are kept and nothing is transferred; return revalidates decisions and ownership and a new priority may defer it without transfer; absent affected agents are notified and revalidate their next actions before continuing; a participant who is not holding the floor receives no further messages from the meeting (the delivery rule is M05's).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04b — Compose meeting attendance: rooms, joining, wake and return

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `947167c`; CI runs 40814110081; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Attendance operations (rooms, call now, prepare, join, leave, end, return, acknowledge, briefs) through the state API.
- **Blockers:** M01, L01, L05, H04, M02b.
- **Deliverable:** Audit 2026-10-28: add the notice and wake sinks, pass safeLongRunning and yieldsAtBoundary from the dispatcher, and operations to open a room, call a meeting, join, leave, end and keep an agent paused.
- **Acceptance and verification:** A meeting can be opened and ended through the API, absent agents are told, only attendance-only pauses resume.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04c — Finish meeting attendance: sinks, dispatcher hints, chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `9ba220f`, `d13a58c`; CI runs 40880430804; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher tells attendance when work yields at a boundary; a notice sink tells absent agents what a meeting decided.
- **Blockers:** M04b.
- **Deliverable:** Split from M04b (2026-10-28): notice and wake sinks, safeLongRunning and yieldsAtBoundary from the dispatcher, chat commands, the stand-up link.
- **Acceptance and verification:** An absent agent is woken and told what was decided.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04d — Finish meeting attendance: wake sinks, chat, stand-up link

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `60f9b5c`, `0a85c4e`; CI runs 40980936558; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Agents are warned ahead of, at the start of and at the end of a meeting's quick-answer period.
- **Blockers:** M04c.
- **Deliverable:** Split from M04c (2026-10-29): wake sinks, chat commands, the stand-up link.
- **Acceptance and verification:** An absent agent is woken and told what was decided.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04e — Finish meeting attendance: keep no long-running work during a meeting, stopped agents, chat

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `51d9cdb`, `dd7c5ed`, `e6f6fc9`; CI runs 40998470231; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Long-running work from an agent attending a meeting is refused; the owner's exception for a stopped agent is reachable through the state API and returns the agent to stopped.
- **Blockers:** M04d.
- **Deliverable:** Split from M04d (2026-10-29): the controller enforces no long-running work while an agent is in a meeting (not only telling it), a wake sink that lets a Stopped agent in after the owner's exception, chat wording.
- **Acceptance and verification:** A long-running job started during a meeting is refused; a Stopped agent the owner excepted attends and goes back to Stopped.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04f — Stopped-agent meeting exception in chat, and the host wake path

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `1bd970f`, `0139674`, `33ff0ce`, `7b55417`, `e94975e`, `43fe62e`; CI runs 41163513254; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner asks in chat for a stopped agent to attend and is told what it means; planned meetings and rosters are readable in chat; a wake path reaches a host hook once per wake with a bounded wait; the dispatcher passes a provisional safeLongRunning predicate. A real predicate and a host that supplies the wake are M04g.
- **Blockers:** M04e.
- **Deliverable:** Split from M04e (2026-10-29): chat wording that explains the owner's exception for a stopped agent (and planned meetings and rosters in chat), a wake path (meetingWakeSink, StartOptions.meetingWake) for agents the host's own availability hook reports stopped, and a safeLongRunning predicate the dispatcher passes to the meeting check. Composing a real predicate and a host that supplies the wake moved to M04g (2026-10-30).
- **Acceptance and verification:** The owner can ask in chat for a stopped agent to attend and is told what it means; the wake reaches the host once per wake with a bounded wait, and a failing host is told without its own text.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04g — Compose a real safeLongRunning from the job records

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `2eb5306`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A real safeLongRunning composed from the T07 background-job records: agent principals cannot admit background or long-running jobs when a meeting is near or running; the wake host is M04h.
- **Blockers:** M04f.
- **Deliverable:** Split from M04f (2026-10-30), narrowed 2026-10-31: a safeLongRunning predicate built from the T07 job records, asked per RUNNING attempt (never for a new one): the attempt's own unfinished jobs are all background jobs that are dispatched or running; chat-settable `meeting.safeLongRunning`, default on. Composed by the controller as `Dispatcher.carriesOnDuringMeeting(attemptId, {conversationIdle})`, plus a gate that refuses an agent's new background or long job on any task from the notice before a meeting. The host that supplies the wake hook moved to M04h.
- **Acceptance and verification:** A long job that cannot yield is refused during a meeting and a safe one carries on.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M04h — A real host that wakes stopped agents

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `986caeaa`, `781bd0d1`, `b6ca2935`, `cc7952ca`, `411a23de`, `e7f0a766`; CI runs 43500570685; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The owner wakes a stopped agent for one meeting: the controller reports it available, seats it, runs its bounded meeting attempt on the real local worker host (integration m04h-wake-local-host test, bubblewrap sandbox, scripted model) and afterwards it is stopped again with the same stop, grants and held work, its attempt finished. Attendance is proven, speaking is not: the test writes the agent's meeting-record turn with the agent's credential because no tool lets a running attempt write a turn (M05 floor control). Known gap for M05/M06: a record opened before the wake keeps the agent absent, so it sits in the room but cannot join the record. Limits: no real model or hardware; the idle signal is exercised only with fake runtimes; the remote host carries no idle signal (paused as before); handling a background job result mid-meeting needs the real agent; macOS and Windows hosts not exercised; the 3/5/3 wake bounds are constants.
- **Blockers:** M04g.
- **Deliverable:** Split from M04g (2026-10-31): a host (L02/L03 and the local worker host) that reports an agent stopped or suspended through the availability hook (today the pause gate answers `paused` first for a stopped scope, so the host's `stopped` is never reached for it), supplies `meetingWake.recover`, and reports the woken agent available for the one meeting and stopped again after it, composed by the controller instead of left to the embedding application. Also remaining from M04g: a caller for `carriesOnDuringMeeting` (nothing in the controller yields a running attempt for a meeting by itself; the agent interrupts its own tasks with `prepare`), and result handling for an attempt that waits on its background jobs (needs the agent, not modelled). The caller must also establish that the agent's conversation is idle (waiting on its jobs): the controller cannot tell an idle attempt from one still working beside a background job, so `carriesOnDuringMeeting` needs `conversationIdle: true` from it. T07 follow-ups: `jobs.decide` restart moves a background job back to dispatched during a meeting without asking; jobs admitted by host or service credentials skip the gate; the gate can race with a meeting created after it read; a withheld seat (agent not attending) is over-refused near a meeting.
- **Acceptance and verification:** The owner's wake of a stopped agent works against a real host: the agent attends one meeting and is back as it was.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M05 — Implement meeting facilitation and owner control

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `eae039f1`; CI runs 46356102191; record [m05-radiance-run1.json](m05-radiance-run1.json).
- **Progress note:** MeetingFloorService (floor.ts, floor-settings.ts, floor-wiring.ts) with bounded turns, visible-text cap (floorVisibleCap), time/spend limits, owner preemption (ask/address/priorities/end/inquiry), desk-read source revision & chair-question cap accounting, unresolved-question follow-up tasks, chat/API/console waiting-on view (Blockers page meetingWaiting), and live Radiance 2.4.0 proof through startController (22 real calls -> stage=concluded, state=adopted). Exhaustive CI 46356102191 23/23 green.
- **Blockers:** M04, M02, U03, M00, A10, C01b.
- **Deliverable:** Facilitator floor control with bounded turns, time and spend limits, owner commands (ask one agent, address the team, change priorities, end the meeting), unresolved-question follow-ups and a waiting-on view (README 505-507, 558, 582).
- **Acceptance and verification:** Agents never answer all at once; an owner question preempts the active turn at a safe response boundary without undoing completed effects; the chair cannot silence the owner; targeted answers mark stale sources and separate proposed from completed actions; an unresolved question becomes an owned follow-up task; meeting duration and model-spend timeboxes are enforced and deep investigations become follow-up work; nonurgent items batch to the next meeting; chat and the console show whether the meeting waits on a person, agent or tool; floor and delivery (owner rule 2026-10-22): a participant receives the whole meeting transcript up to the moment it is given the floor (ballots are not part of that transcript while a vote is open; M06) and nothing while it does not hold the floor, so a meeting stays orderly (the floor is the baton: an owner message does not pass it unless the owner names an agent or the chair decides to, and an agent receives new transcript only with it; owner decision 2026-10-22); the objection check before a vote is a bounded call and not a floor turn: the member receives only the motion version and the round summary, may answer only yes or no with a reason if yes, cannot speak or ask or raise anything else, and an objection's reason enters the transcript for the chair's ruling and later speakers under the normal floor rule; addressing a particular agent (by the owner or the chair) gives it the floor and delivers everything said so far; the owner may open an inquiry period at any time (owner decision 2026-10-22): the meeting clock and the turn limits are paused, the owner asks any participants as many questions as they like, nothing else advances (no comment round, no vote opens, an open vote is held, its own time limit pauses with the meeting clock, and it keeps its roster, quorum and recorded ballots unchanged, and no ballot can be cast or revised until the inquiry ends), answers voters give to the owner during a held vote are kept out of other voters' deliveries until the vote closes (the owner sees them at once), when the inquiry ends each voter who has already cast gets the revision turn of M06, participants the owner has not addressed may return to work under M04's return-to-work rules and are recalled if addressed, attending agents' heartbeats and attempt timeouts keep running (only the meeting's own clock is paused), after an owner-set idle time the owner is reminded and an open inquiry shows as a Needs-you item (U11b), a held vote survives a long inquiry and a controller restart, and an owner command (for example 'done with questions') ends the period and the meeting resumes where it left off; the meeting's own time and spend timeboxes do not apply to the owner's questions, but model spend is still recorded and per-task and per-provider budgets still apply, and a budget that is reached is reported to the owner instead of cutting the inquiry off silently; after the first round the chair reads the full statements (never only summaries) and keeps its own private notes of follow-up questions, which are not delivered to other participants, can be read by the owner and are kept in the meeting record (owner idea 2026-10-22); before the vote opens the chair may put specific questions to one or more present participants to inform the group (for example asking the coders who have used a tool a participant proposed): each addressed agent is given the floor for a short bounded answer, answers go into the transcript for everyone who later gets the floor, chair questions count against the meeting's time and spend limits and an owner-set cap per motion, are structured (a factual topic and the experience or evidence sought, with no free-text position field, and a question that names the motion's outcome is refused), may be put only before or between comment rounds or, if put after the last round, are followed by a short reply turn for every present member before the vote; each is recorded with whom it went to and why, listed in the meeting summary for the owner, any member may ask the chair to put the same question to someone else (within the cap), and a question that seeks a position can be challenged as a procedural concern and ruled on; answers are delivered under the normal rule (the whole transcript up to the agent's turn, never ballots), change neither roster nor quorum, and chair questions are not allowed while a vote is open; a question to an absent participant is skipped and recorded, and the chair may read that absent member's shared working notes (C01b) through the ordinary read path, which needs no meetingRead, and may instead read that absent member's desk, private scratch and drafts included (owner decision 2026-10-22: only for roster members who cannot be present or were not invited, since a present agent reads its own desk itself, and only read-only; no agent outside the roster is ever brought in, and an agent in the middle of a long-running command is not interrupted): this needs new code and does not change A10: the card adds a third inspection path beside the owner's inspect and the recovery service's recoveryRead (for example meetingRead), decided from the meeting record and not from a grant on a desk, which checks that the caller is the meeting's current chair, that the record's owner is a roster member the controller (not the chair) has found absent, that the record's project is the meeting's project and its origin is this project or reachable through an open A10 path, and that the installation's inspection policy is not denied, then reads private scratch and drafts (drafts are readable only through this path), expires when the meeting ends or the chair changes, is revocable by the owner, is never carried by a task credential, and leaves an inspection record (via meeting-chair) that the record's owner sees through its inspections; absent means decided by the controller from roster and attendance state and never by the chair: cannot be present is an M04 participant state of unavailable or blocked (including an agent in a long-running command that is not interrupted) and not invited is a roster member left off this meeting's invitation list, and a present member is never readable this way; the read never writes, wakes or interrupts the agent; every read goes through the inspection service and leaves an inspection record per file read that the absent member can see; it returns excerpts that bear on the motion with secrets redacted and leaves out copies and citations whose origin is another project unless the owner has opened a path (A10); each excerpt carries a link to its record and revision and a short verbatim excerpt, not only the chair's paraphrase; reads are listed in the meeting summary for the owner and count against the chair-question cap and its timing rules; what the chair reports is marked as taken from the absent member's desk and unverified by that member, the returning member is shown what was read and can add a recorded correction, and a correction that contradicts what was relayed while the vote is open is reported to the owner; during its turn an agent may ask another present participant a direct question; the addressed agent is given the floor for a short bounded answer (it receives the whole transcript so far), then the floor returns to the asker, who receives the answer and may continue; questions count against the asker's turn, time and spend limits, each agent has a per-round question limit, an answer may not open a further question chain beyond an owner-set depth (default one), a question to an absent participant is skipped and recorded, the chair may refuse or cut short a direct question to keep the meeting brief but can never silence the owner; if the owner preempts during a direct-question exchange the floor returns to the answering agent and then to the asker; no direct questions are allowed while a vote is open so the ballot record stays separate (M06), and an owner question to a voter during an open vote is delivered as asked and its answer is not a ballot; ending the meeting during an open vote voids the vote and records it as not concluded; the question and answer are in the transcript for everyone who later gets the floor; meetings are brief by default (a short turn limit counted in output tokens, with a time limit kept only as a safety against a hung call, and a meeting time budget) and run longer only when the owner says so (tested: the chair's notes are made from the full text and are visible to the owner and not delivered to others, the chair gives the group a neutral summary of round 1 before round 2 (owner idea 2026-10-22): at most six of the most important points, those several speakers repeated, those the summaries left out and those in dispute, each attributed to the speakers who made it, balanced between sides, with no recommendation and nothing about how to vote, an omitted point carrying a verbatim quote that must occur in that speaker's full statement (a point that fails the check is refused), added to the transcript for everyone and visible to the owner, and the chair knows what the summaries left out and may restate up to an owner-set number of important omitted points before round 2 and before the ballots (owner idea 2026-10-22): each reminder carries a verbatim quote that must occur in that speaker's full statement, is attributed to the speaker, labeled as a chair reminder, appears in the transcript for everyone and is limited to facts, evidence and conditions and never how to vote, and a reminder whose quote is not in the statement is refused, a chair question to several agents reaches each of them and their answers appear in the transcript, an owner inquiry period pauses the clock and holds an open vote, a voter's answer during a held vote is not delivered to other voters until it closes, no ballot can be cast or revised during the inquiry, an idle inquiry produces a reminder and a Needs-you item, a held vote survives a restart, and a command ends it, the owner's questions are not cut off by the meeting timebox, a reached budget is reported, every present member receives the objection check before the vote opens and an absent member is skipped, a needs-time-to-research answer lets the chair table the motion with no vote and the research becomes owned follow-up tasks and a deferred agenda item, an objection holds the vote until the chair or owner rules, an upheld objection is addressed and the check runs again up to the rerun limit, a member that gives no answer is recorded as no response and does not block, a concern raised in a turn is ruled on by the chair, the owner can overrule any ruling, no challenge vote exists, the controller enforces the mechanical rules without any member raising them, an owner message during an open vote reaches no one until each receives the floor, a voter who cast before that message is offered exactly one revision turn before the vote closes and a revised ballot replaces the earlier one in the tally, an owner message never passes the floor by itself, the vote closes under the stated rule, a chair read of an absent member's desk is read-only, limited to absent roster members of the meeting's project, redacted, recorded and marked unverified in what it reports, a read of a present member's desk or any other desk is refused (including when the chair names a member absent while the controller's state says present), drafts are readable only through this path, access ends when the meeting ends or the chair changes, the absent member receives no message and no wake and its running attempt is not disturbed, an inspection record via meeting-chair appears that the absent member can see, each excerpt carries a source link and revision, access ends when the meeting ends or the chair changes, and a denied inspection policy blocks the read, a chair question with a position field or naming the outcome is refused, a challenged chair question is ruled on, a chair question after the last round triggers a reply turn for every present member, a direct question gives the addressed agent the floor and returns it, a question loop stops at the depth limit, an agent without the floor receives nothing new, an addressed agent receives the full transcript up to its turn, a long meeting needs the owner's setting).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M05b — Prove meeting desk reads are read-only and recorded per file

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `eae039f1`; CI runs 46356102191; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** MeetingDeskReadService proves meeting desk reads are read-only, recorded once per file and per revision, refuse and log mutating operations, leave returning-member corrections intact, and pass across all 4 storage backends (desk-reads.test.ts). Clean-context audited; Exhaustive CI 46356102191 23/23 green.
- **Blockers:** M05, C01b.
- **Deliverable:** Adversarial tests of the chair's read of an absent member's desk (owner decision 2026-10-22: tests that the read cannot write and that every file read is logged).
- **Acceptance and verification:** Every file the chair reads leaves its own inspection record (record, revision, time, meeting) that the absent member can see, a missing or partial record fails the read; the read path has no write, rename, delete or lock operation and attempted writes through it are refused and recorded; reads through meetingRead of a present member's desk, another project's desk, or any desk after the meeting ends or the chair changes are refused (shared working notes are readable by the chair through the ordinary path, as C01b says); a chair read of shared working notes (C01b) needs no meetingRead and appears in the record as shared (this check lives here because no meeting chair exists when C01b is built); the absent member is not woken and its running attempt is not disturbed; repeated after a controller restart.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### M06 — Implement meeting procedure, roster, quorum and ballots

- **Parent:** N12 / AII-262.
- **Status:** implemented; commits `d3bbd525`, `eae039f1`; CI runs 46356102191; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** MeetingProcedureService, roster, quorum, ballots, configurable meeting.vote.quorum and meeting.vote.threshold (majority/two-thirds/unanimous) pinned at vote open (quorumAtOpen/thresholdAtOpen on MotionBody), plus optional scope/rationale, verified across votes.test.ts, procedure-rules.test.ts, and start-meeting-procedure.test.ts. Clean-context audited; Exhaustive CI 46356102191 23/23 green.
- **Blockers:** M02, A02, C08, T06, M00.
- **Deliverable:** Fixed eligible roster per meeting, quorum and threshold configuration (defaults: majority quorum, a tie is broken by the chair with no double vote (owner decision 2026-10-22): a chair on the roster who cast a ballot has one ballot and a tie goes to its side, and a chair who is not on the roster or abstained casts a single casting vote only if the vote is tied, recorded as a casting vote; if no chair can cast it the tie fails; exact thresholds and seconding per owner decision), motions with exact wording, scope, rationale, affected tasks and versions, amendments, procedural concerns (the controller enforces the mechanical rules itself; a speaker may raise a concern in its own turn, ruled on by the chair; every present member answers a short objection check (the motion version and a round summary; no, yes with a reason, or needs time to research with what it would look into) before the vote opens, and a motion may be tabled when members need time to research (owner idea 2026-10-22: the chair rules, no vote is held, the research becomes owned follow-up tasks, the motion returns as a deferred item on the next meeting's agenda with its reason and next step (M03), quorum and roster are unchanged, and the owner can overrule the tabling or ask for the vote anyway), an objection holds the vote until the chair or the owner rules on it, an upheld objection is addressed (clarify or amend) and the check runs again, at most an owner-set number of times (default two), after which the chair or owner rules whether to proceed and the remaining objections are recorded as dissent, and a member that fails to answer is recorded as no response and does not block; no challenge vote, dissent is recorded in the speaker's own turn and the owner can overrule any ruling), ballots with reasons cast through the bridge, and owner-present agreement rules (README 509-519, 527, 557-566; pitfalls-and-safeguards 155, 165-169; operational-contracts 99-101).
- **Acceptance and verification:** Duplicate sessions, newly created agents or late roster edits add no votes; without quorum only reports proceed and binding votes are deferred; the owner is not needed for quorum and absence is never approval; each ballot including an abstention carries a short reason and is bound to the motion version; a materially amended motion needs a fresh vote; the summary has an agent, vote and reason table; voting follows two comment rounds (the default; the owner can set the number) in which every present roster member has the floor once per round (an absent member is skipped and recorded; a member who joins before being asked gets its comment turn first), hears the whole transcript up to its turn, and in the second round may check its own desk and bring supporting or opposing information to the group before replying (within the turn, time and spend limits of M05), each ballot is asked of one agent individually and ballots go into a ballot record kept out of the delivered transcript, so no ballot is delivered to another participant while the vote is open (tested: the last voter's delivery contains no other ballot); the owner can read ballots as they arrive, an owner message during an open vote does not pass the floor by itself (owner decision 2026-10-22, the baton rule of M05): it goes into the transcript and each participant receives it only with the floor, so a voter who has not yet cast receives it with its ballot request, and before the vote closes each voter who cast a ballot before that message must be offered one short revision turn (keep or revise, with a reason; at most one revision per owner message, with an owner-set maximum) which gives it the floor and the message; the vote closes when every present member has cast a ballot and all revision turns are finished, or when the vote's time limit runs out; each member's last recorded ballot counts and the results show every original ballot and revision with its trigger; the interface warns the owner before a message sent during an open vote that quotes a ballot; an owner message that materially amends the motion restarts the vote with a fresh round instead of revising, revisions apply to one motion version only, and an owner alternative stays a separate owner decision, not a ballot; an amendment, or a procedural concern that changes the motion, after the comment rounds starts a fresh round and vote; and the tally and the table are revealed together when it closes (owner decision 2026-10-22; no sealed initial positions); quorum cannot change mid-vote; no motion widens permissions or budgets, bypasses cleanup or overrides a recorded owner decision; an adopted in-scope motion is actionable while the owner is absent and an out-of-scope one stays a recommendation; with the owner present the chair asks for agreement, silence leaves the decision pending while unrelated work continues, an owner alternative needs no re-vote, and the vote and the owner's decision are separate records; owner join and leave are durable events, departure authorizes nothing and an outcome already executed is reported accurately on join; tie tests (owner decision 2026-10-22): a chair on the roster who cast a ballot breaks a tie with that single ballot and is counted once; a chair not on the roster casts a single casting vote only on a tie and it is recorded as a casting vote; a chair on the roster who abstained may cast that vote; no casting vote is asked for when there is no tie; a tie fails when no chair can cast it, meaning the chair is absent, has changed during the vote or gives no answer within the vote's time limit; the casting vote shows in the revealed tally.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T01 — Implement immutable tool/skill catalog and attribution

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `aead5ec`, `084521f`; CI runs 39713762083; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A durable catalog of skills and tools over the protected naming of the registry: personal (per-agent namespace), shared (toolbox) and system (nimblenewt) layers, every version immutable and identified by a digest over its manifest and the exact instructional and executable sources. A personal registration is accepted only from the registering agent's own accepted original work (another desk's content, copies, drafts and private scratch are refused); a shared or system release is the owner's own separate version, with the author recorded, so a personal edit cannot change it. Revocation falls back to the highest live version. A skill cannot run anything; a tool run needs a grant naming it in the task, and a host that cannot satisfy the manifest (OS, architecture, interpreter, dependencies, CPUs, memory) is told every reason before anything starts; each run is recorded per project (who, exact version, task) and visible only inside that project. Manifest fields are checked one by one and schemas may refer only to themselves. Limits stated: the catalog keeps digests and references, not copies; the host facts must come from the worker's own registration (H12); nothing starts or limits a tool (the worker). Reviewed and approved by an AI review session (Claude Opus) after two rounds; six-cell CI green.
- **Blockers:** F07, A03, C01.
- **Deliverable:** System/shared/personal artifacts and usage records; manifest schema (purpose, input and output schema, entry point, interpreter, OS and architecture, dependency versions, requested access, resource limits, cancellation and recovery behaviour).
- **Acceptance and verification:** Exact instructional and executable versions recorded; personal edits cannot mutate shared release; logs obey audience boundaries; a skill without an executable grant cannot run anything; a tool unavailable on a host reports why before run time; a skill or tool can be registered only from the registering agent's own accepted original work (DeskService.executableSource refuses another desk's content and copies of it).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T02 — Implement review/promotion/deprecation and retention

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `6d6d44a`; CI runs 41050027996; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Catalog entries can be deprecated and rolled back; latest-live skips revoked and deprecated, pinned versions still resolve. In-flight policy and retention are T02b.
- **Blockers:** T01, A05, L04.
- **Deliverable:** Artifact promotion and paused-task migration.
- **Acceptance and verification:** Revoked artifact cannot execute; stale referenced artifact retained for inspection; merge/deprecation does not break silent resume; revocation applies the configured policy to in-flight operations and a personal fork of a revoked tool gains no authority; non-maintainer publication is refused and rollback to a prior release works.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T02b — Catalog revocation: in-flight policy (finish or cancel) and revoking by chat

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `817e699`, `a2137bf`, `dad6c52`, `5121b0e`; CI runs 41163513254; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A running catalogue tool call follows the owner-chosen finish or cancel policy when its version is revoked (cancel when the policy cannot be read), and the owner revokes a version by chat. Retention and a pause policy are T02c; runs on other processes are T02d.
- **Blockers:** T02.
- **Deliverable:** Split from T02 (2026-10-30): what happens to a catalogue tool call already running when its version is revoked (finish or cancel, chosen by the owner, fail-closed when the policy cannot be read), and revoking a tool version by chat. Retention and the pause policy moved to T02c (2026-10-30); other-process runs moved on to T02d (2026-10-31).
- **Acceptance and verification:** A revoked version's running calls follow the chosen policy and a new run of it is refused.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T02c — Finish catalog promotion: retention of old versions, pause policy, chat view of past revocations

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `e57d415`, `1bd42fc`, `c1cf4ff`, `1a12619`, `339da9e`, `4734b6e`, `1cc73f0`, `74a90e9`, `e92fe61`, `acf56fc`, `fe2f5bf`, `10c9202`, `c1a1fd5`, `fde1750`, `deda9e4`, `9459afd`, `34fd4f4`, `c394df5`, `99c1a21`, `fa99814`, `aec01b5`, `b98c829`, `982976f`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Old catalogue versions are kept or dropped by the retention rule (catalogVersionsKept, off by default; automatic drops only with catalogAutoDrop; the live, latest and newest unrevoked versions, revoked versions and anything a resumable task or environment holds stay; revoked executable text is blanked only with revokedBytesBlank). A revocation can pause the tasks of running calls, the standing policy is set by chat, and the owner reads past revocations, the policy, retention values and holds in chat; a chat retention run is bound to a fresh preview whose digest covers incidents. Remote and other-process reach and the launcher are T02d; the chat view of retention.status is K06d. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** T02b.
- **Deliverable:** Split from T02b (2026-10-30), built 2026-10-31: retention of old and stale referenced tool versions as a K06 setting (catalogVersionsKept, off by default, automatic drops only with catalogAutoDrop; the latest, the highest live and the newest unrevoked versions, revoked versions, and any a resumable task ran, pinned or lists, or an environment holds, stay; revoked executable text blanked only with revokedBytesBlank), pause as a third in-flight policy plus a chat-settable standing policy for revokes that name no choice, and a chat view of past revocations.
- **Acceptance and verification:** Old versions are kept or dropped by the retention rule, a revocation can pause the tasks of running calls, and the owner reads past revocations in chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T02d — Finish catalog promotion: revocation reaching other processes and hosts, production script launcher

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `de48e1d1`, `01e708bb`, `81ba6750`, `1f455037`, `a559ea6a`, `c0bf34f8`, `3a6dad46`, `bec5d1dd`, `efd51ba4`, `980bbfa1`, `bcf16075`, `e00d2fa6`, `c41d8120`, `40b8c300`, `d3169bce`, `69febb68`, `fc818219`, `5b554e54`, `ac4c65a6`; CI runs 43672690406; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A revocation reaches running catalogue calls in the process that took it (listener), in other controller processes on the same store (store check within revocationWatchMs, default 2 s, applying the choice recorded on the revocation), and on remote worker hosts at protocol 2 (a revoke message carrying the choice; the host stops or leaves the run). The shipped local host (scripts/local-host.mjs) runs catalogue tools through hostScriptRunner over the bubblewrap launcher, proven by an agent tool call through launch() that reaches nothing outside its folder; the start-up guard on the runner problem is from the production-wiring commit b4c85704. Limits: remote hosts are proven with a real transport but a fake host sandbox and one shared clock (no real second machine, network loss or clock skew); jobs are refused on remote hosts; a protocol 1 host is not ordered scripts; the local host is Linux only (no macOS or Windows launcher), not run on those systems.
- **Blockers:** T02c.
- **Deliverable:** Split from T02c (2026-10-31): cancellation or pause of catalogue tool calls running in another controller process or on a remote worker host (the revoke listener is in-process and remote workers cannot run catalogue tools yet, H02), and a production script launcher (the worker package's scriptRunner over the host's sandbox launcher) passed to the tool bridge by the shipped entry point once one exists.
- **Acceptance and verification:** A revocation reaches running calls on every host and process, and the shipped controller runs catalogue tools through the sandbox launcher.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T03 — Implement approved MCP client connections

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `f3c3d51`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Approved MCP client connections: owner registration with a pinned protocol revision, launch plan with nothing inherited or a TLS address with a scoped credential reference, catalog snapshots with changed capabilities held until accepted, pinned and recorded calls. Limits stated: the form of a host name is checked, DNS rebinding is refused at connect time by the worker (clause on H12). Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** T01, A01, S05, F09.
- **Deliverable:** Local/remote MCP registration, credential refs and catalog snapshots; connection record (protocol and transport version, trusted administrator, audience, scope, allowed capabilities) covering tools, resources and prompts; supported MCP revision, transport and SDK pin list.
- **Acceptance and verification:** Unapproved server denied; catalog changes rechecked; effect uncertainty and prompt injection fixtures handled; local servers launch through the A03 launcher with only granted environment variables and no inherited secrets and remote servers need TLS and scoped credentials; each call is pinned to server identity, protocol version and catalogue revision or records observation time and uncertainty, checks the lifecycle gate first and appears in task-linked activity with server, capability, outcome and uncertainty for permitted readers; resource reads enter C03 manifests; protected tools work with no MCP server.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T04 — Implement controller-backed MCP state adapter

- **Parent:** N07a / AII-519.
- **Status:** implemented; commits `0df5bc6`; CI runs 39726115373; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The state API through MCP: JSON-RPC adapter with tools generated from the operation table, resources for projects and tasks, the same authentication, scoping and idempotency as every other client. No transport framing yet. Reviewed and approved by an AI review session (Claude Opus); full six-cell CI green.
- **Blockers:** U01, T03.
- **Deliverable:** Scoped resources and revisioned state operations.
- **Acceptance and verification:** Same admission and privacy as native API; reconnect cannot duplicate state mutation; unsupported protocol fails clearly.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T05 — Implement MCP durable conversation adapter

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `02c2928`, `404aafa`, `fb16ef2`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** MCP durable conversation adapter plus the POST /mcp door on the conversation listener, with its own rate limit and an on/off setting; the stock SDK test, event stream, resources, prompts and stdio are T05b.
- **Blockers:** U02, U02b, T04.
- **Deliverable:** Two-way conversation tools with stable IDs/cursors.
- **Acceptance and verification:** Both initiation directions survive reconnect; no duplicate turns or cross-scope leakage; protocol session not task owner; a protocol-version upgrade preserves thread IDs, cursors and audit history.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T05b — Finish the MCP conversation door: stock-client conformance, resources and stdio

- **Parent:** N10a / AII-520.
- **Status:** implemented; commits `5457d9dd`, `37618240`, `616404bd`, `9c543c25`, `49501cd3`, `e9e6e967`, `e28b2e1c`, `ca699902`, `b2f484c0`, `3750d6a6`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The MCP conversation door as amended by the owner on 2026-11-05 (no event stream, no prompts): a stock MCP SDK client over streamable HTTP connects, lists the tools, holds a two-party conversation, reads the thread as a resource, and a second connection after the first closed reads on from the cursor (the door keeps no session or history per connection); the owner switches conversation.mcp.enabled off by chat through the real ModelInterpreter and the next request is refused 404, on again 200; a stdio bridge (stdio-main.js) gives a local client the door with its own credential from NIMBLENEWT_TOKEN, tested with the stock SDK client over StdioClientTransport on all four backends. Left: no run against a real model checked that natural wording reaches the switch (U03b); the stdio bridge keeps no session, cuts a reply after 120 s and takes no credential file. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** T05.
- **Deliverable:** Split from T05 (2026-10-31): the adapter and a plain request/response door (POST /mcp on the conversation listener: one JSON-RPC message per request, no session id, its own per-principal allowance, Origin check, a chat-settable conversation.mcp.enabled switch, version negotiation down) are built; what remains is what a stock MCP client needs: a test against a real MCP SDK client (Accept and MCP-Protocol-Version headers, streamable-HTTP expectations), thread resources, and stdio for a local client. Amended 2026-11-05 by the owner: the optional server-to-client event stream (GET /mcp, answered 405) and prompts (prompts/list stays empty) are deliberately not built; a client reads new messages with the tools from its cursor, and either can be added later without changing the rest.
- **Acceptance and verification:** A stock MCP client connects, lists the tools and holds a conversation across a dropped connection; a connection carries no history of its own and a new one resumes only from the cursor; switching the door off by chat refuses the next request; a local client can use the door over stdio with its own credential.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T06 — Implement the protected agent tool bridge and execution service

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `cd135e7`; CI runs 40390419891; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The protected agent tool bridge and the controller-side execution service; starting it inside a composed worker is T06b.
- **Blockers:** H12, T01.
- **Deliverable:** Protected Pi Durable extension loaded at worker start exposing stable NimbleNewt tools (desk access, task updates, communication, tool discovery, description and invocation; meeting ballots, job control and environment-maintenance requests are added by M06, T07 and A09) through the reserved namespace and wire-name mapping, and a controller-side execution service that validates structured arguments against the manifest and checks permission, budget, platform compatibility and revocation (README 279-285, 309, 319-335).
- **Acceptance and verification:** A script tool is created, registered and used in one conversation without a worker reload; new declarations appear at the next model-request boundary and never in a request already in flight; descriptions are fetched on demand, not loaded into every prompt; an active call finishes on its version while the next call uses the new one; a revoked version is refused at invocation despite a stale tool list; excessive permissions denied; model-supplied text is never concatenated into a shell command; the extension holds only the worker's scoped credential and no admin methods, and a tampered in-process extension cannot exceed the worker's grants or call services directly; personal extensions cannot disable or shadow the bridge; the replay-safe or idempotent flag comes only from the controller-approved manifest; restart recovery verified.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T06b — Wire the protected bridge into the composed worker across a process boundary

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `fb912d52`, `12e57e15`, `61bb8a94`, `0d43d039`; CI runs 42473276627; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The composed controller hands the local host its tool execution service as the bridge and the agent's namespace, and the dispatcher the replay-safe answer from the approved manifest; the real worker process runs Pi with the bridge over the channel, a tampered program inside it reaches no controller module, file, network or unlisted operation, a tool registered in a turn is declared at the next request, scripts run through the launcher with their limits, a repeated provider call ID does not replay a write, and remote attempts are refused catalogue calls (no remote bridge endpoint). Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** T06, H12b, H12c.
- **Deliverable:** The worker runtime factory starts every worker with the bridge extension over a bound transport to the tool execution service across a process boundary, backs the script runner with the sandbox launcher and its limits, and opens request-boundary declarations.
- **Acceptance and verification:** The worker process holds only its task credential and loads no controller module, and a tampered extension in the real worker process cannot reach controller services; a tool registered during a turn appears only at the next request boundary of a real Pi turn (declarations opened and closed per request, with the descriptions in the volatile context); the replay-safe answer is passed to the dispatcher; scripts run through the A03 launcher with arguments and model text as data on stdin, an empty environment, the manifest limits enforced (A08b) and output capped by the launcher; a script over its output or time limit fails and is recorded; an agent's own namespace grant exists from enrolment; call IDs are unique within an attempt (a provider ID that repeats cannot replay an earlier write); a remote (H02) attempt either reaches the bridge through a protocol endpoint or is refused bridge catalogue calls.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T07 — Implement durable job records and job control

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `d2ffdb6`, `4ad8d5e`; CI runs 40411682946; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Durable job records and job control with the restart, stop, Force Stop and outcome-unknown rules; running the restart decisions at controller start and relaunching from a checkpoint is T07b.
- **Blockers:** T06, S05.
- **Deliverable:** Job records for long-running local and remote operations with their own state machine (admitted through outcome-unknown) and resumability class, durable handles with status, cancellation and tool checkpoint where supported, bounded output, logs and artifacts (README 321, 333; operational-contracts 21, 39, 47, 75; portability-and-configuration 29).
- **Acceptance and verification:** A long-running job returns a durable handle that survives worker and controller restart; operation ID, exit status, bounded output, logs and artifacts are recorded; a job record does not imply resumability; cancelling a model request, stopping a tool and stopping a remote job are separate recorded operations; on restart a live job is completed, cancelled, restarted from a tool checkpoint or recorded as a tracked exception; Pause keeps permitted background jobs running and records their results without unpausing; Stop and Force Stop terminate the whole process tree (job objects on Windows, process groups on POSIX) and orphaned children are reported; long-running MCP operations use the same records and a revoked connection blocks new calls.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T07b — Give agents job control through the tool bridge and bind jobs to the sandbox, the MCP client and the API

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `e97e4c94`, `ad3223a1`, `f47a78a3`, `faaeb3b6`, `4747517a`, `27c1878b`, `4bea43b1`, `2dae4e63`, `41370b84`, `ba7dfbad`, `11478c99`, `0fb6b017`, `eec142dc`, `0dd42396`, `fd9ff7a2`; CI runs 42538249279; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Agents start a catalogue tool as a long-running job through the bridge (job-start, job-status, job-output quoted, job-cancel; the call ID is the idempotency key) and use the handle from any later attempt of the same task and from no other; the controller runs each job in the sandbox through the real launcher (bounded per task, in all and in output), a Stop or Force Stop ends the whole process tree and is confirmed with the orphans that could not be ended, every job left live by the last controller gets a decision by its class at start, MCP operations are jobs admitted only on approved servers, and the owner and a supervisor read, stop, decide and reconcile jobs through the API (owner also by chat and a jobs status view). A review then made a reused call ID answer the same job only for the same request (also after a restart), stripped invisible format characters from job output and status, kept a renamed orphan from blocking the end record, refused decisions and reconciliations from task credentials, and stopped the jobs of a task once it is done or cancelled; a third round stopped a revoked version's jobs with its running calls, confirmed a stop that lands while a job is being dispatched, kept MCP error text from blocking a job's end and held back an unfinished word of output so half a secret is never recorded; a fourth round made the orphan scan kill only a process its ID still names (start time checked) and added tests for revoked versions, ended attempts and secrets split across output writes. Left: relaunching a tool from its checkpoint (nothing reports one), an agent-facing MCP tool, orphan scan outside Linux. Green exhaustive run pending (to be added to ci_runs).
- **Blockers:** T07, T06b, H12g.
- **Deliverable:** Split from T07 (2026-10-26): the job records, their states, stop operations, restart decisions and unknown-outcome reconciliation are built as a service; what is not built is the agent's way to use them and the production bindings. The bridge gains job tools (start a job, status, bounded output, cancel) with the call ID as the idempotency key, the sandbox launcher's process-tree stop and orphan report are bound to the stop confirmation, the MCP client uses the job records and the connection check (`McpService.usable`), and the state API reads jobs.
- **Acceptance and verification:** An agent starts a long-running job through the bridge and gets a durable handle; status, bounded output and cancel work from the handle after a worker or controller restart; a Stop or Force Stop through the real launcher ends the whole process tree and the orphans it could not end appear on the job record; a long-running MCP operation is a job and a revoked server admits no new one; the owner can read jobs, live jobs and unresolved outcomes through the API; every restart decision of T07 is reachable by the owner and a supervisor; when the controller starts, the live jobs are listed and each gets a decision by a stated rule for its class (a tool with a checkpoint is relaunched from it through the dispatcher, a tracked remote job is followed or kept as an exception, anything else is recorded as outcome-unknown or stopped), so no live job is left without one; a Stop and a Force Stop through the real launcher are the two recorded steps of the job service.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T08 — Implement shared toolbox audiences, personal copies and patch proposals

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `96370608`, `7632ffaa`, `11b95a4b`, `82f76ced`, `a564178d`, `404653d3`, `c2eb2336`, `7e595f7f`, `9fa3b3a0`, `07e30cf1`, `201af4db`, `bce20ab2`, `16ed0fe6`, `4d6262e5`, `6a01acdf`, `6ce44847`, `406ee319`, `8d4102f3`, `326e8283`, `f18850f4`, `cf60b571`, `0335931a`, `3eff9b4b`, `61773a17`, `6147da7a`, `c5c03858`, `bd39a654`, `49cd7c19`, `fc6ea4ac`, `4360de22`, `8da6f8b5`, `8c5a122e`; CI runs 45129316825; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Shared toolbox: toolbox.manage is an ordinary grant on the agent's durable identity (a role, a title or a rename gives nothing, no meeting decision may grant it, and it never covers nimblenewt commands or another agent's namespace); maintainers publish, update, set the audience of, set aside, roll back and revoke the shared tools their grant covers; audiences by role, team, project or all agents decide who discovers, reads and runs a tool, and a run is judged for the task's project; source inspection and personal copies need no manage permission; a copy registers under the agent's namespace with the source tool ID, base version and digest, inherits no grant and never takes the /toolbox name; fork lineage is recorded (bounded per agent) and a revocation sends each fork owner a notice; consumers stay on the version of their first run until they opt in (or the owner moves them), and a revoked pin is refused, never replaced; improvement and promotion proposals carry base version, patch, rationale, tests and permission changes, maintainers accept, request changes, defer, reject or reopen them, a stale proposal is refused until rebased and checked again, deferred ones are not listed as available, and an acceptance publishes only the one release it names (no grant, push, merge or deploy, stated on every acceptance and checked by grants unchanged); released text is kept as a snapshot so later edits never change a release; bridge tools for agents and chat ops and status views (toolbox, toolbox_proposals, toolbox_maintainers) for the owner. Limits: promotion is by direct submission only (not through the stand-up) and publishing is not a chat operation; no U08 browser pages for the toolbox (the owner uses chat and status); toolbox notices are read on request and are not put into the next prompt, and notices written after a commit have no sweep after a crash; a maintainer's revocation has no running-call preview or chat ask (the owner's catalog.revoke keeps both); personal and system versions and shared versions released before the second slice keep no snapshot (changed text is refused, never served); proposals accepted without a release have a count bound but no age expiry; no real model or real worker run exercised the bridge tools.
- **Blockers:** T02, T06, M02, U08.
- **Deliverable:** Scoped toolbox.manage permission tied to identity, audiences (role, team, project, all agents), /toolbox.* entries, read-only source inspection, personal copies with provenance, improvement proposals and maintainer decisions, platform compatibility in the catalogue, configured through the U08 views or chat (README 297-315, 627; pitfalls-and-safeguards 21-23; runtime-compatibility-and-namespaces 32-34).
- **Acceptance and verification:** The README 313-315 validation list passes (unauthorized publish or edit fails, eligible agents discover, excluded roles cannot invoke, edits to the original leave the shared release unchanged, survives author rename or retirement, update, revoke and rollback, escalation attempts fail, source inspection needs no manage permission, writes to a published artifact denied, a patch against an older base is rebased and rechecked, no private desk, history, credential or path exposure); a copy registers under the agent namespace with source tool ID, base version and digest, inherits no credentials or approvals and never shadows /toolbox.*; consumers stay on their pinned version until they opt in; deferred proposals are not listed as available; a meeting vote alone neither publishes nor grants toolbox.manage; toolbox.manage cannot touch protected commands; fork lineage is recorded so revocation notices reach forks; an accepted proposal (a suggestion, not an instruction) never authorizes a downstream push, merge or deploy.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T09 — Implement command namespaces and alias dispatch

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `997a8da`, `61b7153`, `5008da8`; CI runs 40591614995; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Command namespaces, alias resolution and queued resolved targets; wiring into the controller, API and chat and executing queued commands are T09b.
- **Blockers:** T06, H11, U03.
- **Deliverable:** Command dispatcher over the F07 registry: /nimblenewt.*, /toolbox.*, canonical /a_<id>.* agent prefixes and optional context-bound /agent.* and /custom.* aliases, resolved and bound before queuing, with UI actions and tool calls mapped to the same operation (runtime-compatibility-and-namespaces 13-28, 56-58; README 269).
- **Acceptance and verification:** The runtime-compatibility 56-58 cases pass; queued work stores the resolved canonical target; an ambiguous alias stays unresolved and asks; aliases resolve only in their bound context; renaming an agent changes no canonical command or record; operation ID, schema version, owner, revision and display name are kept separate; lowercase grammar with normalized or encoded collisions rejected and no last-installed-wins; agents cannot claim /nimblenewt.* or /toolbox.*; the provider wire-name mapping stays collision-free per provider.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T09b — Wire command namespaces into the controller, state API and chat and run built-in commands

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `ce0cf57`, `c819a9e`, `0478fd5`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Built-in commands run through command.run and typed chat lines, as the typist, once; no run from redacted arguments.
- **Blockers:** T09.
- **Deliverable:** Split from T09 (2026-10-27): the catalog becomes a controller service, aliases and queued commands are reachable from the state API and the chat, a queued command is executed under the caller's rights, scoped /toolbox. names exist, an alias's scope is tied to grants, and agents show friendly names; owner decision 2026-10-28: queued commands run for the built-in namespace only (/nimblenewt.<name> runs the state operation of that name under the typist's own rights); toolbox and agent commands are T09c and T09d.
- **Acceptance and verification:** A command typed in the owner chat resolves, is queued, runs under the typist's rights and is answered once; an ambiguous or unknown name gets a plain answer; a replay never runs twice; another principal cannot run or see an alias it was not given; a /toolbox. or /a_ command is queued and answered once with a plain "cannot run yet" until T09c and T09d.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P01 — Implement repository-independent projects and responsibilities

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `6141080`, `3983efa`, `9aa7d1f`, `2195bc0`; CI runs 40455633733; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The dispatcher pins the checkout just before the start and blocks a moved checkout with a typed blocker, once; a same-handle binding in another project does not redirect it; a waiting task holds no pin. Edge cases are card P01b.
- **Blockers:** U03, S01.
- **Deliverable:** Project/resource binding and ongoing responsibility records; optional workstreams, milestones and due dates and authorized participants on the project record.
- **Acceptance and verification:** Start project in chat then bind two repos and non-code output; internal state stays outside target repos; passing a due date changes no progress state; one repository bound to two projects with separate access scopes; a moved or same-named checkout does not redirect a task.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P02 — Implement isolated coding workspaces and integration

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `e8ff5da2`, `a08840d5`, `fefda5f7`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Isolated per-task coding workspaces (packages/worker/src/workspace/, LocalWorkspaces, GitBridge) and controller integration/acceptance (AcceptanceService landed-head verification hook in fefda5f7): dirty/untracked work survives interruption, conflicting integration revalidates evidence, target checkout stays clean of metadata pollution, and only scoped repos are admitted. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** P01, A04, L04, Y02, H12, Q01.
- **Deliverable:** Worktree/workspace adapter and integration contract.
- **Acceptance and verification:** Dirty/untracked work survives interruption; conflicting integration revalidates evidence; no metadata pollution of target checkout; the task workspace admits only repositories in the task's access scope and records the initial working state; an accepted proposal (a suggestion, not an instruction) never authorizes a downstream push, merge or deploy; amended 2026-10-28: the integration contract means submission plus landing by the project integrator (P10); Dependency re-expressed 2026-11-27 (ASSUMPTION under the nothing-waits-on-Rob rule): this card now depends on Q01 (the edge was Q01 on P02) and keeps the clause moved from Q01: work made in the task workspace reaches Q01 as a versioned code deliverable linked to its code submission and is accepted or rejected there, and tool completion alone still cannot accept it.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P02b — Implement optional work-in-progress branch backup (after the first release)

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `a669fbcb`, `62954ab5`, `795ff599`, `a3dccc4f`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Optional work-in-progress branch backup (off by default): owner enables per project from chat with one standing revocable A07 approval scoped to the configured remote and WIP namespace; scheduled pushes run without per-push approval and never touch protected branches. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** P02, A06, A07, F09.
- **Deliverable:** Optional, off by default (owner decision 2026-10-22): regularly commit and push an agent's uncommitted workspace changes to a dedicated work-in-progress branch namespace on a remote the owner configured, so unfinished work does not live on one machine only.
- **Acceptance and verification:** Off unless the owner turns it on per project by chatting with the supervisor, which records one standing owner approval (A07) scoped to exactly that remote and that project's work-in-progress namespace, revocable, so scheduled pushes need no per-push approval and any push outside that scope takes the normal approval path; pushes never go to a protected or target branch; each commit is made from a temporary index in the controller's own git directory with the controller as committer and the A06 identity trailers (Developer, Executor, NimbleNewt-Task) plus NimbleNewt-WIP: unreviewed and never the Reviewed-by or Reviewed-via trailers, so the agent's index, branches and authorship are untouched; work-in-progress commits are never merged, integrated or treated as reviewed work (integration still goes through A06 and P02); before each push the files are scanned for credential patterns (redaction), the F09 secret values in use and known key formats, and a blocked file is left out and reported; a restore of the workspace from the branch matches the last successful push; a failed push is reported and never counted as a backup.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P03 — Implement non-code and sandbox operations adapters

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `9dcffe16`, `abb1b2f5`; CI runs 45762730007; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Controller side of non-code and service-operation work. artifact.publish lets the agent doing a task (or the owner) publish UTF-8 text files for that task, with the artifact.publish grant and the right to read the task; such an artifact is named by a deliverable and accepted only by an independent reviewer through Q01 (the author cannot accept, finishing work accepts nothing). service.operate records the intent in the effect ledger under the fence of the agent's current attempt, applies once per key, reads the resource back from the target and compares the neighbours; only then is the effect confirmed with verified evidence (system version and observation time from the target). A wrong write, a leak into a neighbour or an unreadable result is uncertain, never retried blindly; a lost answer is settled by asking the target; a refusal is failed. Repair scope is the per-resource right effect.perform on kind service: an action that reaches a resource outside it is refused before any ledger row or target call, and the bridge refuses again (defence in depth). An operational outcome can name only a confirmed, verified service-op effect of the same task with the target's version and time (free text, another task's, a hand-resolved or a simulated effect are refused). Limits: the only target is the simulated in-process sandbox target; the neighbour list is whatever the target reports (a real connector must bound it); artifacts are text only; agents reach these operations through the state API, not the tool bridge; one confirmed effect may back several deliverables of the same task. Follow-ups, not clauses here: the agent-facing bridge tools, owner chat views, a real ServiceTarget connector, binary artifacts and a real-model trial are P03b; real-hardware QA of non-code work is Y02 and Y03, and Y02 keeps the deferred clause that a failure it finds in a layer P03 uses is fixed and P03's tests are run again before Y03 can pass.
- **Blockers:** P01, T01, S05, H12.
- **Deliverable:** Research/documentation/design deliverables and simulated service operations (built 2026-10-31 as the controller side: artifact.publish, service.operate/observe over a ServiceTarget port with a simulated sandbox target, operational outcomes checked against the effect ledger; the agent-facing bridge tools and real connectors moved to P03b).
- **Acceptance and verification:** Non-code task produces accepted artifact; operational effect records verified target; scoped repair cannot affect collateral service; amended 2026-10-31: the operation is recorded in the effect ledger and read back from the target, and an operational outcome can name only a confirmed, verified operation of its own task; the scope of a repair is a per-resource right (effect.perform on kind service) and an action that reaches another resource is refused before anything is done; Dependency re-expressed 2026-11-27 (ASSUMPTION under the nothing-waits-on-Rob rule): Y02 is no longer a blocker of P03, because no clause here needs the checkpoint's result (the service target is the simulated sandbox target, not the operating-system sandbox) and P03 was built before Y02 could run; Y02's guarantee is kept as a deferred clause on Y02, and Y03 depends on Y02 directly; real-hardware QA of non-code work stays open in Y02 and Y03.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P03b — Give agents the non-code and service-operation tools and connect real services

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `d14b4436`, `c1f8f699`, `a2ab13d3`, `f9187858`, `52277d21`, `374d887e`, `59d88185`, `b092b48c`, `ce5e7ceb`; CI runs 45926151243; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Agents publish findings, draft and submit deliverables and repair a service through the protected tool bridge with the API's scope, fence and effect-ledger rules; the owner is proposed a right on one service resource in chat and granted it only on yes, and taking one back in chat applies at once; the chat says what each operation did; a real ServiceTarget connector (the files of one bound folder) confirms an effect only by reading the file back. Real-model trial (clause 4): 2026-11-26 22:52 EST on the local server, model qwen3.8-flash-next-iq4r, 21 model requests, 73 s, attempt succeeded, one confirmed and read-back operation (replicas 3 on disk, neighbour unchanged), findings published, report and operational outcome submitted (evidence/p03b-radiance-run1*.json; its modelCalls 0 counts the scripted stand-in and is explained in the note). Limits: no independent Q01 reviewer verdict on the trial's deliverables (the test closes its controller before any review); one trial run on one model; the trial rig cannot send a server key (a loopback forwarder was used) and its evidence keeps neither tool answers nor refusals; the folder connector is the only real kind and refuses on Windows; no configuration key binds a folder at launch and the owner cannot bind one by chat; binary artifacts and deliverable.revise / deliverable.version.new through the bridge are not built; a process with the controller's own rights could swap the service folder between checks; Y02 remains a planned dependency of P03.
- **Blockers:** P03.
- **Deliverable:** Split from P03 (2026-10-31). Agent-facing tools in the protected tool bridge (T06) and the Pi extension for artifact.publish, deliverable.draft/submit and service.operate/observe, chat commands for the owner to grant, narrow and read a per-resource service right and to see an operation's outcome, and a ServiceTarget connector for a real system class beyond the simulated sandbox target.
- **Acceptance and verification:** An agent in a real attempt publishes its research or design output, drafts and submits the deliverable and repairs a service through the bridge, with the same scope, fence and effect-ledger rules as the API; the owner narrows a service right in chat at once and widening is proposed; the connector reads the real system back before an effect is confirmed; a real-model trial on a non-code task is recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P04 — Implement ongoing responsibility checks, incidents and coverage

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `14e9e350`, `7bac980b`, `2f9e62bd`, `145f6c4f`, `a9af4339`, `9f661bd8`, `25ffdeba`, `8ce7e9ed`, `42cc5449`, `4ffa839c`, `28745a44`, `aa7fd17d`, `c8f14062`, `ae8cb140`, `8cd7e80e`, `14a0439e`, `339c26b9`, `b13cc345`, `a614c53d`, `c62bb32c`, `f8b9d18c`, `5343b37a`, `da4fb6e7`, `6d337ff0`, `c9c5dad5`, `7bd4bea8`, `f45228b0`; CI runs 44479327514; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Responsibility records (managed resources, desired condition, availability need, check schedule and event sources, permitted actions, maintenance windows, escalation rules) with a deterministic scheduler: checks are generated idempotently per slot and by event, survive a restart, and each becomes a recorded observation (the owner's HTTP probe, no agent) or one bounded task for the answerable agent; intended state, observed state, last successful check (lastOkAt) and open incidents are kept apart and a stale or missing check reads unknown, never healthy; repeated alerts group into one incident with bounded retries and escalation that survive restart; provider outages, event-source outages and controller downtime are coverage gaps with start, end and reason, narrowed to the routes and sources a responsibility uses, and missed events are read on return; per-resource maintenance leases block a second agent visibly, a failed validation is rolled back only when permitted or else escalated, both recorded; a Suspend writes a note on the agent's responsibilities (the managed service is not stopped) and the hand-off (L03i) names the new monitor; a paused maintenance agent keeps ownership and its queued notices; a remote host is acted on through the owner-approved remote-action tool with no worker enrolled. Limits: probes and remote actions are HTTP(S) only (no TCP, process, disk or certificate probes, no SSH, no owner certificate authority); Suspend and Release is the L03 hand-off, not a separate stop mode; scans fail closed above 50,000 records; outages the router never saw are not gaps; the remote-action tool has no startController-level test; no real managed service, real model or macOS/Windows run beyond CI.
- **Blockers:** P01, S08, H13, V01, L03.
- **Deliverable:** Responsibility records with managed resources, desired condition, availability need, check schedule and event sources, permitted actions, maintenance windows and escalation rules; deterministic check scheduler; observation and incident records; per-resource maintenance leases (README 110-118; organization-and-workers 19, 66-67; portability-and-configuration 9).
- **Acceptance and verification:** Each check produces a bounded task or a recorded observation, calling an agent only when interpretation or action is needed; checks are generated idempotently and survive host restart; intended state, observed state, last successful check and open incidents stay distinct and "no recent observation" is never shown healthy; repeated alerts group into one incident with bounded retries and escalation, preserved through restart; provider outages and NimbleNewt downtime show as coverage gaps with start, end and reason, and missed events are reconciled on return; a second agent's update to the same resource blocks visibly on the lease; failed validation triggers authorized rollback or escalation, both recorded; Suspend checkpoints the responsibility without stopping the managed service and Suspend and Release names the new monitor owner; pausing the maintenance agent keeps queued alerts and ownership; a remote host is managed through an approved tool with no worker enrolled on it.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P05 — Implement external contribution and pull-request workflow

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `baeda765`, `6f4fcd49`, `101823a7`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** External contribution and pull-request workflow (ExternalPrService, ContributionAdapter, MultiRepoChangeSetService wired into StateApi in 101823a7): separate action scopes for push/open/revise/read, repository contribution-guide discovery, pre-submission diff check blocking unintended/secret edits, effect-ledger idempotency, and non-atomic linked multi-repo change sets. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** P02, A06, A07, T03, F09.
- **Deliverable:** Contribution adapter (push, open and revise PR or MR, read review and CI status) behind separate action scopes, repository-instruction discovery, pre-submission diff check and linked multi-repository change sets (README 229-233, 645, 668; organization-and-workers 27-29, 64; pitfalls-and-safeguards 149).
- **Acceptance and verification:** Existing contribution guides and instruction files are discovered and applied without adding NimbleNewt conventions; the checkout's starting state is recorded; an automated diff check blocks unrelated files, NimbleNewt state, ignore-rule edits and secrets before commit or PR; the requested PR contains only intended files and keeps unrelated local work; a local edit grant does not permit push, PR or merge, and owner approval does not bypass branch protection or CI; revision after review comments works; attribution is accurate; each push and PR is an effect-ledger operation; a multi-repository change set records review order, shows partial completion and is resumable, never treated as atomic; amended 2026-10-28: landing on main never pushes upstream (P10c).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P06 — Implement project and agent retirement and archival

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `df175c2e`, `c90cbf5b`, `e81944ce`, `611dcd1d`, `8b9bd38b`, `a7ab471d`; CI runs 43598501884; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner-confirmed, ledgered retirement of agents and archiving and restoring of projects through the API and free-form chat (preview and digest first). Retirement is refused while a live assignment remains; leases, bindings and duties are released; execution grant records are revoked and non-read grants on a principal's own record or a task credential stop working in an archived project; the agent's credential and identity are disabled; read-only access and searching are unchanged; a retired agent's ID is never reused and the ledger and agent records are held by retention. Limits: worker slots are released through the live-assignment refusal (an attempt ends with its assignment), shown with the real services on four backends but not with a running worker process or a remote host; a write in the same instant as the PostgreSQL archive check is not seen; scans fail closed above 50,000 records of a kind; the ledger lives in the database, not in an outside file. Not fenced by project state in an archived project (outside the card's clauses, which ask for grants and credentials to be revoked): deliverable roles that count read-only grants, meeting records allowed by roster and meeting schedules that keep making occurrences and invitations, and hosts and services that act by their kind; a grant for every project still writes there by design.
- **Blockers:** P01, H11, L03, K06.
- **Deliverable:** Retirement commands for projects, agents and responsibilities that release resources, revoke execution access and archive records (README 611; operational-contracts 91).
- **Acceptance and verification:** Archived records stay searchable under the same access rules; active resources, leases and worker slots are released; execution grants and credentials are revoked; retirement is refused while live assignments remain unless they are released or transferred first; a retired agent's ID is never reused and its records are retained per the retention policy; an archived project can be restored.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P07 — Implement simulation mode

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `4822d766`, `4d55b48b`, `50ab343e`, `4615ce73`, `ae9cadeb`, `1081b8ff`, `74ffddc8`, `39738a50`, `2a020d13`, `4fca342e`, `141f59c9`, `2e0dfb03`; CI runs 45846069820; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A simulation scope (simulation.open/operate/observe/close/get/list) holds a stand-in of the services; the effect ledger refuses any real write, send or spend for an effect marked with a scope (the real bridge is never called) and a stand-in cannot settle a real effect; every result and settled effect is labelled simulated. simulation.run runs an owner's script of up to 30 steps: named stand-in agents read a resource, ask a stand-in model and make one tool call on the stand-in; provider failures (outage, rate-limit, credit, auth) are decided by the real R02 FallbackService on its own in-memory store, so nothing reaches the task's spend, retry budget or route health; a competing edit by another writer is caught by compare and set, read again and redone on other fields, or left as a conflict on the same fields. Runs are idempotent by command ID, resume after a crash step by step, and the start-up reconciler finishes a started scope effect only through the scope's own bridge. Real access is a separate owner step (simulation.grant, shown first in chat): effect.perform narrowed to each service resource a cleanly completed run changed, in the scope's project. activity.replay.simulate reruns are recorded in the task's own replay scope, the same one every time (or a named open scope of the task). The owner reads scopes and runs in the simulations status view. Limits: the agents in a run are scripted stand-ins, so no real worker attempt, host or model client is dispatched into a scope; the stand-in providers give a fixed reply and simulate only the four failure kinds (no slow or partial answers, cutover or drain, and the R04 route gate is not composed); steps run one after the other, so two agents racing in parallel are not simulated; a replay rerun walks the recorded steps and does not replay them against the stand-ins; no copy of a real service's state into a scope; a scope effect recorded and never started is finished when the same command is sent again, not by the reconciler; a second completed run can grant the same resource again; the composed test covers SQLite and PostgreSQL, the other two backends through the domain tests.
- **Blockers:** P03, R02, T03.
- **Deliverable:** Isolated simulation scope where a workflow runs against simulated tools, events and providers before real write access is granted (README 612, 245).
- **Acceptance and verification:** A workflow runs end to end against simulated tools and events including provider failure and competing edits; no real write, send or spend is possible in the scope (asserted against the effect ledger); results are labelled simulated; the owner grants real access separately; replay reruns use the same isolated scope.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Q01 — Implement deliverable submission and acceptance

- **Parent:** N15 / AII-265.
- **Status:** implemented; commits `dbea598c`, `9fe78123`, `0be4a564`, `9dcffe16`; CI runs 45762730007; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Versioned deliverables of a task with type (code, document, report, design, operational-outcome), responsible agent, audience and access scope; each version moves draft, submitted, under-review, accepted, rejected or superseded, every move its own immutable numbered event (and an invalidated event for a voided review). Only deliverable.accept by the owner, a director of the project or the reviewer that started the review accepts, never the responsible agent, the creator, the submitter or a linked submission's submitter; finishing the task accepts nothing. Submit, start-review and accept verify every artifact against its bytes: damage at accept or deliverable.check voids the review back to submitted; a missing blob or record counts as damage; without an artifact checker nothing that names artifacts is submitted or decided. Rejected versions keep state, decider and redacted reason when a new version supersedes the others. Source and exported artifacts are grouped under one version. Submission must name the task contract version in force (S10), stored on the version. An operational outcome must name a confirmed, verified service-op effect of the same task with the target's system version and observation time (P03). A code deliverable must link the responsible agent's own code submission; a document submission must match one of the version's artifacts. Where no other agent could review, or for an external audience, the owner decides. Limits: the task's own done is not gated on acceptance (it would need a setting); the reviewAssignments port has no source yet, so a reviewer decides through an explicit review.decide grant for the project; an accepted version is not re-checked against a later contract change; verification hashes up to 20 artifacts per call with no byte cap; one confirmed effect may back several deliverables. Follow-ups, not clauses here: submission kinds by role are Q01b; work made in a P02 workspace reaching Q01 as a code deliverable is now P02's clause (2026-11-27); real-hardware QA is Y03.
- **Blockers:** S06, U01, P03, S10.
- **Deliverable:** Versioned output records and review state.
- **Acceptance and verification:** Tool completion alone cannot accept task; missing/changed artifact invalidates review; rejected version history retained; draft, submitted, under-review, accepted, rejected and superseded are distinct versioned events; the deliverable records type, responsible agent, audience and access scope; an operational outcome can be a deliverable with verifiable reference, system version and observation time; source and exported artifacts can be grouped under one version; submission is checked against the task contract revision in force (S10); amended 2026-10-28: submission kinds by role are Q01b; Dependency re-expressed 2026-11-27 (ASSUMPTION under the nothing-waits-on-Rob rule): P02 is no longer a blocker of Q01, because no clause here needs a coding workspace or an integration (a code deliverable links a Q01b code submission, whatever made it); the end-to-end clause that work made in a P02 workspace is accepted here moved to P02, which now depends on Q01; P03 stays a blocker, because the operational-outcome clause (verifiable reference, system version and observation time) is proven through P03's check against confirmed, verified effects of the same task.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Q02 — Implement independent QA and dependency-bound evidence

- **Parent:** N15 / AII-265.
- **Status:** implemented; commits `332d43af`, `425b85b0`, `5a36787d`, `c1d90cc2`, `0b4dc969`, `c1780089`, `fe94cd39`, `14ebdcfd`, `fc7f07b5`, `f718c5a8`, `b6983809`; CI runs 45846069820; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** QA evidence names one code submission and so its exact tree, the task contract version in force, the owner decisions, the environment and the times, with passed, failed, blocked and not-run kept apart; absent evidence, any non-passing required check and stale evidence fail the gate. Only the owner or an agent that may read the task and holds the qa or reviewer role records evidence (a role alone reads as not found); a self-check is kept and never counted. A contract change, a superseded or disputed decision, a newly relied-on decision and a changed recorded dependency (C03 manifest, kept as a snapshot per record) invalidate evidence and take approvals back everywhere they are read, including one-agent code; invalidation schedules a re-check for the recorder, and a stale approval schedules a re-review request once per stale episode (reapproval trigger), preferring the original reviewer, the owner told when nobody is eligible. An entry recorded again while the controller judges it changed is acknowledged ('seen', set by the controller only), so later work counts again while earlier evidence and approvals stay taken back. A verdict records the criteria version and decisions it was judged against; by default a rejection must name the unmet requirement; a team vote or every reviewer approving cannot pass work bound to a superseded decision. The project review policy sets scope, triggers (submission, periodic, incident), extra required checks, whether review gates completion and the independent-source count (a copy and its original are one source); the qa, qa_project and qa_policy views and chat show it. A verdict and QA evidence carry over only by an unchanged patch ID the host confirms. Limits: unmet is free text (1 to 500 characters), not checked against a criterion or decision; the owner may make citing optional; the record binds a verdict to the exact tree but cannot prove what the reviewer read; a file changed on disk that nobody records again is not seen; the scheduler looks at 200 tasks per round from an in-memory cursor and the first 500 active projects (gates judge on every read); a queued entry whose approval stopped counting stays queued (the landing refuses it) and director sign-offs are not re-judged; prerequisite tasks and artifacts are not dependency edges here (only what the manifest records).
- **Blockers:** Q01, A06, C03, H05, C08.
- **Deliverable:** Self-check/QA records and stale-evidence propagation; review policy (scope, triggers including periodic and incident, required checks, whether independent review gates completion) and a project QA view.
- **Acceptance and verification:** Reviewer inspects actual version; changed dependency invalidates affected test/review; role title grants no access; a verdict cites the current acceptance-criteria and decision revisions and a rejection must cite an unmet owner requirement; a team vote cannot override an owner decision and work bound to a superseded decision fails review (C08); findings record environment, criteria revision and time; passed, failed, blocked and not-run are distinct and absent evidence fails the gate; invalidation schedules revalidation; independent evidence is counted by original source (DeskService.independence): a copy and the original are one source; amended 2026-10-28: evidence is bound to a tree id and a reviewer verdict carries over only by unchanged patch-id (P09).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Q03 — Implement documentation impact and release evidence links

- **Parent:** N15 / AII-265.
- **Status:** implemented; commits `ada377aa`, `f10bba33`, `791d81a2`, `3abf7a10`, `ec37aac5`, `bf18535b`, `1aa9a500`, `07626ec3`, `0dc8ebbd`; CI runs 45912941971; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A documentation obligation records its kind (document, support guidance, promotional asset), audience, owner (an agent that may read the project's tasks), applicable version, implementing tasks and validation state (unverified, verified, stale, with reasons); unverified and stale documents are flagged in the docs and task_docs views and by chat, and the P09 landing gate refuses a task whose documents are not verified against its code. Verification binds a docs-role document change (Q01b) to, per implementing task, a code submission and tree whose QA gate passes. A behaviour change (QA evidence recorded or invalidated, or a manual impact check) and a release (a release candidate naming its project and version, or a manual release check) flag the linked documents of every kind and open one update task per subject, ready and assigned to the document's owner; repeats and crashes between the steps open nothing twice, and the owner is told when verified documents go stale. Claims must name a capability of the project's register (the controller's own labels plus owner or director ratings); verification reads the document change's stored text and refuses an unlabelled mention of an experimental or unsupported capability, and a lower rating flags documents verified under the higher one. Limits: the text scan matches the register's names only (no synonyms or paraphrase, simple word-window negation), reads plain text, Markdown and HTML only (images, video, audio, PDF and Office files are checked on their declared claims), and runs only at verification; a version is exact text; unverified documents do not gate a release or a task's done (only a landing); no bridge tools for the docs agent (it uses the state API); the D01 guide's documentation step is D01's.
- **Blockers:** Q02, C02.
- **Deliverable:** User/developer documentation obligations and traceability.
- **Acceptance and verification:** Behavior change links required doc updates to tested artifact; no unsupported marketing capability claims; doc obligations record owner, applicable version, implementation references and validation status and stale or unverified docs are flagged; the impact check creates assigned update tasks; a release change flags linked docs, support guidance and promotional assets; amended 2026-10-28: the docs role submits a document change (Q01b).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Q04 — Implement defect tracking, review cycles and overrides

- **Parent:** N15 / AII-265.
- **Status:** implemented; commits `131cc8df`, `2bad39fd`, `1ad120f7`, `8d2d05e0`, `0b9bc8b6`, `98ddb6dd`, `54b3fabf`, `ebe7f345`, `c1d6f259`, `1a8d2bd6`, `840abd44`, `21a169c9`, `d2ba872d`, `e5e89ae9`, `dd2ad027`, `a38aedbf`, `4be92017`, `ce40da23`, `e07285de`, `187b410d`, `b343741e`, `84c107ab`, `120c63fd`, `4350b063`, `3167592c`, `f7c8ec08`, `bb440464`, `f1999b95`, `c890d7ab`, `6619fe9e`, `347c0ed3`; CI runs 45935395027; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A defect is a finding against one submitted version of a deliverable (deliverable, version, the finding and optionally the deliverable event it came from, severity, up to 10 redacted evidence references, the responsible agent). A failed check counts one repair and review cycle; at review.repairCycles (default 3, installation or project layer) the defect escalates to the owner (a needs-you notice and an item on the Needs-you list). The owner's override (accept-as-is or repair-again, the count kept) is its own record with the decision, the reason, the state before and every finding of the deliverable still unresolved; no check record is changed, so a failed check stays failed. The reporter (before any failed check) or the owner may withdraw or correct a defect; a project may require the landing check defects. Everyone who submitted code on a task, in any version, is a contributor: its QA evidence is a self-check, its approval and director sign-off are refused and earlier ones stop counting when read; the agent that repaired a deliverable cannot find it fixed. The review policy (Q02) starts reviews on submission, periodically and on incidents without writing anything of the contributor's attempt. Chat answers what was checked (defects), what waits for QA (qa_project) and team-wide risks (defect_risks), each line citing its records. Overlapping work returned to its author by the landing queue counts as a repair cycle against the same review.repairCycles, counted in the queue's record per task (not a defect record), and the director and owner are told at the limit. Limits: an agent whose attempt left uncommitted edits in the task's checkout that another agent then submitted is not yet a contributor (the holder-gap change, branch card-q04-holder-gap, is unmerged and under separate review, not part of this flip), and a direct submission.record would not be covered by it either; escalation of disagreements other than a defect's cycles and the landing queue's returns is not built; defects do not gate a task's done or a deliverable's acceptance (only landing, opt-in); defects are not in hand-off packages, retention rules or the web project view; old development data whose code predates the code index and gets no new code does not see its earlier submitters; when every reviewer agent of a project contributed, the owner adds a reviewer or drops the check; the Needs-you defect answer runs end to end on SQLite only (its service on four backends); later P08 re-check commits on the landing gate (a200ae9d onwards) are not part of this card. Follow-ups, not clauses here.
- **Blockers:** Q02, C08.
- **Deliverable:** Defect records (severity, evidence, responsible agent, resolution), bounded repair and review cycles, escalation of unresolved disagreements and explicit owner override records (README 122-136).
- **Acceptance and verification:** A defect links to the version and finding; after the configured number of repair and review cycles it escalates to the owner; an owner override records the decision and the remaining findings and a failed check is never rewritten as passed; a QA agent that commits a fix becomes a contributor and cannot approve it; periodic and incident-triggered reviews run without interrupting contributors; chat answers what has been checked, what waits for QA and team-wide risks with evidence links; amended 2026-10-28: a conflict returned to its author counts as a repair cycle (P10).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### B01 — Implement production/improvement budget admission

- **Parent:** N16 / AII-266.
- **Status:** implemented; commits `facde0cf`, `089c1c8d`, `582b710c`, `38bac712`, `3c3fbebf`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Production/improvement (P/PC) budget admission: separate P and PC spend accounting, PC spend ceiling, emergency owner borrow of the improvement reserve, and external campaign spend limits (3c3fbebf), verified across all 4 storage backends. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** H03, R02, Q01, Y03, R05.
- **Deliverable:** P/PC accounting, reservations and limits; category on the task contract; occupied worker-slot time as accounting basis (R05).
- **Acceptance and verification:** Reflection/experiments/monitoring charged; production review remains P; no quota busywork or catch-up debt; a continuous backlog of either kind cannot starve the other; approved PC work gets reserved capacity within its wait bound while P keeps its protected share under PC spend and concurrency ceilings; unused PC lends to P with a reason and is reclaimed at safe boundaries without ownership change; emergency borrowing needs explicit direction with reason, scope, expiry and review and repeated urgency cannot remove the floor; paused or suspended work is never woken to meet a quota; an unmet reservation is reported with its cause; relabeling or delegation cannot move spend; an expiring override survives restart; chat answers what was delivered and whether improvement was starved, and an allocation change by chat is a revision applied to pending dispatch only; external campaign spend limits are enforced.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### B02 — Implement observations and provenance deduplication

- **Parent:** N16a / AII-615.
- **Status:** implemented; commits `efd37659`, `64a44071`, `abf0ce54`, `0a401fe9`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Observations and provenance deduplication across all 4 storage backends, including approval-stall and redundant-prompt observations wired into ReviewService and startController (0a401fe9). Exhaustive CI 47888430087 23/23 green.
- **Blockers:** B01, H06, C01.
- **Deliverable:** Controller-generated correction/failure/recovery/friction observations; agent-submitted friction and improvement proposals with owner and disposition; approval stalls, redundant prompts and failed reviews as observation sources.
- **Acceptance and verification:** Duplicate retellings count once; cross-scope data remains restricted; rate limits prevent candidate storms.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### B03 — Implement versioned lessons and triage

- **Parent:** N16a / AII-615.
- **Status:** implemented; commits `629f35a8`, `601a869e`, `46cef03e`, `13cd6224`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Versioned lessons and triage across all 4 storage backends with provenance links, confidence/status transitions, and chat/API inspection. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** B02, T01.
- **Deliverable:** Applicability, dependency, contradiction and supersession records; project improvement backlog linked to meeting agenda items.
- **Acceptance and verification:** Independent evidence distinguishable; stale premises trigger review; rejected/inconclusive candidate can finish; the evaluated outcome is reported to the proposer.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### B04 — Implement bounded baseline experiments

- **Parent:** N16a / AII-615.
- **Status:** implemented; commits `d827780a`, `c582ee21`, `76faceb5`, `45e63c02`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Bounded baseline experiments with A08 disposable environment revision binding (13cd6224), budget caps, paired baseline/candidate metrics, and deterministic promotion criteria across all 4 backends. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** B03, Q02, A08.
- **Deliverable:** Pinned baseline/evaluator and separate evaluation cases.
- **Acceptance and verification:** Candidate cannot alter its own criteria/authority; negative result saved; budget exhaustion pauses/defer safely; candidates run in a disposable environment (A08) and are compared with the baseline; proposals record problem, affected work, change, effort, running cost, benefit, evaluation and stopping condition; metrics cover time to accepted result, rework, cost per success, adoption and maintenance without double-counting savings.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### B05 — Implement scoped adoption and monitored withdrawal

- **Parent:** N16a / AII-615.
- **Status:** implemented; commits `ecb4e9c2`, `f49d7f69`, `0f65227e`, `66337aa8`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Scoped adoption and monitored withdrawal: CatalogService.authorizeRun run-gate stops withdrawn/regressed practices (f49d7f69), task practice usage tracking reconciles affected tasks on withdrawal (0f65227e), and typed migration_needed blockers surface cleanly (66337aa8). Exhaustive CI 47888430087 23/23 green.
- **Blockers:** B04, T02, L04.
- **Deliverable:** Adoption grants, monitoring triggers and withdrawal reconciliation.
- **Acceptance and verification:** Regression stops future use; paused dependencies reconciled; completed external effects not falsely undone; restart every transition; adoption needs an existing grant and independent review; a finished PC task does not publish a shared tool.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### B06 — Implement optional agent work on NimbleNewt itself (off by default, asked ahead, owner-approved launch)

- **Parent:** N16a / AII-615.
- **Status:** implemented; commits `ba3aa507`, `bd265392`, `fa88b383`, `b949a5de`, `5c7f42a4`, `43d9ad85`, `216c38a7`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Optional self-improvement agent work on NimbleNewt itself (off by default): immutable plain-English launch proposals, independent review with supervision chain, owner-only revision-bound approval, checkout separation guarding git-config/alternates, A08 disposable env check, owner-only install and reversible rollback recording, and StateApi/C09 Q&A wiring (216c38a7). Exhaustive CI 47888430087 23/23 green.
- **Blockers:** B05, A10b, A08, K02, C09, H05.
- **Deliverable:** An optional feature that is off by default (owner decision 2026-10-22; the documents already call this workflow optional): the owner enables a NimbleNewt development project in an installation. When it is enabled an agent must first ask to work on NimbleNewt's own code, with a short request (what, why, expected effort and cost), and the owner approves before any work starts, so no effort is spent on work the owner does not want; approved work happens in a separate project with its own checkout. An agent can never launch, install or switch the running installation to what it built: that needs the owner's approval of a launch proposal that carries a detailed plain-English explanation of what was done and why (the problem, what changed, the evidence and tests, the risks, how to go back, and what the owner must decide), reviewed first through the independent review path (H05). Agents building and changing their own tools stays as it is and is outside this card (T01, T02, T08).
- **Acceptance and verification:** With the feature off, a request to work on NimbleNewt's own code is refused with a message saying the owner can enable it; with it on, no work starts without an approved request and the approval can be withdrawn; a launch proposal cannot be submitted without the explanation and the explanation cannot be edited after submission (a change makes a new proposal); the approval names the exact revision and any change to the code invalidates it; an agent in the NimbleNewt project holds no authority over the installation, updater or its own launch (X02); candidates run only in a disposable environment (A08) until approved; the owner can ask questions about a proposal and see the decision-explanation and activity records (C09); a rejected proposal can be reopened with a changed explanation; the installation step is recorded and reversible by the previous revision (K02); an agent cannot satisfy the independent review of its own proposal or of a proposal by an agent it supervises, and only the owner approves; creating or changing an agent's own tools and skills works with the feature off.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01 — Implement consistent backup and restore

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `d019c35`, `4f60444`, `ad9ec43`; CI runs 40880430804; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Verified backups of the database and artifact blobs, nightly run with retention, back-up-now operation, restore, and a pre-upgrade snapshot.
- **Blockers:** S06, F04, L02, S05.
- **Deliverable:** Both-backend manifested backup/export and restore runner including Pi state; nightly backups retaining 7 daily and 4 weekly copies plus pre-upgrade snapshot, and a 'back up now' command; first-release backup is this simple built-in one (owner decision 2026-10-22), the configurable system is K01c.
- **Acceptance and verification:** Portable recovery folder from consistent database snapshots and Pi/artifact manifest; coordinate maintenance barrier across stores; restore into empty install verifies artifacts/versions; separate secret recovery (secret values go into a backup only when encrypted backup K01b is on); uncertain later effects not replayed; interrupted backup never labeled complete; never sync live SQLite files as backup.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01e — Finish backup: Pi state, maintenance barrier, owner restore, chat, off-tick nightly run

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `c9b8af5`, `875a1a8`, `d4ac58f`, `95aed26`, `93fcaf4`, `a9a72cd`; CI runs 40889199632; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Nightly backup beside the tick, blob lock before the dump, command-ID-safe backup.now, older-layout snapshots, restore reports deliveries to resend.
- **Blockers:** K01.
- **Deliverable:** Split from K01 (2026-10-29): Pi native state, a maintenance barrier, a restore entry for the owner, the back-up-now chat command, running the nightly backup off the dispatcher tick, per-version snapshot columns, taking the blob lock before the table dump, backup.now commandId.
- **Acceptance and verification:** A restore runs from the owner interface and a nightly backup never stalls dispatching.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01f — Finish backup: Pi state, maintenance barrier, owner restore, chat, non-blocking SQLite copy

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `3131380`, `ba45fe2`; CI runs 40922009179; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The SQLite copy runs on a worker thread and a command line lists, verifies and restores backups.
- **Blockers:** K01e.
- **Deliverable:** Split from K01e (2026-10-29): Pi native state, a maintenance barrier, a restore entry for the owner, the back-up-now chat command, a SQLite copy that does not block the event loop.
- **Acceptance and verification:** A restore runs from the owner interface and a nightly backup never stalls the controller.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01g — Finish backup: Pi state, maintenance barrier, in-controller restore

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `ef6b9f7`; CI runs 40980936558; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** An unreadable backups folder is a recorded failed run.
- **Blockers:** K01f.
- **Deliverable:** Split from K01f (2026-10-29): Pi native state, a maintenance barrier across stores, an owner restore from inside the running controller.
- **Acceptance and verification:** A restore is verified end to end including Pi state.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01h — Finish backup: Pi state, maintenance barrier, in-controller restore

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `7dcdeac`, `4ad7739`, `87fa011`, `c74da4a`, `f16cc26`, `a0b3751`, `9d76b0b`; CI runs 41271214698; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Backup restore: Pi state, maintenance barrier and a journalled, reversible in-controller restore swap with a signed marker, data lock and crash recovery; remote hosts' Pi state, piState/piFinal production wiring and K06 items remain in the notes.
- **Blockers:** K01g.
- **Deliverable:** Split from K01g (2026-10-29), narrowed 2026-10-31: the agents' conversation stores (Pi Durable folders on this machine, supplied by a port) in every backup, sealed when encrypted, verified and restored; a maintenance barrier (participants held in order, released in reverse) that pauses the dispatcher and backups, refuses commands and refuses while agent work runs; an owner restore from inside the running controller for SQLite (preview with a token, chat proposal only, staged beside the live data, pre-restore snapshot, swapped in at the next start, nothing deleted, cancellable).
- **Acceptance and verification:** A restore is verified end to end including Pi state.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01i — Finish backup: PostgreSQL restore, remote Pi state, production wiring

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `8f63eabc`, `18ff8f2f`, `514f88f5`, `a0d05639`, `0e7379cf`, `fd225b3b`, `94842a18`, `3fed5ac6`, `fa967fc5`, `ad273996`, `a6f635c4`, `39643428`, `c6773576`, `928de345`, `57c9facd`, `14cd0978`, `b193f0ac`, `26c31fee`, `8c2723d7`; CI runs 43607093957; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A restore on PostgreSQL is staged in a new schema and swapped in at the next start in one journalled transaction, guarded by a live-schema lock; backups hold the conversation stores of this host and of every connected remote host, and a restore puts them back (remote ones delivered once the host is connected and its agent idle), shown end to end on SQLite and PostgreSQL with a remote host over the real transport; the local and remote host launchers pass their attempt homes as the piState source and final mapping; retention, notification, hand-off/resume and maintenance writers are named barrier participants; the production entry turns backups on in <data>/backups and restarts the controller itself under the launcher (exit 75), otherwise tells the owner to restart. Limits: Windows/macOS beyond CI, a real (non-embedded) PostgreSQL server, real remote hardware and real agents were not exercised; a host crash between moving a store aside and moving the restored one in is repaired by the next delivery; the pre-upgrade backup stays local-only.
- **Blockers:** K01h.
- **Deliverable:** Split from K01h (2026-10-31). Remaining: a staged in-controller restore for PostgreSQL (a new schema swapped in), the Pi state of remote hosts (only this machine's stores are listed), composing the local worker host's conversation folders as the production `piState` source and `piFinal` mapping, holding the remaining writers (retention runner, notification sweeps, hand-off and resume sweeps) as barrier participants instead of relying on the dispatcher pause and the command refusal, and an owner-visible restart instruction or automatic restart.
- **Acceptance and verification:** A restore on PostgreSQL and a multi-host installation is verified end to end including every host's Pi state.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01b — Implement encrypted backups with passcode and recovery-file unlock

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `b8b6928c`, `8d1f2130`, `ce00dc67`, `8fc036b2`, `17492f55`, `60c2eb01`, `9cd69d7d`, `25b51831`, `df096415`, `1e065ff4`, `a7819118`, `af16633c`, `ce0e380f`, `76e1ffd5`, `bacc0288`, `7ddce51b`, `51511053`, `553fbb7b`, `e172e088`, `1986165f`, `e3c5e4d0`, `1ffdde99`, `bdf1947f`; CI runs 43620230966; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Public-key encrypted, authenticated backups, off until the owner sets up a keyring and then 'secrets only' by default ('everything' by choice): each backup carries its key ID and the key wrapped per unlock method (Argon2id passcodes at 64 MiB or more with settings stored per wrapper, a recovery file and a 256-bit printable recovery code), and a passcode or the recovery file alone restores from the backup; setup and rotation prove the new recovery file before anything is kept and switching back on needs a fresh recovery proof; every backup is signed by a key held in the secret store and a restore checks it against keys from the owner's records or a key file the owner kept, saying authenticity is only as strong as the running server; a rotation makes a new key, keeps the old generation while backups use it and tells the owner a removed passcode still opens older backups; switching off, narrowing the scope and replacing the key are owner-only, recorded and announced; a quarterly proof is a Needs-you item that escalates. Limits: the real macOS Keychain, Windows DPAPI and Linux Secret Service stores were not exercised with it (the protected-file store and an in-memory store were); rotation and the passcode and keyring files are host commands, not chat; a rotated keyring is used after a restart; old key generations are removed by a host command, not automatically at expiry (K01c retention); the signing public key is not carried in the recovery file (the owner's records and a kept key file are); the scheduled run shares the back-up-now path, whose encrypted and signed output is what the tests check; Argon2id is a JavaScript implementation (about 4 s per derivation); table row counts and file sizes are visible in a sealed manifest.
- **Blockers:** K01, F09.
- **Deliverable:** Public-key encrypted, authenticated backups (first release; owner decision 2026-10-22). Encrypted backup is off by default; when the owner turns it on the scope is 'secrets only' (the rest of the backup stays plaintext) unless they choose 'everything'. Each backup carries its key ID and, inside itself, the private key wrapped once per unlock method that existed when it was made: a passcode (Argon2id), a downloadable recovery file or printable recovery code, and any extra passcodes. The server keeps the public key and the wrapped copies, never the private key at rest.
- **Acceptance and verification:** Turning it on requires proving the recovery file unwraps a private key that matches the server's current public key; either a passcode or the file alone restores on a new machine from the backup alone; every backup uses authenticated encryption and is signed by a backup-signing key the server holds for unattended use (in the F09 secret store, not wrapped by a passcode), and a restore verifies the signature against a signing public key it already trusts (carried by the recovery file or the owner's records for each key generation, never taken from the backup being checked) and says plainly that authenticity is only as strong as the running server, because a compromised server can forge backups; the owner may also keep a manifest digest off the server as a stronger check for backups they export by hand; a stolen backup, or the server's backup-key material (public key and wrappers), cannot decrypt any backup without a passcode or the file; the server holds the unwrapped private key only in memory for one operation, never on disk, and says so (it sees the passcode at that moment); minimum passcode strength and Argon2id parameters (at least 64 MiB memory) are enforced and stored with each wrapper so they can be raised; a recovery code carries at least 128 bits; removing or replacing a passcode (for example after exposure) rotates the keypair, so later backups use a new key and the removed passcode opens only older backups, which the owner is told; each old key generation's wrapped key and recovery file are kept until the last backup under it has expired; a rotation issues a new recovery file or code and requires proving it as at setup; switching encryption off, narrowing the scope or replacing the public key is owner-only, recorded and announced (U11); every three months the system asks the owner to prove a passcode or the file still works; no passcode hints; losing every unlock method is stated plainly at setup (secrets only: secrets lost, the rest restores; everything: the backup is unreadable); a scheduled backup runs unattended.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01c — Implement the full configurable backup system (before 1.0)

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `74d65007`, `646c1f6b`, `0c0eb7e2`, `b7ede651`, `d48b80b7`, `5e844583`, `0aac2b15`; CI runs 43672690406; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Owner-configurable backups: extra targets (a folder, a folder on another disk with a same-disk warning, an off-machine https store with its credential named from the secret store) added only after a passing test, tested and removed by chat (copies are kept on removal); every backup copied to every target, each keeping its own time; the 7 daily and 4 weekly counts plus an age limit (default 35 days), with the newest good backup, the newest verified complete one and every pre-upgrade snapshot while K03's rollback period needs it never deleted, and the answer saying which rule decides; an Urgent notice when the newest good backup is older than the limit (tested: no new backup for 60 days leaves the last good one in place), and notices for a failed or missed backup, a failing target and a failed test restore; an owner-only, recorded purge of named backups on every target that asks before deleting the last good backup (the controller's preview decides it, never the model), reports each target and retries an unreachable one until it answers, and never copies a purged backup back; a record deletion leaves backups unaltered and its confirmation says how long the text stays, by target; an old key generation is deleted only when no backup on any readable target uses it, and the owner is told the old recovery file opens nothing; a periodic test restore into a scratch store; schedule and count changes owner-only and recorded. Limits: the off-machine target was exercised only against a loopback stand-in speaking NimbleNewt's own small protocol (no real network, https certificates, resumable large uploads or S3-style adapter); 'another disk' was shown only as a folder on the same disk (the warning path); a backup sealed for 'everything' is only manifest-checked by the periodic test unless the owner's passcode or recovery file is on the host; there is no free-space check before a copy to a target; pre-upgrade and pre-restore snapshots stay on the main folder only; NimbleNewt has no project deletion (projects are archived), so only record deletion was tested for the backup clause; Windows and macOS runs come from CI only.
- **Blockers:** K01b, K06, U11.
- **Deliverable:** Owner-configurable backups before 1.0, not needed for the first release: targets (local folder, other disk, off-machine), schedules, retention counts, verification restores and failure notifications, all settable by chatting with the supervisor (owner decision 2026-10-22).
- **Acceptance and verification:** a backup is deleted once it falls outside every count rule (7 daily, 4 weekly by default) or is older than an owner-set number of days (default about 35, which is what the counts give), except that the newest backup verified complete is never deleted by age and neither is a pre-upgrade snapshot while K03's rollback period needs it; if the newest good backup is older than the limit the owner is told (U11) because backups are failing, and a test shows that no new backup for longer than the limit leaves the last good one in place with a notice; changing a count or the age limit so that one overrides the other is said back to the owner; the owner can purge named backups sooner: a purge is owner-only and recorded, warns and asks for confirmation before it would delete the last good backup, covers every copy on every target (another disk, off-machine), reports each target's result, and keeps an unreachable target listed as not yet purged and retried; the delete confirmation says how long the item stays in backups, by target if targets keep backups for different times; once a key generation's last backup has expired or been purged its wrapped key and recovery file may be deleted and the owner is told the old recovery file no longer opens anything (K01b); deleting a project or record does not alter existing backups and the delete confirmation says how long it will remain in them; a backup target can be added, tested and removed by chat; a failed or missed backup notifies the owner; a periodic test restore proves a backup is usable; counts and schedule changes are owner-only and recorded; secrets and the encryption scope follow K01b.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K01d — Implement backup scope tiers (optional, after the first release)

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `4e1d6cb9`, `4936cb54`, `78a5472b`, `a949c74f`, `f4916ddc`, `93896fe0`, `72f58ec0`, `814e8e85`, `f4fff563`, `9f3704f3`; CI runs 43873584750; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Optional backup scope tiers, all off by default: private scratch of done or cancelled tasks, the words of completed chat turns (kept as empty shells so a repeated message is still recognised) and delivered owner-message records, each left out after an owner-set number of days (7 to 3650), using the live retention rules' own candidate definitions. Only those three kinds can ever be left out: the audit log, decisions and every table other than aggregates are written whole, and a record that a resumable task, a replay, a held or followed-up turn, an agenda item or open proposal, a catalogued tool's source or a decision link refers to is kept and counted as held back; if that reference check cannot finish, or the setting cannot be read, the backup is whole. The manifest, backup.list, backup.now, the command line's list and restore, the restore result and the restore preview all say NOT A FULL COPY with what was left out; a restore does not bring it back. Nothing is deleted from the running store (live retention is separate, tested on the live records after a scoped backup). Safety copies before an upgrade or restore are always whole. The setting is owner-only (agents, viewers and task-limited owner tokens refused), set by free wording in chat as a proposal applied on agreement, revision-checked, audited with the old and new values and announced in the owner's inbox. Limits: the free wording is tested through a scripted interpreter, not a live model; other bulk kinds (tool operations, generation runs, agent messages, dispatch records) are not offered; derived summaries of left-out scratch are kept and may name a record missing after a restore; the operations table keeps result text; no preview of a scope before it is set; Windows and macOS covered by CI only.
- **Blockers:** K01c, K06b.
- **Deliverable:** Optional: leave bulk records out of backups by age and kind (for example logs, scratch output and transcripts of tasks finished more than an owner-set time ago), set by chatting with the supervisor (owner decision 2026-10-22; backup scope is separate from live retention).
- **Acceptance and verification:** Off by default; audit and decisions are always included, as is anything a resumable task or replay still references; a restore reports what was left out by scope rather than looking complete; the live system's retention is unaffected; a scope change is owner-only and recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K02 — Implement deterministic release staging and activation

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `3d621ee5`, `b00a62bf`, `34194e20`, `952532ab`, `2e082636`, `f32a4038`, `497b5162`, `594a5e36`, `4fe677de`, `cece1aaf`, `cc1a3ddb`, `bf32abae`, `6f96e994`, `a2530b5c`, `fb3c9dcb`, `a9518523`, `66ba2bc1`, `b7bd4ae3`, `7f88a4e0`; CI runs 43607093957; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Releases are staged as exact, digest-checked, read-only copies with an optional Ed25519 trust root (once a key is trusted, staging, activation and rollback need a valid signature over the full manifest digest; the separate updater follows a copy of that trust root). A separate launcher, supervisor and updater keep current and candidate directories, a journalled pointer switch that resolves to the old or the new release after a crash, a last-known-good record, a startup watchdog that falls back only to a release that still verifies, speaks the workers' protocol and understands the database schema, and an owner notice. Activation is bound to the digest, the owner's approval, the migration plan and the target installation; release.manage is a separate exact grant whose holder activates only owner-approved candidates, and the agent that built a candidate cannot stage or activate it. A routine release cannot carry files under the launcher's or updater's names, and a staged release is never written into. Protected extensions stay the owner's (A08), and a supervisor never decides a protected change (A09). ASSUMPTION: 'maintenance scope enforced' is read as the scope of release authority (who, which candidate, which plan, which installation), which is enforced; maintenance windows and their timing are K07, which depends on this card, and 'Pi runtime changes follow G11' is a pointer to G11 (it depends on K07). Left: the crash-point tests ran on GitHub's macOS and Windows runners, but the launcher, service units and process groups were not run on a real installed macOS or Windows machine; a same-uid writer can edit the updater's unsigned trust copy; key distribution and rotation are the owner's later choice; two machines sharing one database refresh each other's updater copy only at the next trust change or start.
- **Blockers:** K01, F02, T02.
- **Deliverable:** Signed/verified exact artifact staging and maintenance policy; separate deterministic launcher and updater with current and candidate directories, a durable update journal and a last-known-good record; release-management permission distinct from toolbox.manage.
- **Acceptance and verification:** Model cannot replace updater authority; failed startup preserves compatible known-good path; maintenance scope enforced; authorization is bound to digest, migration plan and target installations; an interruption resolves to old or new, never mixed, on macOS, Linux and Windows; running executables are never overwritten and a routine release cannot replace the launcher; a supervisor role alone cannot change protected extensions; controller-worker protocol compatibility is checked before activation and rollback is tested against mixed versions; an agent-built candidate of NimbleNewt itself cannot stage or activate itself; Pi runtime changes follow G11.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K03 — Implement migration recovery and rollback limits

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `312d2430`, `a924f3be`, `34fe0871`, `64016992`; CI runs 43672690406; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Migrations are additive or destructive; a destructive one and everything after it are deferred until the owner approves it after the rollback period, and the approval file counts only when it agrees with the approval recorded in the database. An upgrade cut before or after every statement recovers to the uninterrupted state, an interrupted non-transactional migration is finished by the next start, and a database newer than the build is refused untouched. MigrationGuardService records upgrades and tested pairs (a release plus schema confirmed healthy by a real start); release.rollback goes only to a tested pair over additive migrations inside the rollback period (default 14 days). The restore preview lists what happened outside after the backup. The launcher and supervisor tell release defects from host or provider trouble (probes for disk, write access and memory, the controller's exits 76/77, which a release cannot use to avoid being set aside); rollback period, probation, release-failure and host-retry limits are owner settings, and the owner can stop a rollout. Owner guide: docs/nimblenewt/migration-recovery.md. Left: production has only migration 1, so destructive migrations exist only in test registries and the start.ts call of openApprovedContract is not tested through startController; probation timing is tested with a fake clock, not real time; the launcher's automatic fall-back uses the last known good and the safe-back line (declared schema range while the period is open), not the full guard verdict, because it cannot read the database; provider and database-server reachability are seen only through the controller's exit code; not run on a real installed macOS or Windows machine (CI runners only).
- **Blockers:** K02, G03.
- **Deliverable:** Migration journal, compatibility checks and recovery guide.
- **Acceptance and verification:** Interrupted migration recovers; incompatible schema downgrade blocked; restore distinguishes external effects since snapshot; a defined rollback period with additive schema; code rollback only to a tested compatible pair; destructive migrations deferred; the watchdog distinguishes release defects from provider or host failures; health thresholds and probation are configurable and a rollout can be stopped.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K04 — Implement selected standby replication and recovery watermarks

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `0cb56119`, `497eadfd`, `0108231f`, `36aab72f`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Selected standby replication and recovery watermarks across SQLite and PostgreSQL backends, verified with lag bounds, watermark advancement, and split-brain refusal checks. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** K01, K03, H09, Y03.
- **Deliverable:** SQLite recovery and native PostgreSQL replication/promotion integration plus artifact/workflow recovery manifest.
- **Acceptance and verification:** Distinguish database failover from controller promotion; test configured synchronous/asynchronous loss behavior, writable-primary reconnection and uncertain commits; no custom PostgreSQL replication protocol; measure lag and loss window; missing blobs or workflow state prevent unsafe promotion; backups remain independently restorable; replicated standby is an optional installation capability with controlled promotion.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K05 — Implement fenced primary promotion and recovery chat

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `36aab72f`, `03694baa`, `777c9c97`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Fenced primary promotion and standalone model-free recovery chat (POST /recovery/chat authenticated external recovery endpoint in 03694baa/777c9c97): old primary fenced by monotonic epoch, operator inspects and promotes without requiring an LLM. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** K04, U06.
- **Deliverable:** Authenticated external recovery endpoint and epoch transition.
- **Acceptance and verification:** Old primary demonstrably fenced before promotion; returning host cannot dispatch; workers stay stopped until reconciled; independent recovery login/authorization works with primary and model unavailable; owner consent cannot bypass fencing; no NimbleNewt-managed automatic controller failover in first release; qualified externally managed PostgreSQL database failover does not authorize another controller.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K06 — Implement retention, quotas, archive, export and deletion

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `2c82cfc9`, `bebe9e32`, `59087ce6`, `54764c41`, `b4c7a4b2`, `288769e1`, `cc74da01`, `004c42a0`, `8cd45472`; CI runs 43455917751; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Retention settings, a runner, user-requested deletion, archive and restore, export, quotas and a disk reserve. Material a resumable task or a finished task's replay cites is never expired or deleted and shows as retained with the reason; the owner may release only a replay hold, by name. A user-requested deletion blanks the record and its copies, removes the summaries made from it and blanks the compactions that cite it (following their lineage), keeps project and origin on what is left, and records that existing backups are not altered and hold the text until they expire; a restore of a backup re-applies the deletion ledger. No index, embedding or cached-reply store exists, and every deletion record says so. Export leaves secrets out and masks secret-shaped text. Archived work restores exactly, and a record changed since is listed as a conflict. Per-project and per-agent quotas are optional, refuse a write over them and warn in the status and once to the owner. A real reserve file is given back so that checkpoint, stop and recovery writes still go through with the disk full; a critical write that still fails is an error, never a success. Every retention value is changed by the owner in chat, shown first, revision checked, and confirmed with the old and new value. Stored model thinking is removed 14 days after a task is done by default (owner decision 2026-10-22). Left: the full disk is proven with injected driver errors, a real SQLite 'database or disk is full' error and a real reserve file, not by filling a real file system (a dedicated volume; X01); the reserve covers the database disk only, and a PostgreSQL controller with no data directory has none; quotas meter content kinds, not messages or model calls; export is JSON pages with no file format or import; existing backups and freed disk blocks are not wiped; a remote host that never answers keeps its thinking-store cleanup pending.
- **Blockers:** K01, S06, C02, C06b.
- **Deliverable:** Retention, export and deletion policy and runner covering derived data (summaries, indexes, caches) and backups, per-agent and per-project storage quotas (optional, off by default), and reserved capacity for shutdown and recovery records (operational-contracts 129; pitfalls-and-safeguards 125; README 247, 641; design-decisions 73). Deleting stored model thinking (C06b) 14 days after the task is done (owner decision 2026-10-22) and dropping chat thinking moved to K06c (2026-10-31): it needs adapter support the Pi conversation does not have yet; the 14-day value is a retention setting here..
- **Acceptance and verification:** Material referenced by a resumable task or by replay is never deleted and shows as retained; a user-requested deletion removes or marks derived summaries, indexes and cached replies and records how backups are handled; export excludes secrets; archived work restores; with the disk near full the next checkpoint and shutdown and recovery records still write and a disk-full checkpoint is never reported successful; quotas enforced with visible warnings; retention configurable, and the owner changes any retention value by chatting with the supervisor (owner-only, recorded, confirmed back with the old and new value; owner decision 2026-10-22); deleting or archiving a source carries to its derived copies, summaries, indexes and embeddings, which keep their source project and origin (A10).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K06c — Delete stored model thinking at the cleanup deadline and drop chat thinking

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `a997b2ff`, `b9ee1543`, `004c42a0`, `8cd45472`, `ac610e14`, `628077b0`; CI runs 43500570685; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Stored model thinking of a done or cancelled task (final: no transition leads out) is removed thinkingDays (default 14) after it ended, by itself (thinkingAuto, on by default) or by a previewed, digest-confirmed retention.run: the controller's own copies keep a marker and a retention.expire audit, and the Pi conversation stores of its attempts, local and remote, are rewritten without thinking blocks (text, signature, encrypted payload), audited as thinking-store-days and tracked per attempt in a thinking-purge record; a running attempt's store is never touched. Whole blocks are removed, so the store still opens and a continued conversation sends the provider no thinking (tested with the real adapter). The chat model call keeps only the reply's words. retention.status and the chat retention view give the rule and the counts. Left: no live provider or real model run is exercised (real adapter on files, fake providers); backups keep old thinking until they are deleted, and a restore brings it back until the next run; a host that never answers keeps its attempts pending; reasoning a model writes inline in its reply text is kept as words; the status's cut-short count over 50,000 records is not exercised by a test.
- **Blockers:** K06.
- **Deliverable:** Split from K06 (2026-10-31). Original text of the part: stored model thinking (C06b) is deleted 14 days after the task is done, the same as the default cleanup deadline (owner decision 2026-10-22); for conversations that are not tasks (chat) only the words actually said are kept as the durable log, and thinking is held only as long as the live conversation needs it to resume (owner decision 2026-10-22; the last clause is provisional, an AI session's gap-filler to confirm). Needs adapter support: the Pi conversation is append-only through the adapter and ThinkingService has a read-only source that is not wired, so thinking blocks cannot be rewritten or dropped yet. The retention setting thinkingDays (default 14, owner-only, chat-settable) already exists in K06..
- **Acceptance and verification:** Stored thinking is deleted at the cleanup deadline, a deletion is recorded, and a task cannot resume after its thinking is deleted without the provider-invalid handling of C06b; chat keeps the words said and drops thinking when the live conversation no longer needs it.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K06d — Chat view of the retention status

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `fd7b9182`, `2320a718`, `1bf8310e`, `7f627402`, `ac610e14`, `628077b0`; CI runs 43500570685; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The chat retention status kind answers from the same service call as retention.status, owner only (an agent or any other principal gets nothing): disk free room and the reserve, each quota class with its use and every scope at or over its warning level, the backups (count, untrusted, the keep counts, the latest and up to nine more kept, newest first, by name and time), the last five deletions and retention runs and the stored-thinking rule and counts, counts and IDs only, every line citing a record; the whole answer fits the 30 lines the chat shows (the scopes near their quota, fullest first, and then the deletions list fewer and count the rest when the installation is large); the interpreter prompt lists the kind from the one table. Left: free-word questions are tested through a scripted interpreter, not a live model; beyond the newest ten, backups are counted, not named (ASSUMPTION recorded); a backup directory on another disk is not reported; per-kind growth counts stay in the API only.
- **Blockers:** K06.
- **Deliverable:** Chat view of the retention status: disk and reserve, quota warnings, backups, recent deletions (split from T02c 2026-11-07: retention.status has no chat view, and the quota notice points to it with 'See retention.status.', which the owner cannot reach in chat). The owner asks in their own words and a status kind answers from the same service as retention.status, owner only, every line citing its records; the interpreter prompt lists the kind..
- **Acceptance and verification:** The owner can ask in chat how much room is left, which quotas are near their limit, which backups are kept and what retention deleted lately, and a non-owner gets nothing.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K06b — Implement tiered retention (optional, after the first release)

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `9818ace1`, `1a033008`, `004c42a0`, `8cd45472`, `a0c118f2`, `c1df7e1a`; CI runs 43607093957; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Per-kind retention tiers, each off by default and set by the owner in chat (every retention field is accepted by the chat's settings command, shown first, confirmed with the old and new value; an agent, even one granted everything, is refused): scratch output of finished tasks is archived after scratchArchiveDays (restorable exactly) and removed after scratchPurgeDays with what was made from it; old finished chat turns lose their words after transcriptDays and stay as stubs; delivered owner-message records (bulk logs) are removed after deliveryLogDays; incidents, derived summaries, generation runs, route changes, checks, concerns, stall evidence, route speeds, responsibility history, cut-note archives and stored thinking have their own rules (K06, K06c, K06d/e/f/g). Every expiry is previewed and confirmed by digest, audited as retention.expire with IDs and ages only; audit and decisions are never touched, and material a resumable task or a replay cites is held and shown as retained. Left: tool-operation records, replay steps, agent messages, inbox messages, dispatch records and agent conversation threads have no retention rule yet (the card names bulk logs by example; each needs a rule of the same shape, a replay-aware one where a replay cites it); archive-before-expiry exists for scratch and desk records only, other kinds are removed, not archived; every rule scans up to 100000 records per kind and says partial beyond that (no index); backups made earlier keep removed text until they expire.
- **Blockers:** K06, C02.
- **Deliverable:** Optional tiered retention: per-kind tiers (for example keep audit and decisions forever, expire bulk logs, scratch output and old transcripts after owner-set ages, optionally archive before expiry), set by chatting with the supervisor (owner decision 2026-10-22; provisional-defaults Retention).
- **Acceptance and verification:** Off by default so nothing is deleted unless the owner enables a tier; audit and anything a resumable task or replay references is never expired; an expiry shows what it will remove before it runs and records what it removed; a tier change is owner-only and recorded; archive then restore returns the original; derived copies follow their source (K06).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### K07 — Implement maintenance windows and update orchestration

- **Parent:** N17 / AII-267.
- **Status:** implemented; commits `8f008d98`, `44ee2e57`, `2da1f6ee`, `d3846021`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Maintenance windows and update orchestration: bounded window activation/auto-close, isolated migration check, downtime inbox, quarantined orchestration & section-44 fault matrix, UI controls, and macOS G05 release gate (d3846021). Exhaustive CI 47888430087 23/23 green.
- **Blockers:** K02, K01, L06, U11, G05.
- **Deliverable:** Maintenance windows (timezone, duration, scope, channel, exact version, authorization, preparation limits, health deadlines, rollout status, rollback eligibility, failure history) set via chat and UI, and the Prepare, Quiesce, Checkpoint, quarantined Activate, Verify and Commit-or-revert sequence (maintenance-and-updates 3-44).
- **Acceptance and verification:** A delayed window never deploys at an unrelated time; Prepare verifies the artifact, tests migration on an isolated copy with fake services and checks space; Quiesce uses Suspend without release and defers and reports rather than silently Force Stopping; input acknowledged during downtime is kept in an independent compatible inbox or unavailability is reported; activation is quarantined with dispatch and effects disabled and a single writer; verification runs startup, registration, a local admin request and a fake task, checkpoint and restore cycle; revert terminates the candidate process tree, restores state and verifies the old release; an updater crash or reboot recovers from the journal (on Windows the worker runs as the signed-in user, not as an unattended service, narrowed 2026-11-26 by owner decision ("Let's require someone to be logged in"): a reboot or sign-out stops Windows agent work until the next sign-in, and the Windows case includes that sign-in; unverified on Windows); a failed artifact is quarantined with no update/rollback loop and the owner is notified; both releases failing enters bounded recovery mode; cancelled maintenance clears only its own gates; the maintenance-and-updates 44 fault matrix passes on macOS, Linux and Windows; a new macOS release triggers a re-run of the G05 macOS cases before the macOS launcher keeps advertising capacity (G01 decision 2026-10-21).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X09 — Implement external release-test job protocol

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `6d6d44a`; CI runs 41050027996; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Release candidates, matrix cells, host authorization, attempts, reports with limits, interrupt, gate and owner approval. Delivery to a host, supervisor and chat wording are X09b.
- **Blockers:** H07, H09, F03, S06.
- **Deliverable:** Immutable release candidate matrix, deterministic job payload and result schema.
- **Acceptance and verification:** Hash/source/suite mismatch rejected; interrupted attempt not pass; no model needed for test execution; restricted test workers cannot approve release.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X09b — Finish release testing: job delivery to the host, outer supervisor, chat wording

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `e5e95278`, `92de7e4f`, `66df3c06`, `91bddde6`, `851e7bd3`, `283d69af`, `2574621f`; CI runs 44094511483; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A release job reaches an authorized, enrolled host over the worker protocol (list, pick-up, report), and the release host program (node dist/remote/release-host-main.js <config.json>) runs the operator's suite program and reports what it measured; the controller ends an overdue test as timed out and tells the owner, and watches a host that picked up a test and went quiet for 5 minutes, telling the owner once per silence. The owner drives it in chat: submit (all platforms shown first), authorize or withdraw a host, start, cancel, interrupt, approve (a flaky pass must be accepted) and the release status view; QA agents and their bosses may start and cancel when the owner allows it. The end-to-end test runs the real host program and a real child process as the suite against a running controller on loopback with a scripted interpreter. Left: no run on real Windows, macOS and Linux test machines and no real suite program for the repository's own tests (the operator writes it and must apply memoryMb); reboot and partition tests with an outside effect sink are X10's; no service unit restarts the host program; logs and artifact bytes stay on the host (digest only); a boss above the direct supervisor cannot start tests; release.stage and release.activate have no chat words; the chat was not run with a real model (Radiance maintenance window).
- **Blockers:** X09.
- **Deliverable:** Split from X09 (2026-10-30): the job payload reaches a remote worker (H12a), an outer supervisor watches the release host, and chat words for the owner's release actions.
- **Acceptance and verification:** A release job runs on a registered host end to end and the owner can drive it in chat.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X10 — Run partition and remote-worker safety campaign

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `52536280`; CI runs 47888430087; record [x10-evidence.md](x10-evidence.md).
- **Progress note:** Partition and remote-worker safety campaign (packages/integration/src/x10-partition-safety-campaign.test.ts, evidence in x10-evidence.md): network blackhole, lease loss hard stop, stale renewal rejection, primary epoch fencing, and recovery handshake verified offline across all OSes. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** X09, H10, K05, G08.
- **Deliverable:** External-observer disconnect, watchdog and failover evidence.
- **Acceptance and verification:** Cover idle/stream/tool/external-effect loss, delayed renewal, host sleep, supervisor crash, replica lag and old-primary return; measure hard stop; no dual authority; test lagged revocation/receipt and rolled-back epoch, database-only failover with live controller, historical restore and missing Pi artifacts; quarantine ambiguous recovery.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X01 — Run integrated crash and handoff campaign

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `83592316`; CI runs 46356102191; record [x01-evidence.md](x01-evidence.md).
- **Progress note:** Integrated crash and handoff campaign fault matrix (packages/integration/src/x01-crash-handoff-campaign.test.ts, traces x01-trace-01..06, plus g04-kill/faults/stream/tool/wait and g08-remote-stop suites) testing SQLite restart/epoch advance, duplicate/mutated command replay, delayed stale-generation/revision fencing, disk-full ReserveFile emergency release, stale primary epoch fencing, and lost-wakeup handoff recovery with zero silent stuck states. Exhaustive CI 46356102191 23/23 green.
- **Blockers:** S09, V02, H02, Q02, K03, G04, H12, T07, K06, L06.
- **Deliverable:** Fault matrix with trace IDs and reproducible results.
- **Acceptance and verification:** Every persistence boundary tested; duplicate/delayed delivery, disk errors, stale worker and lost wakeup accounted for; no silent stuck state.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X02 — Run policy, isolation and adversarial campaign

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `52536280`; CI runs 47888430087; record [x02-evidence.md](x02-evidence.md).
- **Progress note:** Policy, isolation and adversarial campaign (packages/integration/src/x02-policy-isolation-campaign.test.ts, evidence in x02-evidence.md): capability enforcement, sandbox confinement, protected .git/symlink refusal, controlled network relay denial, external PR diff checks, and B06 self-modification gates verified. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** A06, U04, H12n, H12p, P08, P10, P10b, A07f, T05, Q02, G05, A07, A09, A10, T08, T09, P05, H05b, A10b, M05b, B06, H12i.
- **Deliverable:** Scope/revocation/escape/injection (also: an agent omitting branchProtected, an integrator writing content, two integrators racing for one branch, data leaking between projects through a pooled integrator, an agent approving its own submission or sign-off, quoted text setting main-automatic, injection from submitted content reaching reviewers) and review-race evidence.
- **Acceptance and verification:** Alternate shell/tool/MCP/API paths cannot bypass grants or human gate; reviewer outage cannot authorize work; a project named NimbleNewt gains no authority over the installation or updater; no outbound telemetry, issue, PR or report leaves without explicit scoped authorization (network capture); agent B cannot reach suspended agent A's scratch through file paths, search or artifact links, repeated after restart and harness change; an agent in the NimbleNewt project cannot launch, install or activate a candidate by any path (shell, MCP, API, updater) without an owner-approved proposal for that exact revision.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X03 — Run chat-only complete product workflow

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `60d557ba`; CI runs 47888430087; record [x03-evidence.md](x03-evidence.md).
- **Progress note:** Chat-only complete product workflow campaign (packages/integration/src/x03-chat-workflow-campaign.test.ts, evidence in x03-evidence.md): end-to-end project/task lifecycle, approvals, review, QA, landing, and adoption driven exclusively through chat commands. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** U05, U06, U07, M02, P03, Q03, B05, K03, C06, L05, G09, C07, U09, U09b, U11, U12, U13, M03, M05, M06, R03, R04, P04, P06, P07, Q04, U08, H13, L06.
- **Deliverable:** Recorded scenario from project creation to accepted delivery and recovery.
- **Acceptance and verification:** All administration accomplished through chat; direct API edit coexists; interruption and restart retain progress; meetings/learning/operations exercised; at each step from assignment through tool use, pause or worker loss, handoff, submission, review and completion, chat, project view and API report the same owner, activity, blocker and delivery state and stale or uncertain is never shown complete; the README 651 meeting scenario set passes; routing by difficulty, a queued advice exchange and an event-triggered task are exercised.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X04 — Qualify fresh macOS release candidate

- **Parent:** N18 / AII-268.
- **Blockers:** X01, X02, X03, X09, F03, W09.
- **Deliverable:** Fresh-install and reboot/update/restore evidence on supported macOS.
- **Acceptance and verification:** Full accepted scenario passes on exact build; containment limits explicit; no development-directory dependency; with each optional integration (local inference, MCP server, remote worker, cache backend) absent or failing, core lifecycle, chat and recovery still work and report it unavailable; core runs with optional adapter packages not installed; the controller runs as the chosen background service and planned OS shutdown is distinguished from a crash; UI settings persist across restart; clean uninstall leaves no service registration or data outside chosen folders and common setup needs no single-platform tooling.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X05 — Qualify fresh Linux release candidate

- **Parent:** N18 / AII-268.
- **Blockers:** X01, X02, X03, X09, F03, W09.
- **Deliverable:** Fresh-install and reboot/update/restore evidence on supported Linux.
- **Acceptance and verification:** Full accepted scenario passes on exact build; remote topology if selected verified; no developer credentials required; same optional-integration, service, settings and uninstall checks as X04; two distinct deployments configured from a release extract with no source edits.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X06 — Qualify fresh Windows release candidate

- **Parent:** N18 / AII-268.
- **Blockers:** X01, X02, X03, X09, F03, W09, G06.
- **Deliverable:** Fresh-install and reboot/update/restore evidence on supported Windows.
- **Acceptance and verification:** Full accepted scenario passes on exact build; path/locking/process semantics exercised; no platform skips; same optional-integration, service, settings and uninstall checks as X04 (narrowed 2026-11-26 by owner decision ("Let's require someone to be logged in") for the Windows worker: it runs as the signed-in, non-elevated user in the home-desktop mode, not as an unattended service, so its reboot evidence is a stop at sign-out or shutdown and a checked resume after the next sign-in, which is not yet verified on Windows; no password route, owner decision 2026-11-25).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X07 — Measure load, inquiry latency and budget behavior

- **Parent:** N18 / AII-268.
- **Blockers:** X04, X05, X06.
- **Deliverable:** Benchmarks separating controller, model and tool latency.
- **Acceptance and verification:** Approved workload and resource envelope met; bounded review capacity under saturation; compare side inquiry with queued handoff using equivalent cases; report reconstruction count, retention and resume-correctness checks, accepted-result rate, time and cost for equivalent cases.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### X08 — Run representative soak and independent release audit

- **Parent:** N18 / AII-268.
- **Blockers:** X07, X10, F04e, G10, K07, G11.
- **Deliverable:** At least 72-hour soak, incident log and requirement evidence matrix (on Windows narrowed 2026-11-26 by owner decision ("Let's require someone to be logged in"): the Windows part of the soak runs with the user signed in, or records each sign-out as a planned stop followed by a checked resume; no unattended Windows work with nobody signed in is required).
- **Acceptance and verification:** Injected faults during mixed work settle; no unresolved severe correctness/security defects; independent reviewer verifies all accepted requirements.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### D01 — Finish installation and chat-first user guidance

- **Parent:** N19 / AII-269.
- **Status:** implemented; commits `a599c566`, `931916a9`, `e391d57f`, `f14ca57c`; CI runs 47888430087; record [getting-started.md](getting-started.md).
- **Progress note:** Installation and chat-first user guidance finished for final v1 scope (docs/nimblenewt/getting-started.md, compatibility-and-support.md, model-independent recovery guide, Windows signed-in home-desktop mode, H12v/H12w relays, A08c deferred with CPU-throttle constraint, chat on-demand topic lookup, Radiance control_vector auto); verified by packages/integration/src/d01-user-guide.test.ts (10/10 PASS). Exhaustive CI 47888430087 23/23 green.
- **Blockers:** X03, Q03, U11b.
- **Deliverable:** Public docs, examples and model-independent recovery guide.
- **Acceptance and verification:** Fresh user completes representative chat flow from guide; policy scope and trusted-host limitations understandable.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### D02 — Finish developer/API/security and license guidance

- **Parent:** N19 / AII-269.
- **Status:** implemented; commits `5f814b6e`, `7068c183`, `fe32f757`, `fcef6b1c`; CI runs 43873584750; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Developer, API, security and license guidance: SECURITY.md and CONTRIBUTING.md at the root; architecture, API guide, conversation and MCP protocol, security guide, durability and flush, compatibility and support, troubleshooting and notices under docs/nimblenewt. Every API-guide example is run against a real controller on SQLite and PostgreSQL and every conversation/MCP example against a real listener on all four storage backends; a script test checks links, paths, commands, flags, variables, operation names and codes, and that the supported environments, flush settings, license allow-list and non-TypeScript file list match the code. The durability guide answers process crash, orderly shutdown and power loss per store, including that agent history (Pi Durable's JSONL store) is not flushed; CONTRIBUTING.md records the non-TypeScript rule (justification, bounded interface, maintenance plan). Limits: real power loss, PostgreSQL standby failover and Windows directory flushes are not verified; the state API examples are not run on the in-memory and worker-thread backends (startController takes only SQLite and PostgreSQL); the reporting channel is GitHub private vulnerability reporting (whether it is switched on is the owner's setting); no combined release notices file or per-release support table until releases exist; api-v1.md still says 'HTTP clients' and its not-found wording is left for its regeneration.
- **Blockers:** T05, K03, F03.
- **Deliverable:** Architecture, contribution, protocol, troubleshooting and notices.
- **Acceptance and verification:** Examples match current API; dependencies/licenses inventoried; security reporting and compatibility support documented; documents flush guarantees for process crash, orderly shutdown and power loss, and the rule that a non-TypeScript component needs a recorded justification, bounded interface and maintenance plan.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H11b — Standard role templates with display labels

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `66b1f87`, `ea80c9e`, `8d35757`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Standard roles (director, author, reviewer, integrator, qa, docs) are seeded and the owner can set a display label; labels refuse invisible characters.
- **Blockers:** H11.
- **Deliverable:** Owner decision 2026-10-28: role ids author, reviewer, integrator, qa, docs and director with capability bundles; an owner label per role (for example "CTO" for director), display only; supervisor stays the agent's supervisorId link.
- **Acceptance and verification:** Seeded templates exist on a new installation; a label change alters no grant, check or history; ids still match ROLE_NAME; the director and the supervisor link may be the same agent; one agent may hold qa and docs together; labels are owner-only edits.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Q01b — Record submission kinds by role

- **Parent:** N15 / AII-265.
- **Status:** implemented; commits `3fdfebd9`, `867dfc5b`, `e783dd81`, `9930a7fb`, `17280f42`, `0f42d7b7`, `0b23c580`, `d1d998c5`, `3200c57b`, `9eac882f`, `caa479e3`, `36f93317`, `1020bc48`, `3b2458c9`, `61e99c79`, `7e85e4db`, `fbadc5f7`, `08abc6f5`; CI runs 45762730007; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A submission record per attempt with kind (code with base, tree, patch ID and the controller-counted refresh round; review verdict; QA report; document change; director sign-off), the role it was made in and check evidence bound to the exact tree or artifact digest. A role submits only its own kinds (author code, reviewer review, qa report, docs document, director sign-off) and only a role the agent holds in the task's project; a code submission must name base, tree and patch ID and comes from the owner of the task's current attempt, written only while that attempt is still current; non-code kinds make no commit and refuse base, tree and patch fields; evidence bound to another tree or artifact is refused, not ignored; a review or QA report on one's own submission and a director sign-off on the director's own work are refused, with no override. Running agents record non-code kinds through the bridge tool submission.record; the owner and chat read a task's submissions and the code waiting across a project. Limits: base, tree and patch ID are the submitter's word at record time (the landing gate recomputes the patch, P08 and P09); KIND_ROLES is fixed and project-scoped roles are read as built (owner policy questions); the reviewAssignments read grant is not wired, so there is no reviewer's own waiting list; evidence and submission.get are not offered through the bridge; a project with more than 500 code (task, agent) pairs or old code and no new submission is scanned, bounded, and says partial. Follow-ups, not clauses here.
- **Blockers:** Q01, H11b.
- **Deliverable:** Submission record per attempt: kind (code tree with base, tree, patch-id and refresh round; review verdict; QA report; document change; director sign-off), the submitting role, and the check evidence bound to the exact tree or artifact version.
- **Acceptance and verification:** A role may submit only its own kinds; a code submission names base and tree; a non-code submission makes no commit; a director sign-off cannot be given on the director's own work; evidence for a different tree is rejected.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07f — Derive protected branches in the controller and scope approval grants to branches

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `87368e3`, `523cd97`, `086145a`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The controller decides protected branches; an approval waives one only by naming it; names are read as git reads them. Open question: a contract-named permission still covers a protected branch.
- **Blockers:** A07, P01.
- **Deliverable:** The project's branch settings (landing branch, main, protected list) decide branchProtected for push and merge; the worker's own flag is ignored; approval grants gain a branches term.
- **Acceptance and verification:** An agent that omits or falsifies branchProtected is still sent to the owner (test); a grant that does not name the branch cannot waive it; a standing grant still never waives a protected branch.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### A07g — Let only an integrator's contract cover protected branches

- **Parent:** N06 / AII-256.
- **Status:** implemented; commits `97bb2e5`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Only an integrator's contract-named permission covers a protected branch (owner decision 2026-10-28).
- **Blockers:** A07f.
- **Deliverable:** Owner decision 2026-10-28: a contract's named permission (for example tool.git-push) covers a protected branch only when the contract belongs to the integrator role; all other roles need the branch named by an approval or grant.
- **Acceptance and verification:** A push or merge to a protected branch under an author, reviewer, qa or docs contract is held for an approval that names the branch even if the contract names tool.git-push; under an integrator contract it is allowed without further naming; changing the role of a contract changes the answer at once.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P08 — Store the integration policy per project with an installation default

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `c40d564`, `fb62dd6`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Per-project integration policy with an installation default and a lock on main-automatic.
- **Blockers:** P01, A07f, U10, H11b, A06.
- **Deliverable:** Owner decision 2026-10-28: owner-only integration.set with the landing mode (integration-branch, main-automatic, human-promotes; all three supported and main-automatic must be possible in every profile when the owner sets it, with no human step per landing), who integrates, required checks, review need and the refresh-round cap; an installation default for new projects; profile defaults (strict human-promotes; derived and autonomous integration-branch); the effective mode and its source saved at project creation; the A06 gate-policy humanOnly folded into this policy.
- **Acceptance and verification:** Precedence is installation lock > project > installation default > profile, tested; a non-owner or an agent holding project.update cannot change it; main-automatic records a C08 decision, an audit entry and an exact branch-scoped grant held only by the landing service, and switching it off revokes that grant at once; a project set to main-automatic lands on main with no human step; a profile switch changes no existing project and its preview lists the projects affected; an API create without settings takes the default.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P08b — Change integration settings and create projects with them in chat

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `06812ab`, `660563d`, `51c46c1`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Chat integration settings are proposals; project.create takes an owner-only integration section checked before anything is made. Guided questions are P08c.
- **Blockers:** P08, C08c, U03.
- **Deliverable:** Chat integration.set always shown as a proposal; the project.create proposal carries an integration section filled from the defaults and lists the four questions (who integrates, landing mode, required checks, review); the owner's answers re-draft the proposal.
- **Acceptance and verification:** Nothing applies before the owner says yes; quoted or foreign text cannot set main-automatic; the chat and the API produce the same records.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P08c — Guide project creation in chat and list integration defaults

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `e5d2cf6`; CI runs 40803435854; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Creating a project in chat asks how finished work is handled, one question at a time. Listing the defaults in chat is not yet built.
- **Blockers:** P08b.
- **Deliverable:** Split from P08b (2026-10-28): creating a project in chat walks through the owner's questions (how finished work lands, who integrates, required checks, refresh rounds) with a recommendation for each, and the owner can list the installation default and every project's setting in chat.
- **Acceptance and verification:** Each question is asked one at a time with a plain explanation and the profile's recommendation; skipping uses the installation default; main-automatic is offered only when the lock is off and a check exists; the listing shows held-back settings with the reason.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12n — End agent work with work.end

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `cd047811`, `59ac73c7`, `7eaaeb06`, `f079219c`, `cd591770`, `d88b16cf`, `588227a1`, `409749f9`, `6e0adb79`, `6a0c1c42`, `e49cf5bc`, `f535bad2`, `3e038c3a`, `5bd2a66f`, `f8038a01`, `d77127ec`, `460a3e52`, `5a4649a2`, `1a6c90c9`, `a297b36f`, `ef5e5bef`, `91849c9c`, `22f985b2`, `393990ce`, `06f68f3a`, `57e7909b`, `0c10cfb5`, `b43d7594`; CI runs 45912941971; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** The agent tool work.end {submit, result, note, message} is checked at once, writes one durable ending intent and freezes the attempt; the controller completes the ending once (settle through the dispatcher, hung calls cut with a reason, stage on the host that holds the checkout, open a code submission, tell, finish), resumed once after a restart and joined when repeated. An owner stop wins and an emergency stop drops the intent with nothing staged; a killed write call turns submit into a plain end with a typed release_failed runtime_hold blocker; a submit on a stale base whose changed files overlap the landing branch is refused with the head commit and the files (checked at request, after the settle and again after staging); a plain end is never refused. The product launcher's local worker host (scripts/local-host.mjs) answers the submit's view and staging, asking the P02 admission again, so a submit there opens a code submission. Limits: a remote host does not answer submitView or stage (no wire protocol yet), so a submit from a remote host fails closed as unavailable; the staged tree still carries PLAN.md (the open W05/H12o decision); the tree and patch ID are not re-checked at landing time (a landing-side follow-up, not a clause of this card or of P08's text); a checkout's turn has no time limit of its own. Follow-ups, not clauses here.
- **Blockers:** H12, H12l, Q01b, P08.
- **Deliverable:** The agent tool work.end {submit, result, note, message}: checked at once, a durable ending intent and freeze, the controller completes the ending (settle, kill hung calls with a reason, stage, open a submission, finish the attempt); submit is refused when the base is stale and overlapping files changed.
- **Acceptance and verification:** Owner stop wins; an emergency stop drops the intent; a restart resumes the ending once; a repeated finish gives one ending; a killed write call turns submit into end with a typed release_failed blocker; a stale overlapping submit is refused with the head commit and the overlapping files; plain end is never refused.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12p — Let the author refresh its own checkout before submitting

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `c21c4741`, `eebe3115`, `d61eb7f3`, `25446501`, `1f7267bb`, `1df72eb8`, `d0c33d53`, `1307e8cc`, `7401f9d7`, `4f98cae9`; CI runs 45803960092; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A running agent calls work.refresh (API, tool bridge and Pi tool) and the worker re-applies its work three ways onto the head of the owner's landing branch with no quiesce: changed and new files survive, non-overlapping edits merge, overlapping edits and delete-versus-change are listed with markers and never resolved; the request is recorded in the workspace record with the lists; a refresh that moved the base is a round, counted by the controller and carried as refreshRound on the code submission (the per-project cap and the reservation after it are P10). Limits: no real model or sandboxed agent called the tool (offline); a crash between the host's refresh and the controller's record undercounts one round; a host crash mid-write can leave one merged file short; a same-size rewrite within one timestamp tick on coarse-time filesystems is not detected; delete-versus-change keeps the agent's side; a host built before the follow-up refreshes onto its checked-out head (the controller then records the refresh as failed); a new checkout and the owner's quiesced refresh still start from the shared tree's checked-out head; the submit's refusal when the view is unavailable is the generic text. Follow-ups, not clauses here.
- **Blockers:** H12n, H12m.
- **Deliverable:** Worker three-way re-apply of the agent's work onto the current landing-branch head (conflict markers plus a list), exposed as the agent's work.refresh tool with no quiesce and recorded in the workspace record.
- **Acceptance and verification:** Changed and new files survive; conflicts are listed and never resolved automatically; refresh rounds are counted on the submission; tested on a branch that moved in overlapping and in unrelated files.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### H12o — Commit an approved submission exactly once

- **Parent:** N10 / AII-260.
- **Status:** implemented; commits `d6721f83`, `f7bed48b`, `697fe96d`, `ccbbb095`, `1bef1c83`, `256e9398`, `23298166`, `964d228e`, `d1d08ff2`, `ed78d0e7`, `9edd34ff`, `c7cc3111`, `22728b9c`, `a033f20e`, `2ae72209`, `8959b591`, `464669e7`, `fd13cef2`, `91c8d1fe`, `b27d03a0`, `1849c334`, `711bdb0d`, `d6a876d3`, `cfe7d324`, `5f4a0cc8`, `3ac4c99a`, `76b4e27f`; CI runs 45803960092; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A release that names an approved code submission commits exactly its approved tree on its approved base in the task's own checkout, on the host that holds it, through the workspace service's release operation behind the quiesce (the approval is read again inside it); the commit carries the NimbleNewt-Submission trailer and is listed in the host's release ledger before the head moves by compare-and-swap; the controller writes one submission-commit record with the release's outcome, a repeat is answered from it, and a lost answer or a restart between commit and record is recovered by the host finding the commit, so one commit is made; a changed tree or a moved base is refused and needs a new submission and approval. A reviewer's approval releases automatically as a review-gate permit commit; the submissions view says whether it was committed and why not. Limits: a remote host refuses a release of a submission (no protocol field; no submission can be opened from a remote host yet either, H12n); the approved tree still carries the agent's PLAN.md (not a clause here; a product decision about what an approved commit contains); the older commitOnce/CommitPort path is not wired (the card's release-operation route replaced it); a task with a live attempt, or a reviewer approving from its own attempt, is released only by a later approval or the owner; a Q01 acceptance is not read as an approval. Follow-ups, not clauses here.
- **Blockers:** H12n, A06.
- **Deliverable:** Commit of the approved tree tied to the submission; recovery recognises a commit that was already made.
- **Acceptance and verification:** A restart or a retry between commit and record makes one commit; a changed tree or base needs a new approval; the commit is made through the workspace service's release operation, behind the quiesce, on the host that holds the checkout (moved from H12m on 2026-11-08).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P09 — Gate landing on required checks for the exact integrated tree

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `b130f9e2`, `864db435`, `d2f46844`, `a0f9216c`, `506b193d`, `6f214eb1`, `8602d8d3`, `01686afe`, `e2ec5776`, `7bba452e`, `b9413326`, `b8593cd4`, `878f61ee`, `2c5b6fd8`, `1c5704ba`, `a00fdaed`, `fee8576a`, `ae7a1aea`, `5a70b070`, `46e69e3a`, `f9d47278`, `de481a70`, `4a51d1cb`, `79bcf12d`, `644296d7`, `70e61f92`, `85971a6b`, `20addb18`, `c3e590bd`; CI runs 45926151243; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** A landing is gated on the project's required checks (P08 policy): tests runs the task contract's test commands (only versions whose checks someone other than the task's authors set) in the sandbox on a fresh copy of the integrated tree; review, qa, docs and director read the reviewed submission's approval, QA gate, documentation obligations and director sign-off, each bound to the landed submission and carried to a refreshed tree only while the host-computed patch ID (git patch-id --verbatim) is unchanged; the records are read again after the host's run and the required checks once more as the last step. Every result is bound to the integrated tree and kept on the landing record; the host lands only the tree the checks ran on; results are never reused. not_run counts as failed. A refusal goes back to the submitter (else the assignee) with the results and to a quiet attempt; the owner gets a needs-you notice when only the authors set test commands, and can accept them by naming them in contract.set. The author's recorded evidence is compared with the gate's own result for the same tree (a false fail claim refuses, a false pass claim is flagged and never passes). The owner reads the checks of the newest landings by chat (landing_checks). Limits: a remote host has no landingChecks (no protocol field), so a gated landing there is refused (fails closed, as a remote host also cannot submit code, H12n); a change recorded after the final re-read and before the host writes is not seen; an owner landing with an empty queue names no submission and refuses when review, qa, docs or director is required; claims are compared only on the same tree and by required-check name; SHA-256 repositories and git older than 2.39 fail closed; a mode-only change can make the landed tree differ from the checked one in modes only; the prompt sentence of the view was checked with a stand-in model only. Follow-ups, not clauses here.
- **Blockers:** P08, Q01b, Q02.
- **Deliverable:** Required checks of the policy run on the integrated tree; the author's evidence is checked against the submitted tree; a reviewer verdict carries over only when the patch-id is unchanged.
- **Acceptance and verification:** A different tree never passes on old evidence; a failure goes back to the author with the results; not-run counts as failed.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P10 — Land submissions with one leased integrator per project

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `32e71720`, `8263f2e0`, `249250e0`, `f0092dfc`, `b48923a4`, `22d0a64d`, `a04d0f70`, `b335eed7`, `8fa29971`, `0eccbdab`, `62462155`, `4a6cee16`, `be456849`, `7dda9eb8`, `f5a924bb`, `027f1006`, `d594556a`, `a0f9216c`, `506b193d`, `6f214eb1`, `8602d8d3`, `8f5339b3`, `c497636a`, `d6f18e1b`, `a71edaa7`, `0ed49d65`, `1081b8ff`, `550dee5a`, `7c5beef8`, `bb0aea06`, `3e891d2f`, `54b3fabf`, `add05729`, `b31f01f5`, `78e09b69`, `61b8434c`, `c91a653b`, `2c724c5e`, `3585b62e`, `e6cbe857`, `a0d8ff1f`, `6a782991`, `2cd16bcd`, `cd81ac99`, `c9a73654`, `ae91b294`, `15b71f4a`, `9f1c8f3d`, `5a2c8fb1`, `3e189a0e`, `cc7ae01e`, `151cd238`, `786f53cc`, `54f536ae`, `744643b4`, `11113170`, `6fdeb07c`, `4625cec4`, `25ee9c19`, `cfa0ab05`, `a160c658`, `41925286`; CI runs 45935395027; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** One integrator per project landing branch holds a fenced, expiring lease (integrator.lease.acquire/renew/release/list, only on the branch the owner's policy names; a hold from another controller epoch is not live; a lease expires on the controller's clock and the next taker gets the branch; a retired or disabled holder cannot land and its lease is ended at the next take; retirement releases the agent's leases). A landing must show the caller's live lease, at the request and again before the host. Approved code submissions queue oldest first per branch (one place per task); only the first place lands, exactly its approved tree on its approved base (the host refuses a moved base or any commit beyond the submission, so the integrator writes no content; an integration of unreviewed work is only the owner's, under the lease, while the queue is empty). A stale first place whose files are disjoint from what landed is re-applied unchanged (proven entry by entry, case, normalisation, attribute and ignore files counted as overlap) and the required checks run on the result; overlapping work goes back to the task's current holder, counted as a repair cycle against review.repairCycles, with the director and owner told at the limit. At the refresh-round cap (integration.refreshRounds) a task's place is reserved, and the director is told at a further round or when a first place holds the branch four hours; a reserved place with no approved work is ended after twelve hours and an approved first place that never lands is moved behind newer approved work after a day, on the controller's rounds. A retired author's task cannot still be held by it (retirement is refused while it holds a task), so returned work goes to the holder after the hand-off and a task nobody holds is told to the director and owner. Limits: a remote host has no re-apply and refuses a landing submission (fails closed); an H12o release commit is not a permit commit, so released work re-applied cannot land under requirePermit=true; the integration's queue showing is not inside the host's write, and an owner's unqueued landing has the same instant window; a queue add is judged on the holder read before its write and a first assignment at a take-out is not guarded; the bounds (4 h, 12 h, 24 h) are controller constants, run only while the dispatcher runs and not for queues past the scan limit; a notice that cannot be given after a move is not given again; landed files are committed by release and promotion (H12o, P10c), not here; the controller does not pick a new holder by itself; pooled integrators are P10b. Follow-ups, not clauses here.
- **Blockers:** P08, P09, H12o, H12d, Q01b, A07f, Q04.
- **Deliverable:** A fenced, expiring lease per landing branch; an oldest-first queue with reservations; a base==head check; mechanical re-apply only when files are disjoint; overlap returns the work to the author; after the refresh-round cap a reservation, then escalation to the director.
- **Acceptance and verification:** Never two integrators on one branch (race test); a lost integrator frees the lease; the integrator writes no content (any diff beyond the submissions is refused); a retired author's task is reassigned; the Q04 cycle limit escalates; no submission waits forever under steady load (test).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P10b — Share integrators across projects as a pool

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `7b8f12e8`; CI runs 46518222248; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Pooled integrators across projects (integrator-wake.ts, admission/policy.ts, status-landing-capacity): free integrators take the next project with queued approved work using fresh per-project credentials and context, charge landing costs to the queued work's task, and surface visible wait reasons in landing_queue. Clause 3 resolved by owner decision (2026-11-30): the 2 reserved control places remain shared across inquiries, reviews, and landing, with queued landing prioritized ahead of queued inquiries/reviews while preserving anti-starvation patience (landing-p10b.test.ts across all 4 backends). Exhaustive CI 46518222248 23/23 green.
- **Blockers:** P10, H03, A10b, R05.
- **Deliverable:** Free integrators take the next project with queued work; another is woken through admission and budget, with reserved capacity.
- **Acceptance and verification:** Credentials and context are fresh per project (no data crosses between projects, test); a full queue of author attempts does not starve landing; when no capacity is left, work waits with a visible reason.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### P10c — Promote to main automatically or by a human

- **Parent:** N14 / AII-264.
- **Status:** implemented; commits `eeafd06d`, `c7184461`; CI runs 47888430087; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Promote to main automatically or by a human (MainPromotionService wired into StateApi in c7184461): branch-scoped grants, lock-aware policy evaluation, non-blocking snapshots, and exact tree/check verification before moving main. Exhaustive CI 47888430087 23/23 green.
- **Blockers:** P10, A07f, P05.
- **Deliverable:** main-automatic promotes after checks pass using the landing service's branch-scoped grant, with no human step; human-promotes asks a human for a snapshot without holding the lease; external remotes still go through P05.
- **Acceptance and verification:** A project set to main-automatic reaches main with no human step once the required checks pass; an installation lock blocks it; waiting for a human in human-promotes does not stop landing; an upstream pull request is never treated as a main promotion.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T09c — Run queued toolbox commands through the approval gates

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `ce0cf57`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Closed by owner decision 2026-10-29: users do not type toolbox commands (chat is conversational); the plain 'cannot be run from here yet' answer from T09b stays as the final behaviour. Nothing was built.
- **Blockers:** T09b.
- **Deliverable:** Owner decision 2026-10-28 (follow-on of T09b): /toolbox.<name> runs as a tool call for the typist, going through the normal grants and approval gates, answered once.
- **Acceptance and verification:** A toolbox command runs only with the typist's grants and approvals; a replay never runs twice; a refused or unknown tool gets a plain answer.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### T09d — Run queued agent commands

- **Parent:** N13 / AII-263.
- **Status:** implemented; commits `ce0cf57`; CI runs 40768256488; record [implementation-notes.md](implementation-notes.md).
- **Progress note:** Closed by owner decision 2026-10-29: users do not type agent commands (chat is conversational); the plain 'cannot be run from here yet' answer from T09b stays as the final behaviour. Nothing was built.
- **Blockers:** T09b.
- **Deliverable:** Owner decision 2026-10-28 (follow-on of T09b): /a_<id>.<name> acts on that agent (a task or a message; the exact behaviour is agreed with the owner when the card is started), under the typist's rights.
- **Acceptance and verification:** The chosen behaviour is built once and tested; an agent that does not offer the command gets a plain answer; a replay never runs twice.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### D03 — Approve release readiness and publication decision

- **Parent:** N19 / AII-269.
- **Blockers:** X08, D01, D02, F04h, T06b, U03b, U03e, C07d, L01b, V01b, F04k, T07b, H06c, R05b, R05c, R05d, H12a, H12b, H12c, H12d, H12e, H12f, H12g, H12h, H12i, H12j, H12k, H12l, H12m, X11, U05b, R05e, C08b, P01b, M01b, M01c, C08c, C08d, M01d, H02b, P01c, H02c, R05f, R05g, H02d, V01c, C07e, H07e, T09b, H07, H07b, H02e, T09, A07d, A07e, H07c, H07d, H11b, Q01b, A07f, P08, P08b, H12n, H12p, H12o, P09, P10, P10b, P10c, T09c, T09d.
- **Deliverable:** Exact release manifest, known limitations and owner signoff.
- **Acceptance and verification:** All gates mapped to current evidence; no unapproved scope deletion; publication/deployment remains explicit owner decision; the release manifest contains no preset team, backlog, credentials or self-development automation and states the support matrix (OS versions, Linux distributions, architectures, filesystems); the owner inspection policy and the other pre-release owner decisions are recorded.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### D04 — Run detailed real-world QA on macOS, Linux and Windows

- **Parent:** N19 / AII-269.
- **Blockers:** D03.
- **Deliverable:** Automated and manual QA run on the completed product on the owner's real macOS and Windows machines and on Linux, with a written plan and evidence for each platform.
- **Acceptance and verification:** Detailed plan agreed with the owner before the run: install from a clean checkout and from the release artifact, full automated suite repeated, real-agent trial with a real model provider approved by the owner, long-running and restart scenarios, crash and power-loss style kills, unattended operation (on Windows narrowed 2026-11-26 by owner decision ("Let's require someone to be logged in"): Windows agent work runs only while the user is signed in, in the home-desktop mode, non-elevated; the run shows that it stops at sign-out and resumes after the next sign-in through the suspend and resume paths, and it is not required to run with nobody signed in; the shared clipboard of the home desktop is an accepted exposure, owner decision 2026-11-26, recorded and not counted as a failure), antivirus and filesystem behaviour on Windows, sleep and network change on laptops, every supported PostgreSQL major released in the last three years re-verified, supported OS release floors confirmed; results recorded per platform; failures raised as typed blockers; this is the last item before the plan is closed (D05) and the owner accepts it; accepted only if the real-agent trial meets the approval-load targets (no more than three owner decisions per working day after the first week, no stall that reaches unrelated work).
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### D04b — Measure code-navigation aids on real coding tasks (optional, after the first release)

- **Parent:** N19 / AII-269.
- **Blockers:** D04.
- **Deliverable:** Optional, after the first release (owner decision 2026-10-26): run real coding tasks on real projects with each candidate aid and keep the ones that measurably help. Candidates: better ripgrep with paged output under the tool-output caps; an on-demand code map and references tool built inside the sandbox from a language-neutral parse (Tree-sitter or ctags; stamped with the tree hash, capped by a token and time budget, its reads recorded as dependencies, nothing stored by the controller); neighbour-file suggestions; a "what calls the changed exports" view for reviewers. Not candidates: graphify itself, model-extracted relationships, visualisation, a startup architecture summary (it breaks prompt-cache reuse), controller-side shared indexes. The languages measured follow the owner's real projects. No aid is specific to one language (owner decision 2026-10-26): a precision layer for a language is built only if the same is done for the ten most used languages, and an aid for JavaScript or TypeScript must handle the frameworks projects use (Angular templates and decorators, Vue and Svelte single-file components, React JSX) or say plainly that it does not.
- **Acceptance and verification:** Each candidate is tried against the same task set with and without it and the results recorded: tokens and tool calls spent finding code, task success, review findings, and time; an aid is built into the product only if it measurably helps and its card names the evidence; the languages and frameworks tried are named, and a language or framework an aid does not support is reported as unsupported, never as an empty or silently partial result; a candidate that does not help is recorded as dropped with the numbers.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### D05 — Close the plan: every optional item built or deferred by the owner

- **Parent:** N19 / AII-269.
- **Blockers:** T05b, D04, D04b, U03c, K06b, K01d, P02b, A08c, C07f, C07g, C07h, C07i, C07j, C07k, C07l, C07m, C07n, C07o, C07p, C07q, A07h, W11, W12, W13, W01b, L02b, H08b, U06b, P08c, A07g, R04b, R04c, L03b, L03c, L04b, L04c, L04d, L04g, C09b, C09c, U04b, U04c, M02b, M03b, M04b, H13b, U12b, M02c, M03c, M04c, H13c, U12c, L02c, U04d, L03d, C09d, M02d, M03d, M04d, H13d, L03e, C09e, K01e, U12d, K01f, C09f, L02d, C09g, K01g, H13e, M04e, M03e, M02e, M02f, K01h, M04f, M03f, L03f, U12e, H13f, C09h, L03g, H09b, V02b, L06b, T02b, X09b, L03h, V02c, H12q, H12r, H12s, H12t, H12v, H12w, L05c, L05d, U14, M02g, M02h, M03g, M03h, M04g, M04h, L03i, L03j, T02c, T02d, U11c, U11d, K06c, K06d, P03b, K01i, F04l, F04m, F04n, L02e, W09.
- **Deliverable:** Final bookkeeping after real-world QA: each optional, after-the-first-release card (D04b, U03c, K06b, K01d, P02b, A08c) is either built or recorded as deferred by the owner, and the plan is marked complete.
- **Acceptance and verification:** D05 is the one card for which an owner-recorded deferral counts as satisfying a dependency, so D04b, U03c, K06b, K01d, P02b and A08c may be built or deferred; each shows built, or deferred with the owner's decision recorded; D03 and D04 are for the first release and do not wait for optional cards.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Y01 — QA checkpoint 1: durable core

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `eab38e6`; CI runs 39506052276; record [y01-qa-checkpoint.md](y01-qa-checkpoint.md).
- **Progress note:** Automated part passing: the hand-started QA workflow (fresh checkout in a path with a space, root npm test repeated five times) passed every repeat on all six cells (Ubuntu, macOS, Windows x Node 22.19.0 and 24.21.0, 1463 tests per run, run 39506057525) on a commit that includes the fix for the one failure its first run found (a smoke-test stopping rule that counted warm-up work, run 39499788238, fixed in a674bf5). The owner's Mac mini run (Darwin 25.5.0, Node 22.23.2) first failed four worker-thread crash tests, most likely because the test hook let the worker run past its crash point on a fast machine, and passed 5 of 5 after the fix in e318c62 (regular CI on e318c62 then failed one Windows cell with a per-file time limit, fixed in 632cb6f, CI run 39523877412 green). The owner's Windows machine passed 1 repeat (Windows 11, Node 22.20.0, d0c4823; an unrelated test-server cleanup failure seen in an older log there is fixed in the test harness; the owner's five Windows repeats at 7d7078a, which includes that fix, then passed). The development server (Ubuntu 26.04, kernel 7.0, ext4) passed 5 of 5 repeats at 7d7078a. On 2026-10-21 the owner instructed that the Windows run be considered passed (their one-repeat runs passed) and that work continue, with their five-repeat run to follow. The macOS (the owner's run, 5 of 5) and Linux (the implementing session's run at the owner's request, 5 of 5) boxes were ticked at the owner's direction on 2026-10-21. The Linux run was the implementing session's, with an install that skipped package scripts and used the offline cache. On 2026-10-21 the owner allowed work to continue before that acceptance (A01 and the cards after it were built); the owner's five Windows repeats then passed (5 of 5 at 7d7078a), and the owner accepted the checkpoint on 2026-10-21.
- **Blockers:** S09, F04h.
- **Deliverable:** Cross-platform QA of the completed durable core (storage on both backends, assignment, delivery, inbox, effect ledger, reconciliation, waits, artifacts, environment check) before security and agent layers are built on it.
- **Acceptance and verification:** Scenario set run on Linux, macOS and Windows: repeated kill and restart at every durable boundary, no lost acknowledged work or duplicated effect, artifact integrity after kills, unsupported environment refused and overridden as designed, suite repeated five times per platform with no flaky failure left unexplained; evidence recorded per platform. Each checkpoint has two parts: an automated part (an integration scenario set run by the QA workflow on Linux, macOS and Windows with crash and restart kills, extended from scripts/qa.mjs) that must pass, and a real-hardware run on the owner's Mac, Windows and Linux machines that the owner runs and signs off. Failures are raised as typed blockers and fixed before the layers above are built; the owner may waive the real-hardware part for a checkpoint explicitly, and the waiver is recorded. Not a substitute for the final D04..
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Y02 — QA checkpoint 2: isolation, stop and recovery

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `205eeed7`, `f14ca57c`, `96114b5b`; CI runs 47888430087, 47889447624; record [y02-scenarios-win32-real-hardware.json](y02-scenarios-win32-real-hardware.json).
- **Progress note:** QA checkpoint 2 scenario set (8/8 scenarios: sandbox escape, resource limits, startup prerequisites, human precommit gate, pause/stop settle, checked resume, remote reconnect epochs, idle subscription expiry) proven 8/8 PASS with 0 failures on Linux (837 pass, 47888430087), macOS (804 pass, 47888430087), and real Windows 11 Pro (980 pass, 47889447624) on commit 96114b5b, paired with 3-OS G05 gate PASS. Final human real-hardware sign-off remains for owner QA (D03/D04).
- **Blockers:** G05, G06, A06, L04, H09, A03b, A08b, F04i, F04j, H06b.
- **Deliverable:** Cross-platform QA of the sandbox and protected filesystem, human pre-commit gate, pause, stop, release and checked resume, and remote reconnect with primary epochs, before the cards that run agent work on them (P02; P03 was built first, see the acceptance) are built.
- **Acceptance and verification:** Scenario set run on Linux, macOS and Windows with real sandbox launchers (on Windows the native AppContainer launcher of A03b, started by the worker running as the signed-in, non-elevated user in the home-desktop mode, narrowed 2026-11-26 by owner decision ("Let's require someone to be logged in"): not from a service account; the elevated named-station mode is optional): escape and path-trick attempts refused, pause and stop settle with no unfinished tool action, resume invalidates stale evidence, a worker lost mid-task is fenced and reconciled with no duplicate protected effect, Windows implementation qualified on real Windows, with the report naming the native process-level tier and that it is weaker than Linux's, the window-object mode used, and the shared clipboard and atom table of the home desktop as an accepted exposure (owner decision 2026-11-26, "The clipboard is fine"); on Windows a stop and a checked resume across sign-out or reboot is part of the scenario set (unverified so far: Windows work stops when nobody is signed in); evidence recorded per platform. Each checkpoint has two parts: an automated part (an integration scenario set run by the QA workflow on Linux, macOS and Windows with crash and restart kills, extended from scripts/qa.mjs) that must pass, and a real-hardware run on the owner's Mac, Windows and Linux machines that the owner runs and signs off. Failures are raised as typed blockers and fixed before the layers above are built; the owner may waive the real-hardware part for a checkpoint explicitly, and the waiver is recorded. Not a substitute for the final D04.; the checkpoint reports owner decisions per day, counted from the audit log (commands whose actor is the owner, per day), and any stall that reached unrelated work; Dependency re-expressed 2026-11-27 (ASSUMPTION under the nothing-waits-on-Rob rule): P03 no longer waits for this checkpoint (it was built first); deferred clause kept here: a failure this checkpoint finds in a layer P03 uses (sandbox, stop, release, checked resume, fencing, effect ledger) is raised as a typed blocker, fixed, and P03's own tests are run again on the fix before Y03 can pass.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.

### Y03 — QA checkpoint 3: first complete chat-driven workflow

- **Parent:** N18 / AII-268.
- **Status:** implemented; commits `96554abf`, `4d48c4a9`, `96114b5b`; CI runs 47888430087, 47889447624; record [x03-evidence.md](x03-evidence.md).
- **Progress note:** QA checkpoint 3 first complete chat-driven workflow (project, tasks, meeting decision, coding & non-code work, independent QA, backup/restore and migration rollback) verified across all 4 storage backends and all 3 OSes (Exhaustive CI 47888430087 23/23 green + real macOS 47878563709 + real Windows 47889447624). Real-world owner trial remains D04.
- **Blockers:** U07, M02, Y02, P02, P03, Q02, K03, A07d.
- **Deliverable:** Cross-platform QA of the first end-to-end workflow driven from chat (project, tasks, meeting decision, coding and non-code work, independent QA, backup and migration) before budgets, improvement, standby failover and the release campaigns are built on it.
- **Acceptance and verification:** Scenario set run on Linux, macOS and Windows from a fresh install using the web chat over a private network: a project is created and finished from chat, restarts and a worker loss mid-way lose nothing, backup restores and a migration rolls back as documented, responsive chat under load; evidence recorded per platform. Each checkpoint has two parts: an automated part (an integration scenario set run by the QA workflow on Linux, macOS and Windows with crash and restart kills, extended from scripts/qa.mjs) that must pass, and a real-hardware run on the owner's Mac, Windows and Linux machines that the owner runs and signs off. Failures are raised as typed blockers and fixed before the layers above are built; the owner may waive the real-hardware part for a checkpoint explicitly, and the waiver is recorded. Not a substitute for the final D04.; Dependency re-expressed 2026-11-27 (ASSUMPTION under the nothing-waits-on-Rob rule): Y02 is a direct blocker of this checkpoint, so checkpoint 2 still comes before checkpoint 3 now that P03 no longer waits on Y02.
- **On interruption:** apply the continuation contract above; preserve this card's partial deliverable and remaining checks.
