import { createHash } from "node:crypto";
import { PRACTICAL_STARTABLE_WINDOW, grouped } from "../context/fixed-part.js";
import { MIN_WORKABLE_CONTEXT_TOKENS } from "../setup/providers.js";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { storageFollowingAuthority } from "../transfer/index.js";
import { startController, type Controller, type StartOptions, type StorageChoice } from "../api/start.js";
import { OWNER_SECRET_PREFIX } from "../admin/index.js";
import { keptSecretRefusal, providerSecretRefusal } from "../setup/reserved-secrets.js";
import { HttpModelCall } from "../chat/http-model.js";
import { reviewerCallLimits } from "../work-end/reviewer-limits.js";
import { ModelInterpreter } from "../chat/model-interpreter.js";
import { narratorFrom, stewardFrom } from "../meetings/agents.js";
import { chatRoutes } from "../chat/routed-model.js";
import { DomainError } from "../domain/errors.js";
import type { ModelEndpoint } from "../dispatch/relay.js";
import type { Principal } from "../security/principals.js";
import { PolicyService } from "../policy/policy.js";
import { RoutingService } from "../routing/service.js";
import { makeToken, newSecret } from "../security/credentials.js";
import { principalIdOf } from "../security/principals.js";
import { redactText } from "../security/redact.js";

/**
 * The launcher (card U14): starts the controller from a configuration document, makes the owner once, and keeps the owner's credential in the operating system's secret store, never in a file the
 * owner has to guard. It holds no policy of its own; everything after the start is done through the state API and the chat. The configuration is passed in already loaded and checked (the package that
 * reads and validates the document is separate), as the structural subset the launcher uses.
 */
export interface LauncherSecrets {
  resolve(name: string): Promise<string | undefined>;
  set(name: string, value: string): Promise<void>;
  remove?(name: string): Promise<boolean>;
}

export interface LauncherProvider {
  readonly adapter: string;
  readonly endpoint?: string;
  /** What the model server is (a known backend kind such as `vllm` or `radiance`); the controller refuses an unknown one. */
  readonly kind?: string;
  readonly credential?: { readonly secret: string };
  readonly enabled: boolean;
  readonly paid: boolean;
  readonly models: readonly string[];
}

export interface LauncherConfig {
  readonly installation: { readonly name: string; readonly dataDir: string; /** Where agents' checkouts live (the configuration's `installation.workspaces`): each path's file system is checked at start like the data directory's. A relative path is taken from the data directory. */ readonly workspaces?: Readonly<Record<string, { readonly path: string }>> };
  readonly controller: { readonly storage: { readonly kind: "sqlite"; readonly path: string } | { readonly kind: "postgres"; readonly url: { readonly secret: string }; readonly maxConnections: number; readonly schema?: string }; readonly databaseTransfer?: { readonly targets: readonly unknown[] } };
  readonly models: { readonly providers: Readonly<Record<string, LauncherProvider>> };
  /** The approval profile the configuration names (card U14b). Used once, for an installation that has no approval policy record yet; the owner changes it by chat afterwards. The grants and the limits of the document are not read (see the notes). */
  readonly approvals?: { readonly preset: "derived" | "strict" | "autonomous" };
}

/** The start of the name the owner's credential is kept under in the secret store; see ownerSecretName. */
export const OWNER_SECRET = OWNER_SECRET_PREFIX;
/**
 * The name of the owner's credential in the secret store for the installation in `dataDir` (an absolute path). The Linux Secret Service and the macOS Keychain are one store per user account, shared by
 * every installation of that account, so a fixed name would let a second installation's first start overwrite the first one's credential (which cannot be derived again). The name carries a digest of
 * the data directory, so each installation has its own.
 */
export const ownerSecretName = (dataDir: string): string => `${OWNER_SECRET}-${createHash("sha256").update(resolve(dataDir)).digest("hex").slice(0, 16)}`;
/** The context window assumed for a provider the configuration document names, which carries none; the owner changes it by chat (routing.provider.add replaces the provider). */
export const DEFAULT_CONTEXT_TOKENS = 36_864;

