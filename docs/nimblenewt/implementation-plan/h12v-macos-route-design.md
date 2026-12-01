# Card H12v — macOS Seatbelt Controlled Agent Network Route Design

## 1. Problem Statement

On Linux, NimbleNewt's `bubblewrap` backend unshares the network namespace (`--unshare-all`), giving each sandboxed run a private loopback interface (`127.0.0.1`) that no other process on the host can reach. Under card **H12i**, a proxy forwarder inside the sandbox binds that private loopback and tunnels every connection over the worker channel to the host's `NetworkRelay`, which enforces per-task grants, DNS pinning, SSRF/private-address refusals, connection logging, and live revocation.

On macOS, **Seatbelt (`sandbox-exec`) does not provide a network namespace**. A Seatbelt-confined process shares the host's loopback interface. If the worker or sandbox bound a TCP proxy on `127.0.0.1`, any other process running on the Mac could connect to that loopback port and use the task's network grants. For this reason, card H12i intentionally refused routed tasks on macOS with `SEATBELT_REFUSED_ROUTE` so they wait for a Linux host.

Card **H12v** designs and implements an opt-in, per-run **Unix domain socket network relay** for macOS Seatbelt sandboxes that preserves the exact same H12i grant and relay semantics without exposing any loopback or TCP listener to other processes on the Mac.

---

## 2. Mechanism Overview

```
+-----------------------------------------------------------------------+
| macOS Host (Worker Process — outside Seatbelt)                        |
|                                                                       |
|  H12i NetworkRelay.forAttempt(ctx)  [NetworkPort]                     |
|    - Grant check (task + agent sites), DNS pinning, SSRF/private deny |
|    - Connection log (task, attempt, host, port, outcome, bytes)       |
|    - Live revocation (closes open tunnels immediately)                |
|                       ^                                               |
|                       | NetworkPort.open / closeAll                   |
|  createMacOsNetworkRelay({ runDir, network, authorizePeer })          |
|    - Binds <runDir>/relay.sock (mode 0600, <= 103 bytes sun_path)     |
|    - Verifies per-run 256-bit Bearer/Basic token (timingSafeEqual)    |
|    - Optional LOCAL_PEERPID / process-tree peer check                 |
|    - Strips hop-by-hop headers (incl. Proxy-Authorization)            |
|    - Unlinks socket + closes all tunnels on relay.close()             |
+-----------------------^-----------------------------------------------+
                        | Unix domain socket (AF_UNIX)
                        | Seatbelt allows ONLY this literal path
+-----------------------+-----------------------------------------------+
| Seatbelt-Confined Agent Process                                       |
|  - (deny network*)                                                    |
|  - (allow network-outbound (remote unix-socket                        |
|        (path-literal (param "RELAY_SOCK"))))                          |
|  - Env: NIMBLENEWT_RELAY_SOCKET, NIMBLENEWT_RELAY_TOKEN               |
|  - Client shim: createMacOsRelayClient()                              |
|    (plain HTTP & CONNECT over AF_UNIX with Proxy-Authorization)       |
+-----------------------------------------------------------------------+
```

### Components

1. **Host-side Unix-socket relay (`packages/worker/src/sandbox/macos-network-relay.ts`)**:
   - `createMacOsNetworkRelay(options)` binds an HTTP/CONNECT proxy server on a Unix domain socket inside the agent's own per-run directory (`runDir`, validated as an existing plain directory, never a symlink) with file mode `0600`.
   - Generates a fresh 256-bit cryptographically random per-run bearer token (`randomBytes(32).toString("base64url")`) unless explicitly provided.
   - Accepts standard HTTP proxy `CONNECT host:port` tunnels and plain `http://` requests over the Unix socket.
   - Delegates every authenticated target `(host, port)` to the exact same H12i `NetworkPort` (`NetworkRelay.forAttempt(ctx)`), returning `403 Forbidden` with the exact H12i refusal message when `admit` refuses the destination.
   - Strips all hop-by-hop headers — crucially including `Proxy-Authorization` — so the per-run relay token is never forwarded to any upstream destination.
   - On `close()`, calls `network.closeAll()`, destroys all active sockets and tunnels, closes the listener, and unlinks the socket file cleanly.

2. **Client-side transport shim (`createMacOsRelayClient`)**:
   - Reads `NIMBLENEWT_RELAY_SOCKET` and `NIMBLENEWT_RELAY_TOKEN` from the sandboxed process environment.
   - Connects directly over the Unix domain socket (requiring no TCP or loopback access at all inside Seatbelt) and attaches `Proxy-Authorization: Bearer <token>` on every `request()` and `connect()` call.
   - Also provides `httpAgent()` for Node HTTP clients.

