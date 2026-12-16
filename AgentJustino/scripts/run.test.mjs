import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { nodeVersionProblem } from "./run.mjs";

const runner = fileURLToPath(new URL("./run.mjs", import.meta.url));

test("nodeVersionProblem accepts Node 22.18+ and rejects older versions", () => {
  assert.equal(nodeVersionProblem("24.1.0"), null);
  assert.equal(nodeVersionProblem("22.18.0"), null);
  assert.match(nodeVersionProblem("22.17.1"), /necesitan Node 22\.18/);
  assert.match(nodeVersionProblem("20.11.0"), /Tienes Node 20\.11\.0/);
});

test("run.mjs reports an unknown script instead of exiting silently", () => {
  const result = spawnSync(process.execPath, [runner, "doesNotExist"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No existe scripts\/doesNotExist\.ts/);
});

test("run.mjs warns when .env is missing", () => {
  const cwd = mkdtempSync(join(tmpdir(), "justino-run-"));
  const result = spawnSync(process.execPath, [runner, "doesNotExist"], { cwd, encoding: "utf8" });
  assert.match(result.stderr, /No hay archivo \.env/);
});

test("run.mjs loads .env when present", () => {
  const cwd = mkdtempSync(join(tmpdir(), "justino-run-"));
  writeFileSync(join(cwd, ".env"), "X=1\n");
  const result = spawnSync(process.execPath, [runner, "doesNotExist"], { cwd, encoding: "utf8" });
  assert.doesNotMatch(result.stderr, /No hay archivo \.env/);
});
