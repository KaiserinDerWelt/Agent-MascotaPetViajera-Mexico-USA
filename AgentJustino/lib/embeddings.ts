import { EMBEDDING_DIMENSIONS, ollamaEmbed, readEnv } from "./ollama.ts";

const isBrowser = typeof window !== "undefined" && typeof window.document !== "undefined";

/** Node scripts: same in-process model as the production proxy, unless EMBED_BACKEND=ollama. */
async function embedInNode(text: string): Promise<number[]> {
  // Hidden from Vite, so Transformers.js never ends up in the browser bundle.
  const modulePath = "./localEmbed.ts";
  const { localEmbed } = (await import(/* @vite-ignore */ modulePath)) as typeof import("./localEmbed.ts");
  const [vector] = await localEmbed([text]);
  return vector;
}

function embedsInProcess(): boolean {
  return !isBrowser && readEnv("EMBED_BACKEND").toLowerCase() !== "ollama";
}

/**
 * Embeds text with all-MiniLM-L6-v2 (384 dims, must match the vector(384) column in Supabase).
 * Browser: the /ollama/api/embed proxy. Node: in-process (or Ollama with EMBED_BACKEND=ollama).
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const vector = embedsInProcess() ? await embedInNode(text) : (await ollamaEmbed(text))[0];

  if (vector.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `El modelo de embeddings devolvió ${vector.length} dimensiones; Supabase espera ${EMBEDDING_DIMENSIONS}. Revisa VITE_OLLAMA_EMBED_MODEL.`,
    );
  }

  return vector;
}

export function describeEmbedder(): string {
  return embedsInProcess() ? "all-MiniLM-L6-v2 local (Transformers.js)" : `Ollama ${readEnv("VITE_OLLAMA_EMBED_MODEL") || "all-minilm:22m"}`;
}
