// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleHealth, healthReport } from "./health.ts";

const SUPABASE = { VITE_SUPABASE_URL: "https://db.test/", VITE_SUPABASE_ANON_KEY: "anon" };

function fetchRows(rows: unknown, status = 200, urls: string[] = []) {
  return async (url: string) => {
    urls.push(url);
    return new Response(JSON.stringify(rows), { status });
  };
}

test("healthy when Supabase answers with documents and OLLAMA_API_KEY is set", async () => {
  const urls: string[] = [];
  const report = await healthReport({ ...SUPABASE, OLLAMA_API_KEY: "secret" }, fetchRows([{ id: 1 }], 200, urls));
  assert.equal(report.ok, true);
  assert.equal(urls[0], "https://db.test/rest/v1/documents?select=id&limit=1");
  assert.equal(report.checks.embeddings.backend, "local");
  assert.deepEqual(report.checks.chat.models, ["glm-5.3-flash", "gpt-oss:20b"]);
  assert.equal(report.checks.documentUploads.ok, false, "uploads are optional");
});

test("never includes secret values in the response", async () => {
  const env = { ...SUPABASE, OLLAMA_API_KEY: "sk-very-secret", SUPABASE_SERVICE_ROLE_KEY: "service-secret", DOCS_ADMIN_TOKEN: "tok-secret" };
  const response = await handleHealth(new Request("http://x/api/health"), env, fetchRows([{ id: 1 }]));
  const text = await response.text();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  for (const secret of ["sk-very-secret", "service-secret", "tok-secret", "anon"]) assert.ok(!text.includes(secret), secret);
});

test("503 when OLLAMA_API_KEY is missing, Supabase is unset, empty or down", async () => {
  const noKey = await healthReport(SUPABASE, fetchRows([{ id: 1 }]));
  assert.equal(noKey.ok, false);
  assert.match(noKey.checks.chat.detail, /OLLAMA_API_KEY/);

  const noSupabase = await healthReport({ OLLAMA_API_KEY: "k" }, fetchRows([]));
  assert.match(noSupabase.checks.supabase.detail, /SUPABASE_URL/);

  const empty = await healthReport({ ...SUPABASE, OLLAMA_API_KEY: "k" }, fetchRows([]));
  assert.match(empty.checks.supabase.detail, /vacía/);

  const httpError = await healthReport({ ...SUPABASE, OLLAMA_API_KEY: "k" }, fetchRows({}, 401));
  assert.match(httpError.checks.supabase.detail, /HTTP 401/);

  const down = await healthReport({ ...SUPABASE, OLLAMA_API_KEY: "k" }, async () => {
    throw new Error("getaddrinfo ENOTFOUND");
  });
  assert.match(down.checks.supabase.detail, /ENOTFOUND/);

  const response = await handleHealth(new Request("http://x/api/health"), SUPABASE, fetchRows([{ id: 1 }]));
  assert.equal(response.status, 503);
});

test("EMBED_BACKEND=ollama needs an upstream; a self-hosted chat upstream needs no key", async () => {
  const report = await healthReport(
    { ...SUPABASE, EMBED_BACKEND: "ollama", OLLAMA_CHAT_UPSTREAM_URL: "http://gpu.local:11434" },
    fetchRows([{ id: 1 }]),
  );
  assert.equal(report.checks.embeddings.ok, false);
  assert.equal(report.checks.chat.ok, true);
});

test("only GET is allowed", async () => {
  const response = await handleHealth(new Request("http://x/api/health", { method: "POST" }), SUPABASE);
  assert.equal(response.status, 405);
});

test("accepts SUPABASE_URL / SUPABASE_ANON_KEY without the VITE_ prefix", async () => {
  const urls: string[] = [];
  const report = await healthReport({ SUPABASE_URL: "https://plain.test", SUPABASE_ANON_KEY: "anon", OLLAMA_API_KEY: "k" }, fetchRows([{ id: 1 }], 200, urls));
  assert.equal(report.checks.supabase.ok, true);
  assert.equal(urls[0], "https://plain.test/rest/v1/documents?select=id&limit=1");
});
