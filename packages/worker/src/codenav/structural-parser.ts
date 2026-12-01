import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { JsTsFramework, SupportedFileClassification, SupportedLanguage } from "./types.js";

const execFileAsync = promisify(execFile);

export type SymbolKind =
  | "function"
  | "class"
  | "interface"
  | "type"
  | "method"
  | "const"
  | "enum"
  | "struct"
  | "trait"
  | "module"
  | "component"
  | "decorator";

export interface ExtractedSymbol {
  readonly name: string;
  readonly kind: SymbolKind;
  readonly line: number;
  readonly exported: boolean;
  readonly signature?: string;
  readonly frameworkMeta?: string;
}

export interface ExtractedImport {
  readonly specifier: string;
  readonly names: readonly string[];
  readonly line: number;
}

export interface ExtractedReference {
  readonly symbol: string;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly snippet: string;
  readonly kind: "call" | "import" | "jsx-tag" | "template-ref" | "type-ref" | "identifier";
}

export interface ParsedFileStructure {
  readonly language: SupportedLanguage;
  readonly framework?: JsTsFramework;
  readonly symbols: readonly ExtractedSymbol[];
  readonly imports: readonly ExtractedImport[];
  readonly exports: readonly string[];
  readonly templateSelectors?: readonly string[];
  readonly parserBackend: "ctags+structural" | "structural";
}

let cachedCtagsAvailable: boolean | undefined;

/** Checks once whether Universal Ctags with JSON output is available in PATH. */
export async function hasUniversalCtags(): Promise<boolean> {
  if (cachedCtagsAvailable !== undefined) return cachedCtagsAvailable;
  try {
    const { stdout } = await execFileAsync("ctags", ["--version"], { timeout: 2000 });
    cachedCtagsAvailable = /Universal Ctags/i.test(stdout);
  } catch {
    cachedCtagsAvailable = false;
  }
  return cachedCtagsAvailable;
}

/** Extracts `<script ...>...</script>` and `<template ...>...</template>` blocks from Vue/Svelte SFCs. */
function extractSfcBlocks(content: string): {
  readonly scripts: readonly { readonly code: string; readonly startLine: number; readonly isSetup: boolean }[];
  readonly template: { readonly html: string; readonly startLine: number } | undefined;
} {
  const scripts: { code: string; startLine: number; isSetup: boolean }[] = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = scriptRe.exec(content)) !== null) {
    const attrs = m[1] ?? "";
    const code = m[2] ?? "";
    const prefix = content.slice(0, m.index + m[0].indexOf(">") + 1);
    const startLine = prefix.split("\n").length;
    scripts.push({ code, startLine, isSetup: /\bsetup\b/i.test(attrs) });
  }

  let template: { html: string; startLine: number } | undefined;
  const tplMatch = /<template\b[^>]*>([\s\S]*?)<\/template>/i.exec(content);
  if (tplMatch !== null) {
    const prefix = content.slice(0, tplMatch.index + tplMatch[0].indexOf(">") + 1);
    template = { html: tplMatch[1] ?? "", startLine: prefix.split("\n").length };
  } else {
    // Svelte puts template markup outside <script> and <style> tags.
    const stripped = content
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (s) => s.replace(/[^\n]/g, " "))
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (s) => s.replace(/[^\n]/g, " "));
    if (stripped.trim().length > 0) {
      template = { html: stripped, startLine: 1 };
    }
  }
  return { scripts, template };
}

