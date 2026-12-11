// Card W09 third slice: the checkout tool's `run` refuses a command that only waits.
//
// On the W09 bench, 9 of 12 timeouts were finished work (every held-out test passed) where the agent never ended: it spent up to 29 minutes in `sleep 240` to `sleep 420` calls, polling a wide test run. A command that starts
// with a sleep of more than `WAIT_GUARD.maxSleepSeconds` seconds, alone or before `;`, `&&`, `||`, a line break or a comment, is refused before it runs, with a hint to run the named test instead. The reading is conservative: a
// sleep it cannot read for certain (a variable, a quote, an option, a pipe, a background `&`, a subshell, anything before it) is left alone, so nothing else is ever refused. It is a single bounded left-to-right scan, no
// regular expression over the command.

export const WAIT_GUARD = { maxSleepSeconds: 60, scan: 400, args: 8 } as const;

const SPACE = new Set([" ", "\t"]);
const UNITS: Readonly<Record<string, number>> = { "": 1, s: 1, m: 60, h: 3600, d: 86_400 };
const SLEEPS = new Set(["sleep", "/bin/sleep", "/usr/bin/sleep"]);

/** Seconds of one `sleep` argument (`240`, `4m`, `1.5h`, `infinity`), or undefined when it is not one for certain. */
function secondsOf(arg: string): number | undefined {
  if (arg === "infinity" || arg === "inf") return Number.POSITIVE_INFINITY;
  let i = 0, digits = 0, dot = false;
  while (i < arg.length) {
    const ch = arg[i]!;
    if (ch >= "0" && ch <= "9") digits++;
    else if (ch === "." && !dot) dot = true;
    else break;
    i++;
  }
  if (digits === 0 || digits > 12) return undefined;
  const unit = UNITS[arg.slice(i)];
  if (unit === undefined) return undefined;
  const n = Number(arg.slice(0, i));
  return Number.isFinite(n) ? n * unit : undefined;
}

/** The seconds a command waits when it starts with a plain sleep before nothing, `;`, `&&`, `||`, a line break or a comment; undefined otherwise. */
export function leadingSleepSeconds(command: string): number | undefined {
  const whole = String(command);
  // A command longer than the scan is not judged: its end is not seen.
  if (whole.length > WAIT_GUARD.scan) return undefined;
  const text = whole;
  let i = 0;
  const skip = (): void => { while (i < text.length && SPACE.has(text[i]!)) i++; };
  const word = (): string => { const start = i; while (i < text.length && !SPACE.has(text[i]!) && !";&|\n\r#".includes(text[i]!)) i++; return text.slice(start, i); };
  while (i < text.length && (SPACE.has(text[i]!) || text[i] === "\n" || text[i] === "\r")) i++;
  if (!SLEEPS.has(word())) return undefined;
  let total = 0, args = 0;
  for (;;) {
    const before = i;
    skip();
    if (i >= text.length) break;
    const ch = text[i]!;
    if (ch === "\n" || ch === "\r" || ch === ";") break;
    // A comment starts only after white space: `240#x` is one word to the shell.
    if (ch === "#") { if (i === before) return undefined; break; }
    if (ch === "&" || ch === "|") { if (text[i + 1] === ch) break; return undefined; }
    // An argument must be set apart from the program name or the one before.
    if (i === before) return undefined;
    const arg = word();
    const s = secondsOf(arg);
    if (s === undefined || ++args > WAIT_GUARD.args) return undefined;
    total += s;
  }
  // Second review: the sum is rounded to a microsecond, so decimal arguments that add up to 60 s exactly are read as 60 s (0.1 + 52.2 + 7.7 was 60.00000000000001 and refused as a wait of 61 s).
  return args === 0 ? undefined : Math.round(total * 1e6) / 1e6;
}

