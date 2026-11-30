import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { SandboxBackend } from "./backend.js";
import { SandboxLauncher } from "./launcher.js";
import { MacOsReleaseGate } from "./macos-release-gate.js";

const healthySeatbeltStub: SandboxBackend = {
  name: "seatbelt",
  health: async () => ({ healthy: true, backend: "seatbelt", version: "stub" }),
  plan: () => { throw new Error("not used"); },
  guestView: () => { throw new Error("not used"); },
};

test("K07 / G01: macOS OS release change blocks capacity until G05 macOS cases re-run and pass", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nn-k07-macos-"));
  try {
    const statePath = join(dir, "macos-g05.json");
    let currentRelease = "24.2.0";
    const gate = new MacOsReleaseGate({ statePath, currentOsRelease: () => currentRelease });
    gate.recordQualification("24.2.0", 12);

    const launcher = await SandboxLauncher.create({
      platform: "darwin",
      backend: healthySeatbeltStub,
      protectedPaths: [],
      audit: () => {},
      macOsReleaseGate: gate,
    });
    assert.equal(launcher.capacity.available, true);

    // OS updates to 24.3.0 -> launcher refuses to advertise capacity until G05 re-runs.
    currentRelease = "24.3.0";
    const afterUpdate = await launcher.recheck();
    assert.equal(afterUpdate.available, false);
    assert.match(afterUpdate.reason ?? "", /24\.2\.0 -> 24\.3\.0/);
    assert.match(afterUpdate.reason ?? "", /G05/i);

    // After G05 macOS cases pass for 24.3.0, capacity resumes.
    gate.recordQualification("24.3.0", 12);
    const afterRequal = await launcher.recheck();
    assert.equal(afterRequal.available, true);

    // Automatic rerunG05 hook triggers on 24.4.0 and persists qualification.
    const reruns: string[] = [];
    currentRelease = "24.4.0";
    const autoGate = new MacOsReleaseGate({
      statePath,
      currentOsRelease: () => currentRelease,
      rerunG05: async (rel) => {
        reruns.push(rel);
        return { passed: true, casesPassed: 12 };
      },
    });
    const autoRes = await autoGate.check();
    assert.equal(autoRes.qualified, true);
    assert.equal(autoRes.rerunTriggered, true);
    assert.deepEqual(reruns, ["24.4.0"]);
    assert.equal(autoGate.readRecord()?.osRelease, "24.4.0");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
