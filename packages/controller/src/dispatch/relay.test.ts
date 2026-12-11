import assert from "node:assert/strict";
import { test } from "node:test";
import { ModelRelay, type RelayRequest } from "./relay.js";

interface Seen { url: string; method: string; headers: Record<string, string>; body: string | undefined }
function setup(options: { respond?: () => Response } = {}) {
  const calls: Seen[] = [];
  let key = "sk-first";
  const fetch: typeof globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), method: init?.method ?? "GET", headers: Object.fromEntries(new Headers(init?.headers).entries()), body: init?.body === undefined ? undefined : Buffer.from(init.body as Buffer).toString("utf8") });
    return options.respond?.() ?? new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode("data: a\n\n")); c.enqueue(new TextEncoder().encode("data: b\n\n")); c.close(); } }), { status: 200, headers: { "content-type": "text/event-stream", "set-cookie": "x=1", "x-secret": "no", "retry-after": "1" } });
  };
  const relay = new ModelRelay({ endpoint: (route) => (route === "llama/local" ? { url: "http://llama.internal:8080/v1/", headers: () => ({ authorization: `Bearer ${key}` }) } : undefined), fetch });
  return { calls, relay, rotate: (k: string) => { key = k; } };
}
const req = (url: string, extra: Partial<RelayRequest> = {}): RelayRequest => ({ url, method: "POST", headers: [["content-type", "application/json"]], body: Buffer.from(JSON.stringify({ model: "local" })), signal: new AbortController().signal, ...extra });
const text = async (body: AsyncIterable<Uint8Array> | null): Promise<string> => { let s = ""; for await (const c of body ?? []) s += Buffer.from(c).toString("utf8"); return s; };

test("a call goes to the route's endpoint with the provider's credential, which the process never supplies, and the reply streams back", async () => {
  const { calls, relay, rotate } = setup();
  const attempt = relay.forAttempt({ route: "llama/local" });
  assert.equal(attempt.alias, "m0");
  const response = await attempt.relay(req("http://relay.invalid/m0/chat/completions", { headers: [["content-type", "application/json"], ["authorization", "Bearer from-the-process"], ["x-api-key", "k"], ["cookie", "c=1"], ["host", "evil"], ["x-stainless-os", "linux"], ["user-agent", "OpenAI/JS"]] }));
  assert.equal(response.status, 200);
  assert.equal(await text(response.body), "data: a\n\ndata: b\n\n");
  assert.deepEqual(calls[0], { url: "http://llama.internal:8080/v1/chat/completions", method: "POST", headers: { "content-type": "application/json", authorization: "Bearer sk-first", "user-agent": "OpenAI/JS" }, body: JSON.stringify({ model: "local" }) });
  assert.deepEqual(response.headers.map(([k]) => k).sort(), ["content-type", "retry-after"], "only the headers a client needs come back; no cookies or server internals");
  rotate("sk-second");
  await attempt.relay(req("http://relay.invalid/m0/messages"));
  assert.equal(calls[1]!.headers["authorization"], "Bearer sk-second", "a rotated credential is used from the next call");
  assert.equal(calls[1]!.url, "http://llama.internal:8080/v1/messages");
});

test("an address that is not the attempt's own is refused before anything is sent", async () => {
  const { calls, relay } = setup();
  const attempt = relay.forAttempt({ route: "llama/local" });
  const refused = ["http://relay.invalid/m1/x", "http://relay.invalid/x", "http://relay.invalid.evil.example/m0/x", "https://relay.invalid/m0/chat/completions", "http://169.254.169.254/latest", "http://relay.invalid/m0/../admin", "http://relay.invalid/m0/a/../b",
    "http://relay.invalid/m0/%2e%2e/x", "http://relay.invalid/m0/a%2fb", "http://relay.invalid/m0//x", "http://relay.invalid/m0/", "http://u:p@relay.invalid/m0/chat/completions", "http://relay.invalid/m0/x#frag", `http://relay.invalid/m0/${"a".repeat(3000)}`];
  for (const url of refused) await assert.rejects(attempt.relay(req(url)), /refused the call/, url.slice(0, 80));
  for (const method of ["GET", "PUT", "DELETE", "CONNECT", "PATCH"]) await assert.rejects(attempt.relay(req("http://relay.invalid/m0/chat/completions", { method })), /method/);
  await assert.rejects(attempt.relay(req("http://relay.invalid/m0/chat/completions", { body: Buffer.alloc(9 * 1024 * 1024) })), /too large/);
  // Only the model API's own calls: no files, batches, fine-tuning, query strings, another model in the body.
  for (const url of ["http://relay.invalid/m0/files", "http://relay.invalid/m0/batches", "http://relay.invalid/m0/fine_tuning/jobs", "http://relay.invalid/m0/chat/completions?x=1", "http://relay.invalid/m0/models"]) await assert.rejects(attempt.relay(req(url)), /refused the call/, url);
  const pinned = relay.forAttempt({ route: "llama/local", model: "local" });
  await assert.rejects(pinned.relay(req("http://relay.invalid/m0/chat/completions", { body: Buffer.from(JSON.stringify({ model: "expensive" })) })), /another model/);
  await assert.rejects(pinned.relay(req("http://relay.invalid/m0/chat/completions", { body: Buffer.from("nope") })), /not JSON/);
  await pinned.relay(req("http://relay.invalid/m0/chat/completions"));
  assert.equal(calls.length, 1);
  await attempt.relay(req("http://relay.invalid/m0/chat/completions", { headers: [["content-type", "application/json"], ["anthropic-beta", "files-api-2025"], ["openai-beta", "x"]] }));
  assert.deepEqual(Object.keys(calls[1]!.headers).sort(), ["authorization", "content-type"], "beta flags are not passed on");
});

