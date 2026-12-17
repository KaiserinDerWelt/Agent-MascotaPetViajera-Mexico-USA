// GET /api/health: is the deployment configured, and can it reach Supabase?
// Reports which settings are present, never their values. Read-only and free: it doesn't call a
// chat model (that would spend credits); use `npm run smoke` / `npm run ollama-balance` for that.
import { allowedModels, embedBackend, isOllamaCloud, resolveUpstream, type ProxyEnv } from "./proxyConfig.ts";

export type HealthEnv = ProxyEnv & {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  DOCS_ADMIN_TOKEN?: string;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type Check = { ok: boolean; detail: string; [key: string]: unknown };

export type HealthReport = {
  ok: boolean;
  checks: { supabase: Check; chat: Check; embeddings: Check; documentUploads: Check };
};

const SUPABASE_TIMEOUT_MS = 5000;

function set(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

async function checkSupabase(env: HealthEnv, fetchImpl: FetchLike): Promise<Check> {
  const url = (env.VITE_SUPABASE_URL?.trim() || env.SUPABASE_URL?.trim())?.replace(/\/+$/, "");
  const key = env.VITE_SUPABASE_ANON_KEY?.trim() || env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return { ok: false, detail: "Falta SUPABASE_URL o SUPABASE_ANON_KEY" };

  const started = Date.now();
  try {
    const response = await fetchImpl(`${url}/rest/v1/documents?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
    });
    const ms = Date.now() - started;
    if (!response.ok) return { ok: false, detail: `Supabase respondió HTTP ${response.status}`, ms };
    const rows: unknown = await response.json().catch(() => null);
    const hasDocuments = Array.isArray(rows) && rows.length > 0;
    return {
      ok: hasDocuments,
      detail: hasDocuments ? "Tabla documents accesible" : "La tabla documents está vacía: carga los PDF",
      ms,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, detail: `No se pudo conectar a Supabase: ${message}` };
  }
}

function checkChat(env: HealthEnv): Check {
  const upstream = resolveUpstream("api/chat", env);
  const cloud = upstream ? isOllamaCloud(upstream.url) : false;
  const models = [...allowedModels(env)].filter((model) => model !== (env.VITE_OLLAMA_EMBED_MODEL?.trim() || "all-minilm:22m"));
  if (cloud && !upstream?.token) {
    return { ok: false, detail: "Falta OLLAMA_API_KEY (Ollama Cloud)", upstream: "ollama.com", models };
  }
  return {
    ok: true,
    detail: cloud ? "OLLAMA_API_KEY configurada (los créditos se revisan con npm run ollama-balance)" : "Upstream propio configurado",
    upstream: cloud ? "ollama.com" : "self-hosted",
    models,
  };
}

function checkEmbeddings(env: HealthEnv): Check {
  if (embedBackend(env) === "local") {
    return { ok: true, detail: "all-MiniLM-L6-v2 dentro de la función (Transformers.js)", backend: "local" };
  }
  const upstream = resolveUpstream("api/embed", env);
  return upstream
    ? { ok: true, detail: "Ollama propio (EMBED_BACKEND=ollama)", backend: "ollama" }
    : { ok: false, detail: "EMBED_BACKEND=ollama sin OLLAMA_EMBED_UPSTREAM_URL", backend: "ollama" };
}

function checkUploads(env: HealthEnv): Check {
  const ok = set(env.DOCS_ADMIN_TOKEN) && set(env.SUPABASE_SERVICE_ROLE_KEY);
  return {
    ok,
    detail: ok ? "Carga de PDF habilitada" : "Carga de PDF deshabilitada (opcional: DOCS_ADMIN_TOKEN y SUPABASE_SERVICE_ROLE_KEY)",
  };
}

export async function healthReport(env: HealthEnv, fetchImpl: FetchLike = globalThis.fetch): Promise<HealthReport> {
  const checks = {
    supabase: await checkSupabase(env, fetchImpl),
    chat: checkChat(env),
    embeddings: checkEmbeddings(env),
    documentUploads: checkUploads(env),
  };
  // Uploads are optional: the chat works without them.
  return { ok: checks.supabase.ok && checks.chat.ok && checks.embeddings.ok, checks };
}

export async function handleHealth(request: Request, env: HealthEnv, fetchImpl?: FetchLike): Promise<Response> {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (request.method !== "GET") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
  const report = await healthReport(env, fetchImpl);
  return new Response(JSON.stringify(report, null, 2), { status: report.ok ? 200 : 503, headers });
}