function parseJsTsBlock(
  code: string,
  lineOffset: number,
  framework: JsTsFramework | undefined,
  isScriptSetup = false,
): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = code.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!;
    const line = raw.trim();
    const lineNo = lineOffset + i;
    if (line === "" || line.startsWith("//") || line.startsWith("*") || line.startsWith("/*")) continue;

    // ES imports
    const impMatch = /^import\s+(?:type\s+)?(?:(\*\s+as\s+[A-Za-z_$][\w$]*|\{[^}]*\}|[A-Za-z_$][\w$]*(?:\s*,\s*\{[^}]*\})?)\s+from\s+)?["']([^"']+)["']/.exec(line);
    if (impMatch !== null) {
      const clause = impMatch[1] ?? "";
      const specifier = impMatch[2]!;
      const names = [...clause.matchAll(/\b([A-Za-z_$][\w$]*)\b/g)]
        .map((x) => x[1]!)
        .filter((n) => n !== "as" && n !== "type" && n !== "default");
      imports.push({ specifier, names, line: lineNo });
      continue;
    }

    // CommonJS require
    const reqMatch = /^(?:const|let|var)\s+(?:\{([^}]+)\}|([A-Za-z_$][\w$]*))\s*=\s*require\s*\(\s*["']([^"']+)["']\s*\)/.exec(line);
    if (reqMatch !== null) {
      const names = reqMatch[1] !== undefined
        ? reqMatch[1].split(",").map((s) => s.trim().split(/\s*:\s*/)[0]!).filter(Boolean)
        : reqMatch[2] !== undefined ? [reqMatch[2]] : [];
      imports.push({ specifier: reqMatch[3]!, names, line: lineNo });
      continue;
    }

    // Re-exports: export { a, b } from "./x" or export { a, b }
    const reExpMatch = /^export\s+(?:type\s+)?\{([^}]+)\}(?:\s+from\s+["']([^"']+)["'])?/.exec(line);
    if (reExpMatch !== null) {
      const names = reExpMatch[1]!.split(",").map((part) => {
        const segs = part.trim().split(/\s+as\s+/);
        return (segs[1] ?? segs[0] ?? "").trim();
      }).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
      for (const n of names) exports.add(n);
      if (reExpMatch[2] !== undefined) {
        imports.push({ specifier: reExpMatch[2], names, line: lineNo });
      }
      continue;
    }

    // Angular decorators
    if (framework === "angular") {
      const decMatch = /^@(Component|Directive|Injectable|Pipe|NgModule)\s*\(/.exec(line);
      if (decMatch !== null) {
        // Peek ahead up to 12 lines for selector / templateUrl and class name
        const windowText = lines.slice(i, Math.min(lines.length, i + 15)).join("\n");
        const selMatch = /\bselector\s*:\s*["']([^"']+)["']/.exec(windowText);
        const tplUrlMatch = /\btemplateUrl\s*:\s*["']([^"']+)["']/.exec(windowText);
        if (tplUrlMatch !== null) {
          imports.push({ specifier: tplUrlMatch[1]!, names: ["templateUrl"], line: lineNo });
        }
        if (selMatch !== null) {
          symbols.push({
            name: selMatch[1]!,
            kind: "decorator",
            line: lineNo,
            exported: true,
            frameworkMeta: `@${decMatch[1]!}`,
            signature: `@${decMatch[1]!}(selector: "${selMatch[1]!}")`,
          });
          exports.add(selMatch[1]!);
        }
      }
    }

    // Declarations (function, class, interface, type, enum, const/let/var)
    const fnMatch = /^(export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s+([A-Za-z_$][\w$]*)\s*\(/.exec(line);
    if (fnMatch !== null) {
      const exported = fnMatch[1] !== undefined || isScriptSetup;
      const name = fnMatch[2]!;
      const isComponent = (framework === "react" || framework === "vue" || framework === "svelte") && /^[A-Z]/.test(name);
      symbols.push({ name, kind: isComponent ? "component" : "function", line: lineNo, exported, signature: line.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const clsMatch = /^(export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/.exec(line);
    if (clsMatch !== null) {
      const exported = clsMatch[1] !== undefined || isScriptSetup;
      const name = clsMatch[2]!;
      symbols.push({ name, kind: "class", line: lineNo, exported, signature: line.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const ifaceMatch = /^(export\s+)?interface\s+([A-Za-z_$][\w$]*)/.exec(line);
    if (ifaceMatch !== null) {
      const exported = ifaceMatch[1] !== undefined;
      const name = ifaceMatch[2]!;
      symbols.push({ name, kind: "interface", line: lineNo, exported, signature: line.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const typeMatch = /^(export\s+)?type\s+([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*=/.exec(line);
    if (typeMatch !== null) {
      const exported = typeMatch[1] !== undefined;
      const name = typeMatch[2]!;
      symbols.push({ name, kind: "type", line: lineNo, exported, signature: line.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const enumMatch = /^(export\s+)?(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)/.exec(line);
    if (enumMatch !== null) {
      const exported = enumMatch[1] !== undefined;
      const name = enumMatch[2]!;
      symbols.push({ name, kind: "enum", line: lineNo, exported, signature: line.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const varMatch = /^(export\s+)?(const|let|var)\s+([A-Za-z_$][\w$]*)\b/.exec(line);
    if (varMatch !== null) {
      const exported = varMatch[1] !== undefined || isScriptSetup;
      const name = varMatch[3]!;
      const isArrowFn = /=>/.test(line);
      const isComponent = (framework === "react") && /^[A-Z]/.test(name) && isArrowFn;
      if (exported || isArrowFn || /^[A-Z][A-Z0-9_]+$/.test(name)) {
        symbols.push({
          name,
          kind: isComponent ? "component" : isArrowFn ? "function" : "const",
          line: lineNo,
          exported,
          signature: line.slice(0, 120),
        });
        if (exported) exports.add(name);
      }
      continue;
    }

    // Vue <script setup> macros
    if (framework === "vue" && /\bdefine(?:Props|Emits|Expose|Model)\b/.test(line)) {
      const macro = /\b(define(?:Props|Emits|Expose|Model))\b/.exec(line)![1]!;
      symbols.push({ name: macro, kind: "decorator", line: lineNo, exported: true, frameworkMeta: "vue-macro", signature: line.slice(0, 120) });
    }
  }

  return { symbols, imports, exports: [...exports] };
}

function parseAngularTemplate(content: string): {
  readonly symbols: ExtractedSymbol[];
  readonly imports: ExtractedImport[];
  readonly exports: string[];
  readonly templateSelectors: string[];
} {
  const symbols: ExtractedSymbol[] = [];
  const selectors = new Set<string>();
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // Custom Angular component tags (hyphenated tags like <app-user-card>)
    for (const m of line.matchAll(/<([a-z][a-z0-9]*(?:-[a-z0-9]+)+)\b/g)) {
      const tag = m[1]!;
      selectors.add(tag);
      symbols.push({ name: tag, kind: "component", line: i + 1, exported: false, frameworkMeta: "angular-template-tag" });
    }
    // Event bindings like (click)="onSave($event)"
    for (const m of line.matchAll(/\([a-zA-Z0-9_.-]+\)\s*=\s*["']([A-Za-z_$][\w$]*)\s*\(/g)) {
      symbols.push({ name: m[1]!, kind: "method", line: i + 1, exported: false, frameworkMeta: "angular-event-binding" });
    }
  }
  return { symbols, imports: [], exports: [], templateSelectors: [...selectors] };
}

function parsePython(content: string): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!;
    const trimmed = raw.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const fromImp = /^from\s+([.\w]+)\s+import\s+(.+)$/.exec(trimmed);
    if (fromImp !== null) {
      const names = fromImp[2]!.split(",").map((s) => s.trim().split(/\s+as\s+/)[0]!).filter((n) => /^[A-Za-z_]\w*$/.test(n));
      imports.push({ specifier: fromImp[1]!, names, line: lineNo });
      continue;
    }
    const plainImp = /^import\s+(.+)$/.exec(trimmed);
    if (plainImp !== null) {
      for (const part of plainImp[1]!.split(",")) {
        const mod = part.trim().split(/\s+as\s+/)[0]!.trim();
        if (mod) imports.push({ specifier: mod, names: [mod.split(".").pop()!], line: lineNo });
      }
      continue;
    }

    const indent = raw.length - raw.trimStart().length;
    const cls = /^class\s+([A-Za-z_]\w*)/.exec(trimmed);
    if (cls !== null) {
      const name = cls[1]!;
      const exported = indent === 0 && !name.startsWith("_");
      symbols.push({ name, kind: "class", line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }
    const fn = /^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/.exec(trimmed);
    if (fn !== null) {
      const name = fn[1]!;
      const exported = indent === 0 && !name.startsWith("_");
      symbols.push({ name, kind: indent > 0 ? "method" : "function", line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
    }
  }
  return { symbols, imports, exports: [...exports] };
}

function parseGo(content: string): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");
  let inImportBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("//")) continue;

    if (trimmed === "import (") { inImportBlock = true; continue; }
    if (inImportBlock) {
      if (trimmed === ")") { inImportBlock = false; continue; }
      const m = /^(?:([A-Za-z_]\w*|\.)\s+)?["']([^"']+)["']/.exec(trimmed);
      if (m !== null) imports.push({ specifier: m[2]!, names: m[1] ? [m[1]] : [m[2]!.split("/").pop()!], line: lineNo });
      continue;
    }
    const singleImp = /^import\s+(?:([A-Za-z_]\w*|\.)\s+)?["']([^"']+)["']/.exec(trimmed);
    if (singleImp !== null) {
      imports.push({ specifier: singleImp[2]!, names: singleImp[1] ? [singleImp[1]] : [singleImp[2]!.split("/").pop()!], line: lineNo });
      continue;
    }

    const fn = /^func\s+(?:\([^)]+\)\s+)?([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*\(/.exec(trimmed);
    if (fn !== null) {
      const name = fn[1]!;
      const exported = /^[A-Z]/.test(name);
      const isMethod = /^func\s+\(/.test(trimmed);
      symbols.push({ name, kind: isMethod ? "method" : "function", line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }
    const typ = /^type\s+([A-Za-z_]\w*)\s+(struct|interface|\S+)/.exec(trimmed);
    if (typ !== null) {
      const name = typ[1]!;
      const exported = /^[A-Z]/.test(name);
      const kind: SymbolKind = typ[2] === "struct" ? "struct" : typ[2] === "interface" ? "interface" : "type";
      symbols.push({ name, kind, line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
    }
  }
  return { symbols, imports, exports: [...exports] };
}

function parseRust(content: string): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("//")) continue;

    const useMatch = /^(?:pub\s+)?use\s+([^;]+);/.exec(trimmed);
    if (useMatch !== null) {
      const spec = useMatch[1]!.trim();
      const tail = spec.split("::").pop() ?? spec;
      imports.push({ specifier: spec, names: [tail.replace(/[{}]/g, "").trim()], line: lineNo });
      continue;
    }

    const fn = /^(pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+([A-Za-z_]\w*)/.exec(trimmed);
    if (fn !== null) {
      const exported = fn[1] !== undefined;
      const name = fn[2]!;
      symbols.push({ name, kind: "function", line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const item = /^(pub(?:\([^)]*\))?\s+)?(struct|enum|trait|type|mod)\s+([A-Za-z_]\w*)/.exec(trimmed);
    if (item !== null) {
      const exported = item[1] !== undefined;
      const kw = item[2]!;
      const name = item[3]!;
      const kind: SymbolKind = kw === "mod" ? "module" : (kw as SymbolKind);
      symbols.push({ name, kind, line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
    }
  }
  return { symbols, imports, exports: [...exports] };
}

function parseJavaOrCSharp(content: string, lang: "java" | "csharp"): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*")) continue;

    const imp = lang === "java"
      ? /^import\s+(?:static\s+)?([^;]+);/.exec(trimmed)
      : /^using\s+(?:static\s+)?([^;]+);/.exec(trimmed);
    if (imp !== null) {
      const spec = imp[1]!.trim();
      imports.push({ specifier: spec, names: [spec.split(".").pop()!], line: lineNo });
      continue;
    }

    const decl = /^(public|protected|private|internal)?\s*(?:static\s+|abstract\s+|final\s+|sealed\s+|partial\s+|readonly\s+)*(class|interface|enum|struct|record)\s+([A-Za-z_]\w*)/.exec(trimmed);
    if (decl !== null) {
      const exported = decl[1] === "public";
      const kw = decl[2]!;
      const name = decl[3]!;
      const kind: SymbolKind = kw === "record" ? "class" : (kw as SymbolKind);
      symbols.push({ name, kind, line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const method = /^(public|protected|private|internal)\s+(?:static\s+|async\s+|virtual\s+|override\s+|final\s+|synchronized\s+)*[A-Za-z_][\w<>, ?\[\]]*\s+([A-Za-z_]\w*)\s*\(/.exec(trimmed);
    if (method !== null) {
      const exported = method[1] === "public";
      const name = method[2]!;
      if (name !== "if" && name !== "for" && name !== "while" && name !== "switch") {
        symbols.push({ name, kind: "method", line: lineNo, exported, signature: trimmed.slice(0, 120) });
        if (exported) exports.add(name);
      }
    }
  }
  return { symbols, imports, exports: [...exports] };
}

function parseCpp(content: string): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*")) continue;

    const inc = /^#include\s+[<"]([^>"]+)[>"]/.exec(trimmed);
    if (inc !== null) {
      imports.push({ specifier: inc[1]!, names: [inc[1]!.split("/").pop()!], line: lineNo });
      continue;
    }

    const decl = /^(?:template\s*<[^>]+>\s*)?(class|struct|enum(?:\s+class)?|namespace)\s+([A-Za-z_]\w*)/.exec(trimmed);
    if (decl !== null) {
      const kw = decl[1]!;
      const name = decl[2]!;
      const kind: SymbolKind = kw.startsWith("enum") ? "enum" : kw === "namespace" ? "module" : (kw as SymbolKind);
      symbols.push({ name, kind, line: lineNo, exported: true, signature: trimmed.slice(0, 120) });
      exports.add(name);
      continue;
    }

    const fn = /^(?:(?:inline|static|extern|virtual|constexpr)\s+)*[A-Za-z_][\w:*&<>\s]*?\b([A-Za-z_]\w*)\s*\([^;]*\)\s*(?:const\s*)?(?:\{|;)/.exec(trimmed);
    if (fn !== null) {
      const name = fn[1]!;
      if (!["if", "for", "while", "switch", "return", "catch", "sizeof"].includes(name)) {
        const exported = !/^static\b/.test(trimmed);
        symbols.push({ name, kind: "function", line: lineNo, exported, signature: trimmed.slice(0, 120) });
        if (exported) exports.add(name);
      }
    }
  }
  return { symbols, imports, exports: [...exports] };
}

function parseRuby(content: string): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const req = /^require(?:_relative)?\s+["']([^"']+)["']/.exec(trimmed);
    if (req !== null) {
      imports.push({ specifier: req[1]!, names: [req[1]!.split("/").pop()!], line: lineNo });
      continue;
    }

    const cls = /^(class|module)\s+([A-Z][\w:]*)/.exec(trimmed);
    if (cls !== null) {
      const name = cls[2]!;
      symbols.push({ name, kind: cls[1] === "class" ? "class" : "module", line: lineNo, exported: true, signature: trimmed.slice(0, 120) });
      exports.add(name);
      continue;
    }

    const def = /^def\s+(?:self\.)?([A-Za-z_]\w*[!?]?)/.exec(trimmed);
    if (def !== null) {
      const name = def[1]!;
      symbols.push({ name, kind: "method", line: lineNo, exported: true, signature: trimmed.slice(0, 120) });
      exports.add(name);
    }
  }
  return { symbols, imports, exports: [...exports] };
}

function parsePhp(content: string): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*")) continue;

    const use = /^use\s+([^;]+);/.exec(trimmed);
    if (use !== null) {
      const spec = use[1]!.trim();
      imports.push({ specifier: spec, names: [spec.split("\\").pop()!], line: lineNo });
      continue;
    }

    const cls = /^(?:abstract\s+|final\s+|readonly\s+)?(class|interface|trait|enum)\s+([A-Za-z_]\w*)/.exec(trimmed);
    if (cls !== null) {
      const name = cls[2]!;
      symbols.push({ name, kind: cls[1] as SymbolKind, line: lineNo, exported: true, signature: trimmed.slice(0, 120) });
      exports.add(name);
      continue;
    }

    const fn = /^(?:(public|protected|private)\s+)?(?:static\s+)?function\s+([A-Za-z_]\w*)\s*\(/.exec(trimmed);
    if (fn !== null) {
      const exported = fn[1] === undefined || fn[1] === "public";
      const name = fn[2]!;
      symbols.push({ name, kind: fn[1] !== undefined ? "method" : "function", line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
    }
  }
  return { symbols, imports, exports: [...exports] };
}

function parseSwiftOrKotlin(content: string, lang: "swift" | "kotlin"): { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] } {
  const symbols: ExtractedSymbol[] = [];
  const imports: ExtractedImport[] = [];
  const exports = new Set<string>();
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    const lineNo = i + 1;
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*")) continue;

    const imp = /^import\s+([^\s;]+)/.exec(trimmed);
    if (imp !== null) {
      imports.push({ specifier: imp[1]!, names: [imp[1]!.split(".").pop()!], line: lineNo });
      continue;
    }

    const decl = /^(public|open|internal|private|fileprivate)?\s*(?:data\s+|sealed\s+|abstract\s+|final\s+)*(class|struct|enum|protocol|interface|object)\s+([A-Za-z_]\w*)/.exec(trimmed);
    if (decl !== null) {
      const vis = decl[1];
      const exported = vis !== "private" && vis !== "fileprivate";
      const kw = decl[2]!;
      const kind: SymbolKind = kw === "protocol" ? "interface" : kw === "object" ? "class" : (kw as SymbolKind);
      const name = decl[3]!;
      symbols.push({ name, kind, line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
      continue;
    }

    const fn = lang === "swift"
      ? /^(public|open|internal|private|fileprivate)?\s*(?:static\s+|class\s+)?func\s+([A-Za-z_]\w*)/.exec(trimmed)
      : /^(public|internal|private|protected)?\s*(?:suspend\s+|override\s+|inline\s+)*fun\s+(?:<[^>]+>\s+)?([A-Za-z_]\w*)/.exec(trimmed);
    if (fn !== null) {
      const vis = fn[1];
      const exported = vis !== "private" && vis !== "fileprivate" && vis !== "protected";
      const name = fn[2]!;
      symbols.push({ name, kind: "function", line: lineNo, exported, signature: trimmed.slice(0, 120) });
      if (exported) exports.add(name);
    }
  }
  return { symbols, imports, exports: [...exports] };
}

/**
 * Language-neutral structural parser covering all top-10 languages plus React JSX/TSX,
 * Angular decorators & `.component.html` templates, Vue SFC, and Svelte SFC.
 */
export function parseFileStructure(
  classification: SupportedFileClassification,
  content: string,
): ParsedFileStructure {
  const { language, framework, extension } = classification;

  if (framework === "angular" && extension === ".html") {
    const parsed = parseAngularTemplate(content);
    return {
      language,
      framework,
      symbols: parsed.symbols,
      imports: parsed.imports,
      exports: parsed.exports,
      templateSelectors: parsed.templateSelectors,
      parserBackend: "structural",
    };
  }

  if (framework === "vue" || framework === "svelte") {
    const { scripts, template } = extractSfcBlocks(content);
    const symbols: ExtractedSymbol[] = [];
    const imports: ExtractedImport[] = [];
    const exports = new Set<string>();
    for (const s of scripts) {
      const parsed = parseJsTsBlock(s.code, s.startLine, framework, s.isSetup);
      symbols.push(...parsed.symbols);
      imports.push(...parsed.imports);
      for (const e of parsed.exports) exports.add(e);
    }
    const templateSelectors: string[] = [];
    if (template !== undefined) {
      for (const m of template.html.matchAll(/<([A-Z][A-Za-z0-9_]*)\b/g)) {
        templateSelectors.push(m[1]!);
      }
    }
    return {
      language,
      framework,
      symbols,
      imports,
      exports: [...exports],
      ...(templateSelectors.length > 0 ? { templateSelectors: [...new Set(templateSelectors)] } : {}),
      parserBackend: "structural",
    };
  }

  let parsed: { readonly symbols: ExtractedSymbol[]; readonly imports: ExtractedImport[]; readonly exports: string[] };
  switch (language) {
    case "typescript":
    case "javascript":
      parsed = parseJsTsBlock(content, 1, framework);
      break;
    case "python":
      parsed = parsePython(content);
      break;
    case "go":
      parsed = parseGo(content);
      break;
    case "rust":
      parsed = parseRust(content);
      break;
    case "java":
      parsed = parseJavaOrCSharp(content, "java");
      break;
    case "csharp":
      parsed = parseJavaOrCSharp(content, "csharp");
      break;
    case "cpp":
      parsed = parseCpp(content);
      break;
    case "ruby":
      parsed = parseRuby(content);
      break;
    case "php":
      parsed = parsePhp(content);
      break;
    case "swift":
      parsed = parseSwiftOrKotlin(content, "swift");
      break;
    case "kotlin":
      parsed = parseSwiftOrKotlin(content, "kotlin");
      break;
  }

  return {
    language,
    ...(framework !== undefined ? { framework } : {}),
    symbols: parsed.symbols,
    imports: parsed.imports,
    exports: parsed.exports,
    parserBackend: "structural",
  };
}

/**
 * Finds structural references to `symbol` in a file's text, distinguishing calls,
 * imports, JSX tags, template tags/bindings, and general identifier references.
 */
export function findReferencesInContent(
  relPath: string,
  content: string,
  symbol: string,
  framework?: JsTsFramework,
): ExtractedReference[] {
  if (!symbol || symbol.length === 0) return [];
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Support hyphenated Angular selectors as well as standard identifiers.
  const isHyphenated = symbol.includes("-");
  const re = isHyphenated
    ? new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`, "g")
    : new RegExp(`(?<![A-Za-z0-9_$])${escaped}(?![A-Za-z0-9_$])`, "g");

  const refs: ExtractedReference[] = [];
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*")) continue;
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line)) !== null) {
      const col = m.index + 1;
      const before = line.slice(0, m.index);
      const after = line.slice(m.index + symbol.length);

      let kind: ExtractedReference["kind"] = "identifier";
      if (/^\s*(?:import|from|use|require|#include)\b/.test(trimmed)) {
        kind = "import";
      } else if ((framework === "react" || framework === "vue" || framework === "svelte") && /<\s*$/.test(before)) {
        kind = "jsx-tag";
      } else if ((framework === "angular" || framework === "vue" || framework === "svelte") && (isHyphenated && /<\s*$/.test(before))) {
        kind = "template-ref";
      } else if (/^\s*(?:<[^>]*>)?\s*\(/.test(after)) {
        kind = "call";
      } else if (/:\s*$/.test(before) || /\b(?:extends|implements)\s+$/.test(before)) {
        kind = "type-ref";
      }

      refs.push({
        symbol,
        file: relPath,
        line: i + 1,
        column: col,
        snippet: trimmed.slice(0, 160),
        kind,
      });
    }
  }
  return refs;
}