test("a route with no endpoint reaches nothing, and a failing endpoint gives the process a redacted reason", async () => {
  const { calls, relay } = setup();
  await assert.rejects(relay.forAttempt({ route: "other/model" }).relay(req("http://relay.invalid/m0/chat/completions")), /has no endpoint/);
  assert.equal(calls.length, 0);
  const told: string[] = [];
  const failing = new ModelRelay({ endpoint: () => ({ url: "http://llama.internal/v1" }), fetch: async () => { throw new Error("connect ECONNREFUSED sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789"); }, onError: (_r, m) => told.push(m) });
  await assert.rejects(failing.forAttempt({ route: "x/y" }).relay(req("http://relay.invalid/m0/chat/completions")), (e: Error) => /could not be reached: connect ECONNREFUSED/.test(e.message) && !e.message.includes("abcdefghijklmnop"));
  assert.equal(told.length, 1);
});

test("the attempt's cache policy is applied around the call: the body edit and the endpoint's wrapper", async () => {
  const { calls, relay } = setup();
  const wrapped: string[] = [];
  const attempt = relay.forAttempt({ route: "llama/local" }, {
    payload: (body) => ({ ...(body as object), prompt_cache_key: "share-key", id_slot: 2 }),
    fetch: (inner) => async (input, init) => { wrapped.push(String(input)); return inner(input, init); },
  });
  await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  assert.deepEqual(JSON.parse(calls[0]!.body!), { model: "local", prompt_cache_key: "share-key", id_slot: 2 });
  assert.deepEqual(wrapped, ["http://llama.internal:8080/v1/chat/completions"]);
  // A body that is not JSON is sent as it is, and the wrapper still sees the call.
  await attempt.relay(req("http://relay.invalid/m0/chat/completions", { headers: [["content-type", "application/octet-stream"]], body: Buffer.from("raw") }));
  assert.equal(calls[1]!.body, "raw");
  assert.equal(wrapped.length, 2);
});

test("an aborted call reaches the endpoint's fetch as an abort", async () => {
  const seen: AbortSignal[] = [];
  const relay = new ModelRelay({ endpoint: () => ({ url: "http://llama.internal/v1" }), fetch: async (_i, init) => { seen.push(init!.signal!); return new Response("ok"); } });
  const controller = new AbortController();
  await relay.forAttempt({ route: "x/y" }).relay(req("http://relay.invalid/m0/chat/completions", { signal: controller.signal }));
  controller.abort();
  assert.equal(seen[0]!.aborted, true);
});

