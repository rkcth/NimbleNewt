/**
 * K07 / G01 (2026-10-21): a new macOS release triggers a re-run of the G05 macOS
 * containment cases before the macOS launcher keeps advertising capacity.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { release as osRelease } from "node:os";
import { dirname } from "node:path";

export interface MacOsQualificationRecord {
  readonly osRelease: string;
  readonly qualifiedAt: string;
  readonly casesPassed: number;
}

export interface MacOsReleaseGateOptions {
  /** File storing the last G05-qualified macOS release. If omitted, state is kept in memory. */
  readonly statePath?: string;
  /** Returns the current macOS release string (default: `os.release()`). */
  readonly currentOsRelease?: () => string;
  /** Optional callback to automatically re-run G05 macOS cases when the OS release changes. */
  readonly rerunG05?: (osRelease: string) => Promise<{ readonly passed: boolean; readonly casesPassed: number; readonly detail?: string }>;
  /** Clock override for tests. */
  readonly now?: () => string;
}

export type MacOsReleaseCheckResult =
  | { readonly qualified: true; readonly currentRelease: string; readonly rerunTriggered: boolean }
  | { readonly qualified: false; readonly currentRelease: string; readonly qualifiedRelease: string | null; readonly rerunTriggered: boolean; readonly reason: string };

export class MacOsReleaseGate {
  readonly #statePath: string | undefined;
  readonly #currentOsRelease: () => string;
  readonly #rerunG05: MacOsReleaseGateOptions["rerunG05"];
  readonly #now: () => string;
  #memoryRecord: MacOsQualificationRecord | null = null;

  constructor(options: MacOsReleaseGateOptions = {}) {
    this.#statePath = options.statePath;
    this.#currentOsRelease = options.currentOsRelease ?? osRelease;
    this.#rerunG05 = options.rerunG05;
    this.#now = options.now ?? (() => new Date().toISOString());
  }

  readRecord(): MacOsQualificationRecord | null {
    if (this.#statePath === undefined) return this.#memoryRecord;
    if (!existsSync(this.#statePath)) return null;
    try {
      const parsed = JSON.parse(readFileSync(this.#statePath, "utf8")) as Partial<MacOsQualificationRecord>;
      if (typeof parsed.osRelease === "string" && typeof parsed.qualifiedAt === "string" && typeof parsed.casesPassed === "number") {
        return { osRelease: parsed.osRelease, qualifiedAt: parsed.qualifiedAt, casesPassed: parsed.casesPassed };
      }
      return null;
    } catch {
      return null;
    }
  }

  recordQualification(osRel: string, casesPassed: number): MacOsQualificationRecord {
    const rec: MacOsQualificationRecord = { osRelease: osRel, qualifiedAt: this.#now(), casesPassed };
    if (this.#statePath === undefined) {
      this.#memoryRecord = rec;
      return rec;
    }
    mkdirSync(dirname(this.#statePath), { recursive: true });
    const tmp = `${this.#statePath}.tmp-${process.pid}-${Date.now()}`;
    writeFileSync(tmp, JSON.stringify(rec, null, 2), "utf8");
    renameSync(tmp, this.#statePath);
    return rec;
  }

  async check(): Promise<MacOsReleaseCheckResult> {
    const current = this.#currentOsRelease();
    const record = this.readRecord();
    if (record !== null && record.osRelease === current) {
      return { qualified: true, currentRelease: current, rerunTriggered: false };
    }
    if (this.#rerunG05 !== undefined) {
      const res = await this.#rerunG05(current);
      if (res.passed) {
        this.recordQualification(current, res.casesPassed);
        return { qualified: true, currentRelease: current, rerunTriggered: true };
      }
      return {
        qualified: false,
        currentRelease: current,
        qualifiedRelease: record?.osRelease ?? null,
        rerunTriggered: true,
        reason: `macOS release changed (${record?.osRelease ?? "none"} -> ${current}) and G05 macOS re-run failed (${res.detail ?? "containment check failed"}); refusing to advertise capacity`,
      };
    }
    return {
      qualified: false,
      currentRelease: current,
      qualifiedRelease: record?.osRelease ?? null,
      rerunTriggered: false,
      reason: `macOS release changed (${record?.osRelease ?? "none"} -> ${current}); G05 macOS containment cases must re-run before advertising capacity`,
    };
  }
}
