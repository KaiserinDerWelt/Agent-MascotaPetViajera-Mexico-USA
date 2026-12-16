// Proxy configuration read from env: no I/O and no model code, so api/health.ts can import it
// without pulling Transformers.js / ONNX Runtime into its Vercel function.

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

export function isOllamaCloud(url: string): boolean {
  try {
    return new URL(url).hostname === "ollama.com";
  } catch {
    return false;
  }
}

export function embedBackend(env: ProxyEnv): "local" | "ollama" {
  return env.EMBED_BACKEND?.trim().toLowerCase() === "ollama" ? "ollama" : "local";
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
