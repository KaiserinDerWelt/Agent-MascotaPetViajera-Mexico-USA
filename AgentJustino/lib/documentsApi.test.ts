// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { EMBEDDING_DIMENSIONS as OLLAMA_DIMENSIONS } from "./ollama.ts";
import { EMBEDDING_DIMENSIONS, handleDocumentsRequest, isAuthorized, MAX_CHUNKS_PER_REQUEST, type DocumentRow, type InsertRows } from "./documentsApi.ts";

const env = { DOCS_ADMIN_TOKEN: "secret-token", SUPABASE_SERVICE_ROLE_KEY: "service", VITE_SUPABASE_URL: "https://x.supabase.co" };
const vector = Array.from({ length: 384 }, (_, i) => i / 384);

function post(body: unknown, token = "secret-token", method = "POST"): Request {
  return new Request("http://localhost/api/documents", {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
  });
}

function recorder() {
  const calls: DocumentRow[][] = [];
  const insert: InsertRows = async (rows) => {
    calls.push(rows);
    return { error: null };
  };
  return { calls, insert };
}

test("valid chunks with the admin token are inserted", async () => {
  const { calls, insert } = recorder();
  const response = await handleDocumentsRequest(post({ chunks: [{ content: " texto ", embedding: vector }] }), env, insert);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { inserted: 1, duplicates: 0 });
  assert.deepEqual(calls, [[{ content: "texto", embedding: vector }]]);
});

test("missing or wrong token is rejected without inserting", async () => {
  const { calls, insert } = recorder();
  const body = { chunks: [{ content: "texto", embedding: vector }] };
  assert.equal((await handleDocumentsRequest(post(body, ""), env, insert)).status, 401);
  assert.equal((await handleDocumentsRequest(post(body, "wrong"), env, insert)).status, 401);
  assert.equal(calls.length, 0);
});

test("uploads are disabled when the server has no token or service key", async () => {
  const { calls, insert } = recorder();
  const body = { chunks: [{ content: "texto", embedding: vector }] };
  assert.equal((await handleDocumentsRequest(post(body, ""), { ...env, DOCS_ADMIN_TOKEN: "" }, insert)).status, 503);
  assert.equal((await handleDocumentsRequest(post(body), { ...env, SUPABASE_SERVICE_ROLE_KEY: "" }, insert)).status, 503);
  assert.equal(calls.length, 0);
});

test("only POST is allowed", async () => {
  const { insert } = recorder();
  assert.equal((await handleDocumentsRequest(post(null, "secret-token", "GET"), env, insert)).status, 405);
  assert.equal((await handleDocumentsRequest(post(null, "secret-token", "DELETE"), env, insert)).status, 405);
});

test("malformed payloads are rejected", async () => {
  const { calls, insert } = recorder();
  const bad: unknown[] = [
    "{not json",
    {},
    { chunks: [] },
    { chunks: [{ content: "", embedding: vector }] },
    { chunks: [{ content: "texto", embedding: vector.slice(1) }] },
    { chunks: [{ content: "texto", embedding: [...vector.slice(1), Number.NaN] }] },
    { chunks: [{ content: "x".repeat(4001), embedding: vector }] },
    { chunks: Array.from({ length: MAX_CHUNKS_PER_REQUEST + 1 }, () => ({ content: "t", embedding: vector })) },
  ];
  for (const body of bad) {
    assert.equal((await handleDocumentsRequest(post(body), env, insert)).status, 400, JSON.stringify(body).slice(0, 60));
  }
  assert.equal(calls.length, 0);
});

test("database errors return 500 without leaking details", async () => {
  const insert: InsertRows = async () => ({ error: { message: "permission denied for table documents" } });
  const original = console.error;
  console.error = () => {};
  try {
    const response = await handleDocumentsRequest(post({ chunks: [{ content: "texto", embedding: vector }] }), env, insert);
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /permission denied/);
  } finally {
    console.error = original;
  }
});

test("chunks that already exist are counted as duplicates, the rest are inserted", async () => {
  const stored = new Set(["ya existe"]);
  const insert: InsertRows = async (rows) => {
    if (rows.some((row) => stored.has(row.content))) return { error: { message: "duplicate key", code: "23505" } };
    rows.forEach((row) => stored.add(row.content));
    return { error: null };
  };
  const body = { chunks: ["nuevo 1", "ya existe", "nuevo 2"].map((content) => ({ content, embedding: vector })) };
  const response = await handleDocumentsRequest(post(body), env, insert);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { inserted: 2, duplicates: 1 });
  assert.ok(stored.has("nuevo 1") && stored.has("nuevo 2"));
});

test("isAuthorized needs an exact Bearer token", () => {
  assert.equal(isAuthorized("Bearer abc", "abc"), true);
  assert.equal(isAuthorized("bearer abc", "abc"), true);
  assert.equal(isAuthorized("abc", "abc"), false);
  assert.equal(isAuthorized("Bearer abcd", "abc"), false);
  assert.equal(isAuthorized(null, "abc"), false);
  assert.equal(isAuthorized("Bearer abc", ""), false);
});

test("accepted embedding size matches the Ollama model", () => {
  assert.equal(EMBEDDING_DIMENSIONS, OLLAMA_DIMENSIONS);
});