/** The refusal of a command that only waits, or undefined when it may run. */
export function waitRefusal(command: string): string | undefined {
  const s = leadingSleepSeconds(command);
  if (s === undefined || s <= WAIT_GUARD.maxSleepSeconds) return undefined;
  // Rounded up, so a refused wait is never named as 60 s or less (first review: `sleep 60.4` read "waits 60 s (more than 60 s)").
  return `a command that waits ${Number.isFinite(s) ? `${Math.ceil(s)} s` : "without end"} (more than ${WAIT_GUARD.maxSleepSeconds} s) is not run: run the test files you named directly (for example node --test followed by the file) and read their result; once the build and those tests pass, end with work-end`;
}

export const WIDE_TEST_GUARD = { scan: 2_000, segments: 16, tokens: 32 } as const;

const WIDE_TEST_REFUSAL = "running a whole-package test suite is not allowed during task work: run only the specific compiled test file(s) your change touches (for example node --test dist/path/to/file.test.js), then end with work-end";
const PKG_MANAGERS = new Set(["npm", "pnpm", "yarn"]);
const NODE_BINS = new Set(["node", "/usr/bin/node", "/usr/local/bin/node", "/opt/node/bin/node", "node.exe"]);
const NODE_FLAG_WITH_VALUE = new Set(["--import", "-r", "--require", "--loader", "--conditions", "-C", "--test-name-pattern", "--test-reporter", "--test-reporter-destination", "--test-timeout", "--test-concurrency", "--test-shard"]);

function baseName(word: string): string {
  const slash = Math.max(word.lastIndexOf("/"), word.lastIndexOf("\\"));
  return slash >= 0 ? word.slice(slash + 1) : word;
}

/** Splits one shell segment before pipes, redirections or comments into plain words, bounded. */
function segmentTokens(seg: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < seg.length && out.length < WIDE_TEST_GUARD.tokens) {
    while (i < seg.length && SPACE.has(seg[i]!)) i++;
    if (i >= seg.length) break;
    const ch = seg[i]!;
    if (ch === "#" || ch === "|" || ch === ">" || ch === "<") break;
    // Skip `2>&1` or `1>/dev/null` redirections at token start.
    if (ch >= "0" && ch <= "9" && (seg[i + 1] === ">" || seg[i + 1] === "<")) break;
    const start = i;
    while (i < seg.length && !SPACE.has(seg[i]!) && !"|><#".includes(seg[i]!)) i++;
    out.push(seg.slice(start, i));
  }
  return out;
}

/** Strips harmless leading wrappers (`env`, `VAR=val`, `timeout N`, `time`, `nice`, `nohup`, `command`) from a token list. */
function stripWrappers(tokens: readonly string[]): readonly string[] {
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (t === "env" || t === "time" || t === "command" || t === "nohup") { i++; continue; }
    if (t === "nice") { i++; if (tokens[i] === "-n") i += 2; continue; }
    if (t === "timeout") {
      i++;
      while (i < tokens.length && tokens[i]!.startsWith("-")) {
        const flag = tokens[i]!;
        i++;
        if (flag === "-k" || flag === "-s" || flag === "--kill-after" || flag === "--signal") i++;
      }
      if (i < tokens.length) i++; // duration argument
      continue;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) { i++; continue; }
    break;
  }
  return tokens.slice(i);
}

/** Whether a single stripped shell segment invokes a whole-package test runner without naming specific test files. */
function isWideTestSegment(tokens: readonly string[]): boolean {
  if (tokens.length === 0) return false;
  const bin = baseName(tokens[0]!);
  // `npm test` / `npm run test` (also pnpm/yarn) without `-- <file>` forwarding.
  if (PKG_MANAGERS.has(bin)) {
    const sub = tokens[1];
    const isTest = sub === "test" || (sub === "run" && tokens[2] === "test");
    if (!isTest) return false;
    const dashDash = tokens.indexOf("--");
    // Allow explicit file forwarding like `npm test -- dist/a.test.js`.
    return dashDash < 0 || dashDash === tokens.length - 1;
  }
  // `node ... run-package-tests.mjs` or bare `node ... --test` with no positional test file arguments.
  if (NODE_BINS.has(tokens[0]!) || bin === "node" || bin === "node.exe") {
    let sawTestFlag = false;
    let positional = 0;
    for (let i = 1; i < tokens.length; i++) {
      const t = tokens[i]!;
      if (t === "--") { positional += tokens.length - i - 1; break; }
      if (t === "--test") { sawTestFlag = true; continue; }
      if (NODE_FLAG_WITH_VALUE.has(t)) { i++; continue; }
      if (t.startsWith("-")) continue;
      if (baseName(t) === "run-package-tests.mjs") return true;
      positional++;
    }
    if (sawTestFlag && positional === 0) return true;
  }
  return false;
}

