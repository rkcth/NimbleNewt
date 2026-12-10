# D04 Linux Live-Model Trial, Crash Recovery & Clean Uninstall Evidence

- **Commit:** `c4024c82` (`c4024c82e8a8f980a968f1f081cc0af92adfb78a`)
- **Date (UTC):** `2026-12-10`
- **Host:** Linux x64, `ext4` filesystem (`/var/tmp`, zero `--allow-unsupported-environment` overrides), Node.js `v22.23.0`
- **Approved Model Provider:** Radiance Omni (`http://127.0.0.1:8002/v1`, `kind: "radiance"`, `"control_vector": "auto"`) serving `qwen4-35b-a3b-iq4r-v4`

## 1. Packaged K02 Controller Install, `SIGKILL` Crash Recovery & Graceful `SIGTERM`

| Check | Result | Details |
| --- | --- | --- |
| Self-contained K02 build (`npm run package:controller`) | **PASS** | Candidate `rcn-a1073e5d2f28de9697c69c4e`, `826` files, zero symlinks/tests/dotfiles/credentials |
| Manifest & digest integrity (`verifyReleaseDirectory`) | **PASS** | `0` verification problems |
| Clean `ext4` boot via `scripts/nimblenewt-launcher.mjs` | **PASS** | Booted `pid 180116`, working directory inside release folder, zero unsupported-environment flags |
| Abrupt `SIGKILL` mid-flight recovery | **PASS** | After confirming initial release, `SIGKILL` to `pid 180116` automatically restarted clean `pid 180212` |
| Graceful `SIGTERM` shutdown | **PASS** | Launcher exited cleanly with code `0` |

## 2. Live-Model Multi-Turn Owner Chat & Workflow Trial (`qwen4-35b-a3b-iq4r-v4`)

Configured through `launch()` with primary + backup routes (`primary/qwen4-35b-a3b-iq4r-v4`, `backup/qwen4-35b-a3b-iq4r-v4`, `kind: "radiance"`), credential stored only in protected-file secret store (never in config or logs):

- **HTTP calls to Radiance Omni:** `9 / 9` returned `200 OK`, all `9 / 9` sent `"control_vector": "auto"`.
- **KV prefix-cache hits:** `5 / 9` calls hit Radiance prefix cache (`prompt_tokens_details.cached_tokens > 0`).
- **Chat turns exercised via `controller.chat.submit`:**
  1. `"List all projects."` -> `asked` (offered specific overview / attention views).
  2. `"Create a new project called Alpha QA for testing release workflows."` -> `asked` (correctly prompted for landing mode before mutation: *"How should finished work land on this project? I suggest human-promotes."*).
  3. `"List all projects."` -> `asked` (offered specific project / overview views).
  4. `"Show the current approval policy."` -> `answered` (cited live controller records: `[approval-load main]`, 0 owner asks / 0 agent asks in last 7 days).
- **Multi-step State API lifecycle verified on live SQLite controller:** `project.create` (`Alpha QA`) -> `agent.create` (`qa-worker`) -> `task.create` (`Verify D04 workflow`) -> `task.transition` (`proposed` -> `ready`).

## 3. Audit Log Export & `scripts/y02-checkpoint.mjs owner-load`

- **SQLite audit records exported:** `20`
- **Command:** `node scripts/y02-checkpoint.mjs owner-load --audit <audit.jsonl> --out <owner-load.json> --days 7`
- **Output:** `owner decisions 2026-12-04..2026-12-10: 14 in 7 days (most in a day 14, average 2); stalls 0, of which 0 reached unrelated work`

| D04 Acceptance Metric | Target | Measured | Verdict |
| --- | --- | --- | --- |
| Average owner decisions per day | `<= 3` | **`2`** | **PASS** |
| Stalls reaching unrelated work | `0` | **`0`** | **PASS** |
| Total stalls | `0` | **`0`** | **PASS** |

## 4. Clean Uninstall Verification

- Removed release root, controller data directory, and live-trial data directory; verified `0` stray files and `0` leftover processes.
