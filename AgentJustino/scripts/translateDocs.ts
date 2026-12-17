// Translates the Spanish SENASICA chunks to English and stores them as English rows (lang = 'en'),
// with their own embeddings, so English questions search English text.
// Only rows that are missing or whose Spanish source changed are translated: safe to re-run,
// for example after uploading a new PDF.
//
// Before: run supabase/migrations/20261217_english_documents.sql in Supabase.
// Needs in .env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY, and for the
// translation model either OLLAMA_API_KEY (Ollama Cloud) or
// OLLAMA_CHAT_BASE_URL=https://<your-site>.vercel.app/ollama (uses the site's key; slower, rate-limited).
//
// Run: npm run translate-docs                 → translates 3 chunks and prints them, writes nothing
//      npm run translate-docs -- --yes        → translates and stores every missing chunk
//      npm run translate-docs -- --yes --limit 20
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../lib/supabaseAdmin.ts";
import { describeEmbedder, generateEmbedding } from "../lib/embeddings.ts";
import { isOllamaCloud, ollamaChat, OllamaError, readEnv, resolveChatBaseUrl } from "../lib/ollama.ts";
import { buildTranslationMessages, checkTranslation } from "../lib/translation.ts";
import { runMain } from "./lib/runMain.ts";

type SourceRow = { id: string; content: string; content_hash: string };
type EnglishRow = { id: string; source_id: string; source_hash: string | null };

const PAGE_SIZE = 500;
const PREVIEW_COUNT = 3;
const args = process.argv.slice(2);
const write = args.includes("--yes");
const limitIndex = args.indexOf("--limit");
const limit = limitIndex >= 0 ? Number.parseInt(args[limitIndex + 1] ?? "", 10) : undefined;

function translationModels(): string[] {
  const primary = readEnv("TRANSLATE_MODEL") || readEnv("VITE_OLLAMA_CHAT_MODEL") || "glm-5.3-flash";
  return [...new Set([primary, "gpt-oss:20b"])];
}

async function fetchAll<T>(supabase: SupabaseClient, build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function translate(spanish: string, minGapMs: number): Promise<{ text: string; model: string }> {
  const problems: string[] = [];
  for (const model of translationModels()) {
    const started = Date.now();
    try {
      const raw = await ollamaChat(buildTranslationMessages(spanish), {
        model,
        think: /^gpt-oss/i.test(model) ? "low" : false,
        temperature: 0,
        maxTokens: 512,
        numCtx: 4096,
        timeoutMs: 85000,
      });
      const result = checkTranslation(spanish, raw);
      if (result.ok) return { text: result.text, model };
      problems.push(`${model}: ${result.reason}`);
    } catch (error) {
      if (error instanceof OllamaError && ["auth", "credits"].includes(error.kind)) throw error;
      problems.push(`${model}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      const wait = minGapMs - (Date.now() - started);
      if (wait > 0) await sleep(wait);
    }
  }
  throw new Error(problems.join(" | "));
}

async function main() {
  const supabase = createAdminClient();
  const chatUrl = resolveChatBaseUrl();
  // The site's proxy allows 30 chats per minute per IP: stay under it.
  const minGapMs = isOllamaCloud(chatUrl) ? 0 : 2500;

  const probe = await supabase.from("documents").select("lang, source_id, source_hash").limit(1);
  if (probe.error) {
    throw new Error(
      `La tabla documents no tiene las columnas de idioma (${probe.error.message}). ` +
        "Corre primero supabase/migrations/20261217_english_documents.sql en el SQL Editor de Supabase.",
    );
  }

  const sources = await fetchAll<SourceRow>(supabase, (from, to) =>
    supabase.from("documents").select("id, content, content_hash").eq("lang", "es").eq("doc_type", "page").order("id").range(from, to),
  );
  const english = await fetchAll<EnglishRow>(supabase, (from, to) =>
    supabase.from("documents").select("id, source_id, source_hash").eq("lang", "en").order("id").range(from, to),
  );
  const englishBySource = new Map(english.map((row) => [row.source_id, row]));

  const pending = sources.filter((row) => englishBySource.get(row.id)?.source_hash !== row.content_hash);
  const todo = write ? pending.slice(0, limit && limit > 0 ? limit : undefined) : pending.slice(0, PREVIEW_COUNT);

  console.log(
    `Fragmentos en español (sin directorio): ${sources.length} · ya traducidos: ${sources.length - pending.length} · pendientes: ${pending.length}`,
  );
  console.log(`Traducción: ${translationModels().join(" → ")} vía ${chatUrl} · embeddings: ${describeEmbedder()}`);
  if (!write) console.log(`\nVista previa de ${todo.length} fragmentos (no se guarda nada). Para guardar: npm run translate-docs -- --yes\n`);
  if (!todo.length) {
    console.log("✅ No hay nada que traducir.");
    return;
  }

  let stored = 0;
  const failed: string[] = [];

  for (const [index, row] of todo.entries()) {
    const label = `[${index + 1}/${todo.length}] ${row.id}`;
    let translation: { text: string; model: string };
    try {
      translation = await translate(row.content, minGapMs);
    } catch (error) {
      if (error instanceof OllamaError && ["auth", "credits"].includes(error.kind)) throw error;
      console.warn(`  ✖ ${label}: ${error instanceof Error ? error.message : String(error)}`);
      failed.push(row.id);
      continue;
    }

    if (!write) {
      console.log(`── ${label} (${translation.model})\nES: ${row.content}\nEN: ${translation.text}\n`);
      continue;
    }

    const embedding = await generateEmbedding(translation.text);
    const existing = englishBySource.get(row.id);
    const fields = { content: translation.text, embedding, source_hash: row.content_hash };
    const { error } = existing
      ? await supabase.from("documents").update(fields).eq("id", existing.id)
      : await supabase.from("documents").insert({ ...fields, lang: "en", source_id: row.id });

    if (error) {
      console.warn(`  ✖ ${label}: ${error.message}`);
      failed.push(row.id);
      continue;
    }
    stored++;
    if (stored % 10 === 0 || index === todo.length - 1) console.log(`  ${stored} guardados…`);
  }

  if (write) console.log(`\n✅ ${stored} fragmentos en inglés guardados.`);
  if (failed.length) {
    console.log(`⚠️  ${failed.length} no se pudieron traducir; vuelve a correr el comando para reintentar: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

runMain("translate-docs", main);
