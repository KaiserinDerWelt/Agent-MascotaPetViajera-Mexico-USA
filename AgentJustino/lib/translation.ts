// Spanish SENASICA chunk → English chunk, for the English document rows (scripts/translateDocs.ts).
// English questions search these rows: all-MiniLM-L6-v2 was trained mostly on English and Postgres'
// English full-text search understands English wording, so English retrieval no longer depends on
// the glossary in lib/queryBridge.ts. Pure module: unit-tested in translation.test.ts.

import type { ChatMessage } from "./prompt.ts";

export const TRANSLATION_SYSTEM_PROMPT = [
  "You translate official Mexican government text (SENASICA, animal health) from Spanish to English.",
  "Rules:",
  "- Translate everything faithfully and completely. Do not summarize, add, explain or drop anything.",
  "- Keep every number, date, deadline, amount, URL, email address and phone number exactly as written.",
  "- Keep official names in Spanish and add the English meaning in parentheses the first time, e.g. \"Certificado Zoosanitario para Importación (CZI, zoosanitary import certificate)\", \"Oficina de Inspección de Sanidad Agropecuaria (OISA, agricultural health inspection office)\", \"Médico Veterinario Responsable Autorizado (MVRA, authorized responsible veterinarian)\".",
  "- Keep acronyms as they are (SENASICA, OISA, CZI, MVRA, CDC, USDA, APHIS, GBG).",
  "- If the text starts with a label in square brackets, translate the label and keep the brackets.",
  "- Reply with the translation only: no notes, no quotes, no headings.",
].join("\n");

export function buildTranslationMessages(spanish: string): ChatMessage[] {
  return [
    { role: "system", content: TRANSLATION_SYSTEM_PROMPT },
    { role: "user", content: spanish.trim() },
  ];
}

/** Numbers, URLs and emails: the facts a translation must carry over unchanged. */
export function factTokens(text: string): string[] {
  const urls = text.match(/https?:\/\/[^\s)\]]+|www\.[^\s)\]]+/gi) ?? [];
  const emails = text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? [];
  const withoutLinks = text.replace(/https?:\/\/[^\s)\]]+|www\.[^\s)\]]+|[\w.+-]+@[\w-]+(\.[\w-]+)+/gi, " ");
  // "1,500" / "1.500" → "1500"; "10-day" → "10"; "15, 2024" stays two numbers.
  const numbers = (withoutLinks.match(/\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g) ?? []).map((value) => value.replace(/[.,]/g, ""));
  return [...urls.map((url) => url.replace(/[.,;:]+$/, "").toLowerCase()), ...emails.map((email) => email.toLowerCase()), ...numbers];
}

/** Model output → translation text, or an error saying why it can't be stored. */
export function checkTranslation(spanish: string, english: string): { ok: true; text: string } | { ok: false; reason: string } {
  const text = english
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^\s*(translation|english)\s*:\s*/i, "")
    .trim();

  if (!text) return { ok: false, reason: "respuesta vacía" };
  if (text.length < spanish.length * 0.5 || text.length > spanish.length * 1.8) {
    return { ok: false, reason: `largo sospechoso (${text.length} vs ${spanish.length} caracteres)` };
  }
  if (spanish.trimStart().startsWith("[") && !text.startsWith("[")) {
    return { ok: false, reason: "perdió la etiqueta [Título · SENASICA]" };
  }

  const missing = [...new Set(factTokens(spanish))].filter((fact) => !factTokens(text).includes(fact));
  if (missing.length) return { ok: false, reason: `faltan datos: ${missing.slice(0, 5).join(", ")}` };

  return { ok: true, text };
}
