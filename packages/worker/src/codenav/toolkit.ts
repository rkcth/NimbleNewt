import {
  runChangedExportCallers,
  type ChangedExportCallersInput,
  type ChangedExportCallersResult,
} from "./aid-changed-callers.js";
import { runCodeMap, type CodeMapInput, type CodeMapResult } from "./aid-code-map.js";
import {
  runNeighbourFiles,
  type NeighbourFilesInput,
  type NeighbourFilesResult,
} from "./aid-neighbours.js";
import {
  runRipgrepPaged,
  type RipgrepPagedInput,
  type RipgrepPagedResult,
} from "./aid-ripgrep.js";
import {
  CODE_NAV_AID_IDS,
  type CodeNavAidId,
  type CodeNavToggleConfig,
  type DisabledAidResult,
} from "./types.js";

export type CodeNavInputMap = {
  readonly "ripgrep-paged": RipgrepPagedInput;
  readonly "code-map": CodeMapInput;
  readonly "neighbour-files": NeighbourFilesInput;
  readonly "changed-export-callers": ChangedExportCallersInput;
};

export type CodeNavResultMap = {
  readonly "ripgrep-paged": RipgrepPagedResult;
  readonly "code-map": CodeMapResult;
  readonly "neighbour-files": NeighbourFilesResult;
  readonly "changed-export-callers": ChangedExportCallersResult;
};

export type CodeNavInvokeResult<K extends CodeNavAidId> =
  | ({ readonly ok: true } & CodeNavResultMap[K])
  | DisabledAidResult;

/**
 * Toggleable sandbox-side toolkit for the four D04b candidate code-navigation aids.
 *
 * - Each aid is independently enabled/disabled for A/B experiments.
 * - No startup architecture summary is ever generated (preserves prompt-cache reuse).
 * - Nothing is stored on the controller; every call runs fresh inside the sandbox over
 *   the local workspace and stamps its output with the workspace tree hash.
 */
export class CodeNavToolkit {
  readonly #toggles: Readonly<Record<CodeNavAidId, boolean>>;

  constructor(toggles: CodeNavToggleConfig = {}) {
    this.#toggles = Object.freeze({
      "ripgrep-paged": toggles["ripgrep-paged"] === true,
      "code-map": toggles["code-map"] === true,
      "neighbour-files": toggles["neighbour-files"] === true,
      "changed-export-callers": toggles["changed-export-callers"] === true,
    });
  }

  isEnabled(aid: CodeNavAidId): boolean {
    return this.#toggles[aid];
  }

  enabledAids(): readonly CodeNavAidId[] {
    return CODE_NAV_AID_IDS.filter((id) => this.#toggles[id]);
  }

  async invoke<K extends CodeNavAidId>(
    aid: K,
    input: CodeNavInputMap[K],
  ): Promise<CodeNavInvokeResult<K>> {
    if (!this.#toggles[aid]) {
      return {
        ok: false,
        disabled: true,
        aid,
        reason: `Code-navigation aid ${JSON.stringify(aid)} is disabled in this configuration`,
      };
    }

    switch (aid) {
      case "ripgrep-paged": {
        const res = await runRipgrepPaged(input as RipgrepPagedInput);
        return { ok: true, ...res } as CodeNavInvokeResult<K>;
      }
      case "code-map": {
        const res = await runCodeMap(input as CodeMapInput);
        return { ok: true, ...res } as CodeNavInvokeResult<K>;
      }
      case "neighbour-files": {
        const res = await runNeighbourFiles(input as NeighbourFilesInput);
        return { ok: true, ...res } as CodeNavInvokeResult<K>;
      }
      case "changed-export-callers": {
        const res = await runChangedExportCallers(input as ChangedExportCallersInput);
        return { ok: true, ...res } as CodeNavInvokeResult<K>;
      }
    }
  }
}

/** Convenience factory for a single-aid A/B experimental arm (or baseline with `undefined`). */
export function createArmToolkit(arm: "baseline" | CodeNavAidId): CodeNavToolkit {
  if (arm === "baseline") return new CodeNavToolkit({});
  return new CodeNavToolkit({ [arm]: true });
}
