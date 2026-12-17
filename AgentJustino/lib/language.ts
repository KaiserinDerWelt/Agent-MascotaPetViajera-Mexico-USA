// Languages Justino answers in. Spanish is the original and the default everywhere
// (scripts, evals and the LoRA prompt format all assume it unless told otherwise).
// The SENASICA documents are Spanish, with English translations stored next to them
// (scripts/translateDocs.ts). English questions search the English rows first and fall back to
// the Spanish ones with bridged search terms (lib/queryBridge.ts).
// Pure module: no imports, unit-tested in language.test.ts.

export const LANGUAGES = ["es", "en"] as const;
export type Lang = (typeof LANGUAGES)[number];
export const DEFAULT_LANG: Lang = "es";

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/** "en-US" → "en", "es-MX" → "es", anything else → undefined. */
export function langFromLocale(locale: string | null | undefined): Lang | undefined {
  const base = (locale ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return isLang(base) ? base : undefined;
}

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");
}

/** Common function words. Topic words (perro, dog, México) are left out: they appear in both languages. */
const ENGLISH_WORDS = /\b(the|my|do|does|i|is|are|what|how|can|need|to|with|from|for|into|you|your|should|have|has|it|this|that|be|will|there|when|which|of|and|or|if|bring|take|must)\b/g;
const SPANISH_WORDS = /\b(el|la|los|las|mi|mis|que|como|necesito|para|con|desde|puedo|debo|de|del|en|es|un|una|y|o|si|tu|su|se|lo|le|por|cuando|cual|hay|tengo|tiene|son|esta|este|al|pero)\b/g;

/** Counts of English and Spanish function words in a text. */
export function languageSignals(text: string): { en: number; es: number } {
  const value = plain(text);
  let es = value.match(SPANISH_WORDS)?.length ?? 0;
  // ¿ ¡ ñ and accents only appear in Spanish here.
  if (/[¿¡ñáéíóú]/i.test(text)) es += 2;
  return { en: value.match(ENGLISH_WORDS)?.length ?? 0, es };
}

/**
 * The language a message is written in, or undefined when it is too short or mixed to tell
 * ("Hola", "CZI", "rabies?"). Needs two more function words of one language than the other.
 */
export function detectLang(text: string): Lang | undefined {
  const { en, es } = languageSignals(text);
  if (en >= 2 && en >= es + 2) return "en";
  if (es >= 2 && es >= en + 2) return "es";
  if (en >= 2 && es === 0) return "en";
  if (es >= 2 && en === 0) return "es";
  return undefined;
}

/**
 * Language of Justino's reply: the language the question is written in, so an English question
 * gets an English answer even with the switch on ES (and the reverse). When the question doesn't
 * say (short or mixed), the switch decides.
 */
export function replyLang(question: string, uiLang: Lang = DEFAULT_LANG): Lang {
  return detectLang(question) ?? uiLang;
}
