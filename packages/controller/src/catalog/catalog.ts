import { createHash } from "node:crypto";
import { parseName, type Layer } from "@nimblenewt/registry";
import type { DeskService } from "../context/desks.js";
import { DomainError } from "../domain/errors.js";
import { derivedId } from "../domain/ids.js";
import { onlyKnown, projectId as checkProjectId, taskId as checkTaskId, text, type View } from "../domain/model.js";
import { CommandRunner, view, type RunnerOptions } from "../domain/runner.js";
import { allows, expiryTime } from "../security/access.js";
import { scopedCommandId } from "../security/credentials.js";
import type { NoActor, Principal } from "../security/principals.js";
import { redactText } from "../security/redact.js";
import { canonicalJson } from "../storage/json.js";
import { pushNotice, readNotices, type ToolboxNotice } from "./notices.js";
import type { AggregateRef, ControllerStorage, JsonObject } from "../storage/types.js";

/** What a catalogued artifact is: a skill is instructions; a tool also has an executable. */
export type ArtifactKind = "skill" | "tool";
export const OPERATING_SYSTEMS = ["linux", "darwin", "win32"] as const;
export const ARCHITECTURES = ["x64", "arm64"] as const;

/** What a version declares about itself (card T01). */
export interface Manifest {
  readonly purpose: string;
  readonly input: JsonObject;
  readonly output: JsonObject;
  /** The program or file to start, relative to the artifact; absent for a skill that only carries instructions. */
  readonly entryPoint?: string;
  readonly interpreter?: { readonly name: string; readonly version: string };
  readonly os: readonly (typeof OPERATING_SYSTEMS)[number][];
  readonly arch: readonly (typeof ARCHITECTURES)[number][];
  readonly dependencies: readonly { readonly name: string; readonly version: string }[];
  /** Actions the artifact asks for. Asking grants nothing: a run still needs the grants (this is what the owner reads). */
  readonly requestedAccess: readonly string[];
  readonly limits: { readonly cpus: number; readonly memoryMb: number; readonly seconds: number };
  readonly cancellation: "cooperative" | "kill-only";
  readonly recovery: "restart" | "resume" | "none";
}

export interface SourceRef { readonly recordId: string; readonly revision: number; readonly digest: string; /** Whose original work it is (the desk owner). */ readonly author: string }

/** One immutable version of a catalogued artifact. Nothing here is ever rewritten; revocation is a separate record. */
export interface VersionBody {
  readonly name: string;
  readonly layer: Layer;
  readonly kind: ArtifactKind;
  readonly version: string;
  readonly manifest: Manifest;
  readonly instructional: SourceRef;
  readonly executable?: SourceRef;
  /** A digest over everything above: the identity of this version. */
  readonly digest: string;
  readonly registeredBy: string;
  readonly registeredAt: string;
  /** Set by retention for the moment between deciding to drop this version and dropping it (card T02c): no new run of it starts meanwhile. A claim older than `CLAIM_MS`, or stamped in the future, is void. */
  readonly dropping?: string;
  /** A personal copy of a shared version (card T08): which shared tool, which exact version and its digest. Part of this version's identity. The copy uses the same recorded sources, read back by digest. */
  readonly copiedFrom?: CopiedFrom;
}
/**
 * Who may discover, read and run a shared (`toolbox.`) entry (card T08). Stored by durable identity only: role names (a role's ID), team IDs and project IDs, never a display name. `all` stands alone;
 * otherwise an agent belongs when one of its roles or its team is listed, or (for a project) when it holds a grant naming that project and, for a run, the run is in that project. Absent: every holder
 * of `catalog.read` (the behaviour before audiences existed).
 */
export interface Audience { readonly all?: true; readonly roles?: readonly string[]; readonly teams?: readonly string[]; readonly projects?: readonly string[] }
export interface CopiedFrom { readonly name: string; readonly version: string; readonly digest: string }
/** The fork lineage of one shared entry (card T08): every personal copy made of it, so a maintainer sees who forked which version and a revocation can be told to each fork. One entry per agent, copy name and base version (the newest copy version); bounded by `CATALOG_LIMITS.forks` in all and `CATALOG_LIMITS.forksPerAgent` per agent. */
export interface ForkBody { readonly name: string; readonly forks: readonly { readonly copy: string; readonly version: string; readonly owner: string; readonly baseVersion: string; readonly baseDigest: string; readonly at: string }[] }
export interface EntryBody { readonly name: string; readonly layer: Layer; readonly kind: ArtifactKind; readonly owner?: string; readonly latest: string; /** Every published version, in publication order. */ readonly versions: readonly string[]; /** The versions revoked. Revoking changes the entry, so a run in flight notices. */ readonly revoked: readonly string[]; /** The versions no longer chosen when no version is named (a newer one was rolled back, or the owner set it aside). They still resolve by name and version, so a paused task resumes silently on the one it used. */ readonly deprecated?: readonly string[]; /** Shared entries only (card T08): who it is for. */ readonly audience?: Audience }
/** What the owner chose for calls of a version that are running when it is revoked (owner decision, 2026-10-30): let them end, cancel them, or stop them and pause their tasks (`pause` was added by card T02c). Absent: nobody was asked (the caller is not chat, or gave no answer), and the policy in force answers (the operator's startup option, else the owner's standing setting, default `finish`). */
export type RunningCallsChoice = "finish" | "cancel" | "pause";
export interface RevocationBody { readonly revokedBy: string; readonly reason: string; readonly at: string; /** The owner's choice for calls that were running (card T02d: recorded so a process that did not take the revoke command applies the same choice to its own running calls). Absent: nobody was asked. */ readonly runningCalls?: RunningCallsChoice }
export interface UsageBody {
  readonly versionId: string;
  readonly name: string;
  readonly version: string;
  readonly digest: string;
  readonly usedBy: string;
  readonly taskId: string;
  readonly projectId: string;
  readonly at: string;
}

/** What a host can run, as the worker reports it. */
export interface HostFacts {
  readonly os: (typeof OPERATING_SYSTEMS)[number];
  readonly arch: (typeof ARCHITECTURES)[number];
  readonly interpreters: Readonly<Record<string, string>>;
  readonly packages: Readonly<Record<string, string>>;
  readonly cpus: number;
  readonly memoryMb: number;
}
export interface HostCheck { readonly ok: boolean; readonly reasons: readonly string[] }

/**
 * The versions consumers of one shared tool stay on (card T08: "consumers stay on their pinned version until they opt in"). An agent is pinned to the version of its first run of the tool; a call that names no version then
 * resolves to the pin, not to the newest release. The pin moves only when the agent opts in (`toolbox.optin`) or the owner moves it. Keyed by the shared entry; bounded by `CATALOG_LIMITS.pins`.
 */
export interface PinEntry { readonly agent: string; readonly version: string; readonly at: string; /** Who set it: the agent itself, or the owner. */ readonly by: string; readonly how: "first-use" | "opt-in" }
export interface PinBody { readonly name: string; readonly pins: readonly PinEntry[] }
export const PINS_KIND = "catalog-pins";
export const pinsRef = (canonical: string): AggregateRef => ({ kind: PINS_KIND, id: derivedId("cpn", canonical) });
export const CATALOG_LIMITS = { purpose: 500, schemaBytes: 8192, entryPoint: 200, dependencies: 50, access: 50, scan: 5000, page: 200, versions: 500, audience: 20, forks: 500, forksPerAgent: 20, pins: 1000 } as const;
const AGENT_RECORD_ID = /^agt-[a-z2-7]{20}$/;
/** The short name of a shared tool (`lint` for `toolbox.lint`), for the words of a notice. */
const shortOf = (canonical: string): string => canonical.replace(/^toolbox\./, "");
/** The action that lets an agent maintain shared toolbox entries (card T08). Granted for every project (`*`) it covers every audience; granted for one project it covers entries whose audience is only that project (or several it holds it in). */
export const TOOLBOX_MANAGE = "toolbox.manage";
const ROLE_NAME = /^[a-z][a-z0-9-]{0,39}$/;
const TEAM_ID = /^team-[a-z2-7]{20}$/;
const PROJECT_ID = /^proj-[a-z2-7]{20}$/;
const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const ACCESS = /^(?:\*|[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)*(?:\.\*)?)$/;
const PLAIN_NAME = /^[a-z][a-z0-9._-]{0,63}$/;
const ENTRY = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/;
const invalid = (field: string, message: string): never => { throw new DomainError("invalid_command", `${field}: ${message}`, { field }); };
const compare = (a: string, b: string): number => { const x = a.split(".").map(Number); const y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] as number) < (y[i] as number) ? -1 : 1; return 0; };
const sha = (value: string): string => createHash("sha256").update(value).digest("hex");

/** The action a run needs: `tool.<canonical name>` with the namespace's underscore written as a hyphen (an action has no underscore). */
export const runAction = (canonical: string): string => `tool.${canonical.replace(/^a_/, "a-")}`;
/** The canonical name behind a tool-path name (the inverse of `runAction`'s underscore rule). */
export const canonicalOfPath = (pathName: string): string => (pathName.startsWith("a-") ? `a_${pathName.slice(2)}` : pathName);
/** The record ID of one published version. */
export const versionIdOf = (canonical: string, version: string): string => derivedId("cav", `${canonical}|${version}`);
/** How long a retention claim on a version holds new runs off before it is void (a crash between the claim and the drop must not block a tool for good). */
export const CLAIM_MS = 10 * 60_000;
/**
 * The versions retention never drops whatever `keep` says: the highest ever published, the highest one that resolves now (not revoked, not set aside: after a rollback this is an older version the tool really
 * runs on), and the newest one that is not revoked (so an entry whose latest was revoked still has a version to fall back to).
 */
export function protectedVersions(e: Pick<EntryBody, "latest" | "versions" | "revoked" | "deprecated">): Set<string> {
  const keep = new Set<string>([e.latest]);
  const sorted = [...e.versions].sort(compare).reverse();
  const live = sorted.find((v) => !e.revoked.includes(v) && !(e.deprecated ?? []).includes(v));
  if (live !== undefined) keep.add(live);
  const unrevoked = sorted.find((v) => !e.revoked.includes(v));
  if (unrevoked !== undefined) keep.add(unrevoked);
  return keep;
}
/** The version chosen when no version is named: the highest published one that is neither revoked nor set aside (undefined when none is left). */
export function chosenVersion(e: Pick<EntryBody, "versions" | "revoked" | "deprecated">): string | undefined {
  return e.versions.filter((v) => !e.revoked.includes(v) && !(e.deprecated ?? []).includes(v)).sort(compare).reverse()[0];
}
/** Compares two major.minor.patch versions. */
export const compareVersions = compare;
/**
 * The text a shared release (or a personal copy of one) was made from, kept with the version (card T08): the release stays readable when its desk record later changes or is archived. Keyed by the version's record ID. A revoked
 * version is never served from it (revoking removes it), and the owner's deletion of a source record removes it with the record (retention's deletion gathers it through `sources`).
 */
export interface SnapshotBody { readonly versionId: string; readonly name: string; readonly version: string; readonly digest: string; readonly sources: readonly string[]; readonly instructions: string; readonly executable?: string; readonly at: string }
export const SNAPSHOT_KIND = "catalog-snapshot";
export const snapshotRef = (versionId: string): AggregateRef => ({ kind: SNAPSHOT_KIND, id: versionId });
/**
 * The text of the parts a proposal's author wrote (card T08), kept with the proposal while it waits, so the author superseding a record or retention archiving it does not strand the proposal. Keyed by the proposal's ID. Only the
 * parts the author wrote are kept (a part left as the base has it is the base's, with the base's own snapshot). Removed when the proposal is released, rejected or withdrawn; the owner's deletion of a source record removes it with
 * the record (retention's deletion gathers it through `sources`, as for a release's snapshot), and the proposal's text is then unavailable.
 */
export interface ProposalTextBody { readonly proposalId: string; readonly digest: string; readonly sources: readonly string[]; readonly instructions?: string; readonly executable?: string; readonly at: string }
export const PROPOSAL_TEXT_KIND = "toolbox-proposal-text";
export const proposalTextRef = (proposalId: string): AggregateRef => ({ kind: PROPOSAL_TEXT_KIND, id: proposalId });
/** The audit entries a write that removes kept proposal text carries (storage requires one per removed record). */
export const proposalTextAudit = (changes: readonly { readonly type: string; readonly ref: AggregateRef }[], why: string): { type: string; subject: AggregateRef; detail: JsonObject }[] =>
  changes.filter((c) => c.type === "delete" && c.ref.kind === PROPOSAL_TEXT_KIND).map((c) => ({ type: "toolbox.proposal.text.remove", subject: c.ref, detail: { proposalId: c.ref.id, why } }));
/** What `extra` adds to a version's write: its changes, and the audit entries of records it removes that the catalogue does not describe itself (an author's oldest ended proposal, card T08). */
export type ExtraChanges = readonly import("../storage/types.js").Change[] | { readonly changes: readonly import("../storage/types.js").Change[]; readonly audit: readonly import("../storage/types.js").AuditEntry[] };
function snapshotOf(v: VersionBody, texts: { instructions: string; executable?: string }, at: string): SnapshotBody {
  return { versionId: versionIdOf(v.name, v.version), name: v.name, version: v.version, digest: v.digest, sources: [...new Set([v.instructional.recordId, ...(v.executable === undefined ? [] : [v.executable.recordId])])], instructions: texts.instructions, ...(texts.executable === undefined ? {} : { executable: texts.executable }), at };
}
/** The personal namespace of a principal: `a_` plus a fixed digest of its ID, so it can be neither chosen nor reused. */
export const personalNamespace = (principalId: string): string => `a_${sha(`agent-namespace\0${principalId}`).slice(0, 16)}`;
/** The canonical shared name for `toolbox.<name>` or the short `<name>` (card T08: the owner says "the lint tool", not its namespace). Anything else is refused. */
export function toolboxName(value: unknown): string {
  if (typeof value !== "string") return invalid("name", "must be a shared tool name (toolbox.<name> or <name>)");
  const full = parseName(value);
  if (full !== null) return full.layer === "toolbox" ? full.canonical : invalid("name", "must be a shared tool name (toolbox.<name> or <name>)");
  const short = parseName(`toolbox.${value}`);
  return short !== null && short.layer === "toolbox" ? short.canonical : invalid("name", "must be a shared tool name (toolbox.<name> or <name>)");
}
const quote = (v: string): string => JSON.stringify(v.slice(0, 60));
/** An audience in words, for records and screens: "all agents", or the roles, teams and projects it lists (by their IDs; a screen may add names). */
export function audienceWords(audience: Audience | undefined): string {
  if (audience === undefined || audience.all === true) return "all agents";
  const parts = [
    ...((audience.roles ?? []).length === 0 ? [] : [`roles ${audience.roles!.join(", ")}`]),
    ...((audience.teams ?? []).length === 0 ? [] : [`teams ${audience.teams!.join(", ")}`]),
    ...((audience.projects ?? []).length === 0 ? [] : [`projects ${audience.projects!.join(", ")}`]),
  ];
  return parts.join("; ");
}
/**
 * Whether a principal holds a live grant naming exactly this project (a grant for every project does not count): what "in the project" means for a project audience. The grant must also still be usable
 * there (`allows`: not expired, not under a standing restriction, inside a task credential's project), so an agent the owner has restricted in a project is not counted as in it.
 */