test("the provider's count of the first call's input is reported once, whichever style the reply has, and the reply is passed on unchanged", async () => {
  const stream = (chunks: string[]): Response => new Response(new ReadableStream({ start(c) { for (const s of chunks) c.enqueue(new TextEncoder().encode(s)); c.close(); } }), { status: 200, headers: { "content-type": "text/event-stream" } });
  const cases: [string, () => Response, number | undefined][] = [
    ["an OpenAI-style plain reply", () => new Response(JSON.stringify({ choices: [], usage: { prompt_tokens: 1234, completion_tokens: 5 } }), { status: 200, headers: { "content-type": "application/json" } }), 1234],
    ["an OpenAI-style stream that reports at its end", () => stream(["data: {\"choices\":[]}\n\n", "x".repeat(40_000), "data: {\"usage\":{\"prompt_tokens\":777}}\n\n", "data: [DONE]\n\n"]), 777],
    ["an Anthropic-style stream that reports at its start", () => stream(["event: message_start\ndata: {\"message\":{\"usage\":{\"input_tokens\":4321}}}\n\n", "y".repeat(40_000)]), 4321],
    ["a reply with no count", () => stream(["data: a\n\n"]), undefined],
  ];
  for (const [name, respond, expected] of cases) {
    const { relay } = setup({ respond });
    const told: { inputTokens: number; requestChars: number }[] = [];
    const attempt = relay.forAttempt({ route: "llama/local", onFirstUsage: (u) => { told.push(u); } });
    const first = await text((await attempt.relay(req("http://relay.invalid/m0/chat/completions"))).body);
    assert.deepEqual(told.map((t) => t.inputTokens), expected === undefined ? [] : [expected], name);
    if (expected !== undefined) assert.ok(told[0]!.requestChars > 0);
    const expectedBody = await text(respond().body);
    assert.equal(first, expectedBody, `${name}: unchanged`);
    await text((await attempt.relay(req("http://relay.invalid/m0/chat/completions"))).body);
    assert.ok(told.length <= 1, `${name}: only the first call is reported`);
  }
  // A reporter that throws, and a failed call, leave the call alone.
  const { relay } = setup({ respond: () => new Response("{\"usage\":{\"prompt_tokens\":9}}", { status: 200 }) });
  const attempt = relay.forAttempt({ route: "llama/local", onFirstUsage: () => { throw new Error("boom"); } });
  assert.match(await text((await attempt.relay(req("http://relay.invalid/m0/chat/completions"))).body), /prompt_tokens/);
  const failing = setup({ respond: () => new Response("{\"usage\":{\"prompt_tokens\":9}}", { status: 500 }) });
  const told: number[] = [];
  const bad = failing.relay.forAttempt({ route: "llama/local", onFirstUsage: (u) => { told.push(u.inputTokens); } });
  await text((await bad.relay(req("http://relay.invalid/m0/chat/completions"))).body);
  assert.deepEqual(told, [], "a failed call is not a measurement");
});

test("the count is not taken from a token-count probe, a cancelled reply or a number cut by the edge; a cache-aware count adds the cached tokens", async () => {
  const run = async (respond: () => Response, path = "chat/completions", cancelAfter?: number): Promise<number[]> => {
    const { relay } = setup({ respond });
    const told: number[] = [];
    const attempt = relay.forAttempt({ route: "llama/local", onFirstUsage: (u) => { told.push(u.inputTokens); } });
    const res = await attempt.relay(req(`http://relay.invalid/m0/${path}`));
    let n = 0;
    for await (const _ of res.body ?? []) { if (cancelAfter !== undefined && ++n >= cancelAfter) break; }
    return told;
  };
  const json = (o: unknown): Response => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
  const sse = (chunks: string[]): Response => new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(new TextEncoder().encode(x)); c.close(); } }), { status: 200 });
  assert.deepEqual(await run(() => json({ input_tokens: 55 }), "messages/count_tokens"), [], "a probe is not the call");
  assert.deepEqual(await run(() => json({ usage: { input_tokens: 10, cache_read_input_tokens: 4000, cache_creation_input_tokens: 200 } }), "messages"), [4210]);
  assert.deepEqual(await run(() => sse(["data: a\n\n", "data: b\n\n", "data: {\"prompt_tokens\":777}\n\n"]), "chat/completions", 1), [], "cancelled before the end");
  assert.deepEqual(await run(() => new Response("{\"usage\":{\"prompt_tokens\":12", { status: 200 })), [], "a number cut off is not a number");
});

