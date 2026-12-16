// Server-side logic for POST /api/documents (wrapped by api/documents.ts on Vercel and by the
// Vite dev server in vite.config.ts). This is the only write path for public.documents from the app:
// the anon key has no INSERT/UPDATE/DELETE rights (supabase/schema.sql), so writes need
// DOCS_ADMIN_TOKEN from the caller and use SUPABASE_SERVICE_ROLE_KEY here.
//
// Request:  Authorization: Bearer <DOCS_ADMIN_TOKEN>
//           { "chunks": [{ "content": "...", "embedding": [384 numbers] }, ...] }
// Response: { "inserted": <n> } or { "error": "..." }
import { createHash, timingSafeEqual } from "node:crypto";
import { createAdminClient, type AdminEnv } from "./supabaseAdmin.ts";

export type DocumentsEnv = AdminEnv & { DOCS_ADMIN_TOKEN?: string };

export type DocumentRow = { content: string; embedding: number[] };

export type InsertRows = (rows: DocumentRow[], env: DocumentsEnv) => Promise<{ error: { message: string } | null }>;

// Same as EMBEDDING_DIMENSIONS in lib/ollama.ts and vector(384) in supabase/schema.sql.
// Not imported from ollama.ts so this module stays free of browser globals (vite.config.ts imports it).
export const EMBEDDING_DIMENSIONS = 384;
export const MAX_CHUNKS_PER_REQUEST = 50;
export const MAX_CONTENT_LENGTH = 4000;
const MAX_BODY_BYTES = 1024 * 1024;

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Constant-time comparison of the Bearer token with DOCS_ADMIN_TOKEN. */
export function isAuthorized(header: string | null, expectedToken: string): boolean {
  const match = /^Bearer\s+(.+)$/i.exec(header ?? "");
  if (!match || !expectedToken) return false;
  return timingSafeEqual(digest(match[1].trim()), digest(expectedToken));
}

/** Returns the validated rows, or an error message for a 400. */
export function parseChunks(payload: unknown): DocumentRow[] | string {
  const chunks = (payload as { chunks?: unknown } | null)?.chunks;
  if (!Array.isArray(chunks) || chunks.length === 0) return "Se esperaba { chunks: [...] } con al menos un elemento.";
  if (chunks.length > MAX_CHUNKS_PER_REQUEST) return `Máximo ${MAX_CHUNKS_PER_REQUEST} chunks por petición.`;

  const rows: DocumentRow[] = [];
  for (const [index, chunk] of chunks.entries()) {
    const { content, embedding } = (chunk ?? {}) as { content?: unknown; embedding?: unknown };
    if (typeof content !== "string" || !content.trim()) return `chunks[${index}].content debe ser texto no vacío.`;
    if (content.length > MAX_CONTENT_LENGTH) return `chunks[${index}].content supera ${MAX_CONTENT_LENGTH} caracteres.`;
    if (
      !Array.isArray(embedding) ||
      embedding.length !== EMBEDDING_DIMENSIONS ||
      !embedding.every((value) => typeof value === "number" && Number.isFinite(value))
    ) {
      return `chunks[${index}].embedding debe tener ${EMBEDDING_DIMENSIONS} números.`;
    }
    rows.push({ content: content.trim(), embedding: embedding as number[] });
  }
  return rows;
}

const insertWithServiceRole: InsertRows = async (rows, env) => {
  const { error } = await createAdminClient(env).from("documents").insert(rows);
  return { error };
};

export async function handleDocumentsRequest(
  request: Request,
  env: DocumentsEnv,
  insertRows: InsertRows = insertWithServiceRole,
): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "Método no permitido" });

  const expectedToken = (env.DOCS_ADMIN_TOKEN ?? "").trim();
  if (!expectedToken || !(env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim()) {
    return json(503, { error: "La carga de documentos no está configurada en el servidor." });
  }
  if (!isAuthorized(request.headers.get("Authorization"), expectedToken)) {
    return json(401, { error: "Token de administrador inválido." });
  }

  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) return json(413, { error: "Petición demasiado grande." });

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return json(400, { error: "JSON inválido." });
  }

  const rows = parseChunks(payload);
  if (typeof rows === "string") return json(400, { error: rows });

  const { error } = await insertRows(rows, env);
  if (error) {
    console.error("[api/documents] insert failed:", error.message);
    return json(500, { error: "No se pudieron guardar los documentos." });
  }

  return json(200, { inserted: rows.length });
}