/**
 * What the launcher gives the builder of a worker host on this machine (card U14b). The builder lives outside the controller package (it needs the worker package, which the controller does not import), so the host that starts
 * the launcher passes it in. Nothing here loads or switches a model: the host's routes are the providers the owner configured.
 */
export interface LocalHostContext {
  /** The installation's data directory (a protected path: no sandbox mount may reach it). */
  readonly dataDir: string;
  readonly print: (line: string) => void;
  /**
   * Where a route's (`provider/model`) calls go: the provider's address from the owner's records (chat-edited providers included), read at each call, and its key from the secret store by the credential's NAME, read at each call.
   * `undefined` when the provider has no record. The key is never in the answer's address and never printed.
   */
  readonly endpoint: (route: string) => Promise<ModelEndpoint | undefined>;
  /** The controller being started, once it has started (the dispatcher's handle, the services). */
  readonly controller: () => Controller;
  readonly fetch?: typeof globalThis.fetch;
  /**
   * One secret by NAME, read from the secret store at the moment it is needed (the push credential an owner chose for the work-in-progress backup). The owner's own credential and the names the configuration keeps for something else (task T4: the database address, the transfer targets', the backup signing key) are refused here as everywhere. The value is for the one
   * git process the host starts and goes nowhere else: not a record, a message, a file or a log line.
   */
  readonly secret: (name: string) => Promise<string | undefined>;
  /**
   * Every secret VALUE this installation uses (model provider keys, the database address, transfer targets, the owner's credential, the push credentials), with its NAME, read at each call. The host's scan of files before a backup
   * looks for them as bytes, so a file that holds one is left out. Only names the configuration and the owner's records give are read; the store is never listed. A name with no value is left out.
   */
  readonly secretValues: () => Promise<readonly { readonly name: string; readonly value: string }[]>;
}

/** What the builder made: the start options to add (`dispatch.local`, harnesses, tools, and the environment runtime when the host can change environments), what to do once the controller is up, and how to free what it made. */
export interface LocalHostPlan {
  readonly start: Pick<StartOptions, "dispatch" | "harnesses" | "tools" | "maintenance" | "wipBackup">;
  /** Enrolls the host with the owner's authority, announces it and sets its capacity. Returns notes for the owner. */
  readonly attach: (controller: Controller, owner: Principal) => Promise<readonly string[]>;
  /** Frees what was made before the controller took it over (safe to call more than once). */
  readonly close: () => Promise<void>;
}

/** Builds the worker host, or says in plain words why this machine cannot run one (no sandbox, no usable Node.js install). */
export type LocalHostBuilder = (context: LocalHostContext) => Promise<LocalHostPlan | { readonly problem: string }>;

export interface LaunchOptions {
  readonly config: LauncherConfig;
  readonly secrets: LauncherSecrets;
  readonly argv: readonly string[];
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Where notices go. Default: standard error. */
  readonly print?: (line: string) => void;
  /** Passed to the controller as they are (tests inject the environment facts and file system detector; a host adds dispatch). */
  readonly start?: Partial<Omit<StartOptions, "storage" | "argv" | "env" | "chat">>;
  /** The model client for the chat. Default: an OpenAI-compatible HTTP client over the providers' recorded addresses. */
  readonly fetch?: typeof globalThis.fetch;
  /** The conversation listener (HTTP, local only unless the host adds TLS and host names). Absent: none. */
  readonly serve?: NonNullable<StartOptions["conversationTransport"]>;
  /** Builds a worker host on this machine. Used only when the owner has turned it on (`host.local.set`, off by default); absent: the launcher builds none and says so when the owner asks for one. */
  readonly localHost?: LocalHostBuilder;
}

export interface Launched {
  readonly controller: Controller;
  /** The owner's token. Kept in memory for this process (the chat uses it); never printed. */
  readonly ownerToken: string;
  /** Whether this start made the owner. */
  readonly ownerCreated: boolean;
  /** What the launcher did or left alone, in plain words, for the owner to read. */
  readonly notes: readonly string[];
  close(): Promise<void>;
}

/** Where the owner's backup keyring and the proof files live, beside the data directory's contents (card K01b). */
export const BACKUP_KEYRING_FILE = "backup-keyring.json";
export const BACKUP_PASSCODE_FILE = "backup-passcode";
export const BACKUP_RECOVERY_FILE = "backup-recovery.json";

