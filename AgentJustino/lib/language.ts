// Languages Justino answers in. Spanish is the original and the default everywhere
// (scripts, evals and the LoRA prompt format all assume it unless told otherwise).
// The SENASICA documents stay in Spanish: English questions are bridged to Spanish search terms
// (lib/queryBridge.ts) and the model is asked to answer in English (lib/prompt.ts).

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
