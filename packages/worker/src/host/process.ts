import { BRIDGE_REPLY_ERROR_CHARS, ChannelError, LineDecoder, WORKER_CHANNEL_VERSION, encodeMessage, safeTail, safeText, parseFromChild, type BridgeReplyMessage, type ChannelStart, type FromChild, type ThinkingReport, type HeaderList, type ToChild } from "@nimblenewt/contracts";
import type { LimitEnforcement } from "../sandbox/limits.js";
import type { LaunchRequest, RunResult, SandboxLauncher, SandboxRun } from "../sandbox/launcher.js";
import type { RunProcess } from "../sandbox/proc.js";

/**
 * The host's end of the channel to one worker process (card H12b). It reads the process's lines, answers its bridge requests and model calls through the functions the composer gave it, and turns the process's replies into promises. Nothing the process
 * sends is trusted: a line that does not parse ends the process; a request over the in-flight limits is refused; the credential the process presents is passed on for the controller to check, never replaced or vouched for here.
 */

export interface RelayRequest { readonly url: string; readonly method: string; readonly headers: HeaderList; readonly body: Uint8Array | undefined; readonly signal: AbortSignal }
export interface RelayResponse { readonly status: number; readonly statusText: string; readonly headers: HeaderList; readonly body: AsyncIterable<Uint8Array> | null }

/** One open connection of a task through the host's network relay (card H12i). The worker package knows only this shape: the controller's `NetworkRelay` fits it. */
export interface NetworkPipe {
  write(chunk: Uint8Array): Promise<void>;
  /** The process has no more to send (the destination may still answer). */
  end(): void;
  close(): void;
}
/** The route out of the sandbox for one attempt (card H12i): the controller's network relay bound to the attempt. A refusal is thrown; its message goes to the process as the reason. */
export interface NetworkPort {
  open(target: { readonly host: string; readonly port: number }, events: { data(chunk: Uint8Array): Promise<void> | void; closed(why: string): void }): Promise<NetworkPipe>;
  /** Ends every connection of the attempt. */
  closeAll(why?: string): void;
}

export interface ProcessHandlers {
  /** Answers one bridge request of the process (the controller's execution service, bound to the attempt). */
  bridge(token: string, request: { readonly op: string; readonly callId: string; readonly args?: { readonly [key: string]: unknown } }): Promise<BridgeReplyMessage>;
  /** Makes one model call for the process. It may refuse by throwing; the message goes to the process as the failure of its call. */
  relay(request: RelayRequest): Promise<RelayResponse>;
  /** The connections the process asks for through its proxy (card H12i). Absent: every one is refused, as the process has no route out. */
  network?: NetworkPort;
  /**
   * Renews the attempt's lease for the process (card H08b): the controller's answer as a duration, or `fenced` when the attempt is no longer the process's. A throw is "could not be asked": the process gets no answer and its lease runs on (and may end).
   * Absent: renewals are not answered.
   */
  renew?(): Promise<{ readonly leaseMs: number } | { readonly fenced: string }>;
  /** The process compacted its own conversation (card C07q): how much and the summary's digest. Told, not asked: a throw is dropped and changes nothing for the process. */
  compacted?(note: { readonly messageCount: number; readonly summaryChars: number; readonly digest: string }): Promise<void> | void;
  /** The process reported the model's thinking (card U09b). Untrusted text, passed on as it came; told, not asked: a throw is dropped and changes nothing for the process. */
  thinking?(blocks: readonly ThinkingReport[]): Promise<void> | void;
}

/** `killWaitMs`: how long `close` waits after the kill for the process to end before it gives up and says so (card L02d: a process the OS cannot end is reported, never waited on for ever). */
export const PROCESS_LIMITS = { bridgeInFlight: 16, fetchInFlight: 8, renewInFlight: 4, compactedInFlight: 2, compactions: 1000, thinkingInFlight: 2, thinkingMessages: 2000, netInFlight: 16, netChunkBytes: 256 * 1024, pendingWriteBytes: 4 * 1024 * 1024, refusals: 64, chunkBytes: 256 * 1024, readyMs: 60_000, closeGraceMs: 3000, killWaitMs: 5000 } as const;

