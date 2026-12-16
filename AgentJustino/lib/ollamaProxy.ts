// Server-side proxy logic for /ollama/* (wrapped by api/ollama.ts on Vercel and by the Vite
// dev server in vite.config.ts). The browser never sees any key.
//
// - /api/chat  → Ollama Cloud (https://ollama.com), with Authorization: Bearer OLLAMA_API_KEY.
// - /api/embed → computed in this process with all-MiniLM-L6-v2 (lib/localEmbed.ts), because
//                Ollama Cloud has no embedding models. Set EMBED_BACKEND=ollama to forward to a
//                self-hosted Ollama (OLLAMA_EMBED_UPSTREAM_URL) instead. Self-hosted Ollama has no
//                authentication, so this proxy only forwards these two endpoints, for
//                allowlisted models, with limits.

export type ProxyEnv = {
  /** "local" (default): embed in-process. "ollama": forward to OLLAMA_EMBED_UPSTREAM_URL. */
  EMBED_BACKEND?: string;
  OLLAMA_API_KEY?: string;
  /** Chat upstream. Default https://ollama.com. */
  OLLAMA_CHAT_UPSTREAM_URL?: string;
  /** Embedding upstream (tunnel/VPS running Ollama). Falls back to OLLAMA_UPSTREAM_URL. */
  OLLAMA_EMBED_UPSTREAM_URL?: string;
  OLLAMA_UPSTREAM_URL?: string;
  /** Bearer token for a self-hosted upstream's reverse proxy. */
  OLLAMA_UPSTREAM_TOKEN?: string;
  OLLAMA_ALLOWED_MODELS?: string;
  VITE_OLLAMA_EMBED_MODEL?: string;
  VITE_OLLAMA_CHAT_MODEL?: string;
  VITE_OLLAMA_FALLBACK_MODELS?: string;
  /** Requests per minute per client IP (each question makes about 2-3). 0 turns the limit off. Default 30. */
  OLLAMA_RATE_LIMIT_PER_MINUTE?: string;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
export type LocalEmbedder = (texts: string[]) => Promise<number[][]>;

const ALLOWED_PATHS = new Set(["api/embed", "api/chat"]);
const MAX_BODY_BYTES = 64 * 1024;
const MAX_EMBED_INPUTS = 32;
const MAX_PREDICT = 512;
const MAX_CTX = 8192;
export const UPSTREAM_TIMEOUT_MS = 85000;

function json(status: number, payload: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json", ...headers } });
}

// ---------------------------------------------------------------------------
// Rate limit: every chat call spends Ollama Cloud credits, so one client can't drain them.
// Fixed one-minute window per IP, kept in memory. On Vercel each warm instance has its own
// counters, so this is a brake, not an exact quota.
// ---------------------------------------------------------------------------

const DEFAULT_RATE_LIMIT_PER_MINUTE = 30;
const RATE_WINDOW_MS = 60_000;
const MAX_TRACKED_CLIENTS = 5000;
const rateWindows = new Map<string, { start: number; count: number }>();

export function rateLimitPerMinute(env: ProxyEnv): number {
  const raw = env.OLLAMA_RATE_LIMIT_PER_MINUTE?.trim();
  if (!raw) return DEFAULT_RATE_LIMIT_PER_MINUTE;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_RATE_LIMIT_PER_MINUTE;
}

/** Client IP from Vercel's headers. Requests without one (the Vite dev server) are not limited. */
function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || null;
}

/** Seconds to wait when the client is over the limit, or 0 when the request may go ahead. */
export function rateLimitRetryAfter(request: Request, env: ProxyEnv, now = Date.now()): number {
  const limit = rateLimitPerMinute(env);
  const ip = clientIp(request);
  if (!limit || !ip) return 0;

  let window = rateWindows.get(ip);
  if (!window || now - window.start >= RATE_WINDOW_MS) {
    if (!window && rateWindows.size >= MAX_TRACKED_CLIENTS) {
      for (const [key, entry] of rateWindows) if (now - entry.start >= RATE_WINDOW_MS) rateWindows.delete(key);
      if (rateWindows.size >= MAX_TRACKED_CLIENTS) rateWindows.clear();
    }
    window = { start: now, count: 0 };
    rateWindows.set(ip, window);
  }

  window.count++;
  return window.count > limit ? Math.max(1, Math.ceil((window.start + RATE_WINDOW_MS - now) / 1000)) : 0;
}

/** Tests only. */
export function resetRateLimits(): void {
  rateWindows.clear();
}

