// Card G05: the controller working-directory check, for the `nativeWindows` block of a containment report (its `workdirRaw` input, read by parseWorkdirCheck; packages/worker/src/sandbox/
// containment-windows-native-evidence.ts).
//   node scripts/g05-workdir-check.mjs --out FILE [--release-dir DIR]
// It generates the real service unit for this platform (packages/controller/src/release/service-units.ts: on Windows the scheduled task), reads the working directory the unit gives the
// launcher, starts the real release launcher (scripts/nimblenewt-launcher.mjs) from that directory against a disposable release root holding one installed release, and checks the working
// directory the controller of that release really has: the release's own folder (never the checkout, never the system folder a scheduled task starts in by default).
// With --release-dir DIR (built by scripts/package-controller.mjs), the release installed and started is the real packaged controller (`packaged: true, standInEntry: false`); without it,
// a minimal stand-in entry is used (`packaged: false, standInEntry: true`).
// The output holds booleans and fixed problem texts only (no paths: the repository is public). Exit 0 when the check passed, 1 when it did not, 2 on bad usage. Needs `npx tsc --build` first.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { starterConfig } from "./nimblenewt.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const real = (p) => (typeof realpathSync.native === "function" ? realpathSync.native(p) : realpathSync(p));
const sha = (v) => createHash("sha256").update(v).digest("hex");
export const WORKDIR_SCHEMA = "nimblenewt.g05-workdir/1";

const xmlUnescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** The working directory a generated unit gives the launcher, or undefined when the unit names none. Pure. */
export function unitWorkingDirectory(platform, content) {
  if (platform === "win32") { const m = /<WorkingDirectory>([^<]*)<\/WorkingDirectory>/.exec(content); return m === null ? undefined : xmlUnescape(m[1]); }
  if (platform === "darwin") { const m = /<key>WorkingDirectory<\/key>\s*<string>([^<]*)<\/string>/.exec(content); return m === null ? undefined : xmlUnescape(m[1]); }
  const m = /^WorkingDirectory=(.*)$/m.exec(content);
  if (m === null) return undefined;
  const v = m[1].trim();
  // systemd quotes a path with spaces; a leading '-' means "ignore if missing", which the unit never writes.
  return v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\") : v;
}

const normPath = (p, platform) => { let s = String(p).replace(/[\\/]+/g, "/").replace(/\/$/, ""); if (platform === "win32") s = s.toLowerCase(); return s; };
/** Two paths name the same folder: separators and a trailing separator ignored, and on Windows letter case too. Pure. */
export const samePath = (a, b, platform) => normPath(a, platform) === normPath(b, platform);
/** Whether `child` is `parent` or lies below it (same spelling rules as samePath). Pure. */
export function insidePath(child, parent, platform) {
  const c = normPath(child, platform); const p = normPath(parent, platform);
  return c === p || c.startsWith(`${p}/`);
}
const inside = insidePath;

/** Judges what was seen. Pure: the inputs are the unit's working directory, the release root, the release's folder, the folder the controller reported, the checkout and the system folder. */
export function judgeWorkdir({ platform, unitDir, root, releaseDir, seenCwd, checkout, systemDir }) {
  const problems = [];
  // systemd units name none (systemd then starts in "/"); the launcher sets the controller's directory itself. Task Scheduler (System32 otherwise) and launchd units must name the root.
  if (unitDir === undefined) { if (platform !== "linux") problems.push("the service unit names no working directory"); }
  else if (!samePath(unitDir, root, platform)) problems.push("the service unit's working directory is not the release root");
  if (seenCwd === undefined) problems.push("the controller of the release did not start or did not report its working directory");
  else {
    if (!samePath(seenCwd, releaseDir, platform)) problems.push("the controller's working directory is not its release folder");
    if (checkout !== undefined && inside(seenCwd, checkout, platform)) problems.push("the controller's working directory is inside the checkout");
    if (systemDir !== undefined && inside(seenCwd, systemDir, platform)) problems.push("the controller's working directory is the system folder");
  }
  return { passed: problems.length === 0, problems };
}