/** `close` gave up: the process was asked to end, then killed, and it is still there (card L02d). */
export class ProcessNotEnded extends Error {}

interface Waiter<T> { readonly resolve: (value: T) => void; readonly reject: (error: Error) => void }
type Result = Extract<FromChild, { t: "result" }>;
const message = (error: unknown): string => safeText(error, 1000);

export class WorkerProcess {
  #run!: SandboxRun;
  readonly #handlers: ProcessHandlers;
  readonly #decoder = new LineDecoder();
  readonly #readyWaiters: Waiter<void>[] = [];
  #isReady = false;
  #info: { toolSchemaChars?: number; systemPromptChars?: number } = {};
  #resultWaiter: Waiter<Result> | undefined;
  readonly #asked = new Map<number, Waiter<FromChild>>();
  readonly #fetches = new Map<number, AbortController>();
  /** The connections the process has open through the network relay (card H12i), and the waiters for its acknowledgement of the last piece sent to it. */
  readonly #nets = new Map<number, NetworkPipe>();
  readonly #netAcks = new Map<number, () => void>();
  /** Connections with a piece from the process being written now: the process must wait for `net.ack` before it sends the next, and one that does not has that connection closed (its memory is not the host's to fill). */
  readonly #netWriting = new Set<number>();
  #bridges = 0;
  /** Lease renewals the host is asking the controller about now (card H08b): each is a write at the controller, so a process may not have more than a few waiting. */
  #renewals = 0;
  /** Compaction notices being kept at the controller now, and all this process has sent (card C07q): each is a write at the controller, so a process may not flood it. Past the in-flight bound a notice is refused (and counts toward the kill); past the total it is dropped. */
  #compacting = 0;
  #compactions = 0;
  #thinking = 0;
  #thinkingMessages = 0;
  #pendingBytes = 0;
  #refused = 0;
  #next = 0;
  #endedWith: Error | undefined;
  #exit: RunResult | undefined;
  #leaseLost: string | undefined;
  readonly #leaseWaiters: ((reason: string) => void)[] = [];
  /** The grace the start gave the process after a loss; the host ends the process itself when it has not gone by then. */
  #graceMs: number | undefined;
  #graceTimer: ReturnType<typeof setTimeout> | undefined;
  /** When the host first asked the process to end (a close or a kill), and when its run ended (card L02d: the time between is what winding it down took). */
  #endAskedAt: number | undefined;
  #endedAt: number | undefined;

