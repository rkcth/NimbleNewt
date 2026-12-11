// Card W09 second slice: whether the agent's PLAN.md maps every clause of the task contract to a test of its change.
//
// The W09 bench's false dones each missed one contract clause while the agent's own tests passed. A contract that opts in (a check with `changedTests`, and `acceptanceCriteria`) asks for one ticked step per clause, in the
// clause's order of the contract: `- [x] C<n>: ...`, naming a test file the change adds or changes and one of that file's tests by name, in quotes. The host reads the files (the plan, the change's test files and the
// test names they declare); this module only judges what it reported. Everything is bounded: the plan's lines, the steps looked at per clause, the names compared, and the text of the answer.

import type { ChangedTestsReport } from "./ports.js";
import { quoted } from "../status/explain.js";

export const CLAUSE_PLAN_LIMITS = { lines: 2_000, line: 2_000, stepsPerClause: 5, filesPerStep: 3, quotesPerStep: 40, quote: 400, shown: 6, criterion: 100, message: 880 } as const;

/** A checkbox line of PLAN.md: a list marker (`-`, `*`, `+` or `1.`), the box, then the step's text. */
const STEP = /^[ \t]{0,12}(?:[-*+]|\d{1,4}[.)])[ \t]+\[([ xX])\][ \t]+(.*)$/;
/** The clause a step is for: `C<n>` at its start, after optional emphasis or brackets (`**C3**`, `(C3)`, `` `C3` ``). */
const CLAUSE_AT_START = /^[\s*_`([]{0,6}[Cc](\d{1,3})(?!\d)/;
/**
 * Quoted text in a step: straight double, typographic double, back or single quotes. Each style is read on its own (second review: one alternation let an apostrophe earlier in the step, "can't", pair with one in the name and swallow the
 * opening double quote, so a correctly quoted name was not seen). Linear: each body excludes its own closing quote and line ends.
 */
const QUOTED: readonly RegExp[] = [/"([^"\r\n]{1,400})"/g, /\u201c([^\u201d\r\n]{1,400})\u201d/g, /`([^`\r\n]{1,400})`/g, /'([^'\r\n]{1,400})'/g];

interface Step { readonly ticked: boolean; readonly text: string; readonly quotes: ReadonlySet<string> }

/** The steps of a plan, by the clause number they start with (at most `stepsPerClause` each), from at most `lines` lines. */
function stepsOf(text: string): Map<number, Step[]> {
  const out = new Map<number, Step[]>();
  const lines = text.split(/\r\n|\n|\r/, CLAUSE_PLAN_LIMITS.lines);
  for (const raw of lines) {
    const line = raw.length > CLAUSE_PLAN_LIMITS.line ? raw.slice(0, CLAUSE_PLAN_LIMITS.line) : raw;
    const m = STEP.exec(line);
    if (m === null) continue;
    const body = m[2]!;
    const c = CLAUSE_AT_START.exec(body);
    if (c === null) continue;
    const n = Number.parseInt(c[1]!, 10);
    const list = out.get(n) ?? [];
    if (list.length >= CLAUSE_PLAN_LIMITS.stepsPerClause) continue;
    const quotes = new Set<string>();
    for (const style of QUOTED) {
      let taken = 0;
      for (const q of body.matchAll(style)) {
        if (taken++ >= CLAUSE_PLAN_LIMITS.quotesPerStep) break;
        quotes.add(q[1]!);
      }
    }
    list.push({ ticked: m[1] !== " ", text: body, quotes });
    out.set(n, list);
  }
  return out;
}

/** A test name as written in its file, and the same with its escapes undone (`\"` as `"`), either of which the step may quote. */
const spellings = (title: string): string[] => {
  const t = title.slice(0, CLAUSE_PLAN_LIMITS.quote);
  const plain = t.replace(/\\(.)/g, "$1");
  return plain === t ? [t] : [t, plain];
};

const MIN_TEMPLATE_LITERAL_CHARS = 12;
const MAX_TEMPLATE_SLOTS = 8;
const MAX_SLOT_VALUE_CHARS = 80;

/**
 * Splits a JS template test title (such as `` `${backend.name}: confirming applies...` ``) into its literal segments around `${...}` interpolations.
 * Returns `undefined` when there is no valid interpolation, more than `MAX_TEMPLATE_SLOTS` interpolations, or fewer than `MIN_TEMPLATE_LITERAL_CHARS` non-whitespace literal characters (fail closed).
 */
function templateParts(title: string): readonly string[] | undefined {
  if (!title.includes("${")) return undefined;
  const parts: string[] = [];
  let i = 0;
  let slots = 0;
  while (i < title.length) {
    const start = title.indexOf("${", i);
    if (start < 0) { parts.push(title.slice(i)); break; }
    if (++slots > MAX_TEMPLATE_SLOTS) return undefined;
    const end = title.indexOf("}", start + 2);
    if (end < 0 || end === start + 2 || end - start > MAX_SLOT_VALUE_CHARS) return undefined;
    const expr = title.slice(start + 2, end);
    if (expr.includes("{") || expr.includes("\n") || expr.includes("\r")) return undefined;
    parts.push(title.slice(i, start));
    i = end + 1;
    if (i === title.length) parts.push("");
  }
  if (slots === 0) return undefined;
  let literalChars = 0;
  for (const p of parts) for (const ch of p) if (!/\s/.test(ch)) literalChars++;
  return literalChars >= MIN_TEMPLATE_LITERAL_CHARS ? parts : undefined;
}

/** Whether a quoted runtime test name (e.g. from `node --test` output) matches a template test title's literal parts in order. Linear and bounded. */
function matchesTemplate(parts: readonly string[], quote: string): boolean {
  const first = parts[0]!;
  const last = parts[parts.length - 1]!;
  // Multi-backend tests in the form `${backend.name}: <description>` also match `<description>` when copied without the backend prefix.
  if (parts.length === 2 && first === "" && /^:\s+/.test(last)) {
    const stripped = last.replace(/^:\s+/, "");
    if (stripped.replace(/\s+/g, "").length >= MIN_TEMPLATE_LITERAL_CHARS && quote === stripped) return true;
  }
  if (!quote.startsWith(first) || !quote.endsWith(last)) return false;
  let pos = first.length;
  const limit = quote.length - last.length;
  if (limit < pos) return false;
  for (let p = 1; p < parts.length - 1; p++) {
    const seg = parts[p]!;
    const found = quote.indexOf(seg, pos + 1);
    if (found < 0 || found - pos > MAX_SLOT_VALUE_CHARS || found + seg.length > limit) return false;
    pos = found + seg.length;
  }
  const tailSlotLen = limit - pos;
  return tailSlotLen >= 1 && tailSlotLen <= MAX_SLOT_VALUE_CHARS;
}

function titleMatchesQuotes(title: string, quotes: ReadonlySet<string>): boolean {
  for (const s of spellings(title)) {
    if (quotes.has(s)) return true;
    const parts = templateParts(s);
    if (parts === undefined) continue;
    for (const q of quotes) if (matchesTemplate(parts, q)) return true;
  }
  return false;
}

type Verdict = { kind: "ok" } | { kind: "missing" } | { kind: "unticked" } | { kind: "no-file" } | { kind: "no-name"; file: string; titles: readonly string[]; subtestMatch: boolean };

function judgeClause(steps: readonly Step[] | undefined, files: ChangedTestsReport["files"]): Verdict {
  if (steps === undefined || steps.length === 0) return { kind: "missing" };
  let best: Verdict = { kind: "unticked" };
  for (const step of steps) {
    if (!step.ticked) continue;
    const named = files.filter((f) => step.text.includes(f.path)).slice(0, CLAUSE_PLAN_LIMITS.filesPerStep);
    if (named.length === 0) { if (best.kind === "unticked") best = { kind: "no-file" }; continue; }
    for (const f of named) if (f.titles.some((t) => titleMatchesQuotes(t, step.quotes))) return { kind: "ok" };
    const subtestFile = named.find((f) => f.subtestTitles !== undefined && f.subtestTitles.some((t) => titleMatchesQuotes(t, step.quotes)));
    if (subtestFile !== undefined) best = { kind: "no-name", file: subtestFile.path, titles: subtestFile.titles, subtestMatch: true };
    else if (best.kind !== "no-name" || !best.subtestMatch) best = { kind: "no-name", file: named[0]!.path, titles: named[0]!.titles, subtestMatch: false };
  }
  return best;
}

/**
 * The problems of the plan against the contract's clauses, as one line for the done's refusal (bounded), or `undefined` when every clause has its step. No clauses: nothing to judge (the done check is as before).
 * A plan the host could not read is one problem; so is a change with no test file (the check itself already refuses that done, and the line then says the clauses could not be matched).
 */
export function clausePlanProblem(criteria: readonly string[], report: ChangedTestsReport): string | undefined {
  if (criteria.length === 0) return undefined;
  const form = "Each needs a ticked step that starts with its number, in the contract's order, and names a test file your change adds or changes and one of its tests by name, in quotes: - [x] C1: ... path/to/x.test.ts \"its test name\".";
  if ("why" in report.plan) return clip(`The contract has ${criteria.length} clause(s) (C1 to C${criteria.length}) and your PLAN.md could not be read (${quoted(report.plan.why, 160)}), so no clause could be matched to a test. ${form}`);
  if (report.files.length === 0) return clip(`The contract has ${criteria.length} clause(s) (C1 to C${criteria.length}) and your change adds or changes no test file, so no clause could be matched to a test. ${form}`);
  const steps = stepsOf(report.plan.text);
  const problems: string[] = [];
  const failingIds: string[] = [];
  let failing = 0;
  for (const [i, criterion] of criteria.entries()) {
    const v = judgeClause(steps.get(i + 1), report.files);
    if (v.kind === "ok") continue;
    failing++;
    failingIds.push(`C${i + 1}`);
    if (problems.length >= CLAUSE_PLAN_LIMITS.shown) continue;
    const c = `C${i + 1} (${quoted(criterion, CLAUSE_PLAN_LIMITS.criterion)})`;
    if (v.kind === "missing") problems.push(`${c} has no step`);
    else if (v.kind === "unticked") problems.push(`${c}: its step is not ticked`);
    else if (v.kind === "no-file") problems.push(`${c}: its step names no test file of your change (they are ${report.files.slice(0, 4).map((f) => quoted(f.path, 120)).join(", ")}${report.files.length > 4 ? ` and ${report.files.length - 4} more` : ""})`);
    else {
      const declared = v.titles.length === 0
        ? " (no test name was found in that file; a skipped or todo test does not count)"
        : ` (it declares ${v.titles.slice(0, 3).map((t) => quoted(t, 80)).join(", ")}${v.titles.length > 3 ? ` and ${v.titles.length - 3} more` : ""})`;
      problems.push(v.subtestMatch
        ? `${c}: its step names ${quoted(v.file, 120)} and quotes a nested t.test(...) subtest, which does not count — quote a top-level test(...)/it(...)/describe(...)/suite(...) title${declared}`
        : `${c}: its step names ${quoted(v.file, 120)} but none of its tests by name in quotes${declared}`);
    }
  }
  if (failing === 0) return undefined;
  // Whole problems are dropped (and counted) until the line fits, while always preserving the full compact list of unmatched clause IDs when >shown clauses fail so large contracts never hide failing IDs.
  const line = (shown: readonly string[]): string => {
    const more = failing > shown.length ? `; and ${failing - shown.length} more. Unmatched clauses (${failing}): ${failingIds.join(", ")}` : "";
    return `PLAN.md does not map ${failing} of the contract's ${criteria.length} clause(s) to a test of your change: ${shown.join("; ")}${more}. ${form}`;
  };
  while (problems.length > 1 && line(problems).length > CLAUSE_PLAN_LIMITS.message) problems.pop();
  return clip(line(problems));
}

/** The line cut to its bound at a whole character (each part was already quoted, so a cut leaves no raw text). */
function clip(text: string): string {
  if (text.length <= CLAUSE_PLAN_LIMITS.message) return text;
  const chars = Array.from(text);
  let out = "";
  for (const c of chars) { if (out.length + c.length > CLAUSE_PLAN_LIMITS.message - 3) break; out += c; }
  return `${out}...`;
}

/** Bounds of what a host may report for the changed tests: what the worker host sends at most (`CLAUSE_TEST_LIMITS` in the worker package). A report over them is not used (the check then could not be made). */
export const CHANGED_TESTS_REPORT_LIMITS = { files: 50, path: 1_000, titles: 400, title: 300, plan: 64 * 1024 } as const;

/** The host's report of the changed tests, checked for shape and bounds; `undefined` when it is absent or not usable (fail closed: the controller then says the check could not be made). */
export function changedTestsOf(value: unknown): ChangedTestsReport | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  const L = CHANGED_TESTS_REPORT_LIMITS;
  if (typeof v["count"] !== "number" || !Number.isSafeInteger(v["count"]) || v["count"] < 0) return undefined;
  const files = v["files"];
  if (!Array.isArray(files) || files.length > L.files || files.length > v["count"]) return undefined;
  const out: ChangedTestsReport["files"][number][] = [];
  for (const f of files as unknown[]) {
    if (f === null || typeof f !== "object") return undefined;
    const o = f as Record<string, unknown>;
    if (typeof o["path"] !== "string" || o["path"] === "" || o["path"].length > L.path) return undefined;
    if (o["built"] !== null && (typeof o["built"] !== "string" || o["built"] === "" || o["built"].length > L.path)) return undefined;
    const titles = o["titles"];
    if (!Array.isArray(titles) || titles.length > L.titles || titles.some((t) => typeof t !== "string" || t.length > L.title)) return undefined;
    const rawSub = o["subtestTitles"];
    let subtestTitles: string[] | undefined;
    if (rawSub !== undefined) {
      if (!Array.isArray(rawSub) || rawSub.length > L.titles || rawSub.some((t) => typeof t !== "string" || t.length > L.title)) return undefined;
      subtestTitles = [...(rawSub as string[])];
    }
    out.push({ path: o["path"], built: o["built"] as string | null, titles: [...(titles as string[])], ...(subtestTitles !== undefined ? { subtestTitles } : {}) });
  }
  const plan = v["plan"];
  if (plan === null || typeof plan !== "object" || Array.isArray(plan)) return undefined;
  const p = plan as Record<string, unknown>;
  const shapedPlan = typeof p["text"] === "string" && p["text"].length <= L.plan ? { text: p["text"] } : typeof p["why"] === "string" ? { why: p["why"].slice(0, 300) } : undefined;
  if (shapedPlan === undefined) return undefined;
  return { count: v["count"], files: out, plan: shapedPlan };
}
