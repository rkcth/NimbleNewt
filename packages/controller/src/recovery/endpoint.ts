import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { ControllerStorage } from "../storage/types.js";
import type { BlobCheck } from "./assess.js";
import { ControllerPromotionRefused, promoteController, readControllerAuthority, type ControllerPromotionResult } from "./controller.js";

/**
 * Authenticated external recovery endpoint & offline recovery chat (card K05):
 *
 * - Runs completely independently of the primary controller and any model server.
 * - Uses an independent recovery login token (`tokenSha256` checked in constant time via
 *   `timingSafeEqual`), never relying on the primary controller's session or principal service.
 * - Exposes:
 *   - `GET /recovery/status` — reports current fenced lease epoch/holder and controller authority state.
 *   - `POST /recovery/promote` — invokes `promoteController` with strict fencing (any `bypassFencing`
 *     flag is refused; owner consent cannot bypass fencing).
 *   - `POST /recovery/chat` — deterministic typed-order recovery chat (`status`, `promote <successor> <reason>`)
 *     that works even when the primary controller AND every model server are unavailable.
 */
export interface RecoveryEndpointOptions {
  readonly storage: ControllerStorage;
  readonly manifestDirectory: string;
  readonly blobs: BlobCheck;
  /** Lower-case 64-hex SHA-256 of the independent recovery login secret. */
  readonly tokenSha256: string;
  readonly host?: string;
  readonly port?: number;
  readonly now?: () => Date;
}

export interface RecoveryEndpointHandle {
  readonly server: Server;
  readonly url: string;
  readonly close: () => Promise<void>;
}

const MAX_BODY_BYTES = 16 * 1024;
const SHA256_HEX = /^[0-9a-f]{64}$/;

export function hashRecoveryToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function verifyToken(authHeader: string | undefined, expectedHex: string): boolean {
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) return false;
  const presented = authHeader.slice("Bearer ".length).trim();
  if (presented === "") return false;
  const actual = Buffer.from(hashRecoveryToken(presented), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) throw new Error("request body too large");
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(payload);
}

async function statusPayload(storage: ControllerStorage): Promise<{
  readonly epoch: number;
  readonly holder: string | null;
  readonly authority: unknown;
}> {
  const epoch = await storage.currentEpoch();
  const authority = await readControllerAuthority(storage);
  return {
    epoch,
    holder: authority !== undefined && authority !== "unreadable" ? authority.successor : null,
    authority: authority ?? null,
  };
}

/**
 * Pure request handler for the K05 external recovery endpoint.
 * Always enforces independent recovery login before reading state or promoting.
 */
export async function handleRecoveryHttp(
  options: RecoveryEndpointOptions,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (!verifyToken(req.headers.authorization, options.tokenSha256)) {
    sendJson(res, 401, { ok: false, error: "unauthorized: valid independent recovery token required" });
    return;
  }

  const url = (req.url ?? "/").split("?")[0]!;
  const method = (req.method ?? "GET").toUpperCase();

  if (method === "GET" && url === "/recovery/status") {
    const st = await statusPayload(options.storage);
    sendJson(res, 200, { ok: true, ...st });
    return;
  }

  if (method === "POST" && url === "/recovery/promote") {
    let parsed: Record<string, unknown>;
    try {
      const raw = await readBody(req);
      const val = JSON.parse(raw || "{}");
      if (val === null || typeof val !== "object" || Array.isArray(val)) throw new Error("body must be an object");
      parsed = val as Record<string, unknown>;
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : "invalid JSON" });
      return;
    }
    if (parsed["bypassFencing"] !== undefined || parsed["skipFence"] !== undefined) {
      sendJson(res, 400, { ok: false, error: "fencing cannot be bypassed, even with owner consent" });
      return;
    }
    const successor = typeof parsed["successor"] === "string" ? parsed["successor"] : "";
    const reason = typeof parsed["reason"] === "string" ? parsed["reason"].trim() : "";
    if (reason === "") {
      sendJson(res, 400, { ok: false, error: "reason is required for controller promotion" });
      return;
    }
    try {
      const result: ControllerPromotionResult = await promoteController({
        storage: options.storage,
        manifestDirectory: options.manifestDirectory,
        blobs: options.blobs,
        successor,
        actor: "recovery-endpoint",
        ...(typeof parsed["promotionId"] === "string" ? { promotionId: parsed["promotionId"] } : {}),
        ...(options.now === undefined ? {} : { now: options.now }),
      });
      sendJson(res, 200, { ok: true, result, reason });
    } catch (error) {
      if (error instanceof ControllerPromotionRefused) {
        sendJson(res, 409, { ok: false, fenced: error.fenced, reasons: error.reasons, error: error.message });
        return;
      }
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : "promotion failed" });
    }
    return;
  }

  if (method === "POST" && url === "/recovery/chat") {
    let text = "";
    try {
      const raw = await readBody(req);
      const val = JSON.parse(raw || "{}") as { text?: unknown };
      if (typeof val.text !== "string") throw new Error("text must be a string");
      text = val.text.trim();
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : "invalid JSON" });
      return;
    }
    if (/^status$/i.test(text)) {
      const st = await statusPayload(options.storage);
      sendJson(res, 200, {
        ok: true,
        reply: `Recovery status (model-free): lease epoch ${st.epoch}, holder ${st.holder ?? "(none)"}.`,
        status: st,
      });
      return;
    }
    const m = /^promote\s+([A-Za-z0-9._-]{1,80})\s+(.+)$/i.exec(text);
    if (m !== null) {
      const [, successor, reason] = m;
      try {
        const result = await promoteController({
          storage: options.storage,
          manifestDirectory: options.manifestDirectory,
          blobs: options.blobs,
          successor: successor!,
          actor: "recovery-chat",
          ...(options.now === undefined ? {} : { now: options.now }),
        });
        sendJson(res, 200, {
          ok: true,
          reply: `Promoted ${result.successor} at fenced epoch ${result.fenceEpoch} (replaced epoch ${result.fencedEpoch}); reason: ${reason!.trim()}.`,
          result,
        });
      } catch (error) {
        if (error instanceof ControllerPromotionRefused) {
          sendJson(res, 409, { ok: false, reply: error.message, fenced: error.fenced, reasons: error.reasons });
          return;
        }
        sendJson(res, 500, { ok: false, reply: error instanceof Error ? error.message : "promotion failed" });
      }
      return;
    }
    sendJson(res, 400, {
      ok: false,
      reply: "Unknown recovery order. Available offline commands: 'status' or 'promote <successor> <reason>'.",
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: "not found" });
}

/** Starts the standalone K05 external recovery HTTP server (bound to 127.0.0.1 by default). */
export async function startRecoveryEndpoint(options: RecoveryEndpointOptions): Promise<RecoveryEndpointHandle> {
  if (!SHA256_HEX.test(options.tokenSha256)) {
    throw new Error("tokenSha256 must be a 64-character lower-case hex SHA-256 digest");
  }
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  const server = createServer((req, res) => {
    void handleRecoveryHttp(options, req, res).catch((err) => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : "internal error" });
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => { server.off("error", reject); resolve(); });
  });
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr !== null ? addr.port : port;
  return {
    server,
    url: `http://${host}:${actualPort}`,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}
