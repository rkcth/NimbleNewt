import { extname } from "node:path";
import type {
  FileClassification,
  JsTsFramework,
  SupportedLanguage,
} from "./types.js";

/**
 * Extension map covering the top 10 programming languages (with TS/JS and Swift/Kotlin
 * both explicitly covered).
 */
const EXTENSION_TO_LANGUAGE: Readonly<Record<string, SupportedLanguage>> = {
  ".ts": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".tsx": "typescript",
  ".js": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".jsx": "javascript",
  ".py": "python",
  ".pyi": "python",
  ".go": "go",
  ".rs": "rust",
  ".java": "java",
  ".cs": "csharp",
  ".c": "cpp",
  ".h": "cpp",
  ".cc": "cpp",
  ".cpp": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".hh": "cpp",
  ".hxx": "cpp",
  ".rb": "ruby",
  ".rake": "ruby",
  ".php": "php",
  ".swift": "swift",
  ".kt": "kotlin",
  ".kts": "kotlin",
};

/** Known languages/frameworks that are explicitly NOT supported (reported plainly, never silent). */
const KNOWN_UNSUPPORTED_EXTENSIONS: Readonly<Record<string, { readonly language?: string; readonly framework?: string }>> = {
  ".zig": { language: "zig" },
  ".ex": { language: "elixir" },
  ".exs": { language: "elixir" },
  ".erl": { language: "erlang" },
  ".hs": { language: "haskell" },
  ".scala": { language: "scala" },
  ".lua": { language: "lua" },
  ".dart": { language: "dart" },
  ".clj": { language: "clojure" },
  ".cljs": { language: "clojure" },
  ".ml": { language: "ocaml" },
  ".mli": { language: "ocaml" },
  ".r": { language: "r" },
  ".jl": { language: "julia" },
  ".pl": { language: "perl" },
  ".cob": { language: "cobol" },
  ".f90": { language: "fortran" },
  ".astro": { language: "typescript", framework: "astro" },
  ".hbs": { language: "javascript", framework: "handlebars" },
  ".handlebars": { language: "javascript", framework: "handlebars" },
  ".marko": { language: "javascript", framework: "marko" },
  ".erb": { language: "ruby", framework: "erb" },
  ".ejs": { language: "javascript", framework: "ejs" },
  ".pug": { language: "javascript", framework: "pug" },
  ".gql": { language: "graphql" },
  ".graphql": { language: "graphql" },
  ".proto": { language: "protobuf" },
};

const ANGULAR_DECORATOR_RE = /@(?:Component|Directive|Injectable|Pipe|NgModule)\s*\(/;
const ANGULAR_IMPORT_RE = /from\s+["']@angular\/[^"']+["']/;
const ANGULAR_TEMPLATE_RE = /\[\(?[a-zA-Z0-9_.-]+\)?\]\s*=|\([a-zA-Z0-9_.-]+\)\s*=|\*ng(?:If|For|Switch)\b|@(?:if|for|switch)\s*\(|\{\{[^}]+\}\}/;
const REACT_IMPORT_RE = /from\s+["']react(?:\/[^"']+)?["']/;

/**
 * Classifies a file's language and JS/TS framework support status.
 *
 * Guarantee (card D04b):
 * - Top 10 languages are supported.
 * - React JSX/TSX, Angular decorators & `.component.html` templates, Vue `.vue` SFC,
 *   and Svelte `.svelte` SFC are explicitly supported.
 * - Any unsupported language or framework returns `{ status: "unsupported", reason }` —
 *   NEVER a silent empty result.
 */
export function classifyFile(relPath: string, content?: string): FileClassification {
  const lower = relPath.toLowerCase();
  const ext = extname(lower);

  // Vue SFC
  if (ext === ".vue") {
    const lang: SupportedLanguage = content !== undefined && /<script\b[^>]*\blang\s*=\s*["']ts["']/i.test(content)
      ? "typescript"
      : "javascript";
    return { status: "supported", language: lang, extension: ext, framework: "vue" };
  }

  // Svelte SFC
  if (ext === ".svelte") {
    const lang: SupportedLanguage = content !== undefined && /<script\b[^>]*\blang\s*=\s*["']ts["']/i.test(content)
      ? "typescript"
      : "javascript";
    return { status: "supported", language: lang, extension: ext, framework: "svelte" };
  }

  // Angular templates (.component.html or HTML with Angular bindings)
  if (ext === ".html") {
    if (lower.endsWith(".component.html") || (content !== undefined && ANGULAR_TEMPLATE_RE.test(content))) {
      return { status: "supported", language: "typescript", extension: ext, framework: "angular" };
    }
    return {
      status: "unsupported",
      extension: ext,
      language: "html",
      reason: "Plain HTML files without Angular template syntax or .component.html naming are not supported by the structural code parser",
    };
  }

  const baseLang = EXTENSION_TO_LANGUAGE[ext];
  if (baseLang !== undefined) {
    let framework: JsTsFramework | undefined;
    if (ext === ".tsx" || ext === ".jsx") {
      framework = "react";
    } else if (baseLang === "typescript" || baseLang === "javascript") {
      if (
        lower.endsWith(".component.ts") ||
        lower.endsWith(".directive.ts") ||
        lower.endsWith(".service.ts") ||
        lower.endsWith(".pipe.ts") ||
        lower.endsWith(".module.ts") ||
        (content !== undefined && (ANGULAR_DECORATOR_RE.test(content) || ANGULAR_IMPORT_RE.test(content)))
      ) {
        framework = "angular";
      } else if (content !== undefined && REACT_IMPORT_RE.test(content)) {
        framework = "react";
      }
    }
    return framework !== undefined
      ? { status: "supported", language: baseLang, extension: ext, framework }
      : { status: "supported", language: baseLang, extension: ext };
  }

  const knownUnsupported = KNOWN_UNSUPPORTED_EXTENSIONS[ext];
  if (knownUnsupported !== undefined) {
    const label = knownUnsupported.framework !== undefined
      ? `${knownUnsupported.framework} (${ext})`
      : `${knownUnsupported.language ?? ext} (${ext})`;
    return {
      status: "unsupported",
      extension: ext,
      ...(knownUnsupported.language !== undefined ? { language: knownUnsupported.language } : {}),
      ...(knownUnsupported.framework !== undefined ? { framework: knownUnsupported.framework } : {}),
      reason: `Unsupported ${knownUnsupported.framework !== undefined ? "framework" : "language"}: ${label} is not supported by the structural parser`,
    };
  }

  return {
    status: "unsupported",
    extension: ext || "(none)",
    reason: `Unsupported file extension ${JSON.stringify(ext || "(none)")}: not in the supported top-10 languages or JS/TS frameworks`,
  };
}