test("the monitor is told when a call starts, when its first bytes arrive, at a bounded interval how much has come, and how it ended with the counts; probes, failures and a cancelled reply are told apart (card V01b)", async () => {
  const sse = (chunks: string[]): Response => new Response(new ReadableStream({ async start(c) { for (const x of chunks) { c.enqueue(new TextEncoder().encode(x)); await new Promise((r) => setTimeout(r, 15)); } c.close(); } }), { status: 200 });
  const watch = async (respond: () => Response, path = "chat/completions", opts: { progressMs?: number; cancelAfter?: number } = {}): Promise<string[]> => {
    const { relay } = setup({ respond });
    const told: string[] = [];
    const attempt = relay.forAttempt({ route: "llama/local", progressMs: opts.progressMs ?? 1_000_000, monitor: {
      started: (c) => {
        told.push(`started:${c.requestChars > 0}`);
        return { firstOutput: () => { told.push("first"); }, progress: (b: number) => { told.push(`progress:${b > 0}`); }, finished: (d) => { told.push(`finished:${d.ok}:${d.inputTokens ?? "-"}:${d.cachedTokens ?? "-"}:${d.outputTokens ?? "-"}`); } };
      },
    } });
    const res = await attempt.relay(req(`http://relay.invalid/m0/${path}`));
    let n = 0;
    for await (const _ of res.body ?? []) { if (opts.cancelAfter !== undefined && ++n >= opts.cancelAfter) break; }
    return told;
  };
  const usage = "data: {\"usage\":{\"prompt_tokens\":900,\"completion_tokens\":40,\"prompt_tokens_details\":{\"cached_tokens\":300}}}\n\n";
  // A normal stream: start, first bytes once, no progress inside the interval, the end with what the provider reported.
  assert.deepEqual(await watch(() => sse(["data: a\n\n", "data: b\n\n", usage])), ["started:true", "first", "finished:true:900:300:40"]);
  // With a short interval progress is told, not more often than the interval allows. The bound comes from the time the stream really took:
  // timers are coarse on Windows (about 15.6 ms), so a fixed count flaked there (own-hardware run 44501483353). Every report needs a full
  // interval since the first bytes or the last report, all inside the measured span, so at most floor(span / interval) can be told.
  const interval = 40;
  const t0 = Date.now();
  const slow = await watch(() => sse(["data: a\n\n", "data: b\n\n", "data: c\n\n", "data: d\n\n", "data: e\n\n", "data: f\n\n", "data: g\n\n", "data: h\n\n", usage]), "chat/completions", { progressMs: interval });
  const span = Date.now() - t0;
  assert.equal(slow[0], "started:true"); assert.equal(slow[1], "first");
  const progress = slow.filter((x) => x === "progress:true").length;
  assert.ok(progress >= 1 && progress <= Math.floor(span / interval), `${progress} progress reports in ${span} ms at ${interval} ms`);
  assert.equal(slow.at(-1), "finished:true:900:300:40");
  // Anthropic-style counts: input and the two cache counts.
  assert.equal((await watch(() => sse(["event: message_start\ndata: {\"message\":{\"usage\":{\"input_tokens\":100,\"cache_read_input_tokens\":700,\"cache_creation_input_tokens\":50}}}\n\n", "data: {\"usage\":{\"output_tokens\":12}}\n\n"], )))[2], "finished:true:850:700:12");
  // A reply with no counts still ends well.
  assert.equal((await watch(() => sse(["data: a\n\n"])))[2], "finished:true:-:-:-");
  // A refused call (500) is told started then failed, with no first output; so is a call that cannot reach the endpoint.
  assert.deepEqual(await watch(() => new Response("no", { status: 500 })), ["started:true", "finished:false:-:-:-"]);
  // A reply the reader leaves part way is told as failed, once.
  const cancelled = await watch(() => sse(["data: a\n\n", "data: b\n\n", "data: c\n\n"]), "chat/completions", { cancelAfter: 1 });
  // A reply cancelled part way still reports what was received (an estimate from the bytes), so spend and speed count it.
  assert.deepEqual(cancelled, ["started:true", "first", "finished:false:-:-:3"]);
  // A token-count probe is not a model call.
  assert.deepEqual(await watch(() => new Response("{\"input_tokens\":5}", { status: 200 }), "messages/count_tokens"), []);
  // A monitor that throws leaves the call alone.
  const { relay } = setup({ respond: () => sse(["data: a\n\n", usage]) });
  const boom = (): never => { throw new Error("boom"); };
  const attempt = relay.forAttempt({ route: "llama/local", monitor: { started: () => ({ firstOutput: boom, progress: boom, finished: boom }) }, progressMs: 1 });
  assert.equal(await text((await attempt.relay(req("http://relay.invalid/m0/chat/completions"))).body), `data: a\n\n${usage}`);
});

