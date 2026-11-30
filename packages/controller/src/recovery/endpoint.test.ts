import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ArtifactService, FileBlobStore } from "../artifacts/index.js";
import { SqliteStorage } from "../storage/index.js";
import { assertStartAllowed, hashRecoveryToken, startRecoveryEndpoint, writeFencedRecoveryManifest } from "./index.js";

function httpJson(
  url: string,
  opts: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<{ status: number; json: () => unknown }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, { method: opts.method ?? "GET", headers: opts.headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve({ status: res.statusCode ?? 0, json: () => JSON.parse(raw) });
      });
    });
    req.on("error", reject);
    if (opts.body !== undefined) req.write(opts.body);
    req.end();
  });
}

test("K05: standalone authenticated external recovery endpoint and model-free recovery chat promote and fence old primary", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-k05-ep-"));
  const storage = await SqliteStorage.open({ path: join(dir, "store.sqlite") });
  try {
    const blobsA = await FileBlobStore.open({ directory: join(dir, "blobs-a") });
    const artifacts = await ArtifactService.open(storage, blobsA, { holder: "ctl-a" });
    await artifacts.publish({ commandId: "pub-1", actor: "rob", name: "report", files: [{ path: "a.txt", content: Buffer.from("alpha") }] });
    const epochA = await storage.currentEpoch();
    const manifestDir = join(dir, "manifest");
    await writeFencedRecoveryManifest({ storage, epoch: epochA, directory: manifestDir });
    cpSync(join(dir, "blobs-a"), join(dir, "blobs-b"), { recursive: true, force: false, errorOnExist: false });
    const blobsB = await FileBlobStore.open({ directory: join(dir, "blobs-b") });

    const TOKEN = "independent-recovery-secret-k05";
    const ep = await startRecoveryEndpoint({
      storage,
      manifestDirectory: manifestDir,
      blobs: blobsB,
      tokenSha256: hashRecoveryToken(TOKEN),
    });
    try {
      // 1. Unauthenticated / wrong token is refused with 401.
      const unauth = await httpJson(`${ep.url}/recovery/status`);
      assert.equal(unauth.status, 401);
      const badTok = await httpJson(`${ep.url}/recovery/status`, { headers: { authorization: "Bearer wrong-token" } });
      assert.equal(badTok.status, 401);

      const authHeaders = { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" };

      // 2. Authenticated status works without primary controller or model.
      const stRes = await httpJson(`${ep.url}/recovery/status`, { headers: authHeaders });
      assert.equal(stRes.status, 200);
      const stBody = stRes.json() as { ok: boolean; epoch: number; holder: string };
      assert.equal(stBody.ok, true);
      assert.equal(stBody.epoch, epochA);

      // 3. Attempting to bypass fencing is refused with 400 (even with owner consent).
      const bypass = await httpJson(`${ep.url}/recovery/promote`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ successor: "ctl-b", reason: "emergency", bypassFencing: true }),
      });
      assert.equal(bypass.status, 400);

      // 4. Model-free recovery chat status and fenced promotion succeed.
      const chatStatus = await httpJson(`${ep.url}/recovery/chat`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ text: "status" }),
      });
      assert.equal(chatStatus.status, 200);
      const csBody = chatStatus.json() as { ok: boolean; reply: string };
      assert.match(csBody.reply, /model-free/i);

      const chatPromote = await httpJson(`${ep.url}/recovery/chat`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ text: "promote ctl-b primary host offline" }),
      });
      assert.equal(chatPromote.status, 200);
      const cpBody = chatPromote.json() as { ok: boolean; reply: string; result: { successor: string; fenceEpoch: number; fencedEpoch: number } };
      assert.equal(cpBody.ok, true);
      assert.equal(cpBody.result.successor, "ctl-b");
      assert.ok(cpBody.result.fenceEpoch > epochA);

      // 5. Returning old primary ctl-a is fenced and cannot start; successor ctl-b is allowed.
      await assert.rejects(() => assertStartAllowed(storage, "ctl-a", cpBody.result.fenceEpoch), /ctl-b|promoted|fenced|will not start/i);
      await assertStartAllowed(storage, "ctl-b", cpBody.result.fenceEpoch);
    } finally {
      await ep.close();
    }
  } finally {
    await storage.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