function list(value: string | undefined): string[] {
  return (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
}

/** Explicit OLLAMA_ALLOWED_MODELS wins; otherwise the models the app is configured to use. */
export function allowedModels(env: ProxyEnv): Set<string> {
  const explicit = list(env.OLLAMA_ALLOWED_MODELS);
  if (explicit.length) return new Set(explicit);

  return new Set([
    env.VITE_OLLAMA_EMBED_MODEL?.trim() || "all-minilm:22m",
    env.VITE_OLLAMA_CHAT_MODEL?.trim() || "glm-5.3-flash",
    ...(list(env.VITE_OLLAMA_FALLBACK_MODELS).length ? list(env.VITE_OLLAMA_FALLBACK_MODELS) : ["gpt-oss:20b"]),
  ]);
}

function isOllamaCloud(url: string): boolean {
  try {
    return new URL(url).hostname === "ollama.com";
  } catch {
    return false;
  }
}

export function embedBackend(env: ProxyEnv): "local" | "ollama" {
  return env.EMBED_BACKEND?.trim().toLowerCase() === "ollama" ? "ollama" : "local";
}

const defaultLocalEmbedder: LocalEmbedder = async (texts) => (await import("./localEmbed.ts")).localEmbed(texts);

/** Answers /api/embed in-process, in Ollama's response shape ({ model, embeddings }). */
async function embedLocally(body: Record<string, unknown>, embed: LocalEmbedder): Promise<Response> {
  const input = body.input;
  const texts = typeof input === "string" ? [input] : input;
  if (
    !Array.isArray(texts) ||
    texts.length === 0 ||
    texts.length > MAX_EMBED_INPUTS ||
    !texts.every((text) => typeof text === "string")
  ) {
    return json(400, { error: `input must be a string or 1-${MAX_EMBED_INPUTS} strings` });
  }

  try {
    return json(200, { model: body.model, embeddings: await embed(texts as string[]) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json(503, { error: `Local embedding model unavailable: ${message}` });
  }
}

/** Where a path goes and which Bearer token (if any) to send. */
export function resolveUpstream(path: string, env: ProxyEnv): { url: string; token?: string } | null {
  const url = (
    path === "api/chat"
      ? env.OLLAMA_CHAT_UPSTREAM_URL?.trim() || "https://ollama.com"
      : env.OLLAMA_EMBED_UPSTREAM_URL?.trim() || env.OLLAMA_UPSTREAM_URL?.trim() || ""
  ).replace(/\/+$/, "");
  if (!url) return null;

  const token = (isOllamaCloud(url) ? env.OLLAMA_API_KEY : env.OLLAMA_UPSTREAM_TOKEN)?.trim();
  return { url, token: token || undefined };
}

/** `path` is the part after /ollama/, e.g. "api/chat". */
export async function handleOllamaProxy(
  request: Request,
  path: string,
  env: ProxyEnv,
  fetchImpl: FetchLike = globalThis.fetch,
  localEmbedder: LocalEmbedder = defaultLocalEmbedder,
): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "Method not allowed" });

  const normalizedPath = path.replace(/^\/+|\/+$/g, "");
  if (!ALLOWED_PATHS.has(normalizedPath)) return json(404, { error: "Not found" });

  const retryAfter = rateLimitRetryAfter(request, env);
  if (retryAfter) {
    return json(429, { error: "Too many requests, try again shortly" }, { "Retry-After": String(retryAfter) });
  }

  const local = normalizedPath === "api/embed" && embedBackend(env) === "local";
  const upstream = local ? null : resolveUpstream(normalizedPath, env);
  if (!local) {
    if (!upstream) return json(503, { error: "Ollama upstream is not configured" });
    if (isOllamaCloud(upstream.url) && !upstream.token) {
      return json(503, { error: "OLLAMA_API_KEY is not configured on the server" });
    }
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return json(413, { error: "Request too large" });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return json(400, { error: "Invalid JSON body" });
  }

  if (typeof body.model !== "string" || !allowedModels(env).has(body.model)) {
    return json(403, { error: "Model not allowed" });
  }

  if (local) return embedLocally(body, localEmbedder);
  if (!upstream) return json(503, { error: "Ollama upstream is not configured" });

  if (normalizedPath === "api/chat") {
    const options = (body.options && typeof body.options === "object" ? body.options : {}) as Record<string, unknown>;
    const numPredict = Number(options.num_predict);
    const numCtx = Number(options.num_ctx);
    body = {
      ...body,
      stream: false,
      options: {
        ...options,
        num_predict: Number.isFinite(numPredict) && numPredict > 0 ? Math.min(numPredict, MAX_PREDICT) : MAX_PREDICT,
        ...(Number.isFinite(numCtx) && numCtx > 0 ? { num_ctx: Math.min(numCtx, MAX_CTX) } : {}),
      },
    };
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (upstream.token) headers.Authorization = `Bearer ${upstream.token}`;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetchImpl(`${upstream.url}/${normalizedPath}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json(502, { error: `Ollama upstream unreachable: ${message}` });
  }

  return new Response(await upstreamResponse.text(), {
    status: upstreamResponse.status,
    headers: { "Content-Type": upstreamResponse.headers.get("Content-Type") ?? "application/json" },
  });
}