test("a stream this side leaves at its end marker (Pi's SDK cancels at [DONE], the host aborts the call) ended well: the monitor and the first call's count are told the counts; left before the end, or failed by the server after it, it did not (card G09)", async () => {
  const usage = "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":900,\"completion_tokens\":40,\"prompt_tokens_details\":{\"cached_tokens\":300}}}\n\n";
  // The server keeps the connection open after its last event (Radiance closes it a moment later); `then` is what it does next: nothing, an error, or the end of the stream.
  const open = (chunks: string[], then: "hang" | "error"): ((signal: AbortSignal) => Response) => (signal) => new Response(new ReadableStream({
    async pull(c) {
      const next = chunks.shift();
      if (next !== undefined) { c.enqueue(new TextEncoder().encode(next)); return; }
      await new Promise((r) => setTimeout(r, 20));
      if (then === "error") c.error(new Error("connection reset by peer"));
      // Like a real connection, this side's abort ends the body with an error.
      else await new Promise((_, reject) => { if (signal.aborted) reject(new Error("This operation was aborted")); signal.addEventListener("abort", () => reject(new Error("This operation was aborted")), { once: true }); });
    },
  }, { highWaterMark: 0 }), { status: 200, headers: { "content-type": "text/event-stream" } });
  const watch = async (respond: (signal: AbortSignal) => Response, leave: "cancel" | "abort" | "read"): Promise<{ told: string[]; first: number[] }> => {
    const ac = new AbortController();
    const { relay } = setup({ respond: () => respond(ac.signal) });
    const told: string[] = []; const first: number[] = [];
    const attempt = relay.forAttempt({ route: "llama/local", progressMs: 1_000_000, onFirstUsage: (u) => { first.push(u.inputTokens); }, monitor: { started: () => ({ firstOutput: () => undefined, progress: () => undefined, finished: (d) => { told.push(`finished:${d.ok}:${d.inputTokens ?? "-"}:${d.cachedTokens ?? "-"}:${d.outputTokens ?? "-"}`); } }) } });
    const res = await attempt.relay(req("http://relay.invalid/m0/chat/completions", { signal: ac.signal }));
    const it = res.body![Symbol.asyncIterator]();
    let seen = "";
    while (!seen.includes("[DONE]") && !seen.includes("message_stop") && !seen.includes("data: b")) { const r = await it.next(); if (r.done === true) break; seen += Buffer.from(r.value).toString("utf8"); }
    if (leave === "cancel") await it.return?.(undefined);
    else if (leave === "abort") { const pending = it.next().catch(() => undefined); ac.abort(); await pending; }
    else await it.next().catch(() => undefined);
    return { told, first };
  };
  const done = ["data: {\"choices\":[{\"index\":0,\"delta\":{\"content\":\"hi\"},\"finish_reason\":\"stop\"}]}\n\n", usage, "data: [DONE]\n\n"];
  // The reader cancels at [DONE]: ended well, with the counts, and the first call's size is taken.
  assert.deepEqual(await watch(open([...done], "hang"), "cancel"), { told: ["finished:true:900:300:40"], first: [900] });
  // This side aborts the call after [DONE] (the worker host's way): the same.
  assert.deepEqual(await watch(open([...done], "hang"), "abort"), { told: ["finished:true:900:300:40"], first: [900] });
  // An Anthropic stream left after message_stop: the same.
  const claude = ["event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":100,\"cache_read_input_tokens\":700}}}\n\n", "event: message_delta\ndata: {\"type\":\"message_delta\",\"usage\":{\"output_tokens\":12}}\n\n", "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n"];
  assert.deepEqual(await watch(open([...claude], "hang"), "cancel"), { told: ["finished:true:800:700:12"], first: [800] });
  // Left before the end marker (the usage came, [DONE] did not): failed, and no size is taken.
  const before = await watch(open(["data: a\n\n", usage, "data: b\n\n"], "hang"), "cancel");
  assert.equal(before.told.length, 1); assert.match(before.told[0]!, /^finished:false:/); assert.deepEqual(before.first, []);
  // This side aborts the call before the end marker (the stall monitor, the owner's cancel): failed too (second review).
  const abortedEarly = await watch(open(["data: a\n\n", usage, "data: b\n\n"], "hang"), "abort");
  assert.equal(abortedEarly.told.length, 1); assert.match(abortedEarly.told[0]!, /^finished:false:/); assert.deepEqual(abortedEarly.first, []);
  // The words "data: [DONE]" inside the model's text are not the end marker: left there, the reply did not end well (second review).
  const quoted = await watch(open([usage, "data: {\"choices\":[{\"index\":0,\"delta\":{\"content\":\"say data: [DONE]\"}}]}\n\n"], "hang"), "cancel");
  assert.equal(quoted.told.length, 1); assert.match(quoted.told[0]!, /^finished:false:/); assert.deepEqual(quoted.first, []);
  // The server fails the connection after [DONE] while this side still reads: still a failure.
  const reset = await watch(open([...done], "error"), "read");
  assert.equal(reset.told.length, 1); assert.match(reset.told[0]!, /^finished:false:/); assert.deepEqual(reset.first, []);
});