/**
 * Defensive W09 guard: refuses unambiguous whole-package test commands (`npm test`, `npm run test`, `run-package-tests.mjs`, bare `node --test`)
 * that burn 10-35 minutes on full suites instead of running the named compiled test file(s). Bounded left-to-right scan, never throws.
 */
export function wideTestRefusal(command: string): string | undefined {
  const whole = String(command);
  if (whole.length === 0 || whole.length > WIDE_TEST_GUARD.scan) return undefined;
  // Split conservatively on top-level command separators (`;`, `&&`, `||`, newline).
  const segments: string[] = [];
  let start = 0;
  for (let i = 0; i < whole.length && segments.length < WIDE_TEST_GUARD.segments; i++) {
    const ch = whole[i]!;
    if (ch === ";" || ch === "\n" || ch === "\r") {
      segments.push(whole.slice(start, i));
      start = i + 1;
    } else if ((ch === "&" || ch === "|") && whole[i + 1] === ch) {
      segments.push(whole.slice(start, i));
      i++;
      start = i + 1;
    }
  }
  if (segments.length < WIDE_TEST_GUARD.segments) segments.push(whole.slice(start));
  for (const seg of segments) {
    const stripped = stripWrappers(segmentTokens(seg));
    if (isWideTestSegment(stripped)) return WIDE_TEST_REFUSAL;
  }
  return undefined;
}

export const SHELL_PROBE_HINT = "[hint: prefer nimblenewt__work-checkout {action:\"search\"}, {action:\"read\"}, or {action:\"callers\"} instead of repeated shell grep/sed run calls.]";
export const SHELL_PROBE_STREAK_THRESHOLD = 3;

const SHELL_PROBE_BINS = new Set(["grep", "rg", "egrep", "fgrep", "sed", "head", "tail", "cat", "nl", "awk", "wc"]);

/**
 * Whether a `work.checkout` `run` command is a shell read/search probe (`grep`/`rg`/`sed`/`head`/`tail`/`cat`/`nl`/`awk`/`wc`,
 * optionally preceded by `cd <dir> &&`). Conservative: commands that invoke builds, tests, git, or file mutations return false.
 */
export function isShellReadOrSearchProbe(command: string): boolean {
  const whole = String(command);
  if (whole.length === 0 || whole.length > WIDE_TEST_GUARD.scan) return false;
  // Reject file redirections/mutations like `sed -i` or `>` writes.
  if (/(?:^|\s)sed\s+[^\n;|&]*-i\b/.test(whole)) return false;
  if (/(?<![0-9&])>(?!&)/.test(whole)) return false;
  const segments: string[] = [];
  let start = 0;
  for (let i = 0; i < whole.length && segments.length < WIDE_TEST_GUARD.segments; i++) {
    const ch = whole[i]!;
    if (ch === ";" || ch === "\n" || ch === "\r") {
      segments.push(whole.slice(start, i));
      start = i + 1;
    } else if ((ch === "&" || ch === "|") && whole[i + 1] === ch) {
      segments.push(whole.slice(start, i));
      i++;
      start = i + 1;
    }
  }
  if (segments.length < WIDE_TEST_GUARD.segments) segments.push(whole.slice(start));
  let sawProbe = false;
  for (const seg of segments) {
    const stripped = stripWrappers(segmentTokens(seg));
    if (stripped.length === 0) continue;
    const bin = baseName(stripped[0]!);
    if (bin === "cd" || bin === "echo" || bin === "printf" || bin === "true") continue;
    if (SHELL_PROBE_BINS.has(bin)) { sawProbe = true; continue; }
    return false;
  }
  return sawProbe;
}