async function controller(file) {
  const direct = join(repo, "packages", "controller", "dist", file);
  const target = existsSync(direct) ? direct : join(repo, "controller-release", "packages", "controller", "dist", file);
  return import(pathToFileURL(target).href);
}

function copyTreePlain(from, to) {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const a = join(from, e.name);
    const b = join(to, e.name);
    if (lstatSync(a).isSymbolicLink()) throw new Error(`symlink refused in packaged release: ${e.name}`);
    if (e.isDirectory()) copyTreePlain(a, b);
    else if (e.isFile()) copyFileSync(a, b);
  }
}

/** Installs one release whose controller entry records its working directory and process id, and points the root at it (as the launcher tests do). Returns the release folder. */
async function installStandIn(root, out) {
  const { Launcher } = await controller("release/launcher.js");
  const { PointerSwitcher } = await controller("release/activation.js");
  const source = `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(out)}, JSON.stringify({ cwd: process.cwd(), pid: process.pid })); setTimeout(() => process.exit(0), 120000);`;
  const id = `rcn-${sha("g05-workdir").slice(0, 24)}`;
  const dir = join(root, "releases", id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "controller.js"), source);
  const manifest = JSON.stringify({ candidateId: id, sourceCommit: "a".repeat(40), files: { "controller.js": { sha256: sha(source), size: Buffer.byteLength(source) } } });
  writeFileSync(join(dir, "MANIFEST.json"), manifest);
  const sw = new PointerSwitcher(root);
  await new Launcher({ root, switcher: sw }).expect({ id, digest: sha(manifest), protocol: { min: 1, max: 1 } });
  await sw.write(id);
  return dir;
}

/** Installs a real packaged controller release (from scripts/package-controller.mjs), verifies its manifest, and activates it under `root`. */
async function installPackaged(root, sourceDir) {
  const { Launcher } = await controller("release/launcher.js");
  const { PointerSwitcher, verifyReleaseDirectory } = await controller("release/activation.js");
  const manifestPath = join(sourceDir, "MANIFEST.json");
  const manifestText = readFileSync(manifestPath, "utf8");
  const manifest = JSON.parse(manifestText);
  if (typeof manifest?.candidateId !== "string" || !/^rcn-[0-9a-f]{24}$/.test(manifest.candidateId)) {
    throw new Error("packaged release MANIFEST.json has no valid candidateId");
  }
  const id = manifest.candidateId;
  const manifestDigest = sha(manifestText);
  const dir = join(root, "releases", id);
  copyTreePlain(sourceDir, dir);
  const problems = await verifyReleaseDirectory(dir, manifestDigest);
  if (problems.length > 0) throw new Error(`packaged release verification failed: ${problems.join("; ")}`);
  let protocol = { min: 1, max: 1 };
  const compatPath = join(dir, "compat.json");
  if (existsSync(compatPath)) {
    const compat = JSON.parse(readFileSync(compatPath, "utf8"));
    if (compat?.protocol !== undefined) protocol = compat.protocol;
  }
  const sw = new PointerSwitcher(root);
  await new Launcher({ root, switcher: sw }).expect({ id, digest: manifestDigest, protocol });
  await sw.write(id);
  return dir;
}