const holdsIn = (by: Principal, project: string): boolean => {
  if (by.taskScope !== undefined && by.taskScope.projectId !== project) return false;
  if (by.asOf === undefined) return false;
  // Each grant naming the project is judged alone (another grant, such as one for every project, does not lend it life). A grant for the whole project stays usable there despite a restriction on one
  // resource in it (that resource is not the project), so only restrictions naming no resource take it away; a grant for one resource meets the restrictions on that resource too.
  const general = (by.restrictions ?? []).filter((r) => r.resource === undefined);
  // Each grant is judged on a copy, which does not carry the loader's clock (`judgedBy`): the time is read from `by` itself, so the copy is judged at the same moment as `allows(by, ...)` would be.
  const now = expiryTime(by);
  return by.grants.some((g) => g.project === project && allows({ ...by, grants: [g], restrictions: g.resource === undefined ? general : (by.restrictions ?? []) }, g.action, project, g.resource === undefined ? { now } : { resource: g.resource, now }));
};
/** Whether an agent holds `toolbox.manage` anywhere (for every project, or for at least one). */
export const maintainsAnywhere = (by: Principal): boolean => by.kind === "agent" && (allows(by, TOOLBOX_MANAGE, undefined) || by.grants.some((g) => g.project !== "*" && allows(by, TOOLBOX_MANAGE, g.project)));
/**
 * Whether `by` may manage an entry with this audience (card T08): the owner always; an agent holding `toolbox.manage` for every project, any audience; an agent holding it for some projects only, an
 * audience made of those projects alone (no roles, teams or all agents, which reach beyond them). An absent audience means all agents, so only a holder for every project manages it. Authority is the
 * grant on the principal's durable identity: a role, title or name gives none.
 */
export function mayManage(by: Principal, audience: Audience | undefined): boolean {
  if (by.kind === "owner") return true;
  if (by.kind !== "agent") return false;
  if (allows(by, TOOLBOX_MANAGE, undefined)) return true;
  if (audience === undefined || audience.all === true || (audience.roles ?? []).length > 0 || (audience.teams ?? []).length > 0) return false;
  const projects = audience.projects ?? [];
  return projects.length > 0 && projects.every((p) => allows(by, TOOLBOX_MANAGE, p));
}
/** Reads one stored record (a `CommandRunner.get`): what the visibility rule below needs from storage. */
export type CatalogRecordReader = (kind: string, id: string) => Promise<{ readonly body: unknown } | undefined>;
/**
 * Whether `by` may see a catalog entry (card T08 for shared entries). The one rule for every path that reveals an entry, its versions or their digests: the catalogue itself, and the dependency records
 * that name a tool version or a shared entry. The owner sees all; an agent its own personal entries; a holder of `catalog.read` system entries and the shared entries whose audience includes it. A
 * maintainer whose grant covers a shared entry sees and reads it; a run (`projectId` given) still needs the audience.
 */
export async function mayReadCatalogEntry(get: CatalogRecordReader, by: Principal, e: Pick<EntryBody, "layer" | "owner" | "audience">, projectId?: string): Promise<boolean> {
  if (by.kind === "owner") return true;
  if (e.layer === "agent") return e.owner === by.id;
  if (!allows(by, "catalog.read", undefined)) return false;
  if (e.layer !== "toolbox") return true;
  return (projectId === undefined && mayManage(by, e.audience)) || inAudience(get, by, e.audience, projectId);
}
/**
 * Whether an agent belongs to a shared entry's audience (card T08). Roles and team come from the agent record behind the principal's durable identity (`agent:<ID>`), so a rename changes nothing and a
 * retired agent belongs to nothing. A project audience counts a grant naming that project exactly (a grant for every project is not membership of each), and for a run (`projectId` given) only that project.
 */
async function inAudience(get: CatalogRecordReader, by: Principal, audience: Audience | undefined, projectId?: string): Promise<boolean> {
  if (by.kind === "owner" || audience === undefined || audience.all === true) return true;
  if (by.kind !== "agent") return false;
  const projects = audience.projects ?? [];
  if (projectId !== undefined ? projects.includes(projectId) : projects.some((p) => holdsIn(by, p))) return true;
  if ((audience.roles ?? []).length === 0 && (audience.teams ?? []).length === 0) return false;
  const agent = by.id.startsWith("agent:") ? (await get("agent", by.id.slice("agent:".length)))?.body as { roles?: readonly string[]; teamId?: string; state?: string; principalId?: string } | undefined : undefined;
  if (agent === undefined || agent.state !== "active" || agent.principalId !== by.id) return false;
  return (agent.roles ?? []).some((r) => (audience.roles ?? []).includes(r)) || (agent.teamId !== undefined && (audience.teams ?? []).includes(agent.teamId));
}

