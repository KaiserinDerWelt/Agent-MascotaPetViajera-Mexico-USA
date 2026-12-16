import { generateEmbedding } from "./embeddings.ts";
import { splitDocumentsIntoChunks } from "./chunking.ts";

// Must stay <= MAX_CHUNKS_PER_REQUEST in lib/documentsApi.ts.
const BATCH_SIZE = 25;

/**
 * Browser ingestion: chunk → embed (via the /ollama proxy) → POST /api/documents.
 * The server inserts with the service role key; the anon key cannot write.
 * adminToken must match DOCS_ADMIN_TOKEN on the server.
 */
export async function uploadDocs(docs: string[], adminToken: string, endpoint = "/api/documents") {
  const chunks = splitDocumentsIntoChunks(docs);

  if (!chunks.length) {
    throw new Error("El PDF no tiene contenido extraíble");
  }

  for (let start = 0; start < chunks.length; start += BATCH_SIZE) {
    const batch = [];
    for (const content of chunks.slice(start, start + BATCH_SIZE)) {
      try {
        batch.push({ content, embedding: await generateEmbedding(content) });
      } catch (error) {
        const message = error instanceof Error ? error.message : "No se pudo generar el embedding";
        throw new Error(`Fallo al generar el embedding: ${message}`, { cause: error });
      }
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ chunks: batch }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(`No se pudieron guardar los documentos (${response.status}): ${payload.error ?? "error desconocido"}`);
    }
  }

  return chunks.length;
}
