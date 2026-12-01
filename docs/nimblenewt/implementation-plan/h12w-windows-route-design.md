# Card H12w — Native Windows AppContainer SID-Restricted Named-Pipe Network Route Design

## 1. Problem Statement

On Linux, NimbleNewt's `bubblewrap` backend unshares the network namespace (`--unshare-all`), giving each sandboxed run a private loopback interface (`127.0.0.1`) that no other process on the host can reach. Under card **H12i**, a proxy forwarder inside the sandbox binds that private loopback and tunnels every connection over the worker channel to the host's `NetworkRelay`, which enforces per-task grants, DNS pinning, SSRF/private-address refusals, connection logging, and live revocation.

On Windows, the native **AppContainer / LPAC** backend (card **A03b**) runs each confined task with:
- **Zero network capabilities** (`LPAC_CAPABILITIES = ["registryRead", "lpacCom"]` for LPAC, or no capabilities for plain AppContainer; never `internetClient` or `privateNetworkClientServer`), and
- **Zero loopback exemption** (no `CheckNetIsolation` exemption is ever added).

Adding a loopback exemption would expose the host's loopback interface to the container and expose any loopback proxy to other processes on the machine. For this reason, card H12i intentionally refused routed tasks on Windows with `REFUSED_ROUTE` so they wait for a Linux host.

Card **H12w** (owner-approved Decision 3c = Option B for v1) designs and implements an opt-in, per-run **SID-restricted Windows named-pipe relay** (`\\.\pipe\nimblenewt-relay-<runId>-<random>`) that gives AppContainer-confined tasks the exact same H12i controlled network route while keeping **zero network capability** and **zero loopback exemption**.

---

## 2. Mechanism Overview

```
+-------------------------------------------------------------------------+
| Windows Host (Worker Process — outside AppContainer)                    |
|                                                                         |
|  H12i NetworkRelay.forAttempt(ctx)  [NetworkPort]                       |
|    - Grant check (task + agent sites), DNS pinning, SSRF/private deny   |
|    - Connection log (task, attempt, host, port, outcome, bytes)         |
|    - Live revocation (closes open tunnels immediately)                  |
|                       ^                                                 |
|                       | NetworkPort.open / closeAll                     |
|  createWindowsNetworkRelay({ runId, appContainerSid, ownerSid, ... })   |
|    - Binds \\.\pipe\nimblenewt-relay-<runId>-<random>                   |
|    - Protected DACL (D:P): ONLY <ownerSid> (GA) + <appContainerSid>     |
|      (GRGW); Mandatory Label S:(ML;;NW;;;LW) for Low-IL AppContainer    |
|    - Verifies per-run 256-bit Bearer/Basic token (timingSafeEqual)      |
|    - Optional peer authorizer (e.g. GetNamedPipeClientProcessId / SID)  |
|    - Strips hop-by-hop headers (incl. Proxy-Authorization)              |
|    - Closes pipe + all open tunnels on relay.close() / backend.release()|
+-----------------------^-------------------------------------------------+
                        | Windows Named Pipe (\\.\pipe\nimblenewt-relay-...)
                        | Protected DACL grants ONLY this run's AppContainer SID
+-----------------------+-------------------------------------------------+
| Windows AppContainer / LPAC Process (Per-Run Profile NimbleNewtRun-<hex>)|
|  - Network capabilities: NONE (no internetClient / privateNetwork)      |
|  - Loopback exemption: FALSE (never exempted)                           |
|  - Env: NIMBLENEWT_RELAY_PIPE, NIMBLENEWT_RELAY_TOKEN                   |
|  - Client shim: createWindowsRelayClient()                              |
|    (plain HTTP & CONNECT over named pipe with Proxy-Authorization)      |
+-------------------------------------------------------------------------+
```

### Components