function checkSchema(value: unknown, field: string): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return invalid(field, "must be a JSON object (a schema)");
  const json = canonicalJson(value as JsonObject);
  if (Buffer.byteLength(json, "utf8") > CATALOG_LIMITS.schemaBytes) invalid(field, `must be at most ${CATALOG_LIMITS.schemaBytes} bytes`);
  // A schema may refer only to itself: no reference or identifier that a validator could fetch from elsewhere.
  const walk = (node: unknown, depth: number): void => {
    if (depth > 32) invalid(field, "is nested too deeply");
    if (Array.isArray(node)) { for (const x of node) walk(x, depth + 1); return; }
    if (typeof node !== "object" || node === null) return;
    for (const [key, v] of Object.entries(node)) {
      if ((key === "$ref" || key === "$dynamicRef") && !(typeof v === "string" && v.startsWith("#"))) invalid(field, "may refer only to itself ($ref starting with #)");
      if (key === "$id" || (key === "$anchor" && typeof v !== "string")) invalid(field, `may not set ${key}`);
      if (key === "$schema" && !(typeof v === "string" && /^https:\/\/json-schema\.org\/[A-Za-z0-9/._#-]*$/.test(v))) invalid(field, "$schema may only name a json-schema.org dialect");
      walk(v, depth + 1);
    }
  };
  walk(value, 0);
  return value as JsonObject;
}

/** Checks and normalises a manifest; every problem names the field. */
export function checkManifest(value: unknown, kind: ArtifactKind): Manifest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return invalid("manifest", "must be an object");
  const m = value as Record<string, unknown>;
  onlyKnown(m, ["purpose", "input", "output", "entryPoint", "interpreter", "os", "arch", "dependencies", "requestedAccess", "limits", "cancellation", "recovery"]);
  const purpose = redactText(text(m["purpose"], "manifest.purpose", { min: 1, max: CATALOG_LIMITS.purpose }));
  const list = <T extends string>(field: string, allowed: readonly T[], raw: unknown): T[] => {
    if (!Array.isArray(raw) || raw.length < 1 || raw.some((x) => !allowed.includes(x as T))) invalid(`manifest.${field}`, `must list one or more of ${allowed.join(", ")}`);
    return [...new Set(raw as T[])].sort();
  };
  const os = list("os", OPERATING_SYSTEMS, m["os"]);
  const arch = list("arch", ARCHITECTURES, m["arch"]);
  const deps = m["dependencies"] ?? [];
  if (!Array.isArray(deps) || deps.length > CATALOG_LIMITS.dependencies) invalid("manifest.dependencies", `must be a list of at most ${CATALOG_LIMITS.dependencies}`);
  const dependencies = (deps as unknown[]).map((d, i) => {
    const x = d as { name?: unknown; version?: unknown };
    if (typeof d !== "object" || d === null || typeof x.name !== "string" || !PLAIN_NAME.test(x.name) || typeof x.version !== "string" || !/^[0-9A-Za-z.+-]{1,40}$/.test(x.version)) return invalid(`manifest.dependencies[${i}]`, "needs a name and an exact version");
    return { name: x.name, version: x.version };
  });
  const access = m["requestedAccess"] ?? [];
  if (!Array.isArray(access) || access.length > CATALOG_LIMITS.access || access.some((a) => typeof a !== "string" || !ACCESS.test(a))) invalid("manifest.requestedAccess", "must be a list of action names");
  const l = m["limits"] as { cpus?: unknown; memoryMb?: unknown; seconds?: unknown } | undefined;
  const whole = (v: unknown, field: string, max: number): number => (typeof v === "number" && Number.isSafeInteger(v) && v >= 1 && v <= max ? v : invalid(`manifest.limits.${field}`, `must be a whole number from 1 to ${max}`));
  if (typeof l !== "object" || l === null) invalid("manifest.limits", "needs cpus, memoryMb and seconds");
  const limits = { cpus: whole(l!.cpus, "cpus", 256), memoryMb: whole(l!.memoryMb, "memoryMb", 1_000_000), seconds: whole(l!.seconds, "seconds", 86_400) };
  if (m["cancellation"] !== "cooperative" && m["cancellation"] !== "kill-only") invalid("manifest.cancellation", "must be cooperative or kill-only");
  if (m["recovery"] !== "restart" && m["recovery"] !== "resume" && m["recovery"] !== "none") invalid("manifest.recovery", "must be restart, resume or none");
  const entryPoint = m["entryPoint"];
  const interpreter = m["interpreter"] as { name?: unknown; version?: unknown } | undefined;
  if (kind === "tool") {
    if (typeof entryPoint !== "string" || !ENTRY.test(entryPoint) || entryPoint.includes("..") || /(^|\/)\.(\/|$)|\/\/|\/$/.test(entryPoint)) invalid("manifest.entryPoint", "a tool needs an entry point (a relative path)");
    if (interpreter !== undefined && (typeof interpreter !== "object" || interpreter === null || typeof interpreter.name !== "string" || !PLAIN_NAME.test(interpreter.name) || typeof interpreter.version !== "string" || !/^[0-9A-Za-z.+-]{1,40}$/.test(interpreter.version))) invalid("manifest.interpreter", "needs a name and an exact version");
  } else if (entryPoint !== undefined || interpreter !== undefined) invalid("manifest.entryPoint", "a skill carries instructions only and has no entry point or interpreter");
  return {
    purpose, input: checkSchema(m["input"], "manifest.input"), output: checkSchema(m["output"], "manifest.output"),
    ...(typeof entryPoint === "string" ? { entryPoint } : {}), ...(interpreter === undefined ? {} : { interpreter: { name: interpreter.name as string, version: interpreter.version as string } }),
    os, arch, dependencies, requestedAccess: [...new Set(access as string[])].sort(), limits, cancellation: m["cancellation"] as Manifest["cancellation"], recovery: m["recovery"] as Manifest["recovery"],
  };
}

/** Whether a host can run a manifest, and if not why, in words. Pure. */
export function checkHost(manifest: Manifest, host: HostFacts): HostCheck {
  const reasons: string[] = [];
  if (!manifest.os.includes(host.os)) reasons.push(`it supports ${manifest.os.join(", ")} and this host is ${host.os}`);
  if (!manifest.arch.includes(host.arch)) reasons.push(`it supports ${manifest.arch.join(", ")} and this host is ${host.arch}`);
  if (manifest.interpreter !== undefined && host.interpreters[manifest.interpreter.name] !== manifest.interpreter.version) reasons.push(`it needs ${manifest.interpreter.name} ${manifest.interpreter.version}, and this host has ${host.interpreters[manifest.interpreter.name] ?? "none"}`);
  for (const d of manifest.dependencies) if (host.packages[d.name] !== d.version) reasons.push(`it needs ${d.name} ${d.version}, and this host has ${host.packages[d.name] ?? "none"}`);
  if (host.cpus < manifest.limits.cpus) reasons.push(`it asks for ${manifest.limits.cpus} CPUs and this host has ${host.cpus}`);
  if (host.memoryMb < manifest.limits.memoryMb) reasons.push(`it asks for ${manifest.limits.memoryMb} MB of memory and this host has ${host.memoryMb}`);
  return { ok: reasons.length === 0, reasons };
}

export interface RegisterCommand extends NoActor {
  /** The canonical name (`<namespace>.<name>`). A personal registrant gives only the short name and gets its own namespace; the owner may name `toolbox.x` or `nimblenewt.x`. */
  readonly name: string;
  readonly kind: ArtifactKind;
  readonly version: string;
  readonly manifest: unknown;
  /** The registrant's own accepted desk record holding the instructions. */
  readonly instructionsRecordId: string;
  /** For a tool: the registrant's own accepted desk record holding the executable. */
  readonly executableRecordId?: string;
  /** Shared names only (card T08): who the entry is for. Left out, the entry keeps the audience it has; a maintainer's first release of a name must give one. */
  readonly audience?: unknown;
}

/**
 * The durable catalog of skills and tools (card T01), over the protected naming of F07: personal (`a_<id>`), shared (`toolbox`) and system (`nimblenewt`) artifacts, each version immutable and
 * identified by a digest over its manifest and its exact instructional and executable sources. A personal registration is accepted only from the registrant's own accepted original work (the desk
 * refuses another desk's content and copies of it); shared and system releases are the owner's and are separate versions, so a personal edit can never change a shared one. A skill carries
 * instructions only and cannot run anything; a run of a tool needs a grant naming it and the host to satisfy its manifest, and records who used which exact version, in which task and project.
 */
/** Optional B05 adoption gate consulted by `authorizeRun`: answers when an exact tool version was withdrawn from adoption in `projectId` so future use stops. */
export type AdoptionGate = (call: { readonly projectId: string; readonly name: string; readonly version: string; readonly digest: string }) => Promise<{ readonly adoptionId: string; readonly why: "regression" | "decision" } | undefined>;
export interface CatalogOptions extends RunnerOptions { readonly adoptionGate?: AdoptionGate }

export class CatalogService {
  readonly #runner: CommandRunner;
  readonly #desks: DeskService;
  readonly #adoptionGate: AdoptionGate | undefined;

  readonly #revoked = new Set<(name: string, version: string, runningCalls: RunningCallsChoice | undefined, owner: Principal | undefined) => void>();

  private constructor(runner: CommandRunner, desks: DeskService, adoptionGate?: AdoptionGate) { this.#runner = runner; this.#desks = desks; this.#adoptionGate = adoptionGate; }

  /**
   * Tells `listener` (name, version) after a revocation has been committed (T02b: what happens to work in flight is the listener's policy). A repeat of an already-committed revoke tells again, so a listener must be idempotent;
   * a listener that throws never undoes the revocation. Returns the way to stop listening.
   */
  onRevoked(listener: (name: string, version: string, runningCalls: RunningCallsChoice | undefined, owner: Principal | undefined) => void): () => void { this.#revoked.add(listener); return () => { this.#revoked.delete(listener); }; }

  static withEpoch(storage: ControllerStorage, epoch: number, desks: DeskService, options: CatalogOptions = {}): CatalogService {
    const { adoptionGate, ...rest } = options;
    return new CatalogService(new CommandRunner(storage, epoch, rest), desks, adoptionGate);
  }

  /** Registers a version. A personal one by an agent from its own work; a shared or system one by the owner. */
  async register(by: Principal, command: RegisterCommand): Promise<{ versionId: string; name: string; digest: string }> {
    onlyKnown(command, ["commandId", "name", "kind", "version", "manifest", "instructionsRecordId", "executableRecordId", "audience"]);
    if (command.kind !== "skill" && command.kind !== "tool") invalid("kind", "must be skill or tool");
    if (typeof command.version !== "string" || !VERSION.test(command.version)) invalid("version", "must be major.minor.patch");
    if ((command.kind === "tool") !== (command.executableRecordId !== undefined)) invalid("executableRecordId", command.kind === "tool" ? "a tool needs its executable record" : "a skill has no executable record");
    let canonical: string;
    // A maintainer (card T08): an agent holding `toolbox.manage` releases shared names, never system ones, from an accepted shared record it can read.
    const named = by.kind === "agent" ? parseName(command.name) : null;
    const maintainer = named !== null && named.layer !== "agent";
    if (by.kind === "owner") {
      const parsed = parseName(command.name);
      if (parsed === null || parsed.layer === "agent") return invalid("name", "the owner registers shared (toolbox.<name>) or system (nimblenewt.<name>) names");
      canonical = parsed.canonical;
    } else if (maintainer) {
      if (named.layer === "protected") throw new DomainError("forbidden", "toolbox.manage does not cover NimbleNewt's own (nimblenewt.) commands; only the owner releases those");
      if (!maintainsAnywhere(by)) throw new DomainError("forbidden", `${by.id} may not publish shared tools (it needs ${TOOLBOX_MANAGE})`);
      canonical = named.canonical;
    } else {
      if (by.kind !== "agent") throw new DomainError("forbidden", `${by.id} may not register skills or tools`);
      if (!allows(by, "catalog.register", undefined)) throw new DomainError("forbidden", `${by.id} may not register skills or tools`);
      canonical = `${personalNamespace(by.id)}.${typeof command.name === "string" ? command.name : ""}`;
      if (parseName(canonical) === null) invalid("name", "must be lower-case letters, digits and single hyphens, at most 28 characters");
    }
    const parsed = parseName(canonical)!;
    if (command.audience !== undefined && parsed.layer !== "toolbox") invalid("audience", "only a shared (toolbox.) name has an audience");
    const audience = command.audience === undefined ? undefined : await this.#checkAudience(command.audience);
    if (maintainer && audience !== undefined && !mayManage(by, audience)) throw new DomainError("forbidden", `${by.id} may not publish to that audience (its ${TOOLBOX_MANAGE} does not cover it)`);
    const manifest = checkManifest(command.manifest, command.kind);
    // Only the registrant's own accepted original work is accepted: the desk refuses another desk's content and copies of it.
    const instructions = await this.#source(by, command.instructionsRecordId, maintainer);
    const executable = command.executableRecordId === undefined ? undefined : await this.#source(by, command.executableRecordId, maintainer);
    const pins = [instructions, ...(executable === undefined ? [] : [executable])].map((s) => ({ ref: { kind: "desk-record", id: s.ref.recordId }, revision: s.ref.revision }));
    return this.#publish(by, "catalog.register", command.commandId, {
      canonical, layer: parsed.layer, kind: command.kind, version: command.version, manifest, instructional: instructions.ref, ...(executable === undefined ? {} : { executable: executable.ref }),
      texts: { instructions: instructions.text, ...(executable === undefined ? {} : { executable: executable.text }) }, pins, ...(audience === undefined ? {} : { audience }), maintainer,
    });
  }

  /**
   * The write of a new version (register, and a shared release from an accepted proposal). `extra` runs inside the same guarded write after the catalogue's own checks and adds changes to it (the proposal's decision and the author's
   * notice), so a release and the decision that made it are one record or neither. A shared (`toolbox.`) version also stores a snapshot of its released text (card T08), so it stays readable if its desk record later changes.
   */
  async #publish(by: Principal, op: string, commandId: string, plan: {
    canonical: string; layer: Layer; kind: ArtifactKind; version: string; manifest: Manifest; instructional: SourceRef; executable?: SourceRef;
    texts: { instructions: string; executable?: string }; pins: readonly { ref: AggregateRef; revision: number }[]; audience?: Audience; maintainer: boolean;
    /** Reads the texts and pins inside the write instead (a release from a proposal): a repeat of a committed release is then answered from its record before anything is read again. */
    sources?: () => Promise<{ texts: { instructions: string; executable?: string }; pins: readonly { ref: AggregateRef; revision: number }[] }>;
    /** A shared release from a proposal: the version the entry must still be choosing (an improvement), or `absent` (a promotion names a free name). */
    expect?: { chosen: string } | "absent";
    payload?: JsonObject;
  }, extra?: (prior: EntryBody | undefined, made: { versionId: string; digest: string }) => Promise<ExtraChanges>): Promise<{ versionId: string; name: string; digest: string }> {
    const { canonical, layer, kind, version, manifest, instructional, executable, audience, maintainer } = plan;
    if (typeof version !== "string" || !VERSION.test(version)) invalid("version", "must be major.minor.patch");
    const entryId = derivedId("cat", canonical);
    const versionId = derivedId("cav", `${canonical}|${version}`);
    const body: Omit<VersionBody, "digest"> = { name: canonical, layer, kind, version, manifest, instructional, ...(executable === undefined ? {} : { executable }), registeredBy: by.id, registeredAt: this.#runner.now() };
    const { registeredBy: _by, registeredAt: _at, ...identity } = body;
    void _by; void _at;
    const digest = sha(canonicalJson(identity as unknown as JsonObject));
    const full: VersionBody = { ...body, digest };
    await this.#runner.command(op, { commandId: scopedCommandId(by.id, commandId), actor: by.id }, async () => ({
      payload: { name: canonical, kind, version, digest, ...(audience === undefined ? {} : { audience: audience as unknown as JsonObject }), ...(plan.payload ?? {}) },
      build: async () => {
        const entry = await this.#runner.get("catalog-entry", entryId);
        const existing = await this.#runner.get("catalog-version", versionId);
        const prior = entry?.body as unknown as EntryBody | undefined;
        if (prior !== undefined && prior.layer === "agent" && prior.owner !== by.id) throw new DomainError("forbidden", "that name belongs to another agent");
        if (prior !== undefined && prior.kind !== kind) throw new DomainError("invalid_command", `${canonical} is a ${prior.kind}; a name keeps its kind`, { field: "kind" });
        if (maintainer) {
          // A maintainer changes only entries whose audience its grant covers; a name's first release names who it is for.
          if (prior === undefined && audience === undefined) throw new DomainError("invalid_command", "audience: a maintainer names who a new shared tool is for (all agents, roles, teams or projects)", { field: "audience" });
          if (prior !== undefined && !mayManage(by, prior.audience)) throw new DomainError("forbidden", `${by.id} may not change ${canonical}: its ${TOOLBOX_MANAGE} does not cover that tool's audience`);
        }
        if (plan.expect === "absent" && prior !== undefined) throw new DomainError("command_conflict", `${canonical} exists now; propose an improvement of it instead`);
        if (plan.expect !== undefined && plan.expect !== "absent") {
          const chosen = prior === undefined ? undefined : chosenVersion(prior);
          if (chosen !== plan.expect.chosen) throw new DomainError("stale_revision", `${canonical} is at ${chosen ?? "no live version"}, not ${plan.expect.chosen}, which the proposal is against; rebase it first (toolbox.proposal.rebase)`);
        }
        const vref: AggregateRef = { kind: "catalog-version", id: versionId };
        const eref: AggregateRef = { kind: "catalog-entry", id: entryId };
        if (existing !== undefined) {
          // The same bytes again are a no-op; different bytes under a published version are refused.
          if ((existing.body as unknown as VersionBody).digest !== digest) throw new DomainError("command_conflict", `${canonical} ${version} is already published with different content; versions are immutable`);
          if (extra !== undefined) throw new DomainError("invalid_command", `${canonical} ${version} is already published; name a higher version`, { field: "version" });
          return { ref: vref, creates: false, changes: [{ type: "check", ref: vref, expectedRevision: existing.revision }], detail: { name: canonical, version, existing: true } };
        }
        if (prior !== undefined && compare(version, prior.latest) <= 0) throw new DomainError("invalid_command", `${canonical} is at ${prior.latest}; a new version must be higher`, { field: "version" });
        if ((prior?.versions.length ?? 0) >= CATALOG_LIMITS.versions) throw new DomainError("unavailable", `${canonical} already has ${CATALOG_LIMITS.versions} versions`);
        const keepAudience = audience ?? prior?.audience;
        const { texts, pins } = plan.sources === undefined ? plan : await plan.sources();
        const nextEntry: EntryBody = { name: canonical, layer, kind, ...(layer === "agent" ? { owner: by.id } : {}), latest: version, versions: [...(prior?.versions ?? []), version], revoked: prior?.revoked ?? [], ...(prior?.deprecated === undefined ? {} : { deprecated: prior.deprecated }), ...(keepAudience === undefined ? {} : { audience: keepAudience }) };
        const added = extra === undefined ? [] : await extra(prior, { versionId, digest });
        const more = "changes" in added ? added.changes : added;
        const audit = [...proposalTextAudit(more, "released"), ...("changes" in added ? added.audit : [])];
        return {
          ref: vref, creates: true,
          changes: [
            { type: "create", ref: vref, body: full as unknown as JsonObject },
            ...(layer === "toolbox" ? [{ type: "create" as const, ref: snapshotRef(versionId), body: snapshotOf(full, texts, this.#runner.now()) as unknown as JsonObject }] : []),
            // The source records must still be as they were read: retention may archive or remove one between that read and this write (it reads the catalog's sources just before its own write). A record `extra` changes in
            // this write (a proposal's text, removed at its release) is checked by that change's own revision.
            ...pins.filter((p, i, all) => all.findIndex((o) => o.ref.kind === p.ref.kind && o.ref.id === p.ref.id) === i && !more.some((c) => c.ref.kind === p.ref.kind && c.ref.id === p.ref.id)).map((p) => ({ type: "check" as const, ref: p.ref, expectedRevision: p.revision })),
            entry === undefined ? { type: "create", ref: eref, body: nextEntry as unknown as JsonObject } : { type: "update", ref: eref, expectedRevision: entry.revision, body: nextEntry as unknown as JsonObject },
            ...more,
          ],
          detail: { name: canonical, version, kind, layer },
          ...(audit.length === 0 ? {} : { audit }),
          contention: async () => new DomainError("stale_revision", `${canonical} changed at the same moment; ${op === "catalog.register" ? "register" : "ask"} again`),
        };
      },
    }));
    // Consumers pinned to an older version are told a newer one is in use now; they stay where they are until they opt in (card T08).
    if (layer === "toolbox") await this.#noticeNewer(canonical);
    return { versionId, name: canonical, digest };
  }

  /**
   * A shared release from an accepted proposal (card T08), for the proposal service: the decider is the owner or a maintainer whose grant covers the audience, exactly as for `register`. The parts are the proposal's: a part the
   * proposal left as it was is the base version's released text (read back by digest, from its desk record or its snapshot); a part the author wrote is the author's accepted, shared, original desk record, still exactly as proposed.
   * The decider needs no desk grant of its own: the author gave the text to the maintainers by proposing it. `extra` adds the proposal's decision to the same write. Nothing else is authorised by it: no grant, push, merge or deploy.
   */
  async releaseProposal(by: Principal, command: {
    commandId: string; name: string; kind: ArtifactKind; version: string; manifest: Manifest;
    parts: { instructions: { ref: SourceRef; base?: string }; executable?: { ref: SourceRef; base?: string } };
    audience?: Audience; expect: { chosen: string } | "absent"; payload: JsonObject;
    /** The proposal whose kept text (`PROPOSAL_TEXT_KIND`) is read when an author's record has moved on since it was proposed. */
    proposalId?: string;
  }, extra: (prior: EntryBody | undefined, made: { versionId: string; digest: string }) => Promise<ExtraChanges>): Promise<{ versionId: string; name: string; digest: string }> {
    const parsed = parseName(command.name);
    if (parsed === null || parsed.layer !== "toolbox") return invalid("name", "must be a shared tool name");
    const maintainer = by.kind === "agent";
    if (by.kind !== "owner" && !(maintainer && maintainsAnywhere(by))) throw new DomainError("forbidden", `${by.id} may not publish shared tools (it needs ${TOOLBOX_MANAGE})`);
    if (maintainer && command.audience !== undefined && !mayManage(by, command.audience)) throw new DomainError("forbidden", `${by.id} may not publish to that audience (its ${TOOLBOX_MANAGE} does not cover it)`);
    // Read inside the guarded write (after the runner has looked for a record of this command), so a repeat of a committed acceptance is answered from its record even when the author's records changed since.
    const sources = async (): Promise<{ texts: { instructions: string; executable?: string }; pins: { ref: AggregateRef; revision: number }[] }> => {
      const texts: { instructions?: string; executable?: string } = {};
      const pins: { ref: AggregateRef; revision: number }[] = [];
      for (const part of ["instructions", "executable"] as const) {
        const p = command.parts[part];
        if (p === undefined) continue;
        if (p.base !== undefined) {
          const baseVersion = (await this.#runner.get("catalog-version", p.base))?.body as unknown as VersionBody | undefined;
          const src = baseVersion === undefined ? undefined : part === "instructions" ? baseVersion.instructional : baseVersion.executable;
          const got = baseVersion === undefined || src === undefined || src.digest !== p.ref.digest ? "changed" : await this.#released({ ...baseVersion, id: p.base }, part, (await this.#entryOf(baseVersion.name))?.revoked.includes(baseVersion.version) === true);
          if (typeof got === "string") throw new DomainError("invalid_command", `the ${part} the proposal keeps from its base version can no longer be read as released`);
          texts[part] = got.text; pins.push(got.pin);
          continue;
        }
        const found = await this.#runner.get("desk-record", p.ref.recordId);
        const record = found?.body as unknown as { owner?: string; status?: string; visibility?: string; body?: unknown; origin?: unknown; copiedFrom?: unknown; archived?: unknown; deleted?: unknown } | undefined;
        if (record?.deleted !== undefined) throw new DomainError("invalid_command", `the proposed ${part} was deleted by the owner; the author revises the proposal`);
        if (found === undefined || record === undefined || record.owner !== p.ref.author || found.revision !== p.ref.revision || typeof record.body !== "string" || sha(record.body) !== p.ref.digest) {
          // The record moved on (superseded, archived): the text kept with the proposal when it was proposed, checked by digest.
          const kept = command.proposalId === undefined ? undefined : await this.#runner.get(PROPOSAL_TEXT_KIND, command.proposalId);
          const text = (kept?.body as unknown as ProposalTextBody | undefined)?.[part];
          if (kept === undefined || typeof text !== "string" || sha(text) !== p.ref.digest) throw new DomainError("invalid_command", `the proposed ${part} is no longer as it was proposed; the author revises the proposal`);
          texts[part] = text; pins.push({ ref: proposalTextRef(command.proposalId!), revision: kept.revision });
          continue;
        }
        if (record.visibility === "private" || record.status !== "accepted" || record.origin !== undefined || record.copiedFrom !== undefined || record.archived !== undefined || record.deleted !== undefined) throw new DomainError("invalid_command", `the proposed ${part} is no longer an accepted, shared, original desk record`);
        texts[part] = record.body; pins.push({ ref: { kind: "desk-record", id: found.id }, revision: found.revision });
      }
      return { texts: texts as { instructions: string; executable?: string }, pins };
    };
    return this.#publish(by, "toolbox.proposal.accept", command.commandId, {
      canonical: parsed.canonical, layer: "toolbox", kind: command.kind, version: command.version, manifest: command.manifest, instructional: command.parts.instructions.ref,
      ...(command.parts.executable === undefined ? {} : { executable: command.parts.executable.ref }), texts: { instructions: "" }, pins: [], sources,
      ...(command.audience === undefined ? {} : { audience: command.audience }), maintainer, expect: command.expect, payload: command.payload,
    }, extra);
  }

  /**
   * Withdraws a version for good. It is no longer chosen and a run of it is refused; nothing is deleted (retention may later blank its executable text, never its record, digest or the revocation). The owner revokes any version;
   * a holder of `toolbox.manage` (card T08) revokes a shared version its grant covers, and says what happens to calls running now (`finish` or `cancel`: pausing tasks stays the owner's). The release's snapshot goes in the same
   * write (a revoked version is never served from one). Afterwards each agent that keeps a personal copy of that version is sent a notice (`toolbox.notices`); the copy itself is not changed.
   */
  async revoke(by: Principal, command: NoActor & { name: string; version: string; reason: string; runningCalls?: RunningCallsChoice }): Promise<void> {
    const maintainer = by.kind === "agent" && parseName(command.name)?.layer === "toolbox" && maintainsAnywhere(by);
    if (by.kind !== "owner" && !maintainer) throw new DomainError("forbidden", `${by.id} is not the owner; only the owner revokes a version (or, for a shared tool, a holder of ${TOOLBOX_MANAGE} covering its audience)`);
    onlyKnown(command, ["commandId", "name", "version", "reason", "runningCalls"]);
    if (command.runningCalls !== undefined && command.runningCalls !== "finish" && command.runningCalls !== "cancel" && command.runningCalls !== "pause") invalid("runningCalls", "must be finish, cancel or pause");
    if (maintainer && command.runningCalls !== "finish" && command.runningCalls !== "cancel") invalid("runningCalls", "a maintainer says finish or cancel for the calls running now; pausing their tasks is the owner's decision");
    const runningCalls = command.runningCalls;
    const parsed = parseName(command.name);
    if (parsed === null) return invalid("name", "is not a canonical name");
    if (typeof command.version !== "string" || !VERSION.test(command.version)) invalid("version", "must be major.minor.patch");
    const reason = redactText(text(command.reason, "reason", { min: 1, max: 500 }));
    const versionId = derivedId("cav", `${command.name}|${command.version}`);
    const ref: AggregateRef = { kind: "catalog-revocation", id: versionId };
    const eref: AggregateRef = { kind: "catalog-entry", id: derivedId("cat", command.name) };
    await this.#runner.command("catalog.revoke", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { versionId, reason, ...(runningCalls === undefined ? {} : { runningCalls }) },
      build: async () => {
        const entry = await this.#runner.get(eref.kind, eref.id);
        const prior = entry?.body as unknown as EntryBody | undefined;
        if (entry === undefined || prior === undefined || !prior.versions.includes(command.version)) throw new DomainError("not_found", `${command.name} ${command.version} is not in the catalog`);
        // The same answers as for setting a version aside: a maintainer that may neither change nor read the entry learns nothing of it; one that may read it but not change it is refused.
        if (maintainer && !mayManage(by, prior.audience) && !(await this.#mayReadEntry(by, prior))) throw new DomainError("not_found", `${command.name} ${command.version} is not in the catalog`);
        if (maintainer && (prior.layer !== "toolbox" || !mayManage(by, prior.audience))) throw new DomainError("forbidden", `${by.id} may not revoke ${command.name}: its ${TOOLBOX_MANAGE} does not cover that tool's audience`);
        if (prior.revoked.includes(command.version) || (await this.#runner.get(ref.kind, ref.id)) !== undefined) throw new DomainError("invalid_command", "that version is already revoked", { field: "version" });
        const body: RevocationBody = { revokedBy: by.id, reason, at: this.#runner.now(), ...(runningCalls === undefined ? {} : { runningCalls }) };
        const next: EntryBody = { ...prior, revoked: [...prior.revoked, command.version] };
        const snap = await this.#runner.get(SNAPSHOT_KIND, versionId);
        return {
          ref, creates: true,
          changes: [
            { type: "create", ref, body: body as unknown as JsonObject }, { type: "update", ref: eref, expectedRevision: entry.revision, body: next as unknown as JsonObject },
            ...(snap === undefined ? [] : [{ type: "delete" as const, ref: snapshotRef(versionId), expectedRevision: snap.revision }]),
          ],
          ...(snap === undefined ? {} : { audit: [{ type: "catalog.snapshot.remove", subject: snapshotRef(versionId), detail: { name: command.name, version: command.version, why: "revoked" } }] }),
          detail: { name: command.name, version: command.version }, contention: async () => new DomainError("stale_revision", "the catalog entry changed at the same moment; revoke again"),
        };
      },
    }));
    // The listeners stop or let finish the calls running now; only the owner's revocation can pause their tasks (a maintainer gives no principal to pause them with).
    for (const listener of [...this.#revoked]) { try { listener(command.name, command.version, runningCalls, by.kind === "owner" ? by : undefined); } catch { /* the revocation stands whatever a listener does */ } }
    if (parsed.layer === "toolbox") { await this.#noticeForks(command.name, command.version, reason); await this.#noticeRevokedPins(command.name, command.version, reason); }
  }

  /**
   * Sends each agent that keeps a personal copy of a revoked shared version a notice in its toolbox inbox (card T08). One write per agent, keyed by the version, so a repeat of the revoke sends each once. Best effort: a notice that
   * cannot be written leaves the pull answer (`toolbox.copies` says the base was revoked) as the record.
   */
  async #noticeForks(name: string, version: string, reason: string): Promise<void> {
    const lineage = ((await this.#runner.get("catalog-forks", derivedId("cfk", name)))?.body as unknown as ForkBody | undefined)?.forks ?? [];
    const owners = new Map<string, string[]>();
    for (const f of lineage) if (f.baseVersion === version) owners.set(f.owner, [...(owners.get(f.owner) ?? []), `${f.copy} ${f.version}`]);
    for (const [owner, copies] of owners) {
      const one = copies.length === 1;
      try {
        await pushNotice(this.#runner, owner, { key: `revoked|${name}|${version}`, kind: "revocation", name, version, text: `${name} ${version} was revoked: ${reason}. Your personal ${one ? "copy" : "copies"} ${copies.slice(0, 5).join(", ")} ${one ? "was" : "were"} made from it and ${one ? "is" : "are"} unchanged; decide whether to keep using ${one ? "it" : "them"}.` });
      } catch { /* the pull answer stays */ }
    }
  }

  /**
   * Whether a version has been revoked, as the store says now (card T02d). A tool execution service in ANOTHER process learns of a revocation only from the store (the listener of `onRevoked` is in the process that took the command),
   * so it asks this for the versions its running calls use. No principal and no content: it answers who, when and the owner's choice for running calls. A name that is not canonical, an unknown version or one not revoked answer `undefined`.
   */
  async revocationOf(name: string, version: string): Promise<{ readonly revokedBy: string; readonly at: string; readonly runningCalls?: RunningCallsChoice } | undefined> {
    const parsed = parseName(name);
    if (parsed === null || typeof version !== "string" || !VERSION.test(version)) return undefined;
    const entry = (await this.#runner.get("catalog-entry", derivedId("cat", parsed.canonical)))?.body as unknown as EntryBody | undefined;
    if (entry === undefined || !entry.revoked.includes(version)) return undefined;
    const r = (await this.#runner.get("catalog-revocation", derivedId("cav", `${parsed.canonical}|${version}`)))?.body as unknown as RevocationBody | undefined;
    if (r === undefined) return undefined;
    const choice = r.runningCalls === "finish" || r.runningCalls === "cancel" || r.runningCalls === "pause" ? r.runningCalls : undefined;
    return { revokedBy: r.revokedBy, at: r.at, ...(choice === undefined ? {} : { runningCalls: choice }) };
  }

  /**
   * Where one exact version stands now, as the store says (card B05: an adoption in force is consulted against it). No principal and no content, like `revocationOf`: the caller has already checked its
   * own right to the thing it asks about. `revoked` is read from the entry's list (not from the revocation record, so a missing record still counts as revoked); `setAside` is the owner's (or a
   * maintainer's) deprecation or a rollback past it. A name that is not canonical, a version not published in the entry, or one whose version record is gone (dropped by retention) answer `undefined`.
   */
  async standingOf(name: string, version: string): Promise<{ readonly digest: string; readonly revoked: boolean; readonly setAside: boolean } | undefined> {
    const parsed = parseName(name);
    if (parsed === null || typeof version !== "string" || !VERSION.test(version)) return undefined;
    const entry = await this.#entryOf(parsed.canonical);
    if (entry === undefined || !Array.isArray(entry.versions) || !entry.versions.includes(version)) return undefined;
    const found = (await this.#runner.get("catalog-version", versionIdOf(parsed.canonical, version)))?.body as unknown as VersionBody | undefined;
    if (found === undefined || found.version !== version || typeof found.digest !== "string") return undefined;
    // A damaged list fails toward stricter: a `revoked` that is not a list counts as revoked, a `deprecated` present but not a list as set aside.
    return { digest: found.digest, revoked: !Array.isArray(entry.revoked) || entry.revoked.includes(version), setAside: entry.deprecated !== undefined && (!Array.isArray(entry.deprecated) || entry.deprecated.includes(version)) };
  }

  /**
   * The owner sets versions aside without withdrawing them (card T02): they are no longer chosen when a caller names no version, but a task that pinned one still resolves and runs it (a resume does not break), and
   * the record is kept for inspection. A revoked version is a different thing and is refused.
   */
  async deprecate(owner: Principal, command: NoActor & { name: string; version: string; reason: string }): Promise<void> {
    await this.#setAside(owner, "catalog.deprecate", command, (prior) => (prior.versions.includes(command.version) ? [command.version] : []));
  }

  /**
   * Returns an entry to an earlier release (card T02): every published version above `toVersion` is set aside (deprecated), so the highest one left is `toVersion`. Nothing is deleted or rewritten, a version that
   * was revoked stays revoked, and `toVersion` must be published and not revoked.
   */
  async rollback(owner: Principal, command: NoActor & { name: string; toVersion: string; reason: string }): Promise<void> {
    await this.#setAside(owner, "catalog.rollback", { ...command, version: command.toVersion }, (prior) => prior.versions.filter((v) => compare(v, command.toVersion) > 0 && !prior.revoked.includes(v)), true);
  }

  async #setAside(owner: Principal, op: string, command: NoActor & { name: string; version: string; reason: string }, choose: (prior: EntryBody) => string[], mustBeLive = false): Promise<void> {
    // A toolbox maintainer (card T08) may do this for a shared entry its grant covers; nothing else but the owner may.
    const maintainer = owner.kind === "agent" && parseName(command.name)?.layer === "toolbox" && maintainsAnywhere(owner);
    if (owner.kind !== "owner" && !maintainer) throw new DomainError("forbidden", `${owner.id} is not the owner; only the owner (or, for a shared tool, a holder of ${TOOLBOX_MANAGE}) changes which version is chosen`);
    onlyKnown(command, ["commandId", "name", "version", "reason", "toVersion"]);
    const parsed = parseName(command.name);
    if (parsed === null) invalid("name", "is not a canonical name");
    if (typeof command.version !== "string" || !VERSION.test(command.version)) invalid("version", "must be major.minor.patch");
    const reason = redactText(text(command.reason, "reason", { min: 1, max: 500 }));
    const eref: AggregateRef = { kind: "catalog-entry", id: derivedId("cat", command.name) };
    await this.#runner.command(op, { commandId: scopedCommandId(owner.id, command.commandId), actor: owner.id }, async () => ({
      payload: { name: command.name, version: command.version, reason },
      build: async () => {
        const entry = await this.#runner.get(eref.kind, eref.id);
        const prior = entry?.body as unknown as EntryBody | undefined;
        if (entry === undefined || prior === undefined || !prior.versions.includes(command.version)) throw new DomainError("not_found", `${command.name} ${command.version} is not in the catalog`);
        // A maintainer that may neither change nor read the entry learns nothing about it: the same answer as for a version that does not exist.
        if (maintainer && prior.layer === "toolbox" && !mayManage(owner, prior.audience) && !(await this.#mayReadEntry(owner, prior))) throw new DomainError("not_found", `${command.name} ${command.version} is not in the catalog`);
        if (maintainer && (prior.layer !== "toolbox" || !mayManage(owner, prior.audience))) throw new DomainError("forbidden", `${owner.id} may not change ${command.name}: its ${TOOLBOX_MANAGE} does not cover that tool's audience`);
        if (mustBeLive && prior.revoked.includes(command.version)) throw new DomainError("invalid_command", "that version is revoked; roll back to one that is not", { field: "toVersion" });
        const add = choose(prior).filter((v) => !(prior.deprecated ?? []).includes(v));
        const aside = [...(prior.deprecated ?? []), ...add];
        // Going back to a version that had itself been set aside brings it back into use.
        const next: EntryBody = { ...prior, deprecated: mustBeLive ? aside.filter((v) => v !== command.version) : aside };
        return { ref: eref, creates: false, changes: [{ type: "update", ref: eref, expectedRevision: entry.revision, body: next as unknown as JsonObject }], detail: { name: command.name, version: command.version, setAside: add.length, reason }, contention: async () => new DomainError("stale_revision", "the catalog entry changed at the same moment; ask again") };
      },
    }));
    if (parseName(command.name)?.layer === "toolbox") await this.#noticeSetAside(command.name, reason);
  }

  /**
   * The past revocations, newest first (owner only): which version, why, who and when. Never any content. `total` counts them all; at most `limit` (default 50, up to 200) are listed. Retention never
   * drops a revoked version (it may only blank its executable text, after `revokedBytesDays` and only while `revokedBytesBlank` is on), so its version record and its revocation record both stay.
   */
  async revocations(owner: Principal, query: { name?: string; limit?: number } = {}): Promise<{ items: { name: string; version: string; reason: string; revokedBy: string; at: string }[]; total: number; partial?: true }> {
    if (owner.kind !== "owner") throw new DomainError("forbidden", `${owner.id} is not the owner; only the owner reads past revocations`);
    onlyKnown(query, ["name", "limit"]);
    const limit = query.limit ?? 50;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > CATALOG_LIMITS.page) invalid("limit", `must be 1 to ${CATALOG_LIMITS.page}`);
    if (query.name !== undefined && parseName(query.name) === null) invalid("name", "is not a canonical name");
    const all: { name: string; version: string; reason: string; revokedBy: string; at: string }[] = [];
    // The entry says which versions of a name were revoked; the revocation record says why. A name is looked at through its entry, so the scan is bounded by the entries.
    let scanned = 0; let partial = false;
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list("catalog-entry", { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id; scanned += 1;
        const e = a.body as unknown as EntryBody;
        if (query.name !== undefined && e.name !== query.name) continue;
        for (const v of e.revoked) {
          const r = (await this.#runner.get("catalog-revocation", derivedId("cav", `${e.name}|${v}`)))?.body as unknown as RevocationBody | undefined;
          if (r !== undefined) all.push({ name: e.name, version: v, reason: r.reason, revokedBy: r.revokedBy, at: r.at });
        }
      }
      if (page.length < 200) break;
      if (scanned >= CATALOG_LIMITS.scan) { partial = true; break; }
    }
    all.sort((x, y) => (x.at === y.at ? (x.name + x.version < y.name + y.version ? -1 : 1) : x.at < y.at ? 1 : -1));
    return { items: all.slice(0, limit), total: all.length, ...(partial ? { partial: true as const } : {}) };
  }

  /**
   * Versions that retention may drop (card T02c, K06): for each name, every version that is not among the newest `keep` published versions, is not one `protectedVersions` keeps (the latest, the highest live, the newest unrevoked), and was not revoked (a revoked version stays as the
   * record of the revocation). Nothing is dropped here; the retention runner shows these, checks what resumable tasks still use, and calls `dropVersion`. `ageDays` is since registration. Bounded by `limit`; `partial` says
   * more exist or the scan stopped.
   */
  async retentionCandidates(by: Principal, keep: number, limit: number): Promise<{ items: { name: string; version: string; versionId: string; revision: number; ageDays: number }[]; partial: boolean }> {
    if (by.kind !== "owner" && by.kind !== "service" && by.kind !== "host") throw new DomainError("forbidden", `${by.id} may not read what retention would drop`);
    if (!Number.isSafeInteger(keep) || keep < 1 || keep > CATALOG_LIMITS.versions) invalid("keep", `must be 1 to ${CATALOG_LIMITS.versions}`);
    const items: { name: string; version: string; versionId: string; revision: number; ageDays: number }[] = [];
    let partial = false; let scanned = 0;
    const now = Date.parse(this.#runner.now());
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list("catalog-entry", { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id; scanned += 1;
        const e = a.body as unknown as EntryBody;
        const ordered = [...e.versions].sort(compare);
        const protect = protectedVersions(e);
        for (const v of ordered.slice(0, Math.max(0, ordered.length - keep))) {
          if (protect.has(v) || e.revoked.includes(v)) continue;
          const id = derivedId("cav", `${e.name}|${v}`);
          const found = await this.#runner.get("catalog-version", id);
          if (found === undefined) continue;
          if (items.length >= limit) { partial = true; continue; }
          items.push({ name: e.name, version: v, versionId: id, revision: found.revision, ageDays: Math.max(0, Math.floor((now - Date.parse((found.body as unknown as VersionBody).registeredAt)) / 86_400_000)) });
        }
      }
      if (page.length < 200) break;
      if (scanned >= CATALOG_LIMITS.scan) { partial = true; break; }
    }
    items.sort((x, y) => (x.name === y.name ? compare(x.version, y.version) : x.name < y.name ? -1 : 1));
    return { items, partial };
  }

  /**
   * Drops one version for retention (card T02c) in two steps, so a run cannot start on a version while it goes. First the version is CLAIMED: its record is updated (`dropping`), which refuses every new run of it and
   * makes any run being recorded at that moment fail its revision check. Then `holds` is asked (the caller reads what resumable tasks, calls pinned to it (in any state), environments and dependency records still need, now that nothing new can
   * start); if anything holds the version the claim is lifted and nothing is dropped. Only then are the version record and its place in the entry removed together, guarded by the revisions seen and by the claim still being in force (a claim older than `CLAIM_MS`, or from the future, is void, so a run may have started: the claim is lifted and nothing is dropped). The latest, the highest live
   * one (what the tool resolves to), the newest unrevoked one and any revoked one are refused, and so is a version that is among the newest `keep` now. Its usage records stay: they are history, not a copy.
   * Returns `{ dropped: false }` when it changed or is gone since it was listed, and `held` with the reasons when something still needs it.
   */
  async dropVersion(by: Principal, drop: { name: string; version: string; revision: number; keep: number }, holds?: (versionId: string) => Promise<readonly string[] | undefined>): Promise<{ dropped: boolean; held?: readonly string[] }> {
    if (by.kind !== "owner" && by.kind !== "service" && by.kind !== "host") throw new DomainError("forbidden", `${by.id} may not drop a version`);
    const versionId = derivedId("cav", `${drop.name}|${drop.version}`);
    const eref: AggregateRef = { kind: "catalog-entry", id: derivedId("cat", drop.name) };
    const vref: AggregateRef = { kind: "catalog-version", id: versionId };
    const stale = (error: unknown): boolean => error instanceof DomainError && (error.code === "stale_revision" || error.code === "not_found");
    const eligible = (e: EntryBody): boolean => {
      const ordered = [...e.versions].sort(compare);
      return !protectedVersions(e).has(drop.version) && !e.revoked.includes(drop.version) && ordered.slice(0, Math.max(0, ordered.length - drop.keep)).includes(drop.version);
    };
    const claimAt = this.#runner.now();
    let claimed: number;
    try {
      const done = await this.#runner.command("catalog.retention.claim", { commandId: `rtk-${sha(`${versionId}|${drop.revision}|${claimAt}`).slice(0, 40)}`, actor: by.id }, async () => ({
        payload: { versionId, revision: drop.revision, at: claimAt },
        build: async () => {
          const entry = await this.#runner.get(eref.kind, eref.id);
          const found = await this.#runner.get(vref.kind, vref.id);
          if (entry === undefined || found === undefined || found.revision !== drop.revision) throw new DomainError("stale_revision", "changed since the preview");
          if (!eligible(entry.body as unknown as EntryBody)) throw new DomainError("stale_revision", "it is no longer a version retention may drop");
          const body = { ...(found.body as unknown as VersionBody), dropping: claimAt };
          return { ref: vref, creates: false, changes: [{ type: "update", ref: vref, expectedRevision: found.revision, body: body as unknown as JsonObject }, { type: "check", ref: eref, expectedRevision: entry.revision }], detail: { name: drop.name, version: drop.version, rule: "catalog-versions-kept", step: "claim" } };
        },
      }));
      claimed = done.revision;
    } catch (error) {
      if (stale(error)) return { dropped: false };
      throw error;
    }
    const lift = async (): Promise<void> => {
      try {
        await this.#runner.command("catalog.retention.release", { commandId: `rtu-${sha(`${versionId}|${claimed}`).slice(0, 40)}`, actor: by.id }, async () => ({
          payload: { versionId, revision: claimed },
          build: async () => {
            const found = await this.#runner.get(vref.kind, vref.id);
            if (found === undefined || found.revision !== claimed) throw new DomainError("stale_revision", "already changed");
            const { dropping: _gone, ...rest } = found.body as unknown as VersionBody;
            return { ref: vref, creates: false, changes: [{ type: "update", ref: vref, expectedRevision: claimed, body: rest as unknown as JsonObject }], detail: { name: drop.name, version: drop.version, step: "release" } };
          },
        }));
      } catch { /* the claim is void after CLAIM_MS whatever happens here */ }
    };
    try {
      let why: readonly string[] | undefined;
      try { why = holds === undefined ? undefined : await holds(versionId); } catch { why = ["the check of what still needs it failed, so it is kept"]; }
      if (why !== undefined) { await lift(); return { dropped: false, held: why }; }
      await this.#runner.command("catalog.retention.drop", { commandId: `rtc-${sha(`${versionId}|${drop.revision}|${claimAt}`).slice(0, 40)}`, actor: by.id }, async () => ({
        payload: { versionId, revision: claimed },
        build: async () => {
          const entry = await this.#runner.get(eref.kind, eref.id);
          const found = await this.#runner.get(vref.kind, vref.id);
          if (entry === undefined || found === undefined || found.revision !== claimed) throw new DomainError("stale_revision", "changed since the claim");
          // authorizeRun treats a claim older than CLAIM_MS, or stamped in the future, as void, and a run it lets start does not change this record's revision. So a slow check (or a clock set back) between the claim
          // and here may have let a run start; the drop goes ahead only while the claim would still have held that run back.
          const held = Date.parse(this.#runner.now()) - Date.parse(claimAt);
          if (!(held >= 0 && held < CLAIM_MS)) throw new DomainError("stale_revision", "the claim ran out before the drop");
          const e = entry.body as unknown as EntryBody;
          if (!eligible(e)) throw new DomainError("stale_revision", "it is no longer a version retention may drop");
          const next: EntryBody = { ...e, versions: e.versions.filter((v) => v !== drop.version), ...(e.deprecated === undefined ? {} : { deprecated: e.deprecated.filter((v) => v !== drop.version) }) };
          // A shared release's snapshot (card T08) goes with its version.
          const snap = await this.#runner.get(SNAPSHOT_KIND, versionId);
          return { ref: vref, creates: false, changes: [{ type: "delete", ref: vref, expectedRevision: found.revision }, { type: "update", ref: eref, expectedRevision: entry.revision, body: next as unknown as JsonObject }, ...(snap === undefined ? [] : [{ type: "delete" as const, ref: snapshotRef(versionId), expectedRevision: snap.revision }])], ...(snap === undefined ? {} : { audit: [{ type: "catalog.snapshot.remove", subject: snapshotRef(versionId), detail: { name: drop.name, version: drop.version, why: "retention" } }] }), detail: { name: drop.name, version: drop.version, rule: "catalog-versions-kept", keep: drop.keep } };
        },
      }));
      return { dropped: true };
    } catch (error) {
      await lift();
      if (stale(error)) return { dropped: false };
      throw error;
    }
  }

  /**
   * Revoked versions whose executable text retention may blank (card T02c): revoked at least `olderThanDays` ago, with an executable record that is still exactly as registered and is not also the instructions or executable of a version that is not revoked. The version record,
   * its digest and the revocation stay. Bounded by `limit`; `partial` says more exist or a scan stopped (then nothing is blanked on a guess).
   */
  async revokedExecutables(by: Principal, olderThanDays: number, limit: number): Promise<{ items: { name: string; version: string; versionId: string; recordId: string; ageDays: number; digest: string; revision: number }[]; partial: boolean }> {
    if (by.kind !== "owner" && by.kind !== "service" && by.kind !== "host") throw new DomainError("forbidden", `${by.id} may not read what retention would blank`);
    const now = Date.parse(this.#runner.now());
    const found: { name: string; version: string; versionId: string; recordId: string; ageDays: number; digest: string; revision: number }[] = [];
    const revokedOf = new Map<string, readonly string[]>();
    let partial = false; let scanned = 0;
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list("catalog-entry", { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id; scanned += 1;
        const e = a.body as unknown as EntryBody;
        revokedOf.set(e.name, e.revoked);
        for (const v of e.revoked) {
          const id = derivedId("cav", `${e.name}|${v}`);
          const at = ((await this.#runner.get("catalog-revocation", id))?.body as unknown as RevocationBody | undefined)?.at;
          const body = (await this.#runner.get("catalog-version", id))?.body as unknown as VersionBody | undefined;
          if (at === undefined || body?.executable === undefined) continue;
          const days = Math.floor((now - Date.parse(at)) / 86_400_000);
          if (!(days >= olderThanDays)) continue;
          const live = await this.#runner.get("desk-record", body.executable.recordId);
          const record = live?.body as unknown as { deleted?: unknown; body?: unknown } | undefined;
          if (live === undefined || record === undefined || record.deleted !== undefined) continue;
          // The record may be an agent's live desk record that was only the source of the registration and has been edited since: only a record still exactly as registered (same text, same revision) is the revoked content.
          if (typeof record.body !== "string" || sha(record.body) !== body.executable.digest || live.revision !== body.executable.revision) continue;
          if (found.length >= limit) { partial = true; continue; }
          found.push({ name: e.name, version: v, versionId: id, recordId: body.executable.recordId, ageDays: days, digest: body.executable.digest, revision: body.executable.revision });
        }
      }
      if (page.length < 200) break;
      if (scanned >= CATALOG_LIMITS.scan) { partial = true; break; }
    }
    if (found.length === 0) return { items: [], partial };
    // A text another version that is not revoked uses (the same record registered again, or released from an agent's record) is not blanked.
    const shared = new Set<string>(); let seen = 0;
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list("catalog-version", { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id; seen += 1;
        const b = a.body as unknown as VersionBody;
        if ((revokedOf.get(b.name) ?? []).includes(b.version)) continue;
        if (b.executable !== undefined) shared.add(b.executable.recordId);
        shared.add(b.instructional.recordId);
      }
      if (page.length < 200) break;
      if (seen >= 20 * CATALOG_LIMITS.scan) return { items: [], partial: true };
    }
    return { items: found.filter((f) => !shared.has(f.recordId)), partial };
  }

  /** One version (or the latest live one), if the reader may see it: system and shared artifacts to any authenticated principal with `catalog.read`, a personal one only to its owner and the installation owner. */
  async get(by: Principal, name: string, version?: string): Promise<(View<VersionBody> & { revoked?: RevocationBody; /** The version is the caller's pin (card T08): no version was named and the caller is pinned to this one. */ pinned?: true }) | undefined> {
    const resolved = await this.#resolve(by, name, version);
    return resolved?.version;
  }

  /** The names the reader may see, with their latest live version. */
  async list(by: Principal): Promise<{ name: string; kind: ArtifactKind; layer: Layer; latest: string }[]> {
    const out: { name: string; kind: ArtifactKind; layer: Layer; latest: string }[] = [];
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list("catalog-entry", { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id;
        const e = a.body as unknown as EntryBody;
        if (!(await this.#mayReadEntry(by, e))) continue;
        // An agent pinned to a shared tool is shown the version a call that names none runs: its pin (card T08).
        const pinned = await this.#pinnedVersion(by, e);
        const live = pinned !== undefined ? { body: { version: pinned } } : await this.#latestLive(e.name);
        if (live !== undefined) out.push({ name: e.name, kind: e.kind, layer: e.layer, latest: live.body.version });
      }
      if (page.length < 200) return out;
    }
  }

  /**
   * Asks to run a tool in a task (the dispatcher's call, with the host's facts). A skill, a revoked version, a name the caller may not use, a missing grant and a host that cannot run it are each
   * refused or reported before anything starts; a run that may start is recorded (who, which exact version, task, project) and returns the version to run.
   */
  async authorizeRun(by: Principal, command: NoActor & { name: string; version?: string; taskId: string; projectId: string; host: HostFacts }): Promise<{ ready: true; versionId: string; version: string; digest: string } | { ready: false; reasons: readonly string[] }> {
    onlyKnown(command, ["commandId", "name", "version", "taskId", "projectId", "host"]);
    const projectId = checkProjectId(command.projectId);
    const taskId = checkTaskId(command.taskId);
    const task = (await this.#runner.get("task", taskId))?.body as unknown as { projectId?: string } | undefined;
    if (task?.projectId !== projectId) throw new DomainError("forbidden", `${by.id} may not run tools for that task`);
    // A shared tool's audience is judged for the task's project (card T08): an entry for project A does not run in project B.
    const resolved = await this.#resolve(by, command.name, command.version, projectId);
    if (resolved === undefined) throw new DomainError("forbidden", `${by.id} may not use ${String(command.name).slice(0, 64)}`);
    const v = resolved.version;
    if (v.revoked !== undefined) throw new DomainError("forbidden", `${v.name} ${v.version} was revoked (${v.revoked.reason})`);
    if (v.kind === "skill" || v.executable === undefined) throw new DomainError("forbidden", `${v.name} is a skill: it carries instructions and cannot run anything`);
    if (!allows(by, runAction(v.name), projectId, { resource: { kind: "task", id: taskId } })) throw new DomainError("forbidden", `${by.id} holds no grant to run ${v.name} in this task`);
    const host = command.host;
    if (typeof host !== "object" || host === null || !OPERATING_SYSTEMS.includes(host.os) || !ARCHITECTURES.includes(host.arch)) invalid("host", "needs os, arch, interpreters, packages, cpus and memoryMb");
    const check = checkHost(v.manifest, host);
    if (!check.ok) return { ready: false, reasons: check.reasons };
    // Card B05: a shared tool version withdrawn from adoption in this project stops future use; a task that already ran this exact version before withdrawal keeps it so paused dependencies can resume.
    const checkWithdrawal = async (): Promise<void> => {
      if (this.#adoptionGate === undefined || v.layer !== "toolbox") return;
      const withdrawn = await this.#adoptionGate({ projectId, name: v.name, version: v.version, digest: v.digest });
      if (withdrawn === undefined) return;
      if (await this.#taskRanVersion(projectId, taskId, v.name, v.version, v.digest)) return;
      throw new DomainError("forbidden", `${v.name} ${v.version} was withdrawn from adoption in ${projectId} (${withdrawn.why}, ${withdrawn.adoptionId}); future use is stopped`);
    };
    await checkWithdrawal();
    const useId = derivedId("use", scopedCommandId(by.id, command.commandId));
    const ref: AggregateRef = { kind: `catalog-usage-${projectId}`, id: useId };
    const usage: UsageBody = { versionId: v.id, name: v.name, version: v.version, digest: v.digest, usedBy: by.id, taskId, projectId, at: this.#runner.now() };
    await this.#runner.command("catalog.use", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { versionId: v.id, taskId, projectId },
      build: async () => {
        await checkWithdrawal();
        // The version must still be unrevoked at the moment of the record: revoking changes the entry, and the record is written only if the entry is still as it was read here.
        const eref: AggregateRef = { kind: "catalog-entry", id: derivedId("cat", v.name) };
        const entry = await this.#runner.get(eref.kind, eref.id);
        if (entry === undefined || (entry.body as unknown as EntryBody).revoked.includes(v.version)) throw new DomainError("forbidden", `${v.name} ${v.version} was revoked`);
        // Retention drops a version in two steps (claim, then delete). A version that is gone, or claimed for dropping, is not run; the check on its revision makes a claim that lands after this read fail the record.
        const vref: AggregateRef = { kind: "catalog-version", id: v.id };
        const current = await this.#runner.get(vref.kind, vref.id);
        if (current === undefined || !(entry.body as unknown as EntryBody).versions.includes(v.version)) throw new DomainError("not_found", `${v.name} ${v.version} is no longer in the catalog`);
        const claim = (current.body as unknown as VersionBody).dropping;
        // A claim stamped in the future (the clock moved back since it was taken) is void as well: it would otherwise hold the version for as long as the clock was set back.
        const heldFor = claim === undefined ? undefined : Date.parse(this.#runner.now()) - Date.parse(claim);
        if (heldFor !== undefined && heldFor >= 0 && heldFor < CLAIM_MS) throw new DomainError("unavailable", `${v.name} ${v.version} is being checked for removal by retention; ask again in a moment`);
        return { ref, creates: true, changes: [{ type: "create", ref, body: usage as unknown as JsonObject }, { type: "check", ref: eref, expectedRevision: entry.revision }, { type: "check", ref: vref, expectedRevision: current.revision }], detail: { name: v.name, version: v.version, taskId, projectId }, contention: async () => new DomainError("stale_revision", "the catalog changed at the same moment; ask again") };
      },
    }));
    // A consumer's first run of a shared tool pins it to that version (card T08). Best effort: the run is never refused for it; a pin that could not be written is written at the next run.
    if (by.kind === "agent" && v.layer === "toolbox") await this.#pinFirstUse(by.id, v.name, v.version);
    return { ready: true, versionId: v.id, version: v.version, digest: v.digest };
  }

  /** Bounded check for whether `taskId` already ran this exact `(name, version, digest)` in `projectId` (allows paused/existing dependents to resume after a B05 withdrawal). */
  async #taskRanVersion(projectId: string, taskId: string, name: string, version: string, digest: string): Promise<boolean> {
    let after: string | undefined;
    for (let pages = 0; pages < 20; pages++) {
      const page = await this.#runner.list(`catalog-usage-${projectId}`, { ...(after === undefined ? {} : { afterId: after }), limit: 500 });
      for (const a of page) {
        after = a.id;
        const u = a.body as unknown as UsageBody;
        if (u.taskId === taskId && u.name === name && u.version === version && u.digest === digest) return true;
      }
      if (page.length < 500) return false;
    }
    return false;
  }

  /** The recorded uses in one project (a reader with `history.read` there, or the owner), in record-ID order (not time order), a page at a time: pass `next` back as `after`. Each project's uses are kept apart, so reading one never scans another's. */
  async usage(by: Principal, query: { projectId: string; name?: string; limit?: number; after?: string }): Promise<{ items: UsageBody[]; next?: string }> {
    onlyKnown(query, ["projectId", "name", "limit", "after"]);
    const limit = query.limit ?? 100;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > CATALOG_LIMITS.page) invalid("limit", `must be 1 to ${CATALOG_LIMITS.page}`);
    const project = checkProjectId(query.projectId);
    if (by.kind !== "owner" && !allows(by, "history.read", project)) throw new DomainError("forbidden", `${by.id} may not read tool usage in ${project}`);
    const items: UsageBody[] = [];
    for (let after = query.after; ;) {
      const page = await this.#runner.list(`catalog-usage-${project}`, { ...(after === undefined ? {} : { afterId: after }), limit: 500 });
      for (const a of page) {
        after = a.id;
        const u = a.body as unknown as UsageBody;
        if (query.name !== undefined && u.name !== query.name) continue;
        items.push(u);
        if (items.length >= limit) return { items, next: a.id };
      }
      if (page.length < 500) return { items };
    }
  }

  /** The exact instructions or executable a version recorded, read back from the desk and checked against the recorded digest (a changed or missing source is reported, never run). */
  async content(by: Principal, name: string, version: string, part: "instructions" | "executable"): Promise<string> {
    const resolved = await this.#resolve(by, name, version);
    if (resolved === undefined) throw new DomainError("forbidden", `${by.id} may not read ${String(name).slice(0, 64)}`);
    const source = part === "instructions" ? resolved.version.instructional : resolved.version.executable;
    if (source === undefined) throw new DomainError("not_found", `${name} has no ${part}`);
    // Read as the registrant would: the desk's own rule about who may read a record applies to the registrant, and the catalog serves what was registered (from the snapshot of a shared release when the record has changed).
    const got = await this.#released(resolved.version, part, resolved.version.revoked !== undefined);
    if (got === "deleted") throw new DomainError("not_found", `${name} ${version}: the ${part} text was removed (blanked by retention after the version was revoked, or deleted by the owner; the version's record and digest stay)`);
    if (got === "changed") throw new DomainError("invalid_command", `${name} ${version}: the recorded ${part} is missing or has changed since it was registered`);
    return got.text;
  }

  /** Whether a catalog version exists, is not revoked and may be used by this principal (its own personal entries; shared and system ones with `catalog.read`; the owner anything live). For environments. */
  async usableVersion(by: Principal, versionId: string): Promise<boolean> {
    if (typeof versionId !== "string" || !/^cav-[a-z2-7]{20}$/.test(versionId)) return false;
    const found = (await this.#runner.get("catalog-version", versionId))?.body as unknown as VersionBody | undefined;
    if (found === undefined) return false;
    const entry = (await this.#runner.get("catalog-entry", derivedId("cat", found.name)))?.body as unknown as EntryBody | undefined;
    return entry !== undefined && (await this.#mayReadEntry(by, entry)) && !entry.revoked.includes(found.version);
  }

  /**
   * What a protected extension must be on disk: `sha256:` plus the digest of the executable source of the latest live system version of `nimblenewt.<name>`, or undefined. This is the value the
   * environment's manifest names and the worker reports for the file it loads (a digest of that file's bytes).
   */
  async systemDigest(name: string): Promise<string | undefined> {
    const parsed = parseName(name);
    if (parsed === null || parsed.layer !== "protected") return undefined;
    const live = await this.#latestLive(parsed.canonical);
    const digest = live?.body.executable?.digest;
    return digest === undefined ? undefined : `sha256:${digest}`;
  }

  // ---- shared toolbox (card T08) --------------------------------------------------------------------------------------------

  /**
   * Sets who a shared entry is for. The owner may set any audience; a holder of `toolbox.manage` only one its grant covers, on an entry whose present audience its grant also covers (so a project
   * maintainer can neither take over an entry for all agents nor widen one beyond its projects). Changing the entry makes a run being recorded at that moment ask again.
   */
  async setAudience(by: Principal, command: NoActor & { name: string; audience: unknown; expectedRevision?: number }): Promise<{ name: string; audience: Audience; revision: number }> {
    onlyKnown(command, ["commandId", "name", "audience", "expectedRevision"]);
    if (by.kind !== "owner" && !maintainsAnywhere(by)) throw new DomainError("forbidden", `${by.id} may not change who a shared tool is for (it needs ${TOOLBOX_MANAGE})`);
    const name = toolboxName(command.name);
    if (command.expectedRevision !== undefined && (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 1)) invalid("expectedRevision", "must be a whole number from 1");
    const audience = await this.#checkAudience(command.audience);
    if (!mayManage(by, audience)) throw new DomainError("forbidden", `${by.id} may not give a shared tool that audience (its ${TOOLBOX_MANAGE} does not cover it)`);
    const eref: AggregateRef = { kind: "catalog-entry", id: derivedId("cat", name) };
    const done = await this.#runner.command("toolbox.audience.set", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { name, audience: audience as unknown as JsonObject, expectedRevision: command.expectedRevision ?? null },
      build: async () => {
        const entry = await this.#runner.get(eref.kind, eref.id);
        const prior = entry?.body as unknown as EntryBody | undefined;
        if (entry === undefined || prior === undefined || prior.layer !== "toolbox") throw new DomainError("not_found", `${name} is not a shared tool`);
        // A maintainer that may neither change nor read the entry learns nothing about it: the same answer as for a name that does not exist.
        if (!mayManage(by, prior.audience) && !(await this.#mayReadEntry(by, prior))) throw new DomainError("not_found", `${name} is not a shared tool`);
        if (!mayManage(by, prior.audience)) throw new DomainError("forbidden", `${by.id} may not change ${name}: its ${TOOLBOX_MANAGE} does not cover that tool's present audience`);
        if (command.expectedRevision !== undefined && entry.revision !== command.expectedRevision) throw new DomainError("stale_revision", `${name} is at revision ${entry.revision}, not ${command.expectedRevision}`, { currentRevision: entry.revision });
        const next: EntryBody = { ...prior, audience };
        return { ref: eref, creates: false, changes: [{ type: "update", ref: eref, expectedRevision: entry.revision, body: next as unknown as JsonObject }], detail: { name, audience: audienceWords(audience), before: audienceWords(prior.audience) }, contention: async () => new DomainError("stale_revision", `${name} changed at the same moment; ask again`) };
      },
    }));
    return { name, audience, revision: done.revision };
  }

  /**
   * The shared entries the reader may see (its audience), with what a reader needs to choose one: the version chosen now, every live version, the platforms and interpreter it declares (so an
   * incompatibility is visible before anyone runs it), its purpose and its audience. `maintainable` says whether the reader may change it.
   */
  async toolbox(by: Principal): Promise<{ items: { name: string; kind: ArtifactKind; latest: string; versions: string[]; purpose: string; os: readonly string[]; arch: readonly string[]; interpreter?: { name: string; version: string }; audience: Audience; maintainable: boolean; pinned?: string; pinRevoked?: true }[]; partial?: true }> {
    const items: { name: string; kind: ArtifactKind; latest: string; versions: string[]; purpose: string; os: readonly string[]; arch: readonly string[]; interpreter?: { name: string; version: string }; audience: Audience; maintainable: boolean; pinned?: string; pinRevoked?: true }[] = [];
    let scanned = 0;
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list("catalog-entry", { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id; scanned += 1;
        const e = a.body as unknown as EntryBody;
        if (e.layer !== "toolbox" || !(await this.#mayReadEntry(by, e))) continue;
        const live = await this.#latestLive(e.name);
        if (live === undefined) continue;
        const m = live.body.manifest;
        // The caller's own pin (card T08): the version a call naming none runs for it, which may be older than the one in use (or revoked: then it must opt in to another).
        const pinned = await this.#pinnedVersion(by, e);
        items.push({ name: e.name, kind: e.kind, latest: live.body.version, versions: e.versions.filter((v) => !e.revoked.includes(v)).sort(compare), purpose: m.purpose, os: m.os, arch: m.arch, ...(m.interpreter === undefined ? {} : { interpreter: m.interpreter }), audience: e.audience ?? { all: true }, maintainable: mayManage(by, e.audience), ...(pinned === undefined ? {} : { pinned, ...(e.revoked.includes(pinned) ? { pinRevoked: true as const } : {}) }) });
      }
      if (page.length < 200) break;
      if (scanned >= CATALOG_LIMITS.scan) return { items, partial: true };
    }
    return { items: items.sort((x, y) => (x.name < y.name ? -1 : 1)) };
  }

  /**
   * The read-only source of a version the reader may see (a shared one in its audience, its own personal one): manifest, instructions and executable text, checked against the recorded digests.
   * Needs no manage permission. Nothing else is shown: no desk record IDs of the author's other work, no history, no paths beyond the manifest's own entry point.
   */
  async source(by: Principal, name: string, version?: string): Promise<{ name: string; version: string; kind: ArtifactKind; digest: string; manifest: Manifest; author: string; instructions: string; executable?: string; copiedFrom?: CopiedFrom; revoked?: { reason: string; at: string } }> {
    const canonical = parseName(name) !== null ? name : toolboxName(name);
    const resolved = await this.#resolve(by, canonical, version);
    if (resolved === undefined) throw new DomainError("not_found", `no tool ${String(name).slice(0, 64)} you may read`);
    const v = resolved.version;
    const instructions = await this.content(by, v.name, v.version, "instructions");
    const executable = v.executable === undefined ? undefined : await this.content(by, v.name, v.version, "executable");
    return { name: v.name, version: v.version, kind: v.kind, digest: v.digest, manifest: v.manifest, author: v.instructional.author, instructions, ...(executable === undefined ? {} : { executable }), ...(v.copiedFrom === undefined ? {} : { copiedFrom: v.copiedFrom }), ...(v.revoked === undefined ? {} : { revoked: { reason: v.revoked.reason, at: v.revoked.at } }) };
  }

  /**
   * Copies an exact shared version into the agent's own namespace (card T08): a new personal entry `a_<id>.<as>` whose version keeps the shared tool's name, version and digest as provenance and the
   * same recorded sources. The copy is independent: a later shared release does not change it, the shared entry's audience no longer applies to it, and it inherits no grant (running it needs a grant
   * naming the copy), approval or credential. It never takes the shared name: `/toolbox.<name>` stays bound to the shared release. The copy is recorded in the shared entry's fork lineage.
   */
  async copy(by: Principal, command: NoActor & { name: string; version?: string; as: string; copyVersion?: string }): Promise<{ versionId: string; name: string; version: string; digest: string; copiedFrom: CopiedFrom }> {
    onlyKnown(command, ["commandId", "name", "version", "as", "copyVersion"]);
    if (by.kind !== "agent" || !allows(by, "catalog.register", undefined)) throw new DomainError("forbidden", `${by.id} may not keep personal tools (it needs catalog.register)`);
    const source = toolboxName(command.name);
    if (command.version !== undefined && (typeof command.version !== "string" || !VERSION.test(command.version))) invalid("version", "must be major.minor.patch");
    const version = command.copyVersion ?? "1.0.0";
    if (typeof version !== "string" || !VERSION.test(version)) invalid("copyVersion", "must be major.minor.patch");
    const canonical = `${personalNamespace(by.id)}.${typeof command.as === "string" ? command.as : ""}`;
    const parsed = parseName(canonical);
    if (parsed === null || parsed.layer !== "agent") return invalid("as", "must be lower-case letters, digits and single hyphens, at most 28 characters");
    const resolved = await this.#resolve(by, source, command.version);
    if (resolved === undefined) throw new DomainError("not_found", `no shared tool ${source}${command.version === undefined ? "" : ` ${command.version}`} you may read`);
    const base = resolved.version;
    if (base.revoked !== undefined) throw new DomainError("invalid_command", `${base.name} ${base.version} was revoked (${base.revoked.reason}); copy a version that is not`, { field: "version" });
    // The copy is of the released bytes: read back by digest from the desk record or, when that has changed since, from the release's snapshot; the copy keeps a snapshot of its own (a later revocation of the base removes the base's).
    const texts: { instructions?: string; executable?: string } = {};
    const records = new Map<string, { ref: AggregateRef; revision: number }>();
    for (const part of ["instructions", ...(base.executable === undefined ? [] : ["executable" as const])] as const) {
      const got = await this.#released(base, part, false);
      if (typeof got === "string") throw new DomainError("invalid_command", `${base.name} ${base.version}: its recorded text is no longer as released, so it cannot be copied`);
      texts[part] = got.text;
      records.set(`${got.pin.ref.kind}/${got.pin.ref.id}`, got.pin);
    }
    const copiedFrom: CopiedFrom = { name: base.name, version: base.version, digest: base.digest };
    const body: Omit<VersionBody, "digest"> = { name: canonical, layer: "agent", kind: base.kind, version, manifest: base.manifest, instructional: base.instructional, ...(base.executable === undefined ? {} : { executable: base.executable }), copiedFrom, registeredBy: by.id, registeredAt: this.#runner.now() };
    const { registeredBy: _by, registeredAt: _at, ...identity } = body;
    void _by; void _at;
    const digest = sha(canonicalJson(identity as unknown as JsonObject));
    const full: VersionBody = { ...body, digest };
    const entryId = derivedId("cat", canonical);
    const versionId = versionIdOf(canonical, version);
    const sref: AggregateRef = { kind: "catalog-entry", id: derivedId("cat", base.name) };
    const fref: AggregateRef = { kind: "catalog-forks", id: derivedId("cfk", base.name) };
    await this.#runner.command("toolbox.copy", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { source: base.name, baseVersion: base.version, name: canonical, version, digest },
      build: async () => {
        const entry = await this.#runner.get("catalog-entry", entryId);
        const prior = entry?.body as unknown as EntryBody | undefined;
        if (prior !== undefined && prior.owner !== by.id) throw new DomainError("forbidden", "that name belongs to another agent");
        if (prior !== undefined && prior.kind !== base.kind) throw new DomainError("invalid_command", `${canonical} is a ${prior.kind}; a name keeps its kind`, { field: "as" });
        // The shared entry must still be as it was read (not revoked in between), and the lineage gains this copy in the same write.
        const shared = await this.#runner.get(sref.kind, sref.id);
        // The audience is judged again on the entry this write is checked against: an agent taken out of it after the first read copies nothing.
        if (shared === undefined || !(await this.#mayReadEntry(by, shared.body as unknown as EntryBody))) throw new DomainError("not_found", `no shared tool ${base.name} ${base.version} you may read`);
        if ((shared.body as unknown as EntryBody).revoked.includes(base.version)) throw new DomainError("invalid_command", `${base.name} ${base.version} was revoked`, { field: "version" });
        const vref: AggregateRef = { kind: "catalog-version", id: versionId };
        const existing = await this.#runner.get(vref.kind, vref.id);
        if (existing !== undefined) {
          if ((existing.body as unknown as VersionBody).digest !== digest) throw new DomainError("invalid_command", `${canonical} ${version} already exists with different content (versions are immutable); name a higher copyVersion`, { field: "copyVersion" });
          return { ref: vref, creates: false, changes: [{ type: "check", ref: vref, expectedRevision: existing.revision }], detail: { name: canonical, version, existing: true } };
        }
        if (prior !== undefined && compare(version, prior.latest) <= 0) throw new DomainError("invalid_command", `${canonical} is at ${prior.latest}; name a higher copyVersion`, { field: "copyVersion" });
        if ((prior?.versions.length ?? 0) >= CATALOG_LIMITS.versions) throw new DomainError("unavailable", `${canonical} already has ${CATALOG_LIMITS.versions} versions`);
        const forks = await this.#runner.get(fref.kind, fref.id);
        const lineage = (forks?.body as unknown as ForkBody | undefined)?.forks ?? [];
        // A copy again into the same name from the same base replaces that entry (a revocation of the base reaches the same copy either way); anything else adds one. Each agent keeps at most `forksPerAgent` entries
        // per tool, so one agent cannot fill the lineage and stop everyone else from copying the tool.
        const same = (f: ForkBody["forks"][number]): boolean => f.owner === by.id && f.copy === canonical && f.baseVersion === base.version;
        const kept = lineage.filter((f) => !same(f));
        if (kept.length === lineage.length) {
          if (kept.filter((f) => f.owner === by.id).length >= CATALOG_LIMITS.forksPerAgent) throw new DomainError("unavailable", `you already have ${CATALOG_LIMITS.forksPerAgent} recorded copies of ${base.name} (one per copy name and base version); a copy of ${base.version} again into a name you already copied it into replaces its entry`);
          if (kept.length >= CATALOG_LIMITS.forks) throw new DomainError("unavailable", `${base.name} already has ${CATALOG_LIMITS.forks} recorded copies`);
        }
        const nextForks: ForkBody = { name: base.name, forks: [...kept, { copy: canonical, version, owner: by.id, baseVersion: base.version, baseDigest: base.digest, at: this.#runner.now() }] };
        const nextEntry: EntryBody = { name: canonical, layer: "agent", kind: base.kind, owner: by.id, latest: version, versions: [...(prior?.versions ?? []), version], revoked: prior?.revoked ?? [], ...(prior?.deprecated === undefined ? {} : { deprecated: prior.deprecated }) };
        const eref: AggregateRef = { kind: "catalog-entry", id: entryId };
        return {
          ref: vref, creates: true,
          changes: [
            { type: "create", ref: vref, body: full as unknown as JsonObject },
            { type: "create", ref: snapshotRef(versionId), body: snapshotOf(full, texts as { instructions: string; executable?: string }, this.#runner.now()) as unknown as JsonObject },
            ...[...records.values()].map((p) => ({ type: "check" as const, ref: p.ref, expectedRevision: p.revision })),
            { type: "check", ref: sref, expectedRevision: shared.revision },
            forks === undefined ? { type: "create", ref: fref, body: nextForks as unknown as JsonObject } : { type: "update", ref: fref, expectedRevision: forks.revision, body: nextForks as unknown as JsonObject },
            entry === undefined ? { type: "create", ref: eref, body: nextEntry as unknown as JsonObject } : { type: "update", ref: eref, expectedRevision: entry.revision, body: nextEntry as unknown as JsonObject },
          ],
          detail: { name: canonical, version, source: base.name, baseVersion: base.version },
          contention: async () => new DomainError("stale_revision", `${base.name} or ${canonical} changed at the same moment; copy again`),
        };
      },
    }));
    return { versionId, name: canonical, version, digest, copiedFrom };
  }

  /**
   * The agent's own copies of shared tools, newest version of each, with what has happened to the shared version each was copied from: revoked (with the reason and when: the revocation notice a fork
   * receives) and the version the shared tool is at now, when the agent may still see it (a later shared release is never applied to a copy; the agent compares and copies again if it wants it).
   */
  async copies(by: Principal): Promise<{ items: { name: string; version: string; copiedFrom: CopiedFrom; baseRevoked?: { reason: string; at: string }; sharedLatest?: string; newerShared: boolean }[]; partial?: true }> {
    if (by.kind !== "agent") throw new DomainError("forbidden", `${by.id} has no personal tools`);
    const items: { name: string; version: string; copiedFrom: CopiedFrom; baseRevoked?: { reason: string; at: string }; sharedLatest?: string; newerShared: boolean }[] = [];
    let scanned = 0; let partial = false;
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list("catalog-entry", { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id; scanned += 1;
        const e = a.body as unknown as EntryBody;
        if (e.layer !== "agent" || e.owner !== by.id) continue;
        const newest = [...e.versions].sort(compare).reverse()[0];
        const v = newest === undefined ? undefined : (await this.#runner.get("catalog-version", versionIdOf(e.name, newest)))?.body as unknown as VersionBody | undefined;
        if (v?.copiedFrom === undefined) continue;
        const shared = (await this.#runner.get("catalog-entry", derivedId("cat", v.copiedFrom.name)))?.body as unknown as EntryBody | undefined;
        const revoked = shared !== undefined && shared.revoked.includes(v.copiedFrom.version) ? (await this.#runner.get("catalog-revocation", versionIdOf(v.copiedFrom.name, v.copiedFrom.version)))?.body as unknown as RevocationBody | undefined : undefined;
        const visible = shared !== undefined && (await this.#mayReadEntry(by, shared)) ? (await this.#latestLive(shared.name))?.body.version : undefined;
        items.push({ name: e.name, version: v.version, copiedFrom: v.copiedFrom, ...(revoked === undefined ? {} : { baseRevoked: { reason: revoked.reason, at: revoked.at } }), ...(visible === undefined ? {} : { sharedLatest: visible }), newerShared: visible !== undefined && compare(visible, v.copiedFrom.version) > 0 });
      }
      if (page.length < 200) break;
      if (scanned >= CATALOG_LIMITS.scan) { partial = true; break; }
    }
    return { items: items.sort((x, y) => (x.name < y.name ? -1 : 1)), ...(partial ? { partial: true as const } : {}) };
  }

  /** The fork lineage of a shared entry (the owner, or a maintainer whose grant covers its audience): each copy, whose it is, which base version, and whether that base has since been revoked. */
  async forks(by: Principal, name: string): Promise<{ name: string; forks: (ForkBody["forks"][number] & { baseRevoked: boolean })[] }> {
    const canonical = toolboxName(name);
    const entry = (await this.#runner.get("catalog-entry", derivedId("cat", canonical)))?.body as unknown as EntryBody | undefined;
    if (entry === undefined || entry.layer !== "toolbox" || !(await this.#mayReadEntry(by, entry))) throw new DomainError("not_found", `${canonical} is not a shared tool you may read`);
    if (!mayManage(by, entry.audience)) throw new DomainError("forbidden", `${by.id} may not read who copied ${canonical} (it needs ${TOOLBOX_MANAGE} covering that tool's audience)`);
    const lineage = ((await this.#runner.get("catalog-forks", derivedId("cfk", canonical)))?.body as unknown as ForkBody | undefined)?.forks ?? [];
    return { name: canonical, forks: lineage.map((f) => ({ ...f, baseRevoked: entry.revoked.includes(f.baseVersion) })) };
  }

  /** The caller's toolbox inbox (card T08): decisions on its proposals and revocations of shared versions it keeps copies of, oldest first; `after` is the last `seq` already read. Agents only. */
  async notices(by: Principal, query: { after?: number; limit?: number } = {}): Promise<{ items: ToolboxNotice[]; last: number }> {
    onlyKnown(query, ["after", "limit"]);
    return readNotices(this.#runner, by, query);
  }

  /**
   * Opts in to a version of a shared tool (card T08): the pin a consumer stays on until it opts in again. An agent moves its own pin, to a version of a tool it may read (default: the version in use now). The owner moves one
   * agent's pin (`agentId`) or every consumer's (`everyone`), and the agents moved are told in their toolbox inbox. The version must be published and not revoked; an older one may be chosen (that is the agent's or the owner's
   * choice). A maintainer has no say over consumers' pins: publishing a version never moves anyone. The entry is checked in the same write, so a revocation at that moment makes it ask again.
   */
  async optIn(by: Principal, command: NoActor & { name: string; version?: string; agentId?: string; everyone?: boolean }): Promise<{ name: string; version: string; moved: number; previous?: string }> {
    onlyKnown(command, ["commandId", "name", "version", "agentId", "everyone"]);
    const name = toolboxName(command.name);
    if (command.version !== undefined && (typeof command.version !== "string" || !VERSION.test(command.version))) invalid("version", "must be major.minor.patch");
    if (command.everyone !== undefined && command.everyone !== true) invalid("everyone", "must be true when given");
    let targets: string;
    if (by.kind === "agent") {
      if (command.agentId !== undefined || command.everyone !== undefined) throw new DomainError("forbidden", `${by.id} opts in only for itself; moving another agent's version is the owner's`);
      targets = by.id;
    } else if (by.kind === "owner") {
      if ((command.agentId === undefined) === (command.everyone === undefined)) invalid("agentId", "name the agent whose version moves, or everyone: true for every agent pinned to the tool");
      if (command.agentId !== undefined) {
        if (typeof command.agentId !== "string" || !AGENT_RECORD_ID.test(command.agentId)) invalid("agentId", "must be an agent ID (agt-...)");
        if ((await this.#runner.get("agent", command.agentId)) === undefined) throw new DomainError("not_found", `no agent ${command.agentId}`);
        targets = `agent:${command.agentId}`;
      } else targets = "everyone";
    } else throw new DomainError("forbidden", `${by.id} may not choose a shared tool's version for anyone`);
    const eref: AggregateRef = { kind: "catalog-entry", id: derivedId("cat", name) };
    const pref = pinsRef(name);
    const outcome: { version?: string; moved: string[]; previous?: string } = { moved: [] };
    await this.#runner.command("toolbox.optin", { commandId: scopedCommandId(by.id, command.commandId), actor: by.id }, async () => ({
      payload: { name, version: command.version ?? null, targets },
      build: async () => {
        const entry = await this.#runner.get(eref.kind, eref.id);
        const e = entry?.body as unknown as EntryBody | undefined;
        // A tool the caller may not read is answered as one that does not exist.
        if (entry === undefined || e === undefined || e.layer !== "toolbox" || !(await this.#mayReadEntry(by, e))) throw new DomainError("not_found", `no shared tool ${name} you may read`);
        const version = command.version ?? chosenVersion(e) ?? invalid("name", `${name} has no version in use to opt in to; name one`);
        if (!e.versions.includes(version)) throw new DomainError("not_found", `${name} has no version ${version}`);
        if (e.revoked.includes(version)) invalid("version", `${name} ${version} was revoked; opt in to one that is not`);
        const found = await this.#runner.get(pref.kind, pref.id);
        const pins = (found?.body as unknown as PinBody | undefined)?.pins ?? [];
        const at = this.#runner.now();
        const moved: string[] = [];
        let previous: string | undefined;
        let next: PinEntry[];
        if (targets === "everyone") {
          next = pins.map((p) => { if (p.version === version) return p; moved.push(p.agent); return { agent: p.agent, version, at, by: by.id, how: "opt-in" as const }; });
        } else {
          const mine = pins.find((p) => p.agent === targets);
          previous = mine?.version;
          if (mine === undefined && pins.length >= CATALOG_LIMITS.pins) throw new DomainError("unavailable", `${name} already has ${CATALOG_LIMITS.pins} pinned consumers`);
          if (mine?.version !== version) moved.push(targets);
          next = [...pins.filter((p) => p.agent !== targets), { agent: targets, version, at, by: by.id, how: "opt-in" }];
        }
        outcome.version = version; outcome.moved = moved;
        if (previous !== undefined) outcome.previous = previous;
        const body: PinBody = { name, pins: next };
        return {
          ref: pref, creates: found === undefined,
          changes: [
            found === undefined ? { type: "create", ref: pref, body: body as unknown as JsonObject } : { type: "update", ref: pref, expectedRevision: found.revision, body: body as unknown as JsonObject },
            { type: "check", ref: eref, expectedRevision: entry.revision },
          ],
          detail: { name, version, moved: moved.length, ...(targets === "everyone" ? { everyone: true } : { agent: targets }) },
          contention: async () => new DomainError("stale_revision", `${name} changed at the same moment; opt in again`),
        };
      },
    }));
    if (outcome.version === undefined) {
      // A repeat of a committed command is answered from its record (nothing was built): the pin as it stands now, and nobody is told again.
      const pin = targets === "everyone" ? undefined : (await this.#pinsOf(name)).find((p) => p.agent === targets);
      return { name, version: pin?.version ?? command.version ?? "", moved: 0 };
    }
    // The owner moving agents tells each one; an agent opting in for itself knows already.
    if (by.kind === "owner") {
      for (const agent of outcome.moved) {
        try { await pushNotice(this.#runner, agent, { key: `optin|${name}|${outcome.version}|${scopedCommandId(by.id, command.commandId)}`, kind: "pin", name, version: outcome.version, text: `The owner moved you to ${name} ${outcome.version}: a call of it that names no version now runs that version.` }); } catch { /* the pin is the record */ }
      }
    }
    return { name, version: outcome.version, moved: outcome.moved.length, ...(outcome.previous === undefined ? {} : { previous: outcome.previous }) };
  }

  /**
   * The caller's own pins (an agent; card T08): each shared tool it is pinned to and may still read, the version it stays on, the version in use now, whether a newer one is out, and when its pinned version was revoked
   * (with the reason: it must opt in to another before a call naming no version runs).
   */
  async pins(by: Principal): Promise<{ items: { name: string; version: string; inUse?: string; newer: boolean; setAside: boolean; revoked?: { reason: string; at: string } }[]; partial?: true }> {
    if (by.kind !== "agent") throw new DomainError("forbidden", `${by.id} has no pinned tools; pins belong to agents`);
    const items: { name: string; version: string; inUse?: string; newer: boolean; setAside: boolean; revoked?: { reason: string; at: string } }[] = [];
    let scanned = 0; let partial = false;
    for (let after: string | undefined; ;) {
      const page = await this.#runner.list(PINS_KIND, { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
      for (const a of page) {
        after = a.id; scanned += 1;
        const b = a.body as unknown as PinBody;
        const mine = b.pins.find((p) => p.agent === by.id);
        if (mine === undefined) continue;
        const e = await this.#entryOf(b.name);
        if (e === undefined || !(await this.#mayReadEntry(by, e))) continue;
        const inUse = chosenVersion(e);
        const r = e.revoked.includes(mine.version) ? (await this.#runner.get("catalog-revocation", versionIdOf(b.name, mine.version)))?.body as unknown as RevocationBody | undefined : undefined;
        items.push({ name: b.name, version: mine.version, ...(inUse === undefined ? {} : { inUse }), newer: inUse !== undefined && compare(inUse, mine.version) > 0, setAside: (e.deprecated ?? []).includes(mine.version), ...(r === undefined ? {} : { revoked: { reason: r.reason, at: r.at } }) });
      }
      if (page.length < 200) break;
      if (scanned >= CATALOG_LIMITS.scan) { partial = true; break; }
    }
    return { items: items.sort((x, y) => (x.name < y.name ? -1 : 1)), ...(partial ? { partial: true as const } : {}) };
  }

  /** Who is pinned to which version of a shared tool (the owner, or a maintainer whose grant covers its audience; card T08), with whether that version is revoked or set aside and the version in use now. */
  async consumers(by: Principal, name: string): Promise<{ name: string; inUse?: string; pins: (PinEntry & { revoked: boolean; setAside: boolean })[] }> {
    const canonical = toolboxName(name);
    const e = await this.#entryOf(canonical);
    if (e === undefined || e.layer !== "toolbox" || !(await this.#mayReadEntry(by, e))) throw new DomainError("not_found", `${canonical} is not a shared tool you may read`);
    if (!mayManage(by, e.audience)) throw new DomainError("forbidden", `${by.id} may not read who is pinned to ${canonical} (it needs ${TOOLBOX_MANAGE} covering that tool's audience)`);
    const inUse = chosenVersion(e);
    return { name: canonical, ...(inUse === undefined ? {} : { inUse }), pins: (await this.#pinsOf(canonical)).map((p) => ({ ...p, revoked: e.revoked.includes(p.version), setAside: (e.deprecated ?? []).includes(p.version) })) };
  }

  // ---- internals ------------------------------------------------------------------------------------------------------------

  /**
   * The source of a version. An agent registers only its own accepted original work (the desk refuses another desk's content and copies of it). The owner, releasing a shared or system version,
   * takes an agent's accepted, shared (not private) original record, never a draft or a copy; the author stays recorded, and the release is a separate version with its own digest.
   */
  async #source(by: Principal, recordId: string, maintainer = false): Promise<{ ref: SourceRef; text: string }> {
    if (by.kind !== "owner" && !maintainer) {
      const found = await this.#desks.executableSource(by, recordId);
      return { ref: { recordId: found.id, revision: found.revision, digest: sha(found.body), author: by.id }, text: found.body };
    }
    // A maintainer (card T08) releases only a record the desk lets it read; the rules below (accepted, shared, original) are the owner's own.
    if (maintainer) await this.#desks.read(by, recordId);
    const found = typeof recordId === "string" && /^dsk-[a-z2-7]{20}$/.test(recordId) ? await this.#runner.get("desk-record", recordId) : undefined;
    const record = found?.body as unknown as { owner: string; status: string; visibility: string; body: string; origin?: unknown; copiedFrom?: unknown } | undefined;
    if (found === undefined || record === undefined) throw new DomainError("not_found", "no such record");
    if (record.visibility === "private") throw new DomainError("forbidden", "private scratch cannot be released; ask the agent to publish it to the desk first");
    if (record.status !== "accepted") throw new DomainError("invalid_command", "only an accepted record can be released", { field: "recordId" });
    if (record.origin !== undefined || record.copiedFrom !== undefined) throw new DomainError("forbidden", "a copy of another desk's content cannot be released as a skill or tool");
    if ((record as { archived?: unknown; deleted?: unknown }).archived !== undefined || (record as { deleted?: unknown }).deleted !== undefined) throw new DomainError("invalid_command", "that record is archived or deleted; restore it or write the work again", { field: "recordId" });
    return { ref: { recordId: found.id, revision: found.revision, digest: sha(record.body), author: record.owner }, text: record.body };
  }

  /**
   * The released text of one part of a version (card T08): its desk record while that still holds exactly the released bytes, otherwise (an unrevoked version only) the snapshot stored at release. A record the owner deleted
   * (or retention blanked) answers `deleted` whatever the snapshot holds, and a revoked version is never served from a snapshot (its text is blanked by retention's own rule). `pin` is the record the text was read from, so a
   * write that relies on it can check it is unchanged.
   */
  async #released(v: Pick<VersionBody, "instructional" | "executable"> & { readonly id: string }, part: "instructions" | "executable", revoked: boolean): Promise<{ text: string; pin: { ref: AggregateRef; revision: number } } | "deleted" | "changed"> {
    const source = part === "instructions" ? v.instructional : v.executable;
    if (source === undefined) return "changed";
    const live = await this.#runner.get("desk-record", source.recordId);
    const record = live?.body as unknown as { body?: unknown; deleted?: unknown } | undefined;
    if (record?.deleted !== undefined) return "deleted";
    if (live !== undefined && typeof record?.body === "string" && sha(record.body) === source.digest) return { text: record.body, pin: { ref: { kind: "desk-record", id: live.id }, revision: live.revision } };
    if (revoked) return "changed";
    const snap = await this.#runner.get(SNAPSHOT_KIND, v.id);
    const text = (snap?.body as unknown as SnapshotBody | undefined)?.[part];
    if (snap !== undefined && typeof text === "string" && sha(text) === source.digest) return { text, pin: { ref: snapshotRef(v.id), revision: snap.revision } };
    return "changed";
  }

  async #pinsOf(canonical: string): Promise<readonly PinEntry[]> {
    const ref = pinsRef(canonical);
    return ((await this.#runner.get(ref.kind, ref.id))?.body as unknown as PinBody | undefined)?.pins ?? [];
  }

  /** The version an agent is pinned to on a shared entry (card T08), when that version is still published; otherwise undefined (no pin, not an agent, not a shared entry, or retention dropped it despite the hold). */
  async #pinnedVersion(by: Principal, e: EntryBody): Promise<string | undefined> {
    if (by.kind !== "agent" || e.layer !== "toolbox") return undefined;
    const pin = (await this.#pinsOf(e.name)).find((p) => p.agent === by.id);
    return pin !== undefined && e.versions.includes(pin.version) ? pin.version : undefined;
  }

  /**
   * Pins an agent to the version of its first run of a shared tool (card T08). Only when it has no pin yet; the command ID is derived from the agent and the tool, so once a first-use pin has been written this is answered from
   * its record and never moves a pin again. Best effort: contention is asked again twice; a write that still fails (or the limit reached) records nothing and is left for the next run, and the run itself is never refused for it.
   */
  async #pinFirstUse(agent: string, name: string, version: string): Promise<void> {
    const ref = pinsRef(name);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await this.#runner.command("toolbox.pin", { commandId: `tpn-${sha(`${agent}\0${name}`).slice(0, 40)}`, actor: agent }, async () => ({
          payload: { name },
          build: async () => {
            const found = await this.#runner.get(ref.kind, ref.id);
            const pins = (found?.body as unknown as PinBody | undefined)?.pins ?? [];
            if (found !== undefined && pins.some((p) => p.agent === agent)) return { ref, creates: false, changes: [{ type: "check", ref, expectedRevision: found.revision }], detail: { name, already: true } };
            // At the limit nothing is recorded under this command ID (a refusal commits nothing), so a later run pins the agent once there is room; until then it follows the version in use.
            if (pins.length >= CATALOG_LIMITS.pins) throw new DomainError("unavailable", `${name} already has ${CATALOG_LIMITS.pins} pinned consumers`);
            const body: PinBody = { name, pins: [...pins, { agent, version, at: this.#runner.now(), by: agent, how: "first-use" }] };
            // Two agents' first runs at the same moment: the one that loses (create or update) is asked again below.
            return { ref, creates: found === undefined, changes: [found === undefined ? { type: "create", ref, body: body as unknown as JsonObject } : { type: "update", ref, expectedRevision: found.revision, body: body as unknown as JsonObject }], detail: { name, version }, contention: async () => new DomainError("stale_revision", `the pins of ${name} changed at the same moment`) };
          },
        }));
        return;
      } catch (error) {
        if (!(error instanceof DomainError && error.code === "stale_revision")) return;
      }
    }
  }

  /** Each agent pinned to an older version than the one now in use is told once that a newer one is out, and that it stays where it is until it opts in (card T08). Best effort, after the release committed. */
  async #noticeNewer(name: string): Promise<void> {
    const e = await this.#entryOf(name);
    const inUse = e === undefined ? undefined : chosenVersion(e);
    if (inUse === undefined) return;
    for (const p of await this.#pinsOf(name)) {
      if (compare(p.version, inUse) >= 0) continue;
      try { await pushNotice(this.#runner, p.agent, { key: `newer|${name}|${inUse}`, kind: "release", name, version: inUse, text: `${name} ${inUse} is the version in use now. You stay on ${p.version}, your pinned version, until you opt in (toolbox.optin, name ${shortOf(name)}, version ${inUse}); compare them first with toolbox.source (naming version ${inUse}) if you want.` }); } catch { /* the pin answer (toolbox.pins) still says a newer one is out */ }
    }
  }

  /** Each agent pinned to a revoked version is told (card T08): a call naming no version is refused until it opts in to another; nothing is put in its place silently. */
  async #noticeRevokedPins(name: string, version: string, reason: string): Promise<void> {
    const e = await this.#entryOf(name);
    const inUse = e === undefined ? undefined : chosenVersion(e);
    for (const p of await this.#pinsOf(name)) {
      if (p.version !== version) continue;
      try { await pushNotice(this.#runner, p.agent, { key: `pin-revoked|${name}|${version}`, kind: "revocation", name, version, text: `${name} ${version}, the version you are pinned to, was revoked: ${reason}. A call of it that names no version is refused until you opt in to another version (toolbox.optin, name ${shortOf(name)})${inUse === undefined ? "; no version of it is in use now" : `; the version in use now is ${inUse}`}.` }); } catch { /* toolbox.pins still says so */ }
    }
  }

  /** Each agent pinned to a version that is now set aside (deprecated, or above a rollback) is told once; it keeps running that version until it opts in (card T08). */
  async #noticeSetAside(name: string, reason: string): Promise<void> {
    const e = await this.#entryOf(name);
    if (e === undefined) return;
    const inUse = chosenVersion(e);
    for (const p of await this.#pinsOf(name)) {
      if (!(e.deprecated ?? []).includes(p.version)) continue;
      try { await pushNotice(this.#runner, p.agent, { key: `aside|${name}|${p.version}`, kind: "pin", name, version: p.version, text: `${name} ${p.version}, the version you are pinned to, was set aside: ${reason}. It still runs for you until you opt in to another (toolbox.optin, name ${shortOf(name)})${inUse === undefined ? "" : `; the version in use now is ${inUse}`}.` }); } catch { /* toolbox.pins still says so */ }
    }
  }

  async #entryOf(name: string): Promise<EntryBody | undefined> {
    return (await this.#runner.get("catalog-entry", derivedId("cat", name)))?.body as unknown as EntryBody | undefined;
  }

  async #mayReadEntry(by: Principal, e: EntryBody, projectId?: string): Promise<boolean> {
    return mayReadCatalogEntry((kind, id) => this.#runner.get(kind, id), by, e, projectId);
  }

  /** An audience as it would be stored (the proposal service checks a promotion's suggested audience with it). */
  async audienceOf(value: unknown): Promise<Audience> { return this.#checkAudience(value); }

  /** Checks an audience and stores it by durable identity: roles by name (they must be defined), teams and projects by ID or by their exact name (exactly one must match; a name that matches several is refused). */
  async #checkAudience(value: unknown): Promise<Audience> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return invalid("audience", "must say all, roles, teams or projects");
    const a = value as Record<string, unknown>;
    onlyKnown(a, ["all", "roles", "teams", "projects"]);
    if (a["all"] !== undefined) {
      if (a["all"] !== true) invalid("audience.all", "must be true when given");
      if (a["roles"] !== undefined || a["teams"] !== undefined || a["projects"] !== undefined) invalid("audience", "all agents stands alone; leave roles, teams and projects out");
      return { all: true };
    }
    const words = (field: string): string[] => {
      const raw = a[field] ?? [];
      if (!Array.isArray(raw) || raw.length > CATALOG_LIMITS.audience || raw.some((x) => typeof x !== "string" || x.length < 1 || x.length > 120)) invalid(`audience.${field}`, `must be a list of at most ${CATALOG_LIMITS.audience} names`);
      return [...new Set(raw as string[])];
    };
    const roles: string[] = [];
    for (const r of words("roles")) {
      if (!ROLE_NAME.test(r) || (await this.#runner.get("role", r)) === undefined) invalid("audience.roles", `role ${quote(r)} is not defined`);
      roles.push(r);
    }
    const byName = async (kind: "team" | "project", id: RegExp, v: string, field: string): Promise<string> => {
      if (id.test(v)) return (await this.#runner.get(kind, v)) !== undefined ? v : invalid(field, `${kind} ${quote(v)} does not exist`);
      const hits: string[] = []; let scanned = 0;
      for (let after: string | undefined; ;) {
        const page = await this.#runner.list(kind, { ...(after === undefined ? {} : { afterId: after }), limit: 200 });
        for (const p of page) { after = p.id; scanned += 1; if ((p.body as { name?: unknown }).name === v) hits.push(p.id); }
        if (page.length < 200) break;
        if (scanned >= CATALOG_LIMITS.scan) return invalid(field, `too many ${kind}s to find ${quote(v)} by name; give its ID`);
      }
      if (hits.length !== 1) invalid(field, hits.length === 0 ? `no ${kind} is called ${quote(v)}` : `several ${kind}s are called ${quote(v)}; give its ID`);
      return hits[0]!;
    };
    const teams: string[] = []; for (const t of words("teams")) teams.push(await byName("team", TEAM_ID, t, "audience.teams"));
    const projects: string[] = []; for (const p of words("projects")) projects.push(await byName("project", PROJECT_ID, p, "audience.projects"));
    if (roles.length + teams.length + projects.length === 0) invalid("audience", "must name all agents, or at least one role, team or project");
    const sorted = (x: string[]): string[] => [...new Set(x)].sort();
    return { ...(roles.length === 0 ? {} : { roles: sorted(roles) }), ...(teams.length === 0 ? {} : { teams: sorted(teams) }), ...(projects.length === 0 ? {} : { projects: sorted(projects) }) };
  }

  /** The highest published version that is neither revoked nor set aside. */
  async #latestLive(name: string): Promise<{ id: string; body: VersionBody } | undefined> {
    const entry = (await this.#runner.get("catalog-entry", derivedId("cat", name)))?.body as unknown as EntryBody | undefined;
    if (entry === undefined) return undefined;
    const live = entry.versions.filter((v) => !entry.revoked.includes(v) && !(entry.deprecated ?? []).includes(v)).sort(compare).reverse();
    for (const v of live) {
      const id = derivedId("cav", `${name}|${v}`);
      const found = await this.#runner.get("catalog-version", id);
      if (found !== undefined) return { id, body: found.body as unknown as VersionBody };
    }
    return undefined;
  }

  async #resolve(by: Principal, name: string, version?: string, projectId?: string): Promise<{ version: View<VersionBody> & { revoked?: RevocationBody; pinned?: true } } | undefined> {
    const parsed = parseName(name);
    if (parsed === null) return undefined;
    const entry = (await this.#runner.get("catalog-entry", derivedId("cat", parsed.canonical)))?.body as unknown as EntryBody | undefined;
    if (entry === undefined || !(await this.#mayReadEntry(by, entry, projectId))) return undefined;
    let id: string;
    let pinned = false;
    if (version === undefined) {
      // A consumer stays on its pinned version until it opts in (card T08), even when that version was set aside or revoked: a revoked pin is refused by the caller (never silently replaced by another version).
      const pin = await this.#pinnedVersion(by, entry);
      const live = pin !== undefined ? undefined : await this.#latestLive(parsed.canonical);
      if (pin === undefined && live === undefined) return undefined;
      id = pin !== undefined ? versionIdOf(parsed.canonical, pin) : live!.id;
      pinned = pin !== undefined;
    } else {
      if (!VERSION.test(version)) return undefined;
      id = derivedId("cav", `${parsed.canonical}|${version}`);
    }
    const found = await this.#runner.get("catalog-version", id);
    if (found === undefined) return undefined;
    const published = (found.body as unknown as VersionBody).version;
    const revoked = entry.revoked.includes(published) ? ((await this.#runner.get("catalog-revocation", id))?.body as unknown as RevocationBody | undefined) : undefined;
    return { version: { ...view<VersionBody>(found), ...(revoked === undefined ? {} : { revoked }), ...(pinned ? { pinned: true as const } : {}) } };
  }
}
