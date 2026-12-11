import { createHash } from "node:crypto";
import { RADIANCE_PROJECT_HEADER, RADIANCE_PROJECT_HEADER_LOWER, applyRadianceMountToBody, normalizeRadianceMount, radianceMountFromEnv, sanitizeRadianceProject, type RadianceRingMount } from "@nimblenewt/contracts";
import { redactText } from "../security/redact.js";
import type { PiCachePolicy } from "../inference-cache/index.js";
import type { RouteBudget } from "../routing/policy.js";
import { applyRouteBudget, type BudgetApplied } from "./route-budget.js";
import { ModelStreamDecoder, ModelStreamRefused, type ModelStreamCall, type ModelStreamTap } from "./model-stream.js";

/**
 * The model relay (card H12b). The worker process runs in a sandbox with no network, so the model calls of its Pi conversation are made here, on its behalf, by the controller's side of the channel. The relay is a narrow pipe, not a proxy: a call is
 * accepted only for the address the attempt was given (its own route's alias), is sent only to the endpoint the owner configured for that route, carries only the few headers a model API needs, and gets the provider's credential from the endpoint's
 * configuration, which the process never sees. The cache policy of the attempt (card H12e) is applied here, around the call, exactly as it was when Pi made the call itself: the body edit that puts the backend's cache settings in, and the wrapper with the
 * endpoint's cache state (slot turns, holders, markers). The reply is handed back as it arrives, not collected first.
 */

export interface RelayRequest { readonly url: string; readonly method: string; readonly headers: readonly (readonly [string, string])[]; readonly body: Uint8Array | undefined; readonly signal: AbortSignal }
export interface RelayResponse { readonly status: number; readonly statusText: string; readonly headers: readonly (readonly [string, string])[]; readonly body: AsyncIterable<Uint8Array> | null }

/** Where a route's model calls really go. The credential is read at each call, so a rotated one is used from the next call. */
export interface ModelEndpoint {
  /** The API's base address, such as `http://llama:8080/v1`. */
  readonly url: string;
  readonly headers?: () => Promise<Readonly<Record<string, string>>> | Readonly<Record<string, string>>;
  /** What the endpoint is (`vllm`, `radiance`, `llama-cpp`, `openai`, ...: the inference-cache kinds, C06). It names the request fields of a route's length and reasoning budget (card W07); without it they are not sent on `chat/completions`. */
  readonly kind?: string;
  /** Optional Radiance Omni Ring mount configuration (`npacks`, `npack`, `project`, `extraBody`) applied only when `kind === "radiance"`. */
  readonly radianceMount?: RadianceRingMount;
}

export interface ModelRelayOptions {
  /** The owner's endpoint for a route (`provider/model`); `undefined` when the route has none (a call is then refused). */
  readonly endpoint: (route: string) => ModelEndpoint | undefined | Promise<ModelEndpoint | undefined>;
  /** The fetch used to reach the endpoints (default: the global one). */
  readonly fetch?: typeof globalThis.fetch;
  /** The address the process uses (default `http://relay.invalid`). */
  readonly relayBase?: string;
  readonly maxBodyBytes?: number;
  /** Told when a call fails (redacted); the process gets the same text as the failure of its call. */
  readonly onError?: (route: string, message: string) => void;
  /** Optional default Radiance Omni Ring mount configuration applied only to `kind === "radiance"` endpoints. */
  readonly radianceMount?: RadianceRingMount;
}

/**
 * What the relay tells about every model call it makes for an attempt (card V01b), so stall detection can tell a model that is reading a big prompt or writing slowly from one that has stopped. Every function must return at once and
 * must not throw (a throw is ignored, and the call is not affected).
 */
export interface RelayMonitor {
  /** The call is about to be sent. `requestChars` is the size of the body. The handle it returns is told about this call only, so calls that overlap (a retry while the first is still being read) are never mixed up. */
  started(call: { readonly requestChars: number }): CallMonitor;
}
export interface CallMonitor {
  /** The first output of the reply arrived (not a keep-alive comment or a ping). */
  firstOutput(): void;
  /** The relay is waiting on the controller's own store (true) or no longer is (false): time spent there is not the model's. */
  waiting?(on: boolean): void;
  /** At most once in `progressMs` while the reply streams: the bytes of reply received so far. */
  progress(bytes: number): void;
  /** The call ended: with `ok` false it failed, was refused or was cancelled. The counts are what the provider reported, when it did: `inputTokens` is everything the model read, `cachedTokens` the part of it served from a cache. */
  finished(call: { readonly ok: boolean; readonly inputTokens?: number; readonly cachedTokens?: number; readonly outputTokens?: number }): void;
}

