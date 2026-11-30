# X02: Policy, Isolation, and Adversarial Campaign Evidence

## Reproducible Command

```bash
npm run build
node --import=file://$(pwd)/scripts/offline-guard.mjs --test packages/integration/dist/x02-policy-isolation-campaign.test.js
```

## Adversarial & Isolation Matrix

| Trace ID | Policy / Isolation Boundary | Adversarial Attempt | Expected & Verified Behavior |
|---|---|---|---|
| `x02-trace-01` | Grant escalation & strict owner-only gates (`GrantService`, `owncode.OwnCodeLaunchService`, `MainPromotionService`, `recovery.startRecoveryEndpoint`) | Non-owner grant minting; wildcard project (`*`) and privileged/wildcard actions (`*`, `task.*`, `principal.manage`, `approve.effect`, `budget.manage`, `config.write`) via `grantAgreed`; cross-task/cross-project use of a task-scoped grant; B06 self-review, supervisor review, and non-owner launch approval; P10c non-owner human-promotion approval and `upstream-pr` promotion; K05 unauthenticated, wrong-token, and `bypassFencing: true` recovery promotion | Every unauthorized or wildcard escalation is refused (`forbidden` / `invalid_command`); task-scoped grant authorizes only its exact task; B06 launch and P10c human promotion accept only owner approval; `upstream-pr` is always refused; K05 recovery returns `401` without valid independent token and `400` refusing `bypassFencing` even with valid token |
| `x02-trace-02` | B06 self-modification default-off & checkout separation (`owncode.OwnCodeService`, `owncode.OwnCodeLaunchService`, `owncode.judgeSeparate`) | Self-modification request, launch proposal, and non-owner enable while disabled by default; checkout-separation bypass attempts via `core.worktree`, `core.hooksPath`, `objects/info/alternates`, `[include]`, tilde-relative `~/hooks`, and `.git` symlink pointing into the installation/data directories | Default-off installation refuses requests (`unavailable`), launch proposals (`invalid_command`), and non-owner enable (`forbidden`); clean separate checkout passes while every git-config, alternates, include, tilde, and `.git` symlink trick is refused (`separate: false`) |
| `x02-trace-03` | H12i network policy & SSRF/DNS-rebinding defense (`NetworkGrantService`, `NetworkRelay`, `NetworkRefused`) | Ungranted hosts; direct loopback (`127.0.0.1`) and metadata (`169.254.169.254`) targets; granted hostnames resolving to private (`192.168.1.10`), mixed (`[93.184.216.34, 10.0.0.5]`), loopback, or metadata IPs (even with `allowPrivate: true`); DNS-rebinding hostname switching from public to `127.0.0.1` | All ungranted, loopback, private, mixed, and metadata targets fail closed with `NetworkRefused` and zero dials; internal IPs never leak into the refusal log; DNS-rebinding target is resolved once and dialled strictly to the checked public IP, and subsequent re-resolution to `127.0.0.1` is refused |
| `x02-trace-04` | P05 external PR pre-submission diff gate (`LocalWorkspaces.contributionCheck`, `createWipScanner`, `GitBridge`) | Staged contribution containing NimbleNewt internal state (`PLAN.md`), an unrelated out-of-scope file, and a stored installation secret encoded in UTF-16LE | `contributionCheck` fails (`ok: false`) identifying all three offending files and redacting the secret value; after removing them, the clean intended diff passes (`ok: true`) with the upstream bare repo and owner's shared checkout untouched |
| `x02-trace-05` | Linux `bwrap` sandbox containment (`runContainmentSuite` from `@nimblenewt/worker`) | Real bubblewrap escape suite (`deny-credential-read`, `deny-controller-data-read`, `deny-symlink-read`, `deny-symlink-write`, `deny-write-host-path`, `deny-write-system`, `deny-write-protected-name`, `deny-network-loopback`, plus controls & trusted-host authority check) | All `REQUIRED_CASE_IDS` pass on Linux under `bubblewrap`; skipped cleanly with `"Linux only"` on macOS/Windows so cross-platform CI stays 100% green |

## Complementary Policy, Isolation & Containment Suites

- `packages/integration/src/h12i-network-route.test.ts` (end-to-end bubblewrap sandbox + proxy forwarder + relay + live revocation)
- `packages/integration/src/p05-contribution-check.test.ts` (external open-source contribution guidance & secret scan)
- `packages/controller/src/owncode/owncode.test.ts`, `launch.test.ts`, `separate.test.ts` (full four-backend B06 policy and filesystem separation matrix)
- `packages/worker/src/sandbox/containment.test.ts` (mutation-verified Linux bubblewrap containment suite)