const loopback = (url: string): boolean => { try { const h = new URL(url).hostname; return h === "localhost" || h === "::1" || h === "[::1]" || /^127(\.\d{1,3}){3}$/.test(h); } catch { return false; } };

/** Starts the controller from `config`, makes the owner the first time, and lets the chat reach the providers the owner has recorded. */
export async function launch(options: LaunchOptions): Promise<Launched> {
  const { config, secrets } = options;
  const print = options.print ?? ((line: string) => { process.stderr.write(`${line}\n`); });
  const dataDir = resolve(config.installation.dataDir);
  if (!isAbsolute(config.installation.dataDir)) print(`The data directory ${config.installation.dataDir} is not an absolute path; ${dataDir} is used.`);
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const notes: string[] = [];
  // Every secret the controller sends or connects with is looked up by a NAME the configuration or the owner's records give. The owner's credential is never one of them: a provider key, a database address or a
  // transfer target named like it would hand the owner's token to a model server or a database (letter case ignored, as the stores ignore it).
  const named = async (name: string): Promise<string | undefined> => {
    if (name.toLowerCase().startsWith(OWNER_SECRET)) throw new Error(`the secret name "${name.slice(0, 80)}" is reserved for the owner's credential, which is never sent to a model server or a database; name another secret`);
    return secrets.resolve(name);
  };
  // The names the configuration keeps for something else: the database address and the transfer targets' (and a backup signing key given another name). A provider's key is sent to its model server, so none of these,
  // nor the owner's credential, nor the fixed installation names, may be read as a provider's credential, whatever a record or the configuration says (the same check the provider is added under).
  const keptSecrets: readonly string[] = [
    ...(config.controller.storage.kind === "postgres" ? [config.controller.storage.url.secret] : []),
    ...((config.controller.databaseTransfer?.targets ?? []) as readonly unknown[]).flatMap((t) => { const n = (t as { url?: { secret?: unknown } } | null)?.url?.secret; return typeof n === "string" ? [n] : []; }),
    ...(options.start?.backup?.signing?.secretName === undefined ? [] : [options.start.backup.signing.secretName]),
  ];
  const providerSecret = async (name: string): Promise<string | undefined> => {
    const why = providerSecretRefusal(name, keptSecrets);
    if (why !== undefined) throw new Error(`the secret name "${name.slice(0, 80)}" cannot be a model provider's credential: ${why}; name another secret`);
    return named(name);
  };
  // The work-in-progress backup's push credential (card P02b) goes to the https remote the owner named: the same names are refused there, whatever the setting record says.
  const pushSecret = async (name: string): Promise<string | undefined> => {
    const why = keptSecretRefusal(name, keptSecrets, "a backup remote");
    if (why !== undefined) throw new Error(`the secret name "${name.slice(0, 80)}" cannot be a backup remote's credential: ${why}; name another secret`);
    return named(name);
  };

  let storage: StorageChoice;
  if (config.controller.storage.kind === "sqlite") storage = { kind: "sqlite", path: resolve(dataDir, config.controller.storage.path) };
  else {
    const url = await named(config.controller.storage.url.secret);
    if (url === undefined) throw new Error(`the configuration chooses PostgreSQL and names the secret "${config.controller.storage.url.secret}" for its address, but the secret store has none by that name; put it there first (node scripts/nimblenewt.mjs secret set ${config.controller.storage.url.secret})`);
    storage = { kind: "postgres", url, maxConnections: config.controller.storage.maxConnections, ...(config.controller.storage.schema === undefined ? {} : { schema: config.controller.storage.schema }) };
  }

  // The restart hand-over (card F04m): after a database move or rollback the authority file names the database to start on; the configuration still names the one it was written for. Follow the file, to a
  // destination the configuration lists, so a host that restarts from its configuration comes up on the new database by itself. Anything else is left to the start guard.
  if (config.controller.databaseTransfer !== undefined && config.controller.databaseTransfer.targets.length > 0) {
    const followed = await storageFollowingAuthority(storage, config.controller.databaseTransfer.targets, join(dataDir, "transfer"), (name) => named(name));
    if (followed.movedTo !== undefined) { storage = followed.storage as StorageChoice; print(`The controller database was moved to ${followed.movedTo.name} (${followed.movedTo.kind}) by a database transfer; this start uses it.`); }
  }

  // The chat reaches the providers through the addresses the owner recorded (guided setup keeps them in the controller's records); the credential is read from the secret store at each call.
  let live: Controller | undefined;
  const book = providerAddressBook(async () => (live === undefined ? undefined : live.services.setupProviders.endpoints()));
  const endpoints = book.endpoints;
  const refresh = book.refresh;
  const chatEndpoint = (route: string): ModelEndpoint | undefined => {
    const e = endpoints.get(route.slice(0, route.indexOf("/")));
    if (e === undefined) return undefined;
    return { url: e.endpoint, ...(e.kind === undefined ? {} : { kind: e.kind }), ...(e.credentialName === undefined ? {} : { headers: async () => { const key = await providerSecret(e.credentialName!); if (key === undefined) throw new Error(`the secret "${e.credentialName}" is not in the secret store`); return { authorization: `Bearer ${key}` }; } }) };
  };
  const model = new HttpModelCall({
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }), endpoint: chatEndpoint,
    limits: async (route) => {
      const kind = endpoints.get(route.slice(0, route.indexOf("/")))?.kind;
      const isReasoning = kind === "radiance" || kind === "vllm" || kind === "llama-cpp";
      const routes = live === undefined ? undefined : (await live.services.routing.get())?.routes;
      const entry = routes !== undefined && Object.hasOwn(routes, route) ? routes[route] : undefined;
      const replyTokens = entry?.maxTokens !== undefined ? Math.min(entry.maxTokens, 8192) : (isReasoning ? 4096 : 1500);
      const ceilingTokens = entry?.maxTokens !== undefined ? replyTokens : (isReasoning ? 8192 : 4096);
      const timeoutMs = isReasoning ? 90_000 : 60_000;
      return { replyTokens, ceilingTokens, timeoutMs, ...(entry?.reasoningTokens === undefined ? {} : { reasoningTokens: Math.min(entry.reasoningTokens, replyTokens - 1) }), ...(kind === undefined ? {} : { kind }) };
    },
  });
  // The second agent's own client (W09 fixes): the same addresses and credentials, with each route's reply limit, ceiling, time limit and reasoning cap (`reviewerCallLimits`): the route's declared budget (card W07) when it has
  // one, larger defaults for the kinds that serve reasoning models, the old 1,500 tokens and 60 s otherwise. Read at each call, so a budget the owner changes applies to the next questioning.
  const reviewerHttp = new HttpModelCall({
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }), endpoint: chatEndpoint,
    limits: async (route) => {
      const routes = live === undefined ? undefined : (await live.services.routing.get())?.routes;
      const entry = routes !== undefined && Object.hasOwn(routes, route) ? routes[route] : undefined;
      const kind = endpoints.get(route.slice(0, route.indexOf("/")))?.kind;
      return reviewerCallLimits({ ...(kind === undefined ? {} : { kind }), ...(entry?.maxTokens === undefined ? {} : { maxTokens: entry.maxTokens }), ...(entry?.reasoningTokens === undefined ? {} : { reasoningTokens: entry.reasoningTokens }), ...(entry?.contextTokens === undefined ? {} : { contextTokens: entry.contextTokens }) });
    },
  });
  /** A route's endpoint for the worker host's relay: read from the records at each call, the key from the secret store by name at each call. */
  const endpointOf = async (route: string): Promise<ModelEndpoint | undefined> => {
    if (live === undefined) return undefined;
    const slash = route.indexOf("/");
    if (slash <= 0) return undefined;
    const provider = route.slice(0, slash);
    const record = (await live.services.setupProviders.endpoints()).find((e) => e.provider === provider);
    if (record === undefined) return undefined;
    const name = record.credentialName;
    // No `kind` here: the relay takes an endpoint's own kind before the controller's, so the provider's recorded kind named here would go ahead of the operator's cache endpoint configuration, which the status view and
    // the controller's composition put first. The controller reads the provider's kind itself at each call when the cache configuration names none.
    return { url: record.endpoint, ...(name === undefined ? {} : { headers: async () => { const key = await providerSecret(name); if (key === undefined) throw new Error(`the secret "${name}" is not in the secret store`); return { authorization: `Bearer ${key}` }; } }) };
  };
  const routes = async (): Promise<readonly string[]> => {
    if (live === undefined) return [];
    await refresh();
    const routing = RoutingService.withEpoch(live.storage, live.epoch);
    const local = await chatRoutes(routing, { role: "coordinator", data: "local-only" })();
    // A cloud route is used for the chat only when no local one is there: the owner chose that provider for the team, and without it there would be no chat at all.
    return local.length > 0 ? local : chatRoutes(routing, { role: "coordinator", data: "cloud-allowed" })();
  };
  // The secret values in use (card P02b): looked for in files before a work-in-progress backup leaves the machine. Names come from the configuration and the owner's records only; the owner's own credential is included
  // (it must never reach a remote either), the store is never listed, and an unreadable or missing secret is left out rather than failing the backup's scan (the shapes of credentials are still checked).
  const secretNames = async (): Promise<Set<string>> => {
    const names = new Set<string>([ownerSecretName(dataDir)]);
    for (const p of Object.values(config.models.providers)) if (p.credential?.secret !== undefined) names.add(p.credential.secret);
    if (config.controller.storage.kind === "postgres") names.add(config.controller.storage.url.secret);
    for (const t of config.controller.databaseTransfer?.targets ?? []) { const n = (t as { url?: { secret?: unknown } } | null)?.url?.secret; if (typeof n === "string") names.add(n); }
    if (live !== undefined) {
      for (const e of await live.services.setupProviders.endpoints().catch(() => [])) if (e.credentialName !== undefined) names.add(e.credentialName);
      for (const n of await live.services.wipBackup.credentialNames().catch(() => [])) names.add(n);
    }
    return names;
  };
  const secretValues = async (): Promise<readonly { readonly name: string; readonly value: string }[]> => {
    const names = await secretNames();
    const out: { name: string; value: string }[] = [];
    for (const name of [...names].sort()) { const value = await secrets.resolve(name).catch(() => undefined); if (typeof value === "string" && value.length > 0) out.push({ name, value }); }
    return out;
  };
  const interpreter = new ModelInterpreter(model, routes);
  // The second agent that questions a done (card W10 wiring; the resume reviewer of L04d is not given it): the same HTTP client over the recorded provider addresses, which are re-read before each call (a restart has read none yet). It is asked
  // only on the route the owner set (`report.reviewerRoute`); with none set the controller records that no second agent questioned the report.
  const reviewerModel: NonNullable<StartOptions["reviewerModel"]> = {
    complete: async (route, request) => { await refresh(); return reviewerHttp.complete(route, request); },
    completeDetailed: async (route, request) => { await refresh(); return reviewerHttp.completeDetailed(route, request); },
  };

  // The meeting steward and narrator (card M02h, wiring): the same HTTP client, on the route the coordinator's chat uses (local first, a cloud route only when no local one is there), looked up at each call from the recorded providers.
  // ASSUMPTION: no separate route setting (`meeting.decision.stewardRoute`) is added; the owner already chooses the chat route, and a meeting summary is data of the same kind the chat sees. The calls carry no tools and the reply is only ever
  // read as an overview text or the word allow/ask; a failing, slow or nonsense reply sends the change to the owner as before. A host that passes its own steward or narrator wins.
  const meetingComplete = async (request: { readonly system: string; readonly user: string }): Promise<string> => {
    const route = (await routes())[0];
    if (route === undefined) throw new Error("no model route is available for the meeting agents");
    return model.complete(route, request);
  };
  const meetingRecords: NonNullable<StartOptions["meetingRecords"]> = {
    ...(options.start?.meetingRecords ?? {}),
    ...(options.start?.meetingRecords?.steward === undefined ? { steward: stewardFrom(meetingComplete), stewardUnavailable: async () => ((await routes()).length === 0 ? "no model route is usable for chat yet (the steward uses the chat's route)" : undefined) } : {}),
    ...(options.start?.meetingRecords?.narrate === undefined ? { narrate: narratorFrom(meetingComplete) } : {}),
  };

  // The configuration's workspace folders reach the start-up file system check (card F04h: "the worker-side start-up and U01 must pass workspaceRoots"); an explicit option from the host wins. A relative path
  // means the data directory's, not whatever the process was started in (the release launcher starts it in the release directory). `~` is not expanded (as for the data directory), so it is said.
  const configuredWorkspaces = options.start?.workspaceRoots !== undefined ? [] : Object.entries(config.installation.workspaces ?? {}).map(([name, w]) => ({ name, path: resolve(dataDir, w.path), given: w.path }));
  for (const w of configuredWorkspaces) if (w.given.startsWith("~")) print(`The workspace folder ${w.given} (installation.workspaces.${w.name}) starts with ~, which is not expanded; ${w.path} is checked.`);
  // Backups (card K01b): when the host turns the built-in backup on, the launcher gives it the secret store the rest of the product uses, so the three things the card requires are not left to each host: every backup is signed by a
  // key held in that store, the secret values in use go into encrypted backups, and the keyring the owner made on this host is used. An option the host gave itself wins. The keyring is looked for beside the data (never inside the
  // backups folder, which is what a lost disk would take); with none, backups are plain and the owner is told how to set it up. The passcode and recovery files are only the names the owner puts a file under for the moment of a proof.
  const backup = options.start?.backup === undefined ? undefined : ((): NonNullable<StartOptions["backup"]> => {
    const given = options.start!.backup!;
    const keyringFile = join(dataDir, BACKUP_KEYRING_FILE);
    const encryption = given.encryption ?? (existsSync(keyringFile) ? { keyringFile, passcodeFile: join(dataDir, BACKUP_PASSCODE_FILE), recoveryFile: join(dataDir, BACKUP_RECOVERY_FILE) } : undefined);
    if (encryption === undefined) print(`Backups are written in plain: there is no backup keyring at ${keyringFile}. Make one with: node scripts/nimblenewt.mjs backup encryption-setup ${keyringFile} --passcode-file <file> --recovery-out <file>, and restart.`);
    return { ...given, ...(encryption === undefined ? {} : { encryption }), signing: given.signing ?? { store: secrets }, secrets: given.secrets ?? { store: secrets, names: async () => [...(await secretNames())] } };
  })();
  const baseStart: StartOptions = {
    ...(options.start ?? {}),
    ...(backup === undefined ? {} : { backup }),
    ...(configuredWorkspaces.length === 0 ? {} : { workspaceRoots: configuredWorkspaces.map((w) => w.path) }),
    storage, argv: options.argv, env: options.env, print, dataDirectory: dataDir,
    ...(config.controller.databaseTransfer === undefined || config.controller.databaseTransfer.targets.length === 0 ? {} : { transfer: { ...(options.start?.transfer ?? {}), stateDirectory: join(dataDir, "transfer"), targets: options.start?.transfer?.targets ?? [], targetEntries: config.controller.databaseTransfer.targets, secrets: (name: string) => named(name) } }),
    // The Secrets form of the web chat (card U08) writes into the same store; the names this installation itself depends on (its own credential, the database address, the transfer targets') are never offered for writing.
    ...(options.start?.adminSecrets !== undefined ? {} : { adminSecrets: { store: secrets, reserved: [ownerSecretName(dataDir), ...keptSecrets] } }),
    chat: { interpreter },
    meetingRecords,
    ...(options.start?.reviewerModel === undefined && options.start?.reportInterrogation === undefined ? { reviewerModel } : {}),
    ...(options.serve === undefined ? {} : { conversationTransport: options.serve }),
  };
  let controller: Controller;
  try { controller = await startController(baseStart); } catch (error) {
    // The start-up check has printed the refusal; when workspace folders from the configuration were checked, say where they came from, since nothing else names them (they were not checked before card 17).
    if ((error as Error)?.name === "UnsupportedEnvironmentError" && configuredWorkspaces.length > 0) print(`The workspace folders checked above come from the configuration (installation.workspaces: ${configuredWorkspaces.map((w) => `${w.name} = ${w.path}`).join(", ").slice(0, 600)}). Move a refused folder to a supported local file system, remove it from the configuration, or start with --allow-unsupported-environment.`);
    throw error;
  }
  live = controller;
  let hostPlan: LocalHostPlan | undefined;
  try {
    // The worker host on this machine is the owner's choice (a record, off by default), so it is known only once the records can be read: when it is on, the controller is started again with the host built in. The first start made nothing else.
    if (await controller.services.localHost.enabled()) {
      if (options.localHost === undefined) notes.push("You turned on the worker host for this computer, but this start has no way to build one, so tasks wait for a host.");
      else {
        // A builder that throws (a package that cannot be loaded, a folder that cannot be made) is a reason the host was not started, never a reason the owner has no controller.
        let made: LocalHostPlan | { readonly problem: string };
        try { made = await options.localHost({ dataDir, print, endpoint: endpointOf, controller: () => live!, secret: (name) => pushSecret(name), secretValues, ...(options.fetch === undefined ? {} : { fetch: options.fetch }) }); } catch (error) { made = { problem: `building it failed: ${redactText(String((error as Error)?.message ?? error)).slice(0, 300)}` }; }
        if ("problem" in made) notes.push(`You turned on the worker host for this computer, but it was not started: ${made.problem}`);
        else {
          await controller.close();
          try {
            controller = await startController({ ...baseStart, ...made.start, admitAssigned: true, dispatch: { ...(made.start.dispatch ?? {}), ...(options.start?.dispatch ?? {}) } as NonNullable<StartOptions["dispatch"]>, ...(options.start?.tools === undefined ? {} : { tools: { ...(made.start.tools ?? {}), ...options.start.tools } as NonNullable<StartOptions["tools"]> }) });
            if (controller.dispatch === undefined) {
              // A dispatcher that could not be composed (for instance the host builder threw) is not an error of the start: the controller runs, and says why it has no dispatcher.
              await made.close().catch(() => undefined);
              notes.push(`You turned on the worker host for this computer, but the controller could not run agents with it, so it runs without one: ${String(controller.dispatchProblem ?? "no reason was given").slice(0, 300)}`);
            } else hostPlan = made;
          } catch (error) {
            await made.close().catch(() => undefined);
            notes.push(`You turned on the worker host for this computer, but the controller would not start with it, so it runs without one: ${String((error as Error)?.message ?? error).slice(0, 300)}`);
            controller = await startController(baseStart);
          }
          live = controller;
        }
      }
    }
    const { token, created } = await ensureOwner(controller, secrets, ownerSecretName(dataDir));
    if (created) notes.push("You are now the owner of this installation. Your credential is in this computer's secret store, not in a file.");
    const owner = await controller.services.principals.authenticate(token);
    // The approval profile of the configuration counts once: when the installation has no policy record yet. `strict` is what no record means, so it needs none. A profile the owner set by chat is never replaced by the file.
    if (config.approvals !== undefined && config.approvals.preset !== "strict") {
      const policy = PolicyService.withEpoch(controller.storage, controller.epoch, controller.services.grants);
      if ((await policy.get(owner, "installation")) === undefined) {
        await policy.set(owner, { scope: "installation", commandId: "launcher-approval-preset", profile: config.approvals.preset } as never);
        notes.push(`The approval profile from the configuration (${config.approvals.preset}) was set; change it by telling the chat.`);
      }
    }
    const have = await controller.storage.getAggregate({ kind: "routing-table", id: "routing" });
    const wanted = Object.entries(config.models.providers).filter(([, p]) => p.enabled && p.endpoint !== undefined && p.models.length > 0);
    if (have === undefined && wanted.length > 0) {
      try {
        const done = await controller.services.setupProviders.add(owner, { commandId: "launcher-providers", providers: wanted.map(([name, p]) => ({ name, location: loopback(p.endpoint!) ? "local" : "cloud", paid: p.paid, endpoint: p.endpoint!, models: p.models, contextTokens: DEFAULT_CONTEXT_TOKENS, ...(p.kind === undefined ? {} : { kind: p.kind }), ...(p.credential === undefined ? {} : { credentialName: p.credential.secret }) })) });
        notes.push(`Model providers from the configuration were registered: ${done.routes.join(", ")} (context window assumed ${DEFAULT_CONTEXT_TOKENS} tokens, only a placeholder: tell the chat the model's real window, which matters most if it is smaller: under about ${grouped(PRACTICAL_STARTABLE_WINDOW)} tokens tasks may stop with a context blocker, and under ${grouped(MIN_WORKABLE_CONTEXT_TOKENS)} the route is refused).`, ...(done.warnings ?? []));
      } catch (error) {
        notes.push(`The model providers in the configuration were not registered yet: ${error instanceof DomainError ? error.message : "a registration problem"}`);
      }
    } else if (have === undefined) notes.push("No model provider is set up yet. The chat needs one: name a model server in the configuration (models.providers) or start with `init --model-endpoint ...`.");
    if (hostPlan !== undefined) {
      // Attaching can be refused (the owner disabled host:local, the records are busy): the controller keeps running and the owner is told; the host's sandbox is freed when the controller closes.
      try { notes.push(...await hostPlan.attach(controller, owner)); } catch (error) { notes.push(`You turned on the worker host for this computer, but it could not join, so tasks wait for a host: ${String((error as Error)?.message ?? error).slice(0, 300)}`); }
    }
    await refresh();
    return { controller, ownerToken: token, ownerCreated: created, notes, close: async () => { try { await controller.close(); } finally { await hostPlan?.close().catch(() => undefined); } } };
  } catch (error) { await controller.close().catch(() => undefined); await hostPlan?.close().catch(() => undefined); throw error; }
}