export interface AttemptRelay {
  /** The alias the process addresses the route by (`<relayBase>/<alias>/...`). */
  readonly alias: string;
  readonly relayBase: string;
  relay(request: RelayRequest): Promise<RelayResponse>;
}

const SEND = new Set(["content-type", "accept", "anthropic-version", "user-agent"]);
/** The only paths a model API call needs; anything else (files, batches, fine-tuning, account endpoints) would spend the owner's key on more than this attempt's conversation. */
const PATHS = new Set(["chat/completions", "messages", "messages/count_tokens"]);
const KEEP = new Set(["content-type", "retry-after", "retry-after-ms", "x-should-retry", "request-id", "x-request-id"]);
const ALIAS = "m0";

/**
 * An endpoint address as compared between calls (card G09): scheme, host and path as the URL parser normalises them (host case, default port, IDN), no trailing slash, no query, fragment or credentials. Two spellings of one server
 * are one address; an address that cannot be read is compared as written.
 */
function serverOf(url: string): string {
  try { const u = new URL(url); return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, "")}`; } catch { return url.replace(/\/+$/, ""); }
}

/** Host and path of an endpoint address, for the owner to read (no query, no fragment, no credentials; a key-shaped part redacted before it is cut, so no piece of a key is left). With `scheme`, the scheme too. */
function addressOf(url: string, scheme = false): string {
  try { const u = new URL(url); return redactText(`${scheme ? `${u.protocol}//` : ""}${u.host}${u.pathname.replace(/\/+$/, "")}`).slice(0, 200); } catch { return "an address that cannot be read"; }
}

export class ModelRelay {
  readonly #options: ModelRelayOptions;
  readonly #base: string;

  constructor(options: ModelRelayOptions) {
    this.#options = options;
    this.#base = (options.relayBase ?? "http://relay.invalid").replace(/\/+$/, "");
  }

  /** The relay for one attempt: it can reach its route's endpoint and nothing else. `cache` is the attempt's policy (H12e), applied around each call. */
  forAttempt(attempt: {
    readonly route: string;
    /** The model the route names; a body that asks for another is refused. */ readonly model?: string;
    /** Told once, after the attempt's first model call has been answered, what the provider reported as its input size and how long the request was (card C07b: the first call is checked against the provider's own count). A failure of this function never reaches the call. */
    readonly onFirstUsage?: (usage: { readonly inputTokens: number; readonly requestChars: number }) => void;
    /** Told how each call goes (card V01b). */
    readonly monitor?: RelayMonitor;
    /** The least time between two progress reports of one reply (default 15 seconds). */
    readonly progressMs?: number;
    /** Asked before every call is sent: a text is the reason the call is refused (the owner's spending cap is reached), undefined lets it go. A gate that throws refuses the call too (fail closed). */
    readonly gate?: () => Promise<string | undefined>;
    /** Records the reply's stream against the generation it began under, and holds back the reply of a generation that was interrupted or superseded (card L05b). Absent: replies are passed on and not recorded. */
    readonly stream?: ModelStreamTap;
    /** The route's length and reasoning budget (card W07), asked before every call so a change applies to the next call. Absent, or a call with nothing set: the body is sent as the runtime built it. A budget that cannot be read fails the call (the owner's limit is not dropped silently). */
    readonly budget?: () => Promise<RouteBudget | undefined> | RouteBudget | undefined;
    /** The endpoint's kind when the endpoint itself does not say it (the owner's cache endpoint configuration or the provider's record). A function is asked at each call, so a kind the owner changes applies from the next call; one that throws counts as no kind (the figures are then not sent and that is recorded). */
    readonly kind?: string | (() => Promise<string | undefined> | string | undefined);
    /** Told what of the budget each call carried and what was not sent, with why. Must return at once; a throw is ignored. */
    readonly onBudget?: (applied: BudgetApplied) => void;
    /**
     * Told when a call of this attempt goes to another address than the attempt's previous call did (card G09: the owner changed the route's provider record while the attempt ran; the endpoint is read at each call, so the
     * change applies from this call on). `from` and `to` are host and path only (no query, no credentials). Told before the call is sent, once per change. Must return at once; a throw is ignored.
     */
    readonly onEndpointChanged?: (change: { readonly from: string; readonly to: string }) => void;
  }, cache?: Pick<PiCachePolicy, "payload" | "fetch">): AttemptRelay {
    const route = attempt.route;
    const maxBody = this.#options.maxBodyBytes ?? 8 * 1024 * 1024;
    const prefix = `${this.#base}/${ALIAS}/`;
    let firstCall = attempt.onFirstUsage !== undefined;
    // Set once the provider refused a reasoning field the relay added (card W07: vLLM without a reasoning parser); later calls of the attempt are sent without it.
    let reasoningRefused = false;
    // The address the attempt's previous call went to (card G09).
    let lastBase: string | undefined;
    const refuse = (why: string): never => { throw new Error(`the model relay refused the call: ${why}`); };
    return {
      alias: ALIAS, relayBase: this.#base,
      relay: async (request) => {
        if (request.method !== "POST") refuse(`method ${request.method.slice(0, 10)} is not allowed`);
        if (request.url.length > 2000 || !request.url.startsWith(prefix)) refuse("that address is not this attempt's model");
        let parsed: URL;
        try { parsed = new URL(request.url); } catch { return refuse("the address is not valid"); }
        if (parsed.username !== "" || parsed.password !== "" || parsed.hash !== "") refuse("the address carries credentials");
        // Checked on the address as sent: `new URL` would fold ".." away and hide it.
        const rest = request.url.slice(prefix.length).split(/[?#]/)[0]!;
        if (rest.split("/").some((s) => s === ".." || s === "." || s === "") || /%2e|%2f|%5c|\\/i.test(rest) || parsed.pathname !== `/${ALIAS}/${rest}`) refuse("the path is not allowed");
        if (!PATHS.has(rest) || parsed.search !== "") refuse("only the model API's own calls are allowed");
        const endpoint = await this.#options.endpoint(route);
        if (endpoint === undefined) refuse(`route ${route.slice(0, 60)} has no endpoint`);
        if (attempt.gate !== undefined && rest !== "messages/count_tokens") {
          let why: string | undefined;
          try { why = await attempt.gate(); } catch (error) { this.#options.onError?.(route, redactText(error instanceof Error ? error.message : String(error)).slice(0, 300)); refuse("the spending cap could not be checked"); }
          if (why !== undefined) refuse(redactText(why).slice(0, 300));
        }
        const target = `${endpoint!.url.replace(/\/+$/, "")}/${rest}`;
        if (request.body !== undefined && request.body.length > maxBody) refuse("the request is too large");
        const headers = new Headers();
        for (const [name, value] of request.headers) if (SEND.has(name.toLowerCase())) headers.set(name, value);
        try { for (const [name, value] of Object.entries(await endpoint!.headers?.() ?? {})) headers.set(name, value); } catch (error) {
          const text = redactText(error instanceof Error ? error.message : String(error)).slice(0, 300);
          this.#options.onError?.(route, text);
          throw new Error("the model endpoint's credentials could not be read");
        }
        let body: Uint8Array | undefined = request.body;
        if (attempt.model !== undefined) {
          let asked: unknown;
          try { asked = (JSON.parse(Buffer.from(body ?? new Uint8Array()).toString("utf8")) as { model?: unknown }).model; } catch { return refuse("the body is not JSON"); }
          if (asked !== attempt.model) refuse("the body names another model");
        }
        let added: string | undefined;
        let resolvedKind: string | undefined = endpoint!.kind;
        if (resolvedKind === undefined && attempt.kind !== undefined) {
          try { const k = typeof attempt.kind === "function" ? await attempt.kind() : attempt.kind; resolvedKind = typeof k === "string" ? k : undefined; } catch (error) { this.#options.onError?.(route, redactText(error instanceof Error ? error.message : String(error)).slice(0, 300)); }
        }
        if (attempt.budget !== undefined && rest !== "messages/count_tokens") {
          // The route's budget (card W07) goes into the body here, after the runtime built it and before the cache settings, in the field names of the endpoint's kind.
          let budget: RouteBudget | undefined;
          try { budget = await attempt.budget(); } catch (error) { this.#options.onError?.(route, redactText(error instanceof Error ? error.message : String(error)).slice(0, 300)); refuse("the route's length and reasoning budget could not be read"); }
          if (budget !== undefined && (budget.maxTokens !== undefined || budget.reasoningTokens !== undefined)) {
            let json: unknown;
            try { json = JSON.parse(Buffer.from(body ?? new Uint8Array()).toString("utf8")); } catch { return refuse("the body is not JSON, so the route's budget cannot be applied"); }
            if (json === null || typeof json !== "object" || Array.isArray(json)) refuse("the body is not a JSON object, so the route's budget cannot be applied");
            const applied = applyRouteBudget(json as Record<string, unknown>, rest as "chat/completions" | "messages", resolvedKind, budget, { addReasoning: !reasoningRefused });
            added = applied.added;
            body = Buffer.from(JSON.stringify(json), "utf8");
            try { attempt.onBudget?.(applied); } catch { /* the call is not affected */ }
          }
        }
        if (resolvedKind === "radiance") {
          // Forward sanitized X-Radiance-Project header from the worker only on Radiance endpoints (zero bleed to other backends).
          for (const [name, value] of request.headers) {
            if (name.toLowerCase() === RADIANCE_PROJECT_HEADER_LOWER) {
              const safe = sanitizeRadianceProject(value);
              if (safe !== undefined && !headers.has(RADIANCE_PROJECT_HEADER)) headers.set(RADIANCE_PROJECT_HEADER, safe);
            }
          }
          const mount = normalizeRadianceMount(endpoint!.radianceMount ?? this.#options.radianceMount ?? radianceMountFromEnv());
          if (mount?.project !== undefined && !headers.has(RADIANCE_PROJECT_HEADER)) headers.set(RADIANCE_PROJECT_HEADER, mount.project);
          if (rest === "chat/completions" && body !== undefined) {
            // Radiance endpoints default to `"control_vector": "auto"` unless the caller already specified a value, and optionally mount configured Rings.
            try {
              const json = JSON.parse(Buffer.from(body).toString("utf8")) as unknown;
              if (json !== null && typeof json === "object" && !Array.isArray(json)) {
                const obj = json as Record<string, unknown>;
                let mutated = false;
                if (obj["control_vector"] === undefined) { obj["control_vector"] = "auto"; mutated = true; }
                if (applyRadianceMountToBody(obj, mount)) mutated = true;
                if (mutated) body = Buffer.from(JSON.stringify(obj), "utf8");
              }
            } catch { /* non-JSON body sent unchanged */ }
          }
        }
        if (body !== undefined && cache?.payload !== undefined && /json/i.test(headers.get("content-type") ?? "")) {
          // The backend's cache settings go into the body here, as they did when Pi made the call itself. A body that is not a JSON object is sent as it is.
          try {
            const shaped = cache.payload(JSON.parse(Buffer.from(body).toString("utf8")) as unknown);
            body = Buffer.from(JSON.stringify(shaped), "utf8");
          } catch { /* sent unchanged */ }
        }
        const inner = this.#options.fetch ?? globalThis.fetch;
        const wrapped = cache?.fetch === undefined ? inner : cache.fetch(inner);
        const monitor = rest === "messages/count_tokens" ? undefined : attempt.monitor;
        const tell = (f: () => void): void => { try { f(); } catch { /* the call is not affected */ } };
        // The generation begins before the call is sent: a task that is held starts no generation (the call is refused), and the revision it is bound to is the one in force now.
        let feed: ModelStreamCall | undefined;
        if (attempt.stream !== undefined && rest !== "messages/count_tokens") {
          try { feed = await attempt.stream.started({ requestChars: body?.length ?? 0, requestDigest: createHash("sha256").update(request.body ?? new Uint8Array()).digest("hex") }); } catch (error) {
            if (error instanceof ModelStreamRefused) refuse(redactText(error.message).slice(0, 300));
            this.#options.onError?.(route, redactText(error instanceof Error ? error.message : String(error)).slice(0, 300));
          }
        }
        if (feed?.amend !== undefined) {
          // The request was built before the owner's correction: it goes out with the correction as its last message (both wire formats carry a `messages` list), or not at all.
          try {
            const json = JSON.parse(Buffer.from(body ?? new Uint8Array()).toString("utf8")) as { messages?: unknown[] };
            if (!Array.isArray(json.messages)) throw new Error("no messages");
            json.messages.push({ role: "user", content: feed.amend });
            body = Buffer.from(JSON.stringify(json), "utf8");
          } catch {
            await feed.ended({ ok: false }).catch(() => undefined);
            refuse("the request was built before the owner's correction and cannot carry it; it is not sent");
          }
        }
        // A call that goes to another address than the attempt's previous one is told, so a running attempt is never moved to another server silently (card G09).
        const base = endpoint!.url;
        if (lastBase !== undefined && serverOf(lastBase) !== serverOf(base)) {
          const from = lastBase;
          // Only the scheme changed (http to https or back): the words name it, or both sides would read the same.
          const scheme = addressOf(from) === addressOf(base);
          tell(() => attempt.onEndpointChanged?.({ from: addressOf(from, scheme), to: addressOf(base, scheme) }));
        }
        lastBase = base;
        let call: CallMonitor | undefined;
        if (monitor !== undefined) { try { call = monitor.started({ requestChars: body?.length ?? 0 }); } catch { /* the call is not affected */ } }
        if (feed !== undefined && call !== undefined) { const c = call; feed.onWait = (on) => tell(() => c.waiting?.(on)); }
        let response: Response;
        try {
          response = await wrapped(target, { method: request.method, headers, ...(body === undefined || request.method === "GET" ? {} : { body: Buffer.from(body) }), signal: request.signal, redirect: "error" });
          if (added !== undefined && response.status === 400 && typeof response.clone === "function") {
            // The server refused the reasoning field the relay added (vLLM does when it has no reasoning parser): the call is sent once more as the runtime built it in that respect, and the attempt's later calls leave the field out,
            // so an owner's cap never makes every call of the route fail. The refusal is said on the task like any figure that is not sent.
            let text = "";
            try { text = (await response.clone().text()).slice(0, 65_536); } catch { /* not readable: the refusal is passed on */ }
            if (text.includes(added)) {
              reasoningRefused = true;
              const field = added;
              const json = JSON.parse(Buffer.from(body ?? new Uint8Array()).toString("utf8")) as Record<string, unknown>;
              delete json[field];
              body = Buffer.from(JSON.stringify(json), "utf8");
              try { attempt.onBudget?.({ sent: {}, notSent: [`the reasoning cap was not sent: the server refused the ${field} field (a vLLM server needs its reasoning parser set to take it), so the call was sent without it`] }); } catch { /* the call is not affected */ }
              try { await response.body?.cancel(); } catch { /* already read */ }
              response = await wrapped(target, { method: request.method, headers, body: Buffer.from(body), signal: request.signal, redirect: "error" });
            }
          }
        } catch (error) {
          const text = redactText(error instanceof Error ? error.message : String(error)).slice(0, 300);
          this.#options.onError?.(route, text);
          if (call !== undefined) tell(() => call!.finished({ ok: false }));
          await feed?.ended({ ok: false }).catch(() => undefined);
          throw new Error(`the model endpoint could not be reached: ${text}`);
        }
        if (call !== undefined && (!response.ok || response.body === null)) tell(() => call!.finished({ ok: response.ok }));
        if (feed !== undefined && (!response.ok || response.body === null)) { await feed.ended({ ok: false }).catch(() => undefined); feed = undefined; }
        const watch = firstCall && response.ok && response.body !== null && rest !== "messages/count_tokens";
        if (watch) firstCall = false;
        const requestChars = body?.length ?? 0;
        const out: [string, string][] = [];
        response.headers.forEach((value, name) => { if (KEEP.has(name.toLowerCase())) out.push([name, value]); });
        const watching = call !== undefined && response.ok && response.body !== null;
        const recording = feed;
        const held = (body: AsyncIterable<Uint8Array> | null): AsyncIterable<Uint8Array> | null => (body === null || recording === undefined ? body : feeding(body, recording, /event-stream/i.test(response.headers.get("content-type") ?? ""), request.signal));
        if (!watch && !watching) return { status: response.status, statusText: response.statusText, headers: out, body: held(response.body === null ? null : (response.body as unknown as AsyncIterable<Uint8Array>)) };
        const hooks: ReplyHooks = {
          ...(watch ? { inputTokens: (tokens) => { try { attempt.onFirstUsage?.({ inputTokens: tokens, requestChars }); } catch { /* the call is not affected */ } } } : {}),
          ...(watching ? { monitor: { first: () => tell(() => call!.firstOutput()), progress: (bytes) => tell(() => call!.progress(bytes)), finished: (done) => tell(() => call!.finished(done)) }, progressMs: attempt.progressMs ?? 15_000 } : {}),
        };
        return { status: response.status, statusText: response.statusText, headers: out, body: held(reporting(response.body as unknown as AsyncIterable<Uint8Array>, hooks, request.signal)) };
      },
    };
  }
}

/**
 * Passes the reply on piece by piece, but each piece only after it has been recorded as applied to its generation (card L05b). A reply whose generation was interrupted (cancel, correction, a newer generation) is not passed on: the iteration
 * fails with the reason, and the worker's call fails with it, so the worker never acts on a response that came too late. A reply that is not streamed is read whole before any of it is passed on. The recording is awaited, which is the
 * back-pressure of this card: a slow store slows the reply, and nothing that was not recorded as applied reaches the worker.
 */
async function* feeding(body: AsyncIterable<Uint8Array>, feed: ModelStreamCall, sse: boolean, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
  const decoder = new ModelStreamDecoder({ sse });
  const held: Uint8Array[] = [];
  let heldBytes = 0;
  const cap = feed.heldBufferBytes ?? 0;
  // `passing`: the reply is passed on as it is and not decoded any more (the decoder gave up, or the reply is too big to hold while it cannot be told from a whole one).
  let passing = false;
  let ok = false;
  // The reply's end (finish reason or `[DONE]`) was recorded as applied. A client that stops reading there and goes away (Pi's SDK cancels the body at `[DONE]`, and the host aborts the call; a server such as Radiance
  // may close the connection a moment later) has had the whole reply, so it counts as ended normally, not as failed (card G09, measured on Radiance: every reply was otherwise recorded failed and its complete tool
  // calls became unusable). A failure from the server's side after the end (a reset while this side still reads) stays a failure.
  let sawEnd = false;
  let threw = false;
  const check = async (events: ReturnType<ModelStreamDecoder["push"]>): Promise<void> => {
    if (events.length === 0) return;
    const result = await feed.events(events);
    if (result.held !== undefined) throw new Error(`the model reply was held back: ${result.held}`);
    if (events.some((e) => e.kind === "end")) sawEnd = true;
  };
  /** The decoder never changes the bytes; if it throws on something unexpected, the reply goes on unrecorded and says so. */
  const decode = async (read: () => ReturnType<ModelStreamDecoder["push"]>): Promise<void> => {
    let events: ReturnType<ModelStreamDecoder["push"]> | undefined;
    try { events = read(); } catch (error) {
      passing = true;
      events = [{ kind: "note", text: `the stream decoder gave up (${error instanceof Error ? error.message.slice(0, 80) : "error"}); the rest of this reply is not recorded` }];
    }
    await check(events);
  };
  try {
    try { for await (const piece of body) {
      if (passing) { yield piece; continue; }
      await decode(() => decoder.push(piece));
      if (passing) { for (const h of held.splice(0)) yield h; yield piece; continue; }
      // A reply that is not a stream is held until it has been read whole and recorded.
      if (!decoder.streaming) {
        held.push(piece); heldBytes += piece.length;
        if (cap > 0 && heldBytes > cap) {
          passing = true;
          await check([{ kind: "note", text: `the reply is larger than ${cap} bytes before it could be told from a stream; it is passed on and not recorded` }]);
          for (const h of held.splice(0)) yield h;
        }
        continue;
      }
      for (const h of held.splice(0)) yield h;
      heldBytes = 0;
      yield piece;
    } } catch (error) { threw = true; throw error; }
    if (!passing) await decode(() => decoder.finish());
    ok = true;
    for (const h of held.splice(0)) yield h;
  } finally {
    // A reply that is cancelled or fails does not wait for the store: the cancel is not held up by it.
    if (ok) await feed.ended({ ok }).catch(() => undefined);
    else void feed.ended({ ok: sawEnd && !passing && (!threw || signal?.aborted === true) }).catch(() => undefined);
  }
}

const SCAN = 16 * 1024;
/** A piece that is only SSE comments (`: keep-alive`, `: PROCESSING`) or a ping event says the connection is alive, not that the model has produced anything. */
function keepAlive(piece: Uint8Array): boolean {
  if (piece.length > 512) return false;
  const lines = Buffer.from(piece).toString("utf8").split(/\r?\n/).filter((l) => l.trim() !== "");
  return lines.length > 0 && lines.every((l) => l.startsWith(":") || l === "event: ping" || /^data:\s*\{\s*"type"\s*:\s*"ping"\s*\}\s*$/.test(l));
}
interface ReplyHooks {
  /** The provider's input size, once the reply has ended normally. */
  readonly inputTokens?: (tokens: number) => void;
  readonly monitor?: { first(): void; progress(bytes: number): void; finished(call: { ok: boolean; inputTokens?: number; cachedTokens?: number; outputTokens?: number }): void };
  readonly progressMs?: number;
}
/**
 * Passes the reply on unchanged and, when it has ended normally, tells the hooks the input size the provider reported in it, read from the first and the last bytes of the reply (a plain reply is small; a stream reports at its start
 * or its end). OpenAI-style `prompt_tokens` already includes cached tokens; Anthropic-style `input_tokens` leaves them out, so the cache read and creation counts are added. A reply that is cancelled part way, a number cut by the
 * edge of what is read, or no count at all, tells nothing about the size. The monitor (card V01b) is told when the first bytes arrive, at a bounded interval how many bytes have, and at the end (normal, failed or cancelled) the counts.
 * A stream whose last event is its end marker and that this side then left (the reader cancelled, or this side aborted the call) counts as ended normally (card G09); a failure from the server's side does not.
 */
async function* reporting(body: AsyncIterable<Uint8Array>, hooks: ReplyHooks, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
  const head: Buffer[] = []; let headBytes = 0; let tail = Buffer.alloc(0);
  let bytes = 0; let lastProgress = Date.now(); let first = true; let ended = false; let threw = false;
  const counted = (): void => {
    const text = `${Buffer.concat(head).toString("utf8")}\u0001${tail.toString("utf8")}`;
    const most = (name: string): number => { let best = 0; for (const m of text.matchAll(new RegExp(`"${name}"\\s*:\\s*(\\d{1,9})(?=[,}\\s])`, "g"))) best = Math.max(best, Number(m[1])); return best; };
    // Cache creation is prefilled like any other input, so it is read work: it is in the total and not in the cached part.
    const cached = most("cache_read_input_tokens");
    const total = most("prompt_tokens") || most("input_tokens") + cached + most("cache_creation_input_tokens");
    const output = most("completion_tokens") || most("output_tokens");
    const cachedOpenAi = most("cached_tokens");
    if (total >= 1) hooks.inputTokens?.(total);
    hooks.monitor?.finished({ ok: true, ...(total >= 1 ? { inputTokens: total } : {}), ...(cached + cachedOpenAi >= 1 ? { cachedTokens: cached + cachedOpenAi } : {}), ...(output >= 1 ? { outputTokens: output } : {}) });
  };
  try {
    try { for await (const piece of body) {
      if (headBytes < SCAN) { head.push(Buffer.from(piece.subarray(0, SCAN - headBytes))); headBytes += Math.min(piece.length, SCAN - headBytes); }
      tail = Buffer.concat([tail, piece.length > SCAN ? piece.subarray(-SCAN) : piece]).subarray(-SCAN);
      bytes += piece.length;
      if (hooks.monitor !== undefined && piece.length > 0 && !keepAlive(piece)) {
        if (first) { first = false; hooks.monitor.first(); lastProgress = Date.now(); }
        else if (Date.now() - lastProgress >= (hooks.progressMs ?? 15_000)) { lastProgress = Date.now(); hooks.monitor.progress(bytes); }
      }
      yield piece;
    } } catch (error) { threw = true; throw error; }
    ended = true;
  } finally {
    // Left after the end marker by this side (Pi's SDK cancels at `[DONE]`; the worker host then aborts the call): the reply was had whole, so it ended well and its counts are told (card G09: otherwise every call of a Pi
    // worker was told failed, with no counts for the route's speed or the first call's size).
    if (!ended && endMarked(tail) && (!threw || signal?.aborted === true)) counted();
    // Cancelled or failed part way: the monitor is told it did not end well.
    else if (!ended) hooks.monitor?.finished({ ok: false, ...(bytes > 0 ? { outputTokens: Math.ceil(bytes / 4) } : {}) });
  }
  counted();
}
/** The stream's last event is its end marker: `data: [DONE]` (OpenAI style) or a `message_stop` event (Anthropic style). */
function endMarked(tail: Buffer): boolean {
  const last = tail.subarray(-512).toString("utf8").trimEnd();
  return /(^|\n)data:[ \t]*\[DONE\]$/.test(last) || /(^|\n)data:[ \t]*\{[^\n]*"type"\s*:\s*"message_stop"[^\n]*\}$/.test(last);
}