test("each call has its own monitor handle, so overlapping calls are never mixed up; keep-alive comments and pings are not output; cache creation is read work, cache reads are the cached part (card V01b)", async () => {
  // Two calls at once: the first is abandoned after the second began; each end is told to its own call.
  const bodies = [
    (): Response => new Response(new ReadableStream({ async start(c) { c.enqueue(new TextEncoder().encode("data: a\n\n")); await new Promise((r) => setTimeout(r, 40)); c.enqueue(new TextEncoder().encode("data: b\n\n")); c.close(); } }), { status: 200 }),
    (): Response => new Response(new ReadableStream({ async start(c) { await new Promise((r) => setTimeout(r, 10)); c.enqueue(new TextEncoder().encode("data: {\"usage\":{\"prompt_tokens\":500}}\n\n")); c.close(); } }), { status: 200 }),
  ];
  let k = 0;
  const { relay } = setup({ respond: () => bodies[k++]!() });
  const told: string[] = [];
  let ids = 0;
  const attempt = relay.forAttempt({ route: "llama/local", monitor: { started: () => { const id = ++ids; told.push(`start${id}`); return { firstOutput: () => { told.push(`first${id}`); }, progress: () => undefined, finished: (d) => { told.push(`end${id}:${d.ok}:${d.inputTokens ?? "-"}`); } }; } } });
  const first = await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  const second = await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  const one = (async () => { for await (const _ of first.body ?? []) break; })();
  await one;
  await text(second.body);
  assert.ok(told.indexOf("end1:false:-") >= 0, JSON.stringify(told));
  assert.ok(told.indexOf("end2:true:500") >= 0, JSON.stringify(told));
  assert.deepEqual(told.filter((x) => x.startsWith("first")), ["first1", "first2"]);
  // Keep-alives do not count as output.
  const quiet = setup({ respond: () => new Response(new ReadableStream({ async start(c) { for (const x of [": keep-alive\n\n", "event: ping\ndata: {\"type\": \"ping\"}\n\n", ": OPENROUTER PROCESSING\n\n"]) { c.enqueue(new TextEncoder().encode(x)); await new Promise((r) => setTimeout(r, 5)); } c.enqueue(new TextEncoder().encode("data: {\"choices\":[{\"delta\":{\"content\":\"hi\"}}]}\n\n")); c.close(); } }), { status: 200 }) });
  const events: string[] = [];
  const a2 = quiet.relay.forAttempt({ route: "llama/local", monitor: { started: () => ({ firstOutput: () => { events.push("first"); }, progress: () => { events.push("progress"); }, finished: () => { events.push("end"); } }) }, progressMs: 1 });
  await text((await a2.relay(req("http://relay.invalid/m0/chat/completions"))).body);
  assert.deepEqual(events, ["first", "end"], "the first output is the first real data, and nothing before it was progress");
  // Anthropic counts: creation is read work in the total; only the cache read is cached.
  const counts: { inputTokens?: number; cachedTokens?: number }[] = [];
  const a3 = setup({ respond: () => new Response("{\"usage\":{\"input_tokens\":50,\"cache_read_input_tokens\":700,\"cache_creation_input_tokens\":30000,\"output_tokens\":9}}", { status: 200 }) }).relay.forAttempt({ route: "llama/local", monitor: { started: () => ({ firstOutput: () => undefined, progress: () => undefined, finished: (d) => { counts.push(d); } }) } });
  await text((await a3.relay(req("http://relay.invalid/m0/chat/completions"))).body);
  assert.deepEqual([counts[0]!.inputTokens, counts[0]!.cachedTokens], [30750, 700]);
});

