import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpModelCall } from "./http-model.js";
import { ModelInterpreter } from "./model-interpreter.js";

const ok = (content: string): Response => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const input = { text: "move the garden task to done", quoted: [], focus: {}, proposals: [] };
const good = JSON.stringify([{ kind: "none", reason: "nothing asked" }]);

test("a completion goes to the route's endpoint with the credential, deterministically and unstreamed, and returns the text", async () => {
  const seen: { url: string; auth: string | null; body: Record<string, unknown> }[] = [];
  const m = new HttpModelCall({
    endpoint: (r) => (r === "llama/local" ? { url: "http://llama:8080/v1/", headers: () => ({ authorization: "Bearer sk-secret-123456789012345678901234" }) } : undefined),
    fetch: async (url, init) => { seen.push({ url: String(url), auth: new Headers(init?.headers).get("authorization"), body: JSON.parse(String(init?.body)) as Record<string, unknown> }); return ok("hello"); },
  });
  assert.equal(await m.complete("llama/local", { system: "s", user: "u" }), "hello");
  assert.equal(seen[0]!.url, "http://llama:8080/v1/chat/completions");
  assert.match(seen[0]!.auth ?? "", /^Bearer sk-secret/);
  assert.deepEqual([seen[0]!.body["model"], seen[0]!.body["temperature"], seen[0]!.body["stream"]], ["local", 0, false]);
  await assert.rejects(m.complete("nowhere/x", { system: "s", user: "u" }), /no endpoint/);
});

test("failures are thrown with their class and never carry the credential; the interpreter falls back across routes built on it", async () => {
  const failures: string[] = [];
  const replies: Record<string, () => Response> = {
    "a/credit": () => new Response("insufficient_quota: sk-secret-123456789012345678901234", { status: 402 }),
    "b/rate": () => new Response("slow down", { status: 429 }),
    "c/down": () => new Response("bad gateway", { status: 502 }),
    "d/text": () => ok("not a list but prose"),
    "e/ok": () => ok(good),
  };
  const m = new HttpModelCall({ endpoint: () => ({ url: "http://x/v1" }), fetch: async () => replies[currentRoute]!(), onFailure: (_r, k) => failures.push(k) });
  let currentRoute = "a/credit";
  const routes = Object.keys(replies);
  const wrapped = { complete: async (route: string, r: { system: string; user: string }) => { currentRoute = route; return m.complete(route, r); } };
  const out = await new ModelInterpreter(wrapped, () => routes.slice(0, 3).concat(["e/ok"])).interpret(input);
  assert.deepEqual(out, JSON.parse(good));
  assert.deepEqual(failures, ["credit", "rate-limit", "outage"]);
  currentRoute = "a/credit";
  await assert.rejects(m.complete("a/credit", { system: "s", user: "u" }), (e: Error) => /^credit:/.test(e.message) && !e.message.includes("sk-secret"));
  const empty = new HttpModelCall({ endpoint: () => ({ url: "http://x/v1" }), fetch: async () => new Response("{\"choices\":[]}", { status: 200 }) });
  await assert.rejects(empty.complete("a/b", { system: "s", user: "u" }), /held no text/);
});

test("a refused connection, a body that never ends and an error inside a 200 reply are classified", async () => {
  const seen: string[] = [];
  const mk = (fetch: typeof globalThis.fetch) => new HttpModelCall({ endpoint: () => ({ url: "http://x/v1" }), fetch, timeoutMs: 100, onFailure: (_r, k) => seen.push(k) });
  const refused = mk(async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }); });
  await assert.rejects(refused.complete("a/b", { system: "s", user: "u" }), /^Error: outage/);
  const drip = mk(async (_url, init) => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode("{")); init?.signal?.addEventListener("abort", () => c.error(init.signal!.reason)); } }), { status: 200 }));
  const keepAlive = setTimeout(() => undefined, 5000); // the timeout signal's own timer does not hold the process open
  await assert.rejects(drip.complete("a/b", { system: "s", user: "u" }), /timed out|abort/i);
  clearTimeout(keepAlive);
  const quota = mk(async () => new Response(JSON.stringify({ error: { message: "insufficient_quota" } }), { status: 200 }));
  await assert.rejects(quota.complete("a/b", { system: "s", user: "u" }), /^Error: credit/);
  assert.deepEqual(seen, ["outage", "outage", "credit"], "each was reported with its class");
  const typed = mk(async () => new Response(JSON.stringify({ error: { type: "insufficient_quota" } }), { status: 200 }));
  await assert.rejects(typed.complete("a/b", { system: "s", user: "u" }), /^Error: credit/);
  const nullCause = mk(async () => { throw Object.assign(new TypeError("fetch failed"), { cause: null }); });
  await assert.rejects(nullCause.complete("a/b", { system: "s", user: "u" }), /fetch failed/);
});