1. **Host-side SID-restricted named-pipe relay (`packages/worker/src/sandbox/windows-network-relay.ts`)**:
   - `createWindowsNetworkRelay(options)` binds an HTTP/CONNECT proxy server on a per-run Windows named pipe `\\.\pipe\nimblenewt-relay-<runId>-<random>` (where `<random>` is 64 bits of cryptographic randomness).
   - Validates `appContainerSid` as a strict per-run AppContainer profile SID (`S-1-15-2-<u32>-<u32>-<u32>-<u32>-<u32>-<u32>-<u32>`, 7 sub-authorities — never broad SIDs such as `S-1-15-2-1` `ALL APPLICATION PACKAGES` or `S-1-15-2-2` `ALL RESTRICTED APPLICATION PACKAGES`).
   - Builds and applies a **protected Windows SDDL security descriptor** (`buildWindowsPipeSddl` / `applyWindowsPipeSecurity`):
     ```
     D:P(A;;GA;;;<ownerSid>)(A;;GRGW;;;<appContainerSid>)S:(ML;;NW;;;LW)
     ```
     - `D:P` — Protected DACL: blocks inherited ACEs; no `Everyone` (`S-1-1-0`), no `Authenticated Users` (`S-1-5-11`), no `Users` (`S-1-5-32-545`), no `ALL APPLICATION PACKAGES` (`S-1-15-2-1`), no `ALL RESTRICTED APPLICATION PACKAGES` (`S-1-15-2-2`).
     - `(A;;GA;;;<ownerSid>)` (or `OW` when omitted) — Generic All for the host worker/controller process owner so it can manage and close the pipe.
     - `(A;;GRGW;;;<appContainerSid>)` — Generic Read + Generic Write ONLY for this specific run's AppContainer SID. Every other AppContainer run has a distinct per-run profile (`NimbleNewtRun-<64-bit-hex>`) and therefore a distinct SID, so it receives `ACCESS_DENIED`.
     - `S:(ML;;NW;;;LW)` — Mandatory Integrity Label set to Low (`S-1-16-4096`) with `NO_WRITE_UP` so the Low-integrity AppContainer token matching `<appContainerSid>` can open the pipe for read/write while Mandatory Integrity Control remains enforced.
   - Generates a fresh 256-bit cryptographically random per-run bearer token (`randomBytes(32).toString("base64url")`) unless explicitly provided, verified on every request with `crypto.timingSafeEqual`.
   - Delegates every authenticated target `(host, port)` to the exact same H12i `NetworkPort` (`NetworkRelay.forAttempt(ctx)`), returning `403 Forbidden` with the exact H12i refusal message when `admit` refuses the destination.
   - Strips all hop-by-hop headers — crucially including `Proxy-Authorization` — so the per-run relay token never leaks to any upstream destination.
   - On `close()`, calls `network.closeAll()`, destroys all active sockets and tunnels, and closes the named-pipe listener cleanly (idempotent).

2. **In-container client shim / forwarder (`createWindowsRelayClient`)**:
   - Reads `NIMBLENEWT_RELAY_PIPE` and `NIMBLENEWT_RELAY_TOKEN` from the AppContainer process environment.
   - Connects directly to the Windows named pipe (`\\.\pipe\nimblenewt-relay-...`) via Node's `http.request({ socketPath: pipePath })` — requiring **no network capability** and **no loopback exemption** — and attaches `Proxy-Authorization: Bearer <token>` on every `request()` and `connect()` call.
   - Also provides `httpAgent()` for standard Node HTTP clients.

3. **A03b Windows AppContainer backend integration (`packages/worker/src/sandbox/windows-native.ts`, `packages/worker/src/sandbox/windows-native-plan.ts`)**:
   - **Default behavior preserved (H12i):** When `windowsNativeBackend()` is created *without* `networkRelay`, `privateNetwork` remains unset and `routeRefusal` remains `REFUSED_ROUTE`. Both `SandboxLauncher` and `windowsNativeBackend().plan()` / `checkNativeRecipe()` refuse any recipe carrying `route` in plain words.
   - **Opt-in H12w route:** When `windowsNativeBackend({ ..., networkRelay })` is explicitly configured:
     - `privateNetwork` is `true`, allowing `SandboxLauncher` to accept routed recipes.
     - For routed recipes (`recipe.route !== undefined`), `plan()` passes `NIMBLENEWT_RELAY_PIPE` and `NIMBLENEWT_RELAY_TOKEN` in the container's environment (set last so nothing in `recipe.env` can override them).
     - For unrouted recipes (`recipe.route === undefined`), no relay environment variables are injected (least privilege).
     - The container launch arguments keep **zero network capability** (`LPAC_CAPABILITIES` unchanged, no `internetClient`) and **zero loopback exemption**.
     - `auditDetails()` records `networkCapability: "none"`, `loopbackExemption: "false"`, and `networkRelay: "named-pipe (SID-restricted DACL + per-run bearer token)"` directly in every `LaunchRecord.backendDetails`.
     - `release()` invokes `networkRelay.close("run ended")` when the run ends or is stopped, ensuring the named pipe is closed cleanly.