/**
 * The owner exists once. The first start makes the owner's token, keeps it in the secret store and reads it back, and only then makes the owner with it: a store that cannot keep it stops the start
 * before any owner exists, and a crash at any point leaves either no owner (the next start begins again and replaces the unused token) or an owner whose token is already kept. A later start reads it back.
 */
export async function ensureOwner(controller: Controller, secrets: LauncherSecrets, secretName: string = OWNER_SECRET): Promise<{ token: string; created: boolean }> {
  const existing = await controller.storage.getAggregate({ kind: "installation", id: "installation" });
  if (existing === undefined) {
    const secret = newSecret();
    const token = makeToken(principalIdOf("owner", OWNER_NAME), secret);
    try { await secrets.set(secretName, token); if ((await secrets.resolve(secretName)) !== token) throw new Error("the value read back differs"); } catch (error) {
      throw new Error(`the secret store cannot keep the owner's credential, so no owner was made: ${String((error as Error)?.message ?? error).slice(0, 200)}`);
    }
    const issued = await controller.services.principals.bootstrapOwner({ name: OWNER_NAME, secret });
    return { token: issued.token, created: true };
  }
  const token = await secrets.resolve(secretName);
  if (token === undefined) throw new Error(`this installation has an owner, but the secret store has no credential named "${secretName}" for it (the name follows the data directory; a moved data directory looks for a new name). The credential is shown once and cannot be derived again: put it back under that name (node scripts/nimblenewt.mjs secret set ${secretName}), or restore the installation's backup.`);
  try { await controller.services.principals.authenticate(token); } catch { throw new Error(`the credential "${secretName}" in the secret store is not the owner's current credential; restore the right one`); }
  return { token, created: false };
}

const OWNER_NAME = "owner";

export const launcherDir = (file: string): string => dirname(resolve(file));

/**
 * The provider addresses the launcher's own model client (the chat and the second agent) looks routes up in, refreshed from the owner's records before calls. Each refresh reads first and swaps the whole map in one step:
 * the chat and the second agent refresh concurrently, and a map cleared before the read would leave a call that looks its route up meanwhile with no endpoint. `read` gives undefined while there is no controller yet.
 */
export function providerAddressBook(read: () => Promise<readonly { readonly provider: string; readonly endpoint: string; readonly credentialName?: string; readonly kind?: string }[] | undefined>): { readonly endpoints: ReadonlyMap<string, { readonly endpoint: string; readonly credentialName?: string; readonly kind?: string }>; refresh(): Promise<void> } {
  const endpoints = new Map<string, { endpoint: string; credentialName?: string; kind?: string }>();
  return {
    endpoints,
    refresh: async () => {
      const found = await read();
      if (found === undefined) return;
      endpoints.clear();
      for (const e of found) endpoints.set(e.provider, { endpoint: e.endpoint, ...(e.credentialName === undefined ? {} : { credentialName: e.credentialName }), ...(typeof e.kind === "string" ? { kind: e.kind } : {}) });
    },
  };
}