function stopTree(launcher, childPid, platform) {
  if (platform === "win32" && launcher?.pid !== undefined) {
    try { spawnSync("taskkill", ["/PID", String(launcher.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); } catch { /* gone */ }
  }
  try { launcher?.kill(); } catch { /* gone */ }
  if (childPid !== undefined) {
    try { process.kill(childPid); } catch { /* gone */ }
  }
}

export async function runCheck({ platform = process.platform, timeoutMs = 120_000, releaseDir: packagedSource } = {}) {
  const { generateServiceUnit } = await controller("release/service-units.js");
  const packaged = packagedSource !== undefined;
  const root = real(mkdtempSync(join(tmpdir(), "nn-g05-wd-")));
  const out = join(root, "seen.json");
  let launcher;
  let seen;
  try {
    const unit = generateServiceUnit({ platform, node: process.execPath, launcher: join(repo, "scripts", "nimblenewt-launcher.mjs"), root, ...(platform === "win32" ? { windowsUser: "nimblenewt-check" } : {}) });
    const unitDir = unitWorkingDirectory(platform, unit.content);
    const releaseDir = real(packaged ? await installPackaged(root, resolve(packagedSource)) : await installStandIn(root, out));
    // Started from where the service manager would start it: the unit's directory, or systemd's default "/" when a Linux unit names none.
    const startIn = unitDir ?? (platform === "linux" ? "/" : undefined);
    if (startIn !== undefined) {
      const launcherArgs = [join(repo, "scripts", "nimblenewt-launcher.mjs"), "--root", root, "--switcher", "pointer", "--poll-ms", "50", "--grace-seconds", "1"];
      if (packaged) {
        const dataDir = join(root, "data");
        mkdirSync(dataDir, { recursive: true, mode: 0o700 });
        writeFileSync(join(dataDir, "secret-store.json"), `${JSON.stringify({ kind: platform === "win32" ? "windows-dpapi" : "protected-file" })}\n`);
        writeFileSync(join(dataDir, "nimblenewt.config.json"), `${JSON.stringify(starterConfig(dataDir, {}), null, 2)}\n`, { mode: 0o600 });
        launcherArgs.push("--", "--data", dataDir, "--allow-unsupported-environment", "--no-backups");
        let log = "";
        let started = false;
        let cwdLine;
        let pid;
        launcher = spawn(process.execPath, launcherArgs, { cwd: startIn, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
        launcher.stderr.setEncoding("utf8");
        launcher.stderr.on("data", (chunk) => {
          log += chunk;
          if (/controller: started \(/.test(log)) started = true;
          const m = /controller: working directory \(pid (\d+)\): ([^\r\n]+)/.exec(log);
          if (m !== null) { pid = Number(m[1]); cwdLine = m[2].trim(); }
        });
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline && !(started && cwdLine !== undefined)) {
          if (launcher.exitCode !== null) break;
          await new Promise((r) => setTimeout(r, 100));
        }
        if (started && cwdLine !== undefined) seen = { cwd: cwdLine, pid };
      } else {
        launcher = spawn(process.execPath, launcherArgs, { cwd: startIn, stdio: "ignore", windowsHide: true });
        for (let waited = 0; waited < timeoutMs && seen === undefined; waited += 100) {
          try { seen = JSON.parse(readFileSync(out, "utf8")); } catch { await new Promise((r) => setTimeout(r, 100)); }
        }
      }
    }
    const systemDir = platform === "win32" ? join(process.env["SystemRoot"] ?? "C:\\Windows", "System32") : undefined;
    const verdict = judgeWorkdir({ platform, unitDir, root, releaseDir, seenCwd: seen?.cwd, checkout: repo, systemDir });
    return { schema: WORKDIR_SCHEMA, platform, packaged, standInEntry: !packaged, passed: verdict.passed, problems: verdict.problems };
  } finally {
    stopTree(launcher, seen?.pid, platform);
    await new Promise((r) => setTimeout(r, 400));
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
  const outArg = flag("out");
  const relArg = flag("release-dir");
  const expectedLen = 2 + (relArg !== undefined ? 2 : 0);
  if (outArg === undefined || outArg.startsWith("--") || args.length !== expectedLen || (relArg !== undefined && relArg.startsWith("--"))) {
    console.error("usage: g05-workdir-check.mjs --out FILE [--release-dir DIR]");
    process.exit(2);
  }
  const result = await runCheck(relArg === undefined ? {} : { releaseDir: resolve(relArg) });
  mkdirSync(dirname(resolve(outArg)), { recursive: true });
  writeFileSync(resolve(outArg), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`working-directory check (${result.platform}, ${result.packaged ? "packaged controller, packaged: true" : "stand-in controller entry, packaged: false"}): ${result.passed ? "passed" : `FAILED: ${result.problems.join("; ")}`}`);
  process.exit(result.passed ? 0 : 1);
}