---

## 3. Why No Other Process or Container Can Use the Route

Defense-in-depth across five independent layers ensures that neither other users, nor other AppContainer runs, nor unconfined same-user processes outside the container can use a task's network route:

1. **Zero network capability & zero loopback exemption:**
   - The AppContainer token holds no network capability and no loopback exemption; direct TCP/UDP/loopback connections from inside the container are blocked by the Windows kernel.
2. **Protected per-run AppContainer SID DACL (`D:P`):**
   - Each A03b run uses its own ephemeral AppContainer profile (`NimbleNewtRun-<64-bit-hex>`) with a unique SID (`S-1-15-2-...`).
   - The pipe's protected DACL grants `GRGW` ONLY to that run's SID and `GA` to the host worker owner, explicitly omitting `Everyone`, `Authenticated Users`, `Users`, `ALL APPLICATION PACKAGES`, and `ALL RESTRICTED APPLICATION PACKAGES`.
   - Any other OS user or any other AppContainer run receives `ACCESS_DENIED` from the Windows kernel before a connection is accepted.
3. **Per-run 256-bit cryptographic bearer token (same-user defense-in-depth):**
   - Because the host worker process runs as the signed-in user (home-desktop mode), another unconfined process of the same user holds the owner SID.
   - Every HTTP / `CONNECT` request over the named pipe MUST present `Proxy-Authorization: Bearer <token>` (or `Basic` carrying the token), verified in constant time (`crypto.timingSafeEqual`).
   - The token is generated fresh per run in memory and passed *only* into that AppContainer's environment (`NIMBLENEWT_RELAY_TOKEN`), never written to disk and never shared across runs. Any same-user process outside the container lacks the token and is immediately refused with `407 Proxy Authentication Required` before `NetworkPort.open` is ever called.
4. **Optional peer authorizer (`authorizePeer`):**
   - The relay accepts an `authorizePeer(socket)` hook (e.g. verifying the connecting client PID/token via `GetNamedPipeClientProcessId` against the launched container process tree) that refuses unauthorized peers with `403 Forbidden`.
5. **Ephemeral lifecycle:**
   - When the run ends or is stopped, `backend.release()` / `relay.close()` calls `network.closeAll()`, destroys all active tunnels and client sockets, and closes the named-pipe server so the pipe ceases to exist immediately.

---

## 4. Verification

- Cross-platform offline-safe unit & integration tests in `packages/worker/src/sandbox/windows-network-relay.test.ts` (runs on Linux, macOS, and Windows CI):
  - SDDL/ACL builder validation: generates exact `D:P(A;;GA;;;<ownerSid>)(A;;GRGW;;;<appContainerSid>)S:(ML;;NW;;;LW)` descriptor; rejects broad SIDs (`S-1-1-0`, `S-1-5-11`, `S-1-5-32-545`, `S-1-15-2-1`, `S-1-15-2-2`) and malformed SIDs.
  - Granted `http://` and `CONNECT` destinations succeed through the relay and strip `Proxy-Authorization` before upstream.
  - Ungranted hosts/ports, loopback (`127.0.0.1`), and link-local/metadata (`169.254.169.254`) are refused with `403` and the exact H12i refusal message and log record.
  - Live grant revocation closes an open tunnel immediately and refuses subsequent attempts.
  - Unauthorized callers (missing token, wrong token, or rejected peer / other AppContainer SID) are refused (`407` / `403`) without invoking `NetworkPort.open`.
  - `windowsNativeBackend()` without `networkRelay` still refuses routed recipes with `REFUSED_ROUTE`; with `networkRelay`, it accepts routed recipes, passes `NIMBLENEWT_RELAY_PIPE` and `NIMBLENEWT_RELAY_TOKEN`, keeps zero network capability and loopback exemption = false (recorded in `LaunchRecord.backendDetails`), omits relay env on unrouted recipes, and closes the pipe on `release()`.
- Real Windows AppContainer end-to-end test in `packages/worker/src/sandbox/windows-network-relay.test.ts` gated with `{ skip: process.platform !== "win32" ? "Windows only" : false }` (and skipping cleanly on elevated/CI runners where non-elevated AppContainer isn't available, while running in full on real non-elevated Windows 11).