test("a model stream is relayed as it arrives, not buffered whole: the first piece is passed on while the endpoint is still sending (card H12b)", async () => {
  const encoder = new TextEncoder();
  let release: () => void = () => undefined;
  // Each reply sends one event at once and the rest only when the test lets it.
  const held = (): Response => {
    const rest = new Promise<void>((ok) => { release = ok; });
    return new Response(new ReadableStream({ async start(c) { c.enqueue(encoder.encode("data: first\n\n")); await rest; c.enqueue(encoder.encode("data: second\n\n")); c.close(); } }), { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  const { relay } = setup({ respond: held });
  // Plain, and as the composer builds it: the first call read for the provider's count (C07b), every call told to the monitor (V01b) and recorded against its generation (L05b). Every path streams.
  const plain = relay.forAttempt({ route: "llama/local" });
  const watched = relay.forAttempt({ route: "llama/local", onFirstUsage: () => undefined, monitor: { started: () => ({ firstOutput: () => undefined, progress: () => undefined, finished: () => undefined }) },
    stream: { started: async () => ({ events: async () => ({}), ended: async () => undefined }) } });
  for (const [n, attempt] of [[1, plain], [2, plain], [3, watched], [4, watched]] as const) {
    const response = await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
    const pieces = response.body![Symbol.asyncIterator]();
    let timer: NodeJS.Timeout | undefined;
    const first = await Promise.race([pieces.next(), new Promise<"waited">((ok) => { timer = setTimeout(() => ok("waited"), 2000); })]).finally(() => clearTimeout(timer));
    assert.notEqual(first, "waited", `call ${n}: the first piece was not passed on while the endpoint was still sending`);
    assert.equal(Buffer.from((first as IteratorResult<Uint8Array>).value!).toString("utf8"), "data: first\n\n");
    release();
    let tail = "";
    for (let next = await pieces.next(); next.done !== true; next = await pieces.next()) tail += Buffer.from(next.value).toString("utf8");
    assert.equal(tail, "data: second\n\n");
  }
});

test("a call of an attempt that goes to another address than its previous call is told once per change, with host and path only, before it is sent; a call to the same address, a refused call and a throwing listener tell nothing or change nothing (card G09)", async () => {
  const calls: string[] = [];
  let url = "http://old.internal:8080/v1/";
  const fetch: typeof globalThis.fetch = async (input) => { calls.push(String(input)); return new Response("data: a\n\n", { status: 200, headers: { "content-type": "text/event-stream" } }); };
  const relay = new ModelRelay({ endpoint: () => ({ url, headers: () => ({ authorization: "Bearer sk-x" }) }), fetch });
  const told: { from: string; to: string; sentBefore: number }[] = [];
  const attempt = relay.forAttempt({ route: "llama/local", onEndpointChanged: (change) => { told.push({ ...change, sentBefore: calls.length }); } });
  await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  assert.deepEqual(told, [], "the first call and a call to the same address tell nothing");
  url = "http://new.internal:9090/v2?token=abc";
  await assert.rejects(attempt.relay(req("http://relay.invalid/m0/files")), /refused the call/);
  assert.deepEqual(told, [], "a refused call is never sent, so nothing moved");
  await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  assert.deepEqual(told, [{ from: "old.internal:8080/v1", to: "new.internal:9090/v2", sentBefore: 2 }], "told before the moved call was sent; no query in the words");
  await attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  assert.equal(told.length, 1, "once per change");
  // Each attempt has its own: another attempt's first call is not a change. A listener that throws does not stop the call.
  const other = relay.forAttempt({ route: "llama/local", onEndpointChanged: () => { throw new Error("listener down"); } });
  await other.relay(req("http://relay.invalid/m0/chat/completions"));
  url = "http://third.internal/v1";
  const r = await other.relay(req("http://relay.invalid/m0/chat/completions"));
  assert.equal(r.status, 200);
  assert.equal(calls.at(-1), "http://third.internal/v1/chat/completions");
});

test("the address of an attempt's calls is compared as the server it names: another spelling of the same server (host case, default port, trailing slash, query only) tells nothing; a change of scheme names the schemes; a key in the path is redacted before the words are cut, so no piece of it is told (card G09)", async () => {
  let url = "http://Old.Internal:80/v1/";
  const fetch: typeof globalThis.fetch = async () => new Response("data: a\n\n", { status: 200, headers: { "content-type": "text/event-stream" } });
  const relay = new ModelRelay({ endpoint: () => ({ url }), fetch });
  const told: { from: string; to: string }[] = [];
  const attempt = relay.forAttempt({ route: "llama/local", onEndpointChanged: (change) => { told.push(change); } });
  const lastTold = (): { from: string; to: string } => (told as { from: string; to: string }[]).at(-1)!;
  const call = (): Promise<unknown> => attempt.relay(req("http://relay.invalid/m0/chat/completions"));
  await call();
  for (const same of ["http://old.internal/v1", "http://OLD.internal:80/v1//", "http://old.internal/v1?api-version=2"]) { url = same; await call(); }
  assert.deepEqual(told, [], "one server, several spellings");
  url = "https://old.internal/v1";
  await call();
  assert.deepEqual(told, [{ from: "http://old.internal/v1", to: "https://old.internal/v1" }], "the scheme is named when only it changed");
  url = "http://[::1]:8000/v1";
  await call();
  url = "http://[0:0:0:0:0:0:0:1]:8000/v1/";
  await call();
  assert.equal(told.length, 2, "two spellings of one IPv6 address are one address");
  assert.equal((told as { from: string; to: string }[])[1]!.to, "[::1]:8000/v1");
  // A key in the path, long enough that the words are cut inside it: redacted whole, first.
  const key = `sk-${"A".repeat(400)}`;
  // The words are cut at 200 characters: here 6 characters into the key, too few for the key shape to be seen in what is left.
  url = `http://keyed.internal/${"p".repeat(175)}/${key}/v1`;
  await call();
  const last = lastTold();
  assert.equal(/sk-|AAAA/.test(last.to), false, last.to);
  assert.ok(last.to.length <= 200);
  // Unicode and control characters never reach the words as they are: the parser gives the host as punycode and the path percent-encoded.
  url = "http://bücher.internal/v1/‮\u0007x";
  await call();
  assert.equal(/[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/.test(lastTold().to), false, lastTold().to);
  assert.match(lastTold().to, /^xn--/);
});

test("radiance endpoints default control_vector to auto on chat/completions without overriding an explicit value", async () => {
  const sentBodies: Record<string, unknown>[] = [];
  const fetch: typeof globalThis.fetch = async (_input, init) => {
    sentBodies.push(JSON.parse(Buffer.from(init?.body as Uint8Array).toString("utf8")) as Record<string, unknown>);
    return new Response("data: [DONE]\n\n", { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  const relay = new ModelRelay({ endpoint: () => ({ url: "http://radiance.internal/v1", kind: "radiance" }), fetch });
  const attempt = relay.forAttempt({ route: "radiance/qwen" });
  await attempt.relay(req("http://relay.invalid/m0/chat/completions", { body: Buffer.from(JSON.stringify({ model: "qwen", messages: [] })) }));
  assert.equal(sentBodies[0]!["control_vector"], "auto");

  await attempt.relay(req("http://relay.invalid/m0/chat/completions", { body: Buffer.from(JSON.stringify({ model: "qwen", messages: [], control_vector: "off" })) }));
  assert.equal(sentBodies[1]!["control_vector"], "off");
});

test("radiance endpoints mount optional Ring fields (npacks, npack, X-Radiance-Project) with zero bleed to non-radiance endpoints", async () => {
  const seen: { body: Record<string, unknown>; project: string | null }[] = [];
  const fetch: typeof globalThis.fetch = async (_input, init) => {
    const h = new Headers(init?.headers);
    seen.push({ body: JSON.parse(Buffer.from(init?.body as Uint8Array).toString("utf8")) as Record<string, unknown>, project: h.get("x-radiance-project") });
    return new Response("data: [DONE]\n\n", { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  const mount = { npacks: ["coding-core", "nimblenewt"], npack: "auto", project: "nimblenewt" };
  const radRelay = new ModelRelay({ endpoint: () => ({ url: "http://radiance.internal/v1", kind: "radiance", radianceMount: mount }), fetch });
  await radRelay.forAttempt({ route: "radiance/qwen" }).relay(req("http://relay.invalid/m0/chat/completions", { body: Buffer.from(JSON.stringify({ model: "qwen", messages: [] })) }));
  assert.deepEqual(seen[0]!.body["npacks"], ["coding-core", "nimblenewt"]);
  assert.equal(seen[0]!.body["npack"], "auto");
  assert.equal(seen[0]!.project, "nimblenewt");

  // Worker-supplied X-Radiance-Project header passes through on radiance, blocked on non-radiance.
  await radRelay.forAttempt({ route: "radiance/qwen" }).relay(req("http://relay.invalid/m0/chat/completions", { headers: [["content-type", "application/json"], ["x-radiance-project", "override-proj"]], body: Buffer.from(JSON.stringify({ model: "qwen", messages: [] })) }));
  assert.equal(seen[1]!.project, "override-proj");

  const vllmRelay = new ModelRelay({ endpoint: () => ({ url: "http://vllm.internal/v1", kind: "vllm", radianceMount: mount }), fetch, radianceMount: mount });
  await vllmRelay.forAttempt({ route: "vllm/qwen" }).relay(req("http://relay.invalid/m0/chat/completions", { headers: [["content-type", "application/json"], ["x-radiance-project", "should-not-bleed"]], body: Buffer.from(JSON.stringify({ model: "qwen", messages: [] })) }));
  assert.equal(seen[2]!.body["npacks"], undefined);
  assert.equal(seen[2]!.body["npack"], undefined);
  assert.equal(seen[2]!.body["control_vector"], undefined);
  assert.equal(seen[2]!.project, null);
});
