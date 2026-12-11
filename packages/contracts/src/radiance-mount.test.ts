import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RADIANCE_PROJECT_HEADER,
  RINGS_LOCAL_DIR,
  applyRadianceMountToBody,
  isRingsLocalPath,
  normalizeRadianceMount,
  radianceMountFromEnv,
  sanitizeRadianceProject,
} from "./index.js";

test("radianceMountFromEnv returns undefined when no Ring env vars are set", () => {
  assert.equal(radianceMountFromEnv({}), undefined);
  assert.equal(radianceMountFromEnv({ NIMBLENEWT_RADIANCE_NPACKS: "  ", NIMBLENEWT_RADIANCE_PROJECT: "" }), undefined);
});

test("radianceMountFromEnv parses npacks, npack, project, and safe extraBody without clobbering core fields", () => {
  const mount = radianceMountFromEnv({
    NIMBLENEWT_RADIANCE_NPACKS: "coding-core, nimblenewt, coding-core",
    NIMBLENEWT_RADIANCE_NPACK: "auto",
    NIMBLENEWT_RADIANCE_PROJECT: "nimblenewt",
    NIMBLENEWT_RADIANCE_EXTRA_JSON: JSON.stringify({
      ring_mode: "strict",
      model: "evil-override",
      messages: [],
      stream: false,
    }),
  });
  assert.deepEqual(mount, {
    npacks: ["coding-core", "nimblenewt"],
    npack: "auto",
    project: "nimblenewt",
    extraBody: { ring_mode: "strict" },
  });
  assert.equal(RADIANCE_PROJECT_HEADER, "X-Radiance-Project");

  const body: Record<string, unknown> = { model: "qwen4", messages: [{ role: "user", content: "hi" }] };
  assert.equal(applyRadianceMountToBody(body, mount), true);
  assert.deepEqual(body, {
    model: "qwen4",
    messages: [{ role: "user", content: "hi" }],
    ring_mode: "strict",
    npacks: ["coding-core", "nimblenewt"],
    npack: "auto",
  });

  // Never overwrites caller-specified npacks/npack.
  const explicit: Record<string, unknown> = { model: "qwen4", messages: [], npacks: ["custom"], npack: "off" };
  assert.equal(applyRadianceMountToBody(explicit, mount), true); // adds ring_mode only
  assert.deepEqual(explicit["npacks"], ["custom"]);
  assert.equal(explicit["npack"], "off");
  assert.equal(explicit["ring_mode"], "strict");
});

test("sanitizeRadianceProject rejects control characters and overly long values", () => {
  assert.equal(sanitizeRadianceProject("nimblenewt"), "nimblenewt");
  assert.equal(sanitizeRadianceProject("my-proj/sub"), "my-proj/sub");
  assert.equal(sanitizeRadianceProject("bad\r\nX-Injected: 1"), undefined);
  assert.equal(sanitizeRadianceProject("bad\x00value"), undefined);
  assert.equal(sanitizeRadianceProject("x".repeat(129)), undefined);
  assert.equal(normalizeRadianceMount({ npacks: ["bad name with spaces", "valid-ring_1"] })?.npacks?.join(","), "valid-ring_1");
});

test("isRingsLocalPath matches .rings/local and files inside it (case-insensitive), leaving other .rings paths intact", () => {
  assert.equal(RINGS_LOCAL_DIR, ".rings/local");
  for (const p of [".rings/local", ".rings/local/memory.bin", ".rings/local/sub/index.json", ".RINGS/LOCAL/Cache.db", ".rings\\local\\a.bin"]) {
    assert.equal(isRingsLocalPath(p), true, p);
  }
  for (const p of [".rings", ".rings/project.ring", ".rings/shared/config.json", "src/.rings/local/a.bin", "PLAN.md"]) {
    assert.equal(isRingsLocalPath(p), false, p);
  }
});
