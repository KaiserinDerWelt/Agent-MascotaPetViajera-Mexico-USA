import { generateEmbedding } from "./embeddings.ts";
import { MIN_USEFUL_CHARS, splitDocumentsIntoChunks, usefulText } from "./chunking.ts";
import { ensureSupabaseConfigured } from "./supabase.ts";

// Must stay <= MAX_CHUNKS_PER_REQUEST in lib/documentsApi.ts.
const BATCH_SIZE = 25;

export type UploadSummary = { inserted: number; duplicates: number; boilerplate: number };

/**
 * Browser ingestion: chunk → skip boilerplate and chunks already stored → embed (via the /ollama
 * proxy) → POST /api/documents. The server inserts with the service role key; the anon key can
 * only read. adminToken must match DOCS_ADMIN_TOKEN on the server.
 * `title` (e.g. the PDF file name) labels the chunks when the document has no gob.mx page title.
 */
export async function uploadDocs(
  docs: string[],
  adminToken: string,
  title?: string,
  endpoint = "/api/documents",
): Promise<UploadSummary> {
  const supabaseClient = ensureSupabaseConfigured();
  const chunks = splitDocumentsIntoChunks(docs, title);

  if (!chunks.length) {
    throw new Error("El PDF no tiene contenido extraíble");
  }

  const summary: UploadSummary = { inserted: 0, duplicates: 0, boilerplate: 0 };
  let batch: { content: string; embedding: number[] }[] = [];

  async function flush() {
    if (!batch.length) return;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ chunks: batch }),
    });
    const payload = (await response.json().catch(() => ({}))) as { inserted?: number; duplicates?: number; error?: string };

    if (!response.ok) {
      throw new Error(`No se pudieron guardar los documentos (${response.status}): ${payload.error ?? "error desconocido"}`);
    }

    summary.inserted += payload.inserted ?? 0;
    summary.duplicates += payload.duplicates ?? 0;
    batch = [];
  }

  for (const chunk of chunks) {
    if (usefulText(chunk).length < MIN_USEFUL_CHARS) {
      summary.boilerplate++;
      continue;
    }

    // Re-uploading the same PDF used to store every chunk again (594 duplicate rows by 2026-11).
    // Reading is allowed with the anon key, so this check saves embedding calls.
    const { data: existing, error: lookupError } = await supabaseClient
      .from("documents")
      .select("id")
      .eq("content", chunk)
      .limit(1);

    if (lookupError) {
      throw new Error(`Supabase lookup failed: ${lookupError.message}`);
    }
    if (existing?.length) {
      summary.duplicates++;
      continue;
    }

    try {
      batch.push({ content: chunk, embedding: await generateEmbedding(chunk) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo generar el embedding";
      throw new Error(`Fallo al generar el embedding: ${message}`, { cause: error });
    }

    if (batch.length >= BATCH_SIZE) await flush();
  }

  await flush();
  return summary;
}
