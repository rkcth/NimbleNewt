/**
 * Optional Radiance Omni Ring mount configuration (Rings v3.0.0 compatibility).
 *
 * Allows explicit Layer-1 Ring/npack mounting (`"npacks": ["coding-core", "nimblenewt"]` or `"npack": "auto"`),
 * an optional `X-Radiance-Project` header for project-scoped `.rings/`, and bounded optional extra JSON body fields
 * on OpenAI-compatible Chat Completions requests to Radiance Omni endpoints.
 *
 * Strictly opt-in: when unconfigured, returns `undefined` and leaves requests byte-identical.
 */

export const RADIANCE_PROJECT_HEADER = "X-Radiance-Project";
export const RADIANCE_PROJECT_HEADER_LOWER = "x-radiance-project";

export const RADIANCE_MOUNT_LIMITS = {
  maxPacks: 16,
  maxPackChars: 128,
  maxProjectChars: 128,
  maxExtraKeys: 16,
  maxExtraKeyChars: 64,
  maxExtraJsonChars: 4_096,
} as const;

export interface RadianceRingMount {
  /** Explicit Ring/npack list sent as `"npacks"` in the JSON request body (e.g. `["coding-core", "nimblenewt"]`). */
  readonly npacks?: readonly string[];
  /** Single Ring/npack selector sent as `"npack"` in the JSON request body (e.g. `"auto"`). */
  readonly npack?: string;
  /** Optional project scope sent as the `X-Radiance-Project` HTTP header. */
  readonly project?: string;
  /** Optional extra OpenAI Chat Completions JSON fields (never overwrites core protocol fields or caller-set fields). */
  readonly extraBody?: Readonly<Record<string, unknown>>;
}

const PACK_NAME = /^[A-Za-z0-9._:@/-]{1,128}$/;
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/;

/** Core request fields that optional extraBody passthrough may never overwrite. */
const PROTECTED_BODY_KEYS = new Set([
  "model",
  "messages",
  "tools",
  "tool_choice",
  "stream",
  "stream_options",
  "max_tokens",
  "max_completion_tokens",
  "temperature",
  "top_p",
  "stop",
  "n",
  "system",
  "__proto__",
  "constructor",
  "prototype",
]);

/** Sanitizes a `X-Radiance-Project` header value; returns `undefined` when empty, too long, or carrying control chars. */
export function sanitizeRadianceProject(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > RADIANCE_MOUNT_LIMITS.maxProjectChars) return undefined;
  if (CONTROL_CHAR.test(trimmed)) return undefined;
  return trimmed;
}

function sanitizePack(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return PACK_NAME.test(trimmed) ? trimmed : undefined;
}

function sanitizeExtraBody(value: unknown): Readonly<Record<string, unknown>> | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (count >= RADIANCE_MOUNT_LIMITS.maxExtraKeys) break;
    if (k.length === 0 || k.length > RADIANCE_MOUNT_LIMITS.maxExtraKeyChars || CONTROL_CHAR.test(k)) continue;
    if (PROTECTED_BODY_KEYS.has(k) || v === undefined) continue;
    out[k] = v;
    count++;
  }
  return count > 0 ? Object.freeze(out) : undefined;
}

/** Validates and normalizes an explicit `RadianceRingMount` config object; returns `undefined` if no valid fields are set. */
export function normalizeRadianceMount(mount: RadianceRingMount | undefined): RadianceRingMount | undefined {
  if (mount === undefined) return undefined;
  const npacks = Array.isArray(mount.npacks)
    ? [...new Set(mount.npacks.map(sanitizePack).filter((x): x is string => x !== undefined))].slice(0, RADIANCE_MOUNT_LIMITS.maxPacks)
    : undefined;
  const npack = sanitizePack(mount.npack);
  const project = sanitizeRadianceProject(mount.project);
  const extraBody = sanitizeExtraBody(mount.extraBody);
  const hasNpacks = npacks !== undefined && npacks.length > 0;
  if (!hasNpacks && npack === undefined && project === undefined && extraBody === undefined) return undefined;
  return Object.freeze({
    ...(hasNpacks ? { npacks: Object.freeze(npacks) } : {}),
    ...(npack !== undefined ? { npack } : {}),
    ...(project !== undefined ? { project } : {}),
    ...(extraBody !== undefined ? { extraBody } : {}),
  });
}

/**
 * Reads optional Radiance Omni Ring mount fields from environment variables:
 * - `NIMBLENEWT_RADIANCE_NPACKS`: comma-separated list (e.g. `coding-core,nimblenewt`)
 * - `NIMBLENEWT_RADIANCE_NPACK`: single selector (e.g. `auto`)
 * - `NIMBLENEWT_RADIANCE_PROJECT`: value for `X-Radiance-Project` header
 * - `NIMBLENEWT_RADIANCE_EXTRA_JSON`: optional JSON object of extra Chat Completions body fields
 */
export function radianceMountFromEnv(env: Readonly<Record<string, string | undefined>> = process.env): RadianceRingMount | undefined {
  const rawNpacks = env["NIMBLENEWT_RADIANCE_NPACKS"];
  const npacks = typeof rawNpacks === "string" && rawNpacks.trim().length > 0
    ? rawNpacks.split(",")
    : undefined;
  const npack = env["NIMBLENEWT_RADIANCE_NPACK"];
  const project = env["NIMBLENEWT_RADIANCE_PROJECT"];
  let extraBody: Record<string, unknown> | undefined;
  const rawExtra = env["NIMBLENEWT_RADIANCE_EXTRA_JSON"];
  if (typeof rawExtra === "string" && rawExtra.trim().length > 0 && rawExtra.length <= RADIANCE_MOUNT_LIMITS.maxExtraJsonChars) {
    try {
      const parsed = JSON.parse(rawExtra) as unknown;
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) extraBody = parsed as Record<string, unknown>;
    } catch { /* ignore malformed env JSON safely */ }
  }
  return normalizeRadianceMount({
    ...(npacks !== undefined ? { npacks } : {}),
    ...(npack !== undefined ? { npack } : {}),
    ...(project !== undefined ? { project } : {}),
    ...(extraBody !== undefined ? { extraBody } : {}),
  });
}

/**
 * Merges normalized `RadianceRingMount` JSON fields into an OpenAI Chat Completions body object in-place.
 * Never overwrites fields the caller already explicitly set, and never overwrites protected protocol fields.
 * Returns `true` if any field was added.
 */
export function applyRadianceMountToBody(body: Record<string, unknown>, mount: RadianceRingMount | undefined): boolean {
  const clean = normalizeRadianceMount(mount);
  if (clean === undefined) return false;
  let changed = false;
  if (clean.extraBody !== undefined) {
    for (const [k, v] of Object.entries(clean.extraBody)) {
      if (PROTECTED_BODY_KEYS.has(k) || body[k] !== undefined) continue;
      body[k] = v;
      changed = true;
    }
  }
  if (clean.npacks !== undefined && clean.npacks.length > 0 && body["npacks"] === undefined) {
    body["npacks"] = [...clean.npacks];
    changed = true;
  }
  if (clean.npack !== undefined && body["npack"] === undefined) {
    body["npack"] = clean.npack;
    changed = true;
  }
  return changed;
}
