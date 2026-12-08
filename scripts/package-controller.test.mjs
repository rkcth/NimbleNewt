// Packaged controller release builder (scripts/package-controller.mjs): builds a self-contained K02 release directory, verifies its MANIFEST.json with verifyReleaseDirectory, and checks bounds.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MAX_RELEASE_ENTRIES, SAFE_NAME, listReleaseFiles, packageController } from "./package-controller.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COMMIT = "a".repeat(40);
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

describe("scripts/package-controller.mjs", () => {
  const work = mkdtempSync(join(tmpdir(), "nn-pkg-ctl-"));
  after(() => rmSync(work, { recursive: true, force: true }));

  test("builds a self-contained K02 release that passes verifyReleaseDirectory with zero symlinks, test files or bad names", async () => {
    const out = join(work, "release");
    const built = await packageController({ out, commit: COMMIT });
    assert.match(built.candidateId, /^rcn-[0-9a-f]{24}$/);
    assert.equal(built.sourceCommit, COMMIT);
    assert.ok(built.files > 100 && built.files <= MAX_RELEASE_ENTRIES, `file count ${built.files}`);

    const files = listReleaseFiles(out);
    for (const f of ["MANIFEST.json", "compat.json", "controller.js", "package.json", "scripts/nimblenewt-controller.mjs", "packages/controller/dist/index.js", "packages/config/dist/index.js", "node_modules/@nimblenewt/registry/dist/index.js", "node_modules/pg/package.json"]) {
      assert.ok(files.includes(f), `missing ${f}`);
    }
    assert.ok(!files.some((f) => /\.test\.|tsbuildinfo|\.d\.ts$|\.map$/.test(f)), "no tests, maps or d.ts");
    assert.ok(!files.some((f) => /(^|\/)\./.test(f)), "no hidden dotfiles (upload-artifact excludes them)");
    assert.ok(files.every((f) => SAFE_NAME.test(f)), "every name matches SAFE_NAME");
    assert.equal(lstatSync(join(out, "node_modules", "@nimblenewt", "registry")).isSymbolicLink(), false);
    assert.equal(lstatSync(join(out, "node_modules", "@nimblenewt", "contracts")).isSymbolicLink(), false);

    const manifestText = readFileSync(join(out, "MANIFEST.json"), "utf8");
    assert.equal(sha(Buffer.from(manifestText, "utf8")), built.manifestDigest);
    const { verifyReleaseDirectory } = await import(pathToFileURL(join(repo, "packages", "controller", "dist", "release", "activation.js")).href);
    const problems = await verifyReleaseDirectory(out, built.manifestDigest);
    assert.deepEqual(problems, [], `verifyReleaseDirectory problems: ${problems.join("; ")}`);
  });

  test("refuses an existing output folder and invalid commit strings", () => {
    const existing = join(work, "exists");
    packageController({ out: existing, commit: COMMIT });
    assert.throws(() => packageController({ out: existing, commit: COMMIT }), /EEXIST/);
    const bad = join(work, "bad-commit");
    assert.throws(() => packageController({ out: bad, commit: "HEAD" }), /40 lower-case hex/);
    assert.equal(existsSync(bad), false);
  });
});
