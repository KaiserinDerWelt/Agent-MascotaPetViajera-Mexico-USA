import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describeError } from "./runMain.ts";

const runMainUrl = new URL("./runMain.ts", import.meta.url).href;

function runSnippet(body: string) {
  const code = `import { runMain } from ${JSON.stringify(runMainUrl)};\n${body}`;
  return spawnSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8" });
}

test("describeError prints Supabase-style error objects", () => {
  assert.equal(describeError({ message: "permission denied", code: "42501" }), "permission denied · código 42501");
  assert.equal(describeError(new Error("boom", { cause: new Error("dns") })), "boom\n  causa: dns");
});

test("runMain exits 0 when main resolves", () => {
  const result = runSnippet(`runMain("t", async () => { console.log("ok"); });`);
  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), "ok");
});

test("runMain prints the error and exits 1 when main throws", () => {
  const result = runSnippet(`runMain("t", async () => { throw new Error("falló algo"); });`);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /t falló: falló algo/);
});

test("runMain reports a promise that never settles instead of exiting silently", () => {
  const result = runSnippet(`runMain("t", () => new Promise(() => {}));`);
  assert.equal(result.status, 3);
  assert.match(result.stderr, /terminó antes de acabar/);
});