  private constructor(handlers: ProcessHandlers) { this.#handlers = handlers; }

  /** Starts the process in the sandbox. `request` is the launch without its stream, which is this class's. */
  static async launch(launcher: Pick<SandboxLauncher, "launch">, request: Omit<LaunchRequest, "stream" | "stdin">, handlers: ProcessHandlers): Promise<WorkerProcess> {
    const process = new WorkerProcess(handlers);
    process.#run = await launcher.launch({ ...request, stream: { onStdout: (chunk) => process.#onStdout(chunk) } });
    void process.#run.result.then((result) => {
      process.#exit = result;
      process.#endedAt = performance.now();
      const tail = safeTail(result.stderr, 8 * 1024).trim().split("\n").slice(-3).join(" | ").slice(0, 400);
      process.#end(new Error(`the worker process ended (${result.timedOut ? "time limit" : result.killed ? "stopped" : result.exitCode === null ? `signal ${String(result.signal)}` : `exit code ${result.exitCode}`})${tail === "" ? "" : `: ${tail}`}`));
    });
    return process;
  }

  /** How each limit was applied to this process (empty when none was asked for). */
  get enforcement(): readonly LimitEnforcement[] { return this.#run.enforcement ?? []; }

  get exited(): Promise<RunResult> { return this.#run.result; }
  get stderrTail(): string { return this.#exit === undefined ? "" : safeTail(this.#exit.stderr, 8 * 1024).trim().split("\n").slice(-5).join(" | ").slice(0, 500); }

  /** Ends the channel: everything waiting fails with `why`, and the process is stopped if it is still there. */
  #end(why: Error): void {
    if (this.#endedWith !== undefined) return;
    this.#endedWith = why;
    if (this.#graceTimer !== undefined) clearTimeout(this.#graceTimer);
    for (const w of this.#readyWaiters.splice(0)) w.reject(why);
    this.#resultWaiter?.reject(why);
    this.#resultWaiter = undefined;
    for (const w of this.#asked.values()) w.reject(why);
    this.#asked.clear();
    for (const c of this.#fetches.values()) c.abort();
    this.#fetches.clear();
    this.#closeNets("the worker process ended");
  }

  /** Ends every connection the process has through the network relay (it ended, was stopped or lost its lease), and lets whatever waits for its acknowledgements go. */
  #closeNets(why: string): void {
    for (const pipe of [...this.#nets.values()]) { try { pipe.close(); } catch { /* already gone */ } }
    this.#nets.clear();
    this.#netWriting.clear();
    for (const release of [...this.#netAcks.values()]) release();
    this.#netAcks.clear();
    try { this.#handlers.network?.closeAll(why); } catch { /* the relay is gone */ }
  }

  /** Kills the process now (a protocol breach, a stop). */
  kill(why: string): void { this.#endAskedAt ??= performance.now(); this.#end(new Error(why)); this.#run.kill(); }

  /** Whether the process (its run) has not ended yet. */
  get alive(): boolean { return this.#endedAt === undefined; }
  /** Whether the host has asked it to end (a close or a kill). */
  get endAsked(): boolean { return this.#endAskedAt !== undefined; }
  /**
   * How long winding the process down has taken, in whole ms: from the first request to end until its run ended (or until `now` while it has not). 0 when it was never asked to end (card L02d). Measured on the monotonic clock
   * (`performance.now`), so a change of the wall clock never makes it negative or huge (review of L02d: it is charged as compute).
   */
  windDownMs(now: number = performance.now()): number { return this.#endAskedAt === undefined ? 0 : Math.max(0, Math.round((this.#endedAt ?? now) - this.#endAskedAt)); }
  /** The run's processes now (card L02d; see `SandboxRun.processes`); `undefined` where they cannot be listed. */
  async processes(): Promise<{ readonly processes: readonly RunProcess[]; readonly truncated: boolean } | undefined> { return this.#run.processes === undefined ? undefined : this.#run.processes(); }
  /** Force Stop (card L02d): kills the whole tree now (what outlived the run too) and waits at most `waitMs` for the run to end. */
  async forceEnd(waitMs: number = PROCESS_LIMITS.killWaitMs): Promise<void> {
    this.kill("the worker process was force stopped");
    let timer: ReturnType<typeof setTimeout> | undefined;
    try { await Promise.race([this.#run.result, new Promise<void>((r) => { timer = setTimeout(r, waitMs); })]); } finally { clearTimeout(timer); }
  }

  async #send(m: ToChild): Promise<void> {
    if (this.#endedWith !== undefined) return;
    let text: string;
    try { text = encodeMessage(m); } catch (error) { this.#end(new Error(`the host message cannot be encoded: ${message(error)}`)); return; }
    // A process that does not read what it is sent must not make the host hold it all: past the bound it is stopped.
    if (this.#pendingBytes + text.length > PROCESS_LIMITS.pendingWriteBytes) return this.kill("the worker process is not reading the channel");
    this.#pendingBytes += text.length;
    try { await this.#run.write(text); } catch (error) { this.#end(new Error(`the worker process cannot be written to: ${message(error)}`)); } finally { this.#pendingBytes -= text.length; }
  }

  #onStdout(chunk: Buffer): void {
    if (this.#endedWith !== undefined) return;
    try {
      for (const raw of this.#decoder.push(chunk)) this.#onMessage(parseFromChild(raw));
    } catch (error) {
      if (error instanceof ChannelError) this.kill(`the worker process broke the channel: ${message(error)}`);
      else throw error;
    }
  }

  #onMessage(m: FromChild): void {
    switch (m.t) {
      case "ready":
        if (m.v !== WORKER_CHANNEL_VERSION) return this.kill(`the worker process speaks channel version ${m.v}, not ${WORKER_CHANNEL_VERSION}`);
        this.#isReady = true;
        this.#info = { ...(m.toolSchemaChars === undefined ? {} : { toolSchemaChars: m.toolSchemaChars }), ...(m.systemPromptChars === undefined ? {} : { systemPromptChars: m.systemPromptChars }) };
        for (const w of this.#readyWaiters.splice(0)) w.resolve();
        return;
      case "result": { const w = this.#resultWaiter; this.#resultWaiter = undefined; w?.resolve(m); return; }
      case "lease.lost": if (this.#leaseLost === undefined) { this.#leaseLost = m.reason; for (const w of this.#leaseWaiters.splice(0)) w(m.reason); } this.#containAfterGrace(`its lease ended (${m.reason.slice(0, 40)})`); return;
      case "lease.renew": void this.#renew(m.id).catch((error) => this.#end(new Error(`lease renewal failed: ${message(error)}`))); return;
      case "checkpoint.ok": case "tell.ok": case "compact.ok": { const w = this.#asked.get(m.id); this.#asked.delete(m.id); w?.resolve(m); return; }
      case "fault": {
        if (m.id !== undefined) { const w = this.#asked.get(m.id); this.#asked.delete(m.id); w?.reject(new Error(message(m.message))); return; }
        // A fault with no request is the process saying it cannot start or go on; the start waits on it, a running turn fails with it.
        const why = new Error(message(m.message));
        for (const w of this.#readyWaiters.splice(0)) w.reject(why);
        if (this.#resultWaiter !== undefined) { const w = this.#resultWaiter; this.#resultWaiter = undefined; w.reject(why); }
        return;
      }
      case "compacted": {
        const told = this.#handlers.compacted;
        if (told === undefined) return;
        if (this.#compacting >= PROCESS_LIMITS.compactedInFlight) return this.#refuse();
        if (++this.#compactions > PROCESS_LIMITS.compactions) return;
        const { messageCount, summaryChars, digest } = m;
        this.#compacting++;
        void Promise.resolve().then(() => told.call(this.#handlers, { messageCount, summaryChars, digest })).catch(() => undefined).finally(() => { this.#compacting--; });
        return;
      }
      case "thinking": {
        const told = this.#handlers.thinking;
        if (told === undefined) return;
        // A process that reports faster than the controller keeps them, or without end, is not waited on: the reports past the bound are dropped (the work goes on; only the owner's view of it is shorter).
        if (this.#thinking >= PROCESS_LIMITS.thinkingInFlight || ++this.#thinkingMessages > PROCESS_LIMITS.thinkingMessages) return;
        this.#thinking++;
        void Promise.resolve().then(() => told.call(this.#handlers, m.blocks)).catch(() => undefined).finally(() => { this.#thinking--; });
        return;
      }
      case "bridge": void this.#bridge(m).catch((error) => this.#end(new Error(`bridge dispatch failed: ${message(error)}`))); return;
      case "fetch": void this.#fetch(m).catch((error) => this.#end(new Error(`fetch dispatch failed: ${message(error)}`))); return;
      case "fetch.abort": this.#fetches.get(m.id)?.abort(); return;
      case "net.open": void this.#netOpen(m).catch((error) => this.#end(new Error(`network open failed: ${message(error)}`))); return;
      case "net.data": void this.#netWrite(m.id, m.data).catch((error) => this.#end(new Error(`network write failed: ${message(error)}`))); return;
      case "net.end": this.#nets.get(m.id)?.end(); return;
      case "net.close": { const pipe = this.#nets.get(m.id); this.#nets.delete(m.id); this.#netAcks.get(m.id)?.(); this.#netAcks.delete(m.id); try { pipe?.close(); } catch { /* already gone */ } return; }
      case "net.ack": { const release = this.#netAcks.get(m.id); this.#netAcks.delete(m.id); release?.(); return; }
    }
  }

  /** The process asks for a connection (card H12i): the network relay decides; a refusal goes back as its reason. */
  async #netOpen(m: Extract<FromChild, { t: "net.open" }>): Promise<void> {
    const port = this.#handlers.network;
    if (this.#nets.size >= PROCESS_LIMITS.netInFlight || this.#nets.has(m.id)) this.#refuse();
    if (port === undefined) return void (await this.#send({ t: "net.refused", id: m.id, message: "this attempt has no route out of the sandbox" }));
    if (this.#nets.size >= PROCESS_LIMITS.netInFlight || this.#nets.has(m.id)) return void (await this.#send({ t: "net.refused", id: m.id, message: "too many connections are open" }));
    // Held while the relay decides, so the same id cannot be opened twice and the limit counts it.
    const placeholder: NetworkPipe = { write: async () => undefined, end: () => undefined, close: () => undefined };
    this.#nets.set(m.id, placeholder);
    let pipe: NetworkPipe;
    try {
      pipe = await port.open({ host: m.host, port: m.port }, {
        data: async (chunk) => {
          for (let at = 0; at < chunk.length; at += PROCESS_LIMITS.netChunkBytes) {
            if (this.#nets.get(m.id) === undefined || this.#endedWith !== undefined) return;
            const acked = new Promise<void>((resolve) => { this.#netAcks.set(m.id, resolve); });
            await this.#send({ t: "net.data", id: m.id, data: Buffer.from(chunk.subarray(at, at + PROCESS_LIMITS.netChunkBytes)).toString("base64") });
            if (this.#nets.get(m.id) === undefined || this.#endedWith !== undefined) { this.#netAcks.delete(m.id); return; }
            await acked;
          }
        },
        closed: (why) => {
          const had = this.#nets.delete(m.id);
          this.#netAcks.get(m.id)?.(); this.#netAcks.delete(m.id);
          if (had) void this.#send({ t: "net.close", id: m.id, message: safeText(why, 500) });
        },
      });
    } catch (error) {
      this.#nets.delete(m.id);
      return void (await this.#send({ t: "net.refused", id: m.id, message: message(error) }));
    }
    if (this.#nets.get(m.id) !== placeholder || this.#endedWith !== undefined) { try { pipe.close(); } catch { /* gone */ } this.#nets.delete(m.id); return; }
    this.#nets.set(m.id, pipe);
    await this.#send({ t: "net.opened", id: m.id });
  }

  /** Bytes the process sent for a connection: written to the destination, then the process is told it may send more. */
  async #netWrite(id: number, data: string): Promise<void> {
    const pipe = this.#nets.get(id);
    if (pipe === undefined) return;
    if (this.#netWriting.has(id)) {
      // A piece before the last one was acknowledged: the connection is closed and the process told why.
      this.#nets.delete(id); this.#netWriting.delete(id);
      this.#netAcks.get(id)?.(); this.#netAcks.delete(id);
      try { pipe.close(); } catch { /* already gone */ }
      await this.#send({ t: "net.close", id, message: "a piece was sent before the last one was acknowledged; the connection is closed" });
      return;
    }
    this.#netWriting.add(id);
    try { await pipe.write(new Uint8Array(Buffer.from(data, "base64"))); } catch { this.#nets.get(id)?.close(); return; } finally { this.#netWriting.delete(id); }
    if (this.#nets.has(id)) await this.#send({ t: "net.ack", id });
  }

  /** The process lost its authority: if it has not ended when the grace is over, the host ends it (the process's own termination is the first guard; this one holds when its event loop is stuck). */
  #containAfterGrace(why: string): void {
    if (this.#graceMs === undefined || this.#graceTimer !== undefined || this.#endedWith !== undefined) return;
    this.#graceTimer = setTimeout(() => this.kill(`the worker process did not end within the grace after ${why}`), this.#graceMs);
    this.#graceTimer.unref?.();
  }

  async #renew(id: number): Promise<void> {
    if (this.#handlers.renew === undefined) return;
    // More renewals waiting than the process itself remembers is a broken or hostile process: the extra ones are not asked (and get no answer, so they extend nothing).
    if (this.#renewals >= PROCESS_LIMITS.renewInFlight) return this.#refuse();
    let answer: { readonly leaseMs: number } | { readonly fenced: string };
    this.#renewals++;
    try { answer = await this.#handlers.renew(); } catch { return; } finally { this.#renewals--; }
    if ("fenced" in answer) {
      await this.#send({ t: "lease.fenced", id, reason: answer.fenced.slice(0, 500) });
      this.#containAfterGrace("the controller fenced the attempt");
    } else await this.#send({ t: "lease.ok", id, leaseMs: Math.max(0, Math.min(3_600_000, Math.floor(answer.leaseMs))) });
  }

  /** A process that keeps asking past its limits is broken or hostile. */
  #refuse(): void { if (++this.#refused > PROCESS_LIMITS.refusals) this.kill("the worker process keeps sending more requests than it may"); }

  async #bridge(m: Extract<FromChild, { t: "bridge" }>): Promise<void> {
    let reply: BridgeReplyMessage;
    if (this.#bridges >= PROCESS_LIMITS.bridgeInFlight) this.#refuse();
    if (this.#bridges >= PROCESS_LIMITS.bridgeInFlight) reply = { ok: false, code: "unavailable", message: "too many requests are waiting; try again" };
    else {
      this.#bridges++;
      try { reply = await this.#handlers.bridge(m.token, m.request); } catch { reply = { ok: false, code: "internal", message: "the request could not be handled" }; } finally { this.#bridges--; }
    }
    const bounded: BridgeReplyMessage = reply.ok ? reply : { ok: false, code: safeText(reply.code, 80), message: safeText(reply.message, BRIDGE_REPLY_ERROR_CHARS) };
    await this.#send({ t: "bridge.reply", id: m.id, reply: bounded });
  }

  async #fetch(m: Extract<FromChild, { t: "fetch" }>): Promise<void> {
    if (this.#fetches.size >= PROCESS_LIMITS.fetchInFlight || this.#fetches.has(m.id)) this.#refuse();
    if (this.#fetches.size >= PROCESS_LIMITS.fetchInFlight || this.#fetches.has(m.id)) return void (await this.#send({ t: "fetch.error", id: m.id, message: "too many model calls are in flight" }));
    const abort = new AbortController();
    this.#fetches.set(m.id, abort);
    try {
      const response = await this.#handlers.relay({ url: m.url, method: m.method, headers: m.headers, body: m.body === undefined ? undefined : new Uint8Array(Buffer.from(m.body, "base64")), signal: abort.signal });
      if (abort.signal.aborted) return;
      await this.#send({ t: "fetch.head", id: m.id, status: response.status, statusText: response.statusText.slice(0, 100), headers: response.headers.slice(0, 40).map(([k, v]) => [k.slice(0, 100), v.slice(0, 1000)] as const) });
      if (response.body !== null) {
        for await (const piece of response.body) {
          if (abort.signal.aborted) return;
          for (let at = 0; at < piece.length; at += PROCESS_LIMITS.chunkBytes) await this.#send({ t: "fetch.chunk", id: m.id, data: Buffer.from(piece.subarray(at, at + PROCESS_LIMITS.chunkBytes)).toString("base64") });
        }
      }
      if (!abort.signal.aborted) await this.#send({ t: "fetch.end", id: m.id });
    } catch (error) {
      if (!abort.signal.aborted) await this.#send({ t: "fetch.error", id: m.id, message: message(error) });
    } finally { this.#fetches.delete(m.id); }
  }

  // ---- what the host asks of the process ---------------------------------------------------------------------------------------

  /** Starts the conversation and waits until the process says it is ready. */
  async start(start: ChannelStart, timeoutMs: number = PROCESS_LIMITS.readyMs): Promise<void> {
    if (this.#endedWith !== undefined) throw this.#endedWith;
    this.#graceMs = start.lease?.graceMs;
    const ready = new Promise<void>((resolve, reject) => { this.#readyWaiters.push({ resolve, reject }); });
    ready.catch(() => undefined);
    const timer = setTimeout(() => this.kill(`the worker process was not ready after ${Math.round(timeoutMs / 1000)} seconds`), timeoutMs);
    try {
      // Not awaited: a process that does not read must not hold the caller; the wait below ends with the process.
      void this.#send({ t: "start", v: WORKER_CHANNEL_VERSION, start });
      await ready;
    } finally { clearTimeout(timer); }
  }

  /** The reason the process told the host its lease ended (H08b3), or undefined. Observable whether or not a turn is open. */
  get leaseLost(): string | undefined { return this.#leaseLost; }
  /** Resolves with the reason when the process says its lease ended (at once if it already has). Never rejects; it stays pending if the process ends without saying so. */
  whenLeaseLost(): Promise<string> { return this.#leaseLost !== undefined ? Promise.resolve(this.#leaseLost) : new Promise((resolve) => { this.#leaseWaiters.push(resolve); }); }

  get ready(): boolean { return this.#isReady; }
  /** Model calls the process has open through the relay right now. */
  get modelCallsInFlight(): number { return this.#fetches.size; }
  /** What the process said about itself when it was ready. */
  get info(): { readonly toolSchemaChars?: number; readonly systemPromptChars?: number } { return this.#info; }

  /** Runs the turn and waits for its result. */
  async run(requestId: string, content: string): Promise<Result> {
    if (this.#endedWith !== undefined) throw this.#endedWith;
    if (this.#resultWaiter !== undefined) throw new Error("a turn is already running");
    const result = new Promise<Result>((resolve, reject) => { this.#resultWaiter = { resolve, reject }; });
    result.catch(() => undefined);
    void this.#send({ t: "run", requestId, content });
    return result;
  }

  async #ask<T extends FromChild>(make: (id: number) => ToChild): Promise<T> {
    if (this.#endedWith !== undefined) throw this.#endedWith;
    const id = ++this.#next;
    const answer = new Promise<FromChild>((resolve, reject) => { this.#asked.set(id, { resolve, reject }); });
    answer.catch(() => undefined);
    void this.#send(make(id));
    return (await answer) as T;
  }

  /** Asks the process to compact its stored conversation; resolves with the new size estimate when it says. */
  async compact(): Promise<{ readonly contextTokens?: number }> {
    const ok = await this.#ask<Extract<FromChild, { t: "compact.ok" }>>((id) => ({ t: "compact", id }));
    return ok.contextTokens === undefined ? {} : { contextTokens: ok.contextTokens };
  }

  /** `durable` (card L04d): the process's read-back check of the checkpoint, when it ran one. */
  async checkpoint(): Promise<{ readonly checkpoint: { readonly [key: string]: never }; readonly contextTokens?: number; readonly durable?: { readonly verified: boolean; readonly error?: string } }> {
    const ok = await this.#ask<Extract<FromChild, { t: "checkpoint.ok" }>>((id) => ({ t: "checkpoint", id }));
    return { checkpoint: ok.checkpoint as never, ...(ok.contextTokens === undefined ? {} : { contextTokens: ok.contextTokens }), ...(ok.durable === undefined ? {} : { durable: ok.durable }) };
  }
  async tell(text: string): Promise<void> { await this.#ask((id) => ({ t: "tell", id, text })); }

  /**
   * Asks the process to finish, waits a moment for it to go, then ends it. Safe to repeat. A process that is still there `killWaitMs` after the kill is not waited on for ever (card L02d): `close` rejects with `ProcessNotEnded`, so the
   * caller never takes it as gone, and the process stays listed (`processes`) as asked to end and still running.
   */
  async close(): Promise<RunResult> {
    this.#endAskedAt ??= performance.now();
    if (this.#endedWith === undefined) await this.#send({ t: "close" });
    this.#run.endInput();
    const timer = setTimeout(() => this.#run.kill(), PROCESS_LIMITS.closeGraceMs);
    let bound: ReturnType<typeof setTimeout> | undefined;
    const gaveUp = new Promise<undefined>((r) => { bound = setTimeout(() => r(undefined), PROCESS_LIMITS.closeGraceMs + PROCESS_LIMITS.killWaitMs); });
    try {
      const result = await Promise.race([this.#run.result, gaveUp]);
      if (result === undefined) { this.#run.kill(); throw new ProcessNotEnded(`the worker process did not end ${Math.round((PROCESS_LIMITS.closeGraceMs + PROCESS_LIMITS.killWaitMs) / 1000)} seconds after it was asked to and killed`); }
      return result;
    } finally { clearTimeout(timer); clearTimeout(bound); this.#end(new Error("the worker process was closed")); }
  }
}
