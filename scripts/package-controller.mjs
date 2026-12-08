#!/usr/bin/env node
// Builds a self-contained K02 packaged controller release directory (rcn-<24hex> manifest, controller.js entry, compat.json, compiled JS packages, and runtime node_modules without symlinks or test files).
//   node scripts/package-controller.mjs --out DIR [--commit SHA]
// Needs `npx tsc --build` first. Refuses an existing target directory, any symlink inside the copied tree, or any file name outside SAFE_NAME. Exit 0 on success, 1 on failure, 2 on usage error.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const defaultRepo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const RELEASE_PACKAGES = ["controller", "config", "contracts", "registry", "worker"];
export const RELEASE_SCRIPTS = ["nimblenewt-controller.mjs", "local-host.mjs", "safe-error.mjs"];
export const SAFE_NAME = /^[A-Za-z0-9._@/-]+$/;
export const MAX_RELEASE_ENTRIES = 2_000;

/** Runtime JS only: exclude test files, declaration files, sourcemaps, and incremental build info. */
const skippedDistFile = (name) =>
  /\.test\.(js|d\.ts)(\.map)?$/.test(name) ||
  name.endsWith(".d.ts") ||
  name.endsWith(".d.ts.map") ||
  name.endsWith(".js.map") ||
  name.endsWith(".tsbuildinfo");

const sha256Buffer = (buf) => createHash("sha256").update(buf).digest("hex");
const sha256File = (file) => sha256Buffer(readFileSync(file));

function copyPlainFile(from, to, base) {
  const st = lstatSync(from);
  if (st.isSymbolicLink() || !st.isFile()) throw new Error(`not a regular file: ${relative(base, from) || from}`);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

function copyDistTree(from, to, base, skip = skippedDistFile) {
  const st = lstatSync(from);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error(`not a plain folder: ${relative(base, from) || from}`);
  for (const e of readdirSync(from, { withFileTypes: true })) {
    if (skip(e.name)) continue;
    const a = join(from, e.name);
    const b = join(to, e.name);
    if (e.isSymbolicLink()) throw new Error(`a link: ${relative(base, a)}`);
    if (e.isDirectory()) copyDistTree(a, b, base, skip);
    else if (e.isFile()) copyPlainFile(a, b, base);
    else throw new Error(`not a file or folder: ${relative(base, a)}`);
  }
}

/** Collects transitive runtime npm dependency package names starting from `roots` (reads each package's package.json `dependencies`). */
function collectRuntimeDeps(repo, roots) {
  const seen = new Set();
  const queue = [...roots];
  while (queue.length > 0) {
    const name = queue.shift();
    if (seen.has(name)) continue;
    seen.add(name);
    const pkgJsonPath = join(repo, "node_modules", ...name.split("/"), "package.json");
    if (!existsSync(pkgJsonPath)) throw new Error(`missing runtime dependency in node_modules: ${name}`);
    const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
      if (!seen.has(dep)) queue.push(dep);
    }
  }
  return [...seen].sort();
}

/** Lists every file under `dir` as sorted POSIX relative paths; refuses symlinks. */
export function listReleaseFiles(dir, base = dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isSymbolicLink()) throw new Error(`a link in release: ${relative(base, p)}`);
    if (e.isDirectory()) out.push(...listReleaseFiles(p, base));
    else if (e.isFile()) out.push(relative(base, p).split(sep).join("/"));
    else throw new Error(`not a file or folder in release: ${relative(base, p)}`);
  }
  return out.sort();
}

const CONTROLLER_ENTRY = `#!/usr/bin/env node
// Packaged NimbleNewt controller release entry (card K02). Runs scripts/nimblenewt-controller.mjs from this release directory.
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mod = await import(pathToFileURL(join(here, "scripts", "nimblenewt-controller.mjs")).href);
const exit = (code) => { process.exitCode = code; setTimeout(() => process.exit(code), 5_000).unref(); };
mod.main(process.argv.slice(2)).then(exit, (error) => {
  process.stderr.write(\`controller: \${String(error?.message ?? error).slice(0, 2000)}\\n\`);
  exit(1);
});
`;

function resolveCommit(repo, explicit) {
  if (explicit !== undefined) {
    if (!/^[0-9a-f]{40}$/.test(explicit)) throw new Error("--commit must be 40 lower-case hex digits");
    return explicit;
  }
  const out = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (!/^[0-9a-f]{40}$/.test(out)) throw new Error(`could not read 40-hex git HEAD from ${repo}`);
  return out;
}

/**
 * Builds a self-contained K02 packaged controller release directory at `out` (must not exist yet).
 * Returns `{ candidateId, sourceCommit, manifestDigest, files, protocol }`.
 */
