// Run with: npm test
// Guards the Vercel build settings that crashed every /api function when missing (2026-12-16).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const root = new URL("../", import.meta.url);

test("api functions compile to imports Node can resolve (.ts → .js)", () => {
  // Vercel compiles api/*.ts with this tsconfig. Without rewriteRelativeImportExtensions the output
  // keeps `import "../lib/x.ts"`, the .ts file isn't deployed, and the function fails on start.
  const config = ts.readConfigFile(new URL("tsconfig.json", root).pathname, ts.sys.readFile).config;
  assert.equal(config.compilerOptions.rewriteRelativeImportExtensions, true);

  const source = readFileSync(new URL("api/health.ts", root), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { ...ts.convertCompilerOptionsFromJson(config.compilerOptions, root.pathname).options, noEmit: false },
  });
  assert.match(outputText, /from "\.\.\/lib\/health\.js"/);
  assert.doesNotMatch(outputText, /\.ts"/);
});

test("Vercel runs a Node major that the native embedding runtime is tested on", () => {
  // A ">=" range makes Vercel pick the newest Node major, which changes under the app on release.
  const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  assert.match(pkg.engines.node, /<\s*25/);
});