3. **Seatbelt backend integration (`packages/worker/src/sandbox/seatbelt.ts`)**:
   - **Default behavior preserved (H12i):** When `seatbeltBackend()` is created *without* `networkRelay`, `privateNetwork` remains unset and `routeRefusal` remains `SEATBELT_REFUSED_ROUTE`. Both `SandboxLauncher` and `seatbeltBackend().plan()` refuse any recipe carrying `route` in plain words.
   - **Opt-in H12v route:** When `seatbeltBackend({ networkRelay: relay.seatbeltConfig })` is explicitly configured:
     - `privateNetwork` is `true`, allowing `SandboxLauncher` to accept routed recipes.
     - For routed recipes (`recipe.route !== undefined`), `plan()` passes `-D RELAY_SOCK=<socketPath>`, injects `NIMBLENEWT_RELAY_SOCKET` and `NIMBLENEWT_RELAY_TOKEN` into the confined process's environment, and emits the single literal-path allow rule in the profile.
     - For unrouted recipes (`recipe.route === undefined`), no allow rule and no relay environment variables are emitted (least privilege).

---

## 3. Why No Other Process on the Mac Can Use the Route

Defense-in-depth across four independent layers ensures that neither other users nor other processes running as the *same user* outside the sandbox can use a task's network route:

1. **No TCP or loopback exposure:**
   - The relay listens exclusively on an `AF_UNIX` domain socket, never on `127.0.0.1`, `::1`, or any network interface.
2. **Filesystem ownership and permissions (`0700` directory, `0600` socket):**
   - The socket is placed inside the agent's private per-run directory and immediately `chmod`ed to `0600`. Other OS users on the Mac cannot traverse the directory or connect to the socket. Symlinks at either the directory or socket path are refused.
3. **Per-run 256-bit cryptographic bearer token (same-user isolation):**
   - On macOS, another unconfined process running as the *same* local user could otherwise open a `0600` socket owned by that user.
   - To close this gap, every request over the Unix socket MUST include `Proxy-Authorization: Bearer <token>` (or `Basic` carrying the token), verified in constant time (`crypto.timingSafeEqual`).
   - The token is generated fresh per run in memory and passed *only* into the sandboxed child's environment (`NIMBLENEWT_RELAY_TOKEN`), never written to disk and never shared across runs. Any same-user process outside the sandbox lacks the token and is immediately refused with `407 Proxy Authentication Required` before `NetworkPort.open` is ever invoked.
4. **Optional kernel peer-PID / process-tree authorization (`authorizePeer` / `createProcessTreeAuthorizer`):**
   - The relay accepts an `authorizePeer(socket)` hook and provides `createProcessTreeAuthorizer({ rootPid, getPeerPid, descendants })` so deployments with a `LOCAL_PEERPID` (`SOL_LOCAL`) lookup can additionally require that the connecting peer's PID is the Seatbelt-confined root process or one of its live descendants. Any outside process is refused with `403 Forbidden`.
5. **Ephemeral lifecycle:**
   - As soon as the run ends (normal exit, timeout, kill, or error), `relay.close()` terminates all open tunnels via `network.closeAll()`, closes the server, and unlinks the socket file so the route ceases to exist.

---

## 4. What the Seatbelt Profile Allows

The Seatbelt profile remains deny-by-default (`(version 1)` / `(deny default)`). All host paths — including the relay socket path — are passed via `-D` parameters and referenced with `(param ...)`, never interpolated into the SBPL text, so no path can alter or inject profile rules.

For a routed recipe with an explicit H12v Unix-socket relay configured, the network section of the profile is:

```scheme
(deny network*)
(allow network-outbound (remote unix-socket (path-literal (param "RELAY_SOCK"))))
```

Because Seatbelt SBPL evaluates rules with **last-match-wins** semantics:
- `(deny network*)` denies all TCP, UDP, IPv4, IPv6, host loopback (`127.0.0.1` / `::1`), inbound listening, and all other Unix sockets.
- The single trailing `(allow network-outbound (remote unix-socket (path-literal (param "RELAY_SOCK"))))` rule permits **only** outbound `connect(2)` calls to the exact literal path of this run's Unix socket.
- No wildcard, subpath, or TCP/loopback exception is ever granted.
- When `recipe.route` is absent (or when no `networkRelay` is configured), only `(deny network*)` is emitted.

---

## 5. Verification

- Unit & integration tests in `packages/worker/src/sandbox/macos-network-relay.test.ts` (offline-safe, cross-platform, plus a real `sandbox-exec` test gated to `process.platform === "darwin"`):
  - Granted `http://` and `CONNECT` destinations succeed through the Unix-socket relay and strip `Proxy-Authorization` before upstream.
  - Ungranted hosts/ports, loopback (`127.0.0.1`), and link-local/metadata (`169.254.169.254`) are refused with `403` and the exact H12i refusal message and log record.
  - Live grant revocation closes an open tunnel immediately and refuses subsequent attempts.
  - Unauthorized peers (missing token, wrong token, or peer outside the sandbox process tree) are refused (`407` / `403`) without invoking `NetworkPort.open`.
  - Socket is created with mode `0600` and removed cleanly on `relay.close()`.
  - `seatbeltBackend()` without `networkRelay` still refuses routed recipes with `SEATBELT_REFUSED_ROUTE`; with `networkRelay`, it allows only the parameterized `RELAY_SOCK` literal path.