test("the chat model call keeps only the words of the reply: reasoning fields a server adds (reasoning_content, reasoning, thinking blocks) are dropped at once and appear in no result (card K06c, chat keeps the words said)", async () => {
  const canary = "CANARY-private-reasoning-words";
  for (const message of [
    { content: good, reasoning_content: canary },
    { content: good, reasoning: canary },
    { content: good, thinking: [{ type: "thinking", thinking: canary, signature: "sig" }] },
    { content: good, reasoning_details: [{ type: "reasoning.text", text: canary }] },
  ]) {
    const m = new HttpModelCall({ endpoint: () => ({ url: "http://x/v1" }), fetch: async () => new Response(JSON.stringify({ choices: [{ message }], usage: { prompt_tokens: 3, completion_tokens: 4 } }), { status: 200 }) });
    const out = await m.complete("a/b", { system: "s", user: "u" });
    assert.equal(out, good);
    assert.ok(!JSON.stringify(out).includes(canary), "no reasoning text in what the call returns");
  }
});

test("a key that cannot be read stops the call before anything is sent, and the failure says why without a secret value (task T4 review)", async () => {
  let sent = 0;
  const failures: string[] = [];
  const reason = "the secret name \"backup-signing-key\" cannot be a model provider's credential: the installation keeps that secret for something else; name another secret";
  const m = new HttpModelCall({ endpoint: () => ({ url: "http://x/v1", headers: async () => { throw new Error(reason); } }), fetch: async () => { sent += 1; return new Response("{}", { status: 200 }); }, onFailure: (_r, _k, text) => failures.push(text) });
  await assert.rejects(m.complete("p/m", { system: "s", user: "u" }), (e: Error) => e.message.includes("could not be read") && e.message.includes("cannot be a model provider's credential"));
  assert.equal(sent, 0, "nothing reached the model server");
  assert.match(failures[0]!, /backup-signing-key/);
  // A reason that holds something shaped like a key is redacted before it is shown or reported.
  const leaky = new HttpModelCall({ endpoint: () => ({ url: "http://x/v1", headers: async () => { throw new Error("store said sk-proj-abcdefghijklmnopqrstuvwxyz0123456789ABCD"); } }), fetch: async () => { sent += 1; return new Response("{}", { status: 200 }); } });
  await assert.rejects(leaky.complete("p/m", { system: "s", user: "u" }), (e: Error) => e.message.includes("could not be read") && !e.message.includes("abcdefghijklmnopqrstuvwxyz0123456789"));
  assert.equal(sent, 0);
});

test("radiance endpoints send control_vector: auto in chat/completions requests, while non-radiance endpoints omit it", async () => {
  const bodies: Record<string, unknown>[] = [];
  const captureFetch: typeof globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ choices: [{ message: { content: good } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
  };
  const rad = new HttpModelCall({ endpoint: () => ({ url: "http://radiance/v1", kind: "radiance" }), fetch: captureFetch });
  await rad.complete("radiance/qwen", { system: "s", user: "u" });
  assert.equal(bodies[0]!["control_vector"], "auto");

  const other = new HttpModelCall({ endpoint: () => ({ url: "http://vllm/v1", kind: "vllm" }), fetch: captureFetch });
  await other.complete("vllm/qwen", { system: "s", user: "u" });
  assert.equal(bodies[1]!["control_vector"], undefined);
});

test("radiance HttpModelCall forwards optional Ring mount fields and X-Radiance-Project header only for radiance endpoints", async () => {
  const seen: { body: Record<string, unknown>; project: string | null }[] = [];
  const captureFetch: typeof globalThis.fetch = async (_url, init) => {
    const h = new Headers(init?.headers);
    seen.push({ body: JSON.parse(String(init?.body)) as Record<string, unknown>, project: h.get("x-radiance-project") });
    return new Response(JSON.stringify({ choices: [{ message: { content: good } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
  };
  const mount = { npacks: ["coding-core", "nimblenewt"], project: "nimblenewt" };
  const rad = new HttpModelCall({ endpoint: () => ({ url: "http://radiance/v1", kind: "radiance", radianceMount: mount }), fetch: captureFetch });
  await rad.complete("radiance/qwen", { system: "s", user: "u" });
  assert.deepEqual(seen[0]!.body["npacks"], ["coding-core", "nimblenewt"]);
  assert.equal(seen[0]!.project, "nimblenewt");

  const other = new HttpModelCall({ endpoint: () => ({ url: "http://vllm/v1", kind: "vllm", radianceMount: mount }), fetch: captureFetch });
  await other.complete("vllm/qwen", { system: "s", user: "u" });
  assert.equal(seen[1]!.body["npacks"], undefined);
  assert.equal(seen[1]!.project, null);
});
