// Runs the compiled tests of the package in the current directory under the offline guard;
// fails if none are found.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shardFiles } from "./shard.mjs";

function testFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? testFiles(join(dir, e.name)) : e.name.endsWith(".test.js") ? [join(dir, e.name)] : []);
}
// Each test file is itself a test with this bound. 60 s suits the packages that run in memory; a package whose files start real
// servers and run on slow CI machines passes a larger one: `run-package-tests.mjs --timeout=300000`.
const timeoutFlag = process.argv.find((a) => a.startsWith("--timeout="));
const timeoutMs = timeoutFlag === undefined ? 60000 : Number(timeoutFlag.slice("--timeout=".length));
if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000) { console.error(`invalid ${timeoutFlag}`); process.exit(2); }
// The fast tier (`node scripts/test-fast.mjs`, or NIMBLENEWT_FAST=1) leaves out the test files named in scripts/slow-tests.json: the long
// qualification and workload runs. The full run (`npm test`) is the one that counts for release and QA evidence; the fast tier is for the
// edit-and-check loop, and it prints how many files it left out so that it is never mistaken for the full run.
const fast = process.env.NIMBLENEWT_FAST === "1";
const slow = fast ? JSON.parse(readFileSync(fileURLToPath(new URL("./slow-tests.json", import.meta.url)), "utf8")).files : [];
// `--shard=i/n` runs the i-th of n slices of equal expected run time (card X11), from the measured weights in scripts/test-weights.json.
const shardFlag = process.argv.find((a) => a.startsWith("--shard="));
const all = existsSync("dist") ? testFiles("dist") : [];
let files = all.filter((f) => !slow.some((name) => ("/" + f.split(sep).join("/")).endsWith("/" + name)));
const notSlow = files.length;
if (shardFlag !== undefined) {
  const m = /^--shard=(\d+)\/(\d+)$/.exec(shardFlag);
  if (m === null) { console.error(`invalid ${shardFlag}`); process.exit(2); }
  const weights = JSON.parse(readFileSync(fileURLToPath(new URL("./test-weights.json", import.meta.url)), "utf8")).seconds;
  files = shardFiles(files, weights, Number(m[1]), Number(m[2]));
  console.log(`SHARD ${m[1]}/${m[2]}: ${files.length} of ${all.length} test files`);
}
if (fast && notSlow !== all.length) console.log(`FAST TIER: ${all.length - notSlow} slow test file(s) left out of ${all.length}; run \`npm test\` for the full suite`);
// A shard may be empty, but a package with no compiled tests at all is a build fault, sharded or not: otherwise every slice would pass with nothing run.
if (all.length === 0 || (files.length === 0 && shardFlag === undefined)) { console.error("no compiled test files found in dist/; did the build run?"); process.exit(1); }
if (files.length === 0) { console.log("this shard has no test files in this package"); process.exit(0); }
const guard = pathToFileURL(fileURLToPath(new URL("./offline-guard.mjs", import.meta.url))).href;
// Keep each `node --test` argv well under Windows's 32,767-char CreateProcessW command-line limit
// (unsharded packages/controller exceeds 32 KB once >920 test files exist).
const MAX_ARG_CHARS = 24_000;
const batches = [];
let current = [];
let currentLen = 0;
for (const file of files) {
  const add = file.length + 3;
  if (current.length > 0 && currentLen + add > MAX_ARG_CHARS) {
    batches.push(current);
    current = [];
    currentLen = 0;
  }
  current.push(file);
  currentLen += add;
}
if (current.length > 0) batches.push(current);
for (const batch of batches) {
  const res = spawnSync(process.execPath, ["--import", guard, "--test", `--test-timeout=${timeoutMs}`, ...batch], { stdio: "inherit" });
  if (res.error) console.error(`run-package-tests: failed to spawn node: ${res.error.message}`);
  if (res.status !== 0) process.exit(res.status ?? 1);
}
process.exit(0);