export function packageController({ out, commit, repo = defaultRepo, runtimeDeps = ["pg"] }) {
  const sourceCommit = resolveCommit(repo, commit);
  const protoPath = join(repo, "packages", "controller", "dist", "remote", "protocol.js");
  let protocol = { min: 1, max: 2 };
  if (existsSync(protoPath)) {
    const m = /WORKER_PROTOCOL\s*=\s*\{\s*min:\s*(\d+),\s*max:\s*(\d+)\s*\}/.exec(readFileSync(protoPath, "utf8"));
    if (m !== null) protocol = { min: Number(m[1]), max: Number(m[2]) };
  }

  mkdirSync(dirname(out), { recursive: true });
  mkdirSync(out); // create-new: refuses an existing folder (EEXIST)
  try {
    writeFileSync(join(out, "package.json"), `${JSON.stringify({ name: "nimblenewt-controller-release", private: true, type: "module" }, null, 2)}\n`);
    writeFileSync(join(out, "compat.json"), `${JSON.stringify({ protocol })}\n`);
    writeFileSync(join(out, "controller.js"), CONTROLLER_ENTRY);

    for (const pkg of RELEASE_PACKAGES) {
      copyPlainFile(join(repo, "packages", pkg, "package.json"), join(out, "packages", pkg, "package.json"), repo);
      copyDistTree(join(repo, "packages", pkg, "dist"), join(out, "packages", pkg, "dist"), repo);
    }

    // Real copies of workspace internal packages (never symlinks) so ESM resolution stays 100% inside the release directory.
    for (const scoped of ["registry", "contracts"]) {
      copyPlainFile(join(repo, "packages", scoped, "package.json"), join(out, "node_modules", "@nimblenewt", scoped, "package.json"), repo);
      copyDistTree(join(repo, "packages", scoped, "dist"), join(out, "node_modules", "@nimblenewt", scoped, "dist"), repo);
    }

    // Transitive runtime dependencies (pg + sub-dependencies), skipping maps/d.ts/tests, refusing symlinks.
    const deps = collectRuntimeDeps(repo, runtimeDeps);
    for (const dep of deps) {
      const from = join(repo, "node_modules", ...dep.split("/"));
      const to = join(out, "node_modules", ...dep.split("/"));
      copyDistTree(from, to, repo, (name) => name.startsWith(".") || skippedDistFile(name) || /\.test\.ts$/.test(name));
    }

    for (const s of RELEASE_SCRIPTS) {
      copyPlainFile(join(repo, "scripts", s), join(out, "scripts", s), repo);
    }

    const relFiles = listReleaseFiles(out);
    if (relFiles.length > MAX_RELEASE_ENTRIES) {
      throw new Error(`release contains ${relFiles.length} files, over the K02 activation limit of ${MAX_RELEASE_ENTRIES}`);
    }
    const bad = relFiles.filter((f) => !SAFE_NAME.test(f));
    if (bad.length > 0) throw new Error(`release contains file names outside [A-Za-z0-9._@/-]: ${bad.slice(0, 5).join(", ")}`);
    const lower = new Set(relFiles.map((f) => f.toLowerCase()));
    if (lower.size !== relFiles.length) throw new Error("release contains file names differing only in letter case");

    const files = {};
    for (const rel of relFiles) {
      const full = join(out, ...rel.split("/"));
      const buf = readFileSync(full);
      files[rel] = { sha256: sha256Buffer(buf), size: buf.length };
    }
    const candidateId = `rcn-${sha256Buffer(Buffer.from(JSON.stringify({ sourceCommit, files }), "utf8")).slice(0, 24)}`;
    const manifestText = `${JSON.stringify({ candidateId, sourceCommit, files }, null, 2)}\n`;
    writeFileSync(join(out, "MANIFEST.json"), manifestText);
    const manifestDigest = sha256Buffer(Buffer.from(manifestText, "utf8"));
    return { candidateId, sourceCommit, manifestDigest, files: relFiles.length, protocol };
  } catch (error) {
    rmSync(out, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rest = process.argv.slice(2);
  const flag = (n) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
  const usage = "usage: package-controller.mjs --out DIR [--commit SHA]";
  const outArg = flag("out");
  const commitArg = flag("commit");
  const expectedLen = 2 + (commitArg !== undefined ? 2 : 0);
  if (outArg === undefined || outArg.startsWith("--") || rest.length !== expectedLen || (commitArg !== undefined && commitArg.startsWith("--"))) {
    console.error(usage);
    process.exit(2);
  }
  try {
    const r = packageController({ out: resolve(outArg), ...(commitArg === undefined ? {} : { commit: commitArg }) });
    console.log(`packaged controller ${r.candidateId} (${r.files} files, commit ${r.sourceCommit.slice(0, 12)}, manifest sha256 ${r.manifestDigest})`);
  } catch (error) {
    console.error(`package-controller failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
