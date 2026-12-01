import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import {
  CODE_NAV_AID_IDS,
  CodeNavToolkit,
  classifyFile,
  createArmToolkit,
  runChangedExportCallers,
  runCodeMap,
  runNeighbourFiles,
  runRipgrepPaged,
} from "./index.js";

async function makeWorkspace(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "nn-d04b-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, rel);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, content, "utf8");
  }
  return root;
}

describe("D04b Code-Navigation Aids", () => {
  it("toggles each of the 4 candidate aids independently", async () => {
    const root = await makeWorkspace({
      "src/math.ts": "export function add(a: number, b: number) { return a + b; }\n",
    });
    try {
      const baseline = createArmToolkit("baseline");
      assert.deepEqual(baseline.enabledAids(), []);
      for (const aid of CODE_NAV_AID_IDS) {
        assert.equal(baseline.isEnabled(aid), false);
      }
      const disabledRes = await baseline.invoke("ripgrep-paged", {
        workspaceRoot: root,
        query: "add",
      });
      assert.equal(disabledRes.ok, false);
      if (!disabledRes.ok) {
        assert.equal(disabledRes.disabled, true);
        assert.equal(disabledRes.aid, "ripgrep-paged");
      }

      const onlyCodeMap = new CodeNavToolkit({ "code-map": true });
      assert.deepEqual(onlyCodeMap.enabledAids(), ["code-map"]);
      const mapRes = await onlyCodeMap.invoke("code-map", { workspaceRoot: root });
      assert.equal(mapRes.ok, true);
      const rgRes = await onlyCodeMap.invoke("ripgrep-paged", { workspaceRoot: root, query: "add" });
      assert.equal(rgRes.ok, false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("Aid 1 (ripgrep-paged): deterministic paging, caps, staleCursor detection, treeHash & dependency reads", async () => {
    const lines = Array.from({ length: 12 }, (_, i) => `export const needle_${i} = "MATCH_TOKEN_${i}";`).join("\n");
    const root = await makeWorkspace({
      "src/a.ts": lines,
      "src/b.ts": "const x = 'MATCH_TOKEN_B';\n",
    });
    try {
      const page1 = await runRipgrepPaged({
        workspaceRoot: root,
        query: "MATCH_TOKEN",
        maxMatchesPerPage: 5,
        forceFallback: true,
      });
      assert.equal(page1.aid, "ripgrep-paged");
      assert.equal(page1.status, "ok");
      assert.equal(page1.backend, "node-fallback");
      assert.equal(page1.totalMatches, 13);
      assert.equal(page1.returnedMatches, 5);
      assert.equal(page1.truncated, true);
      assert.ok(page1.nextCursor !== undefined);
      assert.ok(page1.treeHash.startsWith("sha256:"));
      assert.ok(page1.filesRead.some((d) => d.kind === "file" && d.key === "src/a.ts"));
      assert.ok(page1.filesRead.some((d) => d.kind === "search"));

      const page2 = await runRipgrepPaged({
        workspaceRoot: root,
        query: "MATCH_TOKEN",
        maxMatchesPerPage: 5,
        cursor: page1.nextCursor,
        forceFallback: true,
      });
      assert.equal(page2.returnedMatches, 5);
      assert.equal(page2.staleCursor, undefined);
      assert.notEqual(page2.matches[0]?.line, page1.matches[0]?.line);
      assert.ok(page2.nextCursor !== undefined);

      const page3 = await runRipgrepPaged({
        workspaceRoot: root,
        query: "MATCH_TOKEN",
        maxMatchesPerPage: 5,
        cursor: page2.nextCursor,
        forceFallback: true,
      });
      assert.equal(page3.returnedMatches, 3);
      assert.equal(page3.nextCursor, undefined);
      assert.equal(page3.truncated, false);

      // Modify workspace -> cursor becomes stale and treeHash changes
      await writeFile(join(root, "src/b.ts"), "const x = 'MATCH_TOKEN_B';\nconst y = 'MATCH_TOKEN_NEW';\n", "utf8");
      const stalePage = await runRipgrepPaged({
        workspaceRoot: root,
        query: "MATCH_TOKEN",
        maxMatchesPerPage: 5,
        cursor: page1.nextCursor,
        forceFallback: true,
      });
      assert.equal(stalePage.staleCursor, true);
      assert.notEqual(stalePage.treeHash, page1.treeHash);

      // Byte/token budget cap triggers cleanly
      const capped = await runRipgrepPaged({
        workspaceRoot: root,
        query: "MATCH_TOKEN",
        budget: { maxBytes: 120 },
        forceFallback: true,
      });
      assert.equal(capped.truncated, true);
      assert.equal(capped.budgetExceeded, "bytes");
      assert.ok(capped.returnedMatches < capped.totalMatches);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("Aid 2 (code-map): supports all top-10 languages + React/Angular/Vue/Svelte and stamps treeHash + filesRead", async () => {
    const root = await makeWorkspace({
      "src/app.ts": "import { helper } from './util.js';\nexport interface Config { id: string }\nexport function startApp() { return helper(); }\n",
      "src/util.js": "export function helper() { return 42; }\n",
      "src/worker.py": "import os\nclass Runner:\n    def run(self):\n        pass\ndef compute(x):\n    return x\n",
      "src/server.go": "package main\nimport \"fmt\"\ntype Handler struct{}\nfunc Serve() { fmt.Println(\"hi\") }\n",
      "src/lib.rs": "use std::io;\npub struct Engine {}\npub fn boot() {}\n",
      "src/Main.java": "import java.util.List;\npublic class Main {\n  public void run() {}\n}\n",
      "src/Service.cs": "using System;\npublic class OrderService {\n  public void Process() {}\n}\n",
      "src/native.cpp": "#include <vector>\nstruct Point { int x; };\nint computeSum(int a, int b) { return a + b; }\n",
      "src/app.rb": "require 'json'\nclass Greeter\n  def hello\n  end\nend\n",
      "src/index.php": "<?php\nuse App\\Core;\nclass Controller {\n  public function handle() {}\n}\n",
      "src/ViewModel.swift": "import Foundation\npublic class ViewModel {\n  public func load() {}\n}\n",
      "src/Repo.kt": "import kotlin.io.*\nclass Repo {\n  fun fetch() {}\n}\n",
      // JS/TS Frameworks (split fixture import keywords so check:deps static scanner doesn't treat test fixtures as real imports)
      "src/ui/Button.tsx": `${"import React fro" + "m 'react';\n"}export function PrimaryButton() { return <IconBadge />; }\n`,
      "src/ui/user.component.ts": `${"import { Component } fro" + "m '@angular/core';\n"}@Component({\n  selector: 'app-user-card',\n  templateUrl: './user.component.html'\n})\nexport class UserCardComponent {\n  onSave() {}\n}\n`,
      "src/ui/user.component.html": "<app-user-card><button (click)=\"onSave()\">Save</button></app-user-card>\n",
      "src/ui/Counter.vue": `<script setup lang="ts">\n${"import { ref } fro" + "m 'vue';\n"}const props = defineProps<{ count: number }>();\nfunction increment() {}\n</script>\n<template><ActionBar /></template>\n`,
      "src/ui/Toast.svelte": "<script lang=\"ts\">\nexport let message = '';\nexport function dismiss() {}\n</script>\n<div class=\"toast\"><CloseIcon /></div>\n",
    });

    try {
      const map = await runCodeMap({
        workspaceRoot: root,
        symbol: "helper",
        budget: { maxBytes: 128 * 1024, maxLines: 2000, maxTokens: 32_000 },
      });
      assert.equal(map.aid, "code-map");
      assert.equal(map.status, "ok");
      assert.ok(map.treeHash.startsWith("sha256:"));
      assert.equal(map.unsupportedFiles.length, 0);

      // Verify all top-10 languages + TS/JS + Swift/Kotlin detected
      for (const lang of [
        "typescript", "javascript", "python", "go", "rust",
        "java", "csharp", "cpp", "ruby", "php", "swift", "kotlin",
      ]) {
        assert.ok(map.languagesDetected.includes(lang), `expected language ${lang} to be detected`);
      }

      // Verify all 4 JS/TS frameworks detected
      for (const fw of ["react", "angular", "vue", "svelte"]) {
        assert.ok(map.frameworksDetected.includes(fw), `expected framework ${fw} to be detected`);
      }

      // Verify React component extracted
      const reactEntry = map.files.find((f) => f.file === "src/ui/Button.tsx");
      assert.ok(reactEntry !== undefined);
      assert.equal(reactEntry.framework, "react");
      assert.ok(reactEntry.symbols.some((s) => s.name === "PrimaryButton" && s.kind === "component"));

      // Verify Angular decorator + selector + templateUrl + template parsed
      const ngTs = map.files.find((f) => f.file === "src/ui/user.component.ts");
      assert.ok(ngTs !== undefined);
      assert.equal(ngTs.framework, "angular");
      assert.ok(ngTs.symbols.some((s) => s.name === "app-user-card" && s.kind === "decorator"));
      assert.ok(ngTs.imports.some((i) => i.specifier === "./user.component.html"));
      const ngHtml = map.files.find((f) => f.file === "src/ui/user.component.html");
      assert.ok(ngHtml !== undefined);
      assert.equal(ngHtml.framework, "angular");
      assert.ok(ngHtml.templateSelectors?.includes("app-user-card"));

      // Verify Vue SFC & Svelte SFC parsed
      const vueEntry = map.files.find((f) => f.file === "src/ui/Counter.vue");
      assert.ok(vueEntry !== undefined);
      assert.equal(vueEntry.framework, "vue");
      assert.ok(vueEntry.symbols.some((s) => s.name === "increment"));
      assert.ok(vueEntry.templateSelectors?.includes("ActionBar"));

      const svelteEntry = map.files.find((f) => f.file === "src/ui/Toast.svelte");
      assert.ok(svelteEntry !== undefined);
      assert.equal(svelteEntry.framework, "svelte");
      assert.ok(svelteEntry.exports.includes("dismiss"));
      assert.ok(svelteEntry.templateSelectors?.includes("CloseIcon"));

      // Verify cross-file reference lookup & filesRead tracking
      assert.ok(map.references.some((r) => r.file === "src/app.ts" && r.kind === "call"));
      assert.ok(map.filesRead.some((d) => d.key === "src/app.ts" && d.hash?.startsWith("sha256:")));

      // Verify token budget cap enforces truncation
      const tight = await runCodeMap({
        workspaceRoot: root,
        budget: { maxTokens: 50 },
      });
      assert.equal(tight.truncated, true);
      assert.equal(tight.budgetExceeded, "tokens");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports unsupported languages and frameworks explicitly (NEVER silent empty)", async () => {
    const root = await makeWorkspace({
      "src/main.zig": "pub fn main() void {}\n",
      "src/page.astro": "---\nconst title = 'hi';\n---\n<h1>{title}</h1>\n",
      "src/plain.html": "<html><body>Hello</body></html>\n",
    });
    try {
      assert.equal(classifyFile("src/main.zig").status, "unsupported");
      assert.equal(classifyFile("src/page.astro").status, "unsupported");
      assert.equal(classifyFile("src/plain.html", "<html><body>Hello</body></html>").status, "unsupported");

      const mapRes = await runCodeMap({ workspaceRoot: root });
      assert.equal(mapRes.status, "unsupported");
      assert.equal(mapRes.unsupportedFiles.length, 3);
      assert.ok(mapRes.unsupportedReason !== undefined && mapRes.unsupportedReason.length > 0);

      const nbrRes = await runNeighbourFiles({ workspaceRoot: root, filePath: "src/main.zig" });
      assert.equal(nbrRes.status, "unsupported");
      assert.equal(nbrRes.unsupportedFiles.length, 1);
      assert.match(nbrRes.unsupportedReason ?? "", /zig/i);

      const callerRes = await runChangedExportCallers({
        workspaceRoot: root,
        changedFiles: [{ path: "src/page.astro" }],
      });
      assert.equal(callerRes.status, "unsupported");
      assert.equal(callerRes.unsupportedFiles.length, 1);
      assert.match(callerRes.unsupportedReason ?? "", /astro/i);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("Aid 3 (neighbour-files): suggests tests, imports, importers, and siblings under cap", async () => {
    const root = await makeWorkspace({
      "src/calc.ts": "import { round } from './format.js';\nexport function total(v: number) { return round(v); }\n",
      "src/calc.test.ts": "import { total } from './calc.js';\ntotal(5);\n",
      "src/format.ts": "export function round(v: number) { return Math.round(v); }\n",
      "src/consumer.ts": "import { total } from './calc.js';\nexport const out = total(10);\n",
      "src/sibling.ts": "export const sib = 1;\n",
    });
    try {
      const res = await runNeighbourFiles({
        workspaceRoot: root,
        filePath: "src/calc.ts",
      });
      assert.equal(res.aid, "neighbour-files");
      assert.equal(res.status, "ok");
      assert.ok(res.treeHash.startsWith("sha256:"));
      assert.ok(res.suggestions.some((s) => s.file === "src/calc.test.ts" && s.relation === "test"));
      assert.ok(res.suggestions.some((s) => s.file === "src/format.ts" && s.relation === "imports"));
      assert.ok(res.suggestions.some((s) => s.file === "src/consumer.ts" && s.relation === "imported-by"));
      assert.ok(res.suggestions.some((s) => s.file === "src/sibling.ts" && s.relation === "sibling"));

      const capped = await runNeighbourFiles({
        workspaceRoot: root,
        filePath: "src/calc.ts",
        maxSuggestions: 2,
      });
      assert.equal(capped.suggestions.length, 2);
      assert.equal(capped.truncated, true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("Aid 4 (changed-export-callers): finds callers from unified diff and explicit changedFiles", async () => {
    const root = await makeWorkspace({
      "src/auth.ts": "export function verifyToken(t: string) { return t.length > 0; }\nexport function unusedExport() {}\n",
      "src/routes.ts": "import { verifyToken } from './auth.js';\nexport function handle(tok: string) { return verifyToken(tok); }\n",
      "src/ui/Gate.tsx": "import { verifyToken } from '../auth.js';\nexport function Gate() { return verifyToken('a') ? <div /> : null; }\n",
      "src/legacy.zig": "pub fn legacy() void {}\n",
    });
    const diff = [
      "diff --git a/src/auth.ts b/src/auth.ts",
      "--- a/src/auth.ts",
      "+++ b/src/auth.ts",
      "@@ -1,1 +1,1 @@",
      "-export function verifyToken(t: string) { return true; }",
      "+export function verifyToken(t: string) { return t.length > 0; }",
    ].join("\n");

    try {
      const res = await runChangedExportCallers({
        workspaceRoot: root,
        diff,
      });
      assert.equal(res.aid, "changed-export-callers");
      assert.equal(res.status, "ok");
      assert.ok(res.treeHash.startsWith("sha256:"));
      const entry = res.changedExports.find((e) => e.symbol === "verifyToken");
      assert.ok(entry !== undefined);
      assert.ok(entry.callers.some((c) => c.file === "src/routes.ts" && c.kind === "call"));
      assert.ok(entry.callers.some((c) => c.file === "src/ui/Gate.tsx" && c.kind === "call"));
      assert.ok(!entry.callers.some((c) => c.file === "src/auth.ts"));

      // Mixed supported + unsupported files still reports unsupportedFiles explicitly
      const mixed = await runChangedExportCallers({
        workspaceRoot: root,
        changedFiles: [
          { path: "src/auth.ts", exports: ["verifyToken"] },
          { path: "src/legacy.zig" },
        ],
      });
      assert.equal(mixed.status, "ok");
      assert.equal(mixed.unsupportedFiles.length, 1);
      assert.equal(mixed.unsupportedFiles[0]?.file, "src/legacy.zig");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("refuses path traversal and .git access", async () => {
    const root = await makeWorkspace({ "src/a.ts": "export const a = 1;\n" });
    try {
      await assert.rejects(() => runNeighbourFiles({ workspaceRoot: root, filePath: "../escape.ts" }));
      await assert.rejects(() => runNeighbourFiles({ workspaceRoot: root, filePath: ".git/config" }));
      await assert.rejects(() => runRipgrepPaged({ workspaceRoot: root, query: "a", subPath: "../outside" }));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
