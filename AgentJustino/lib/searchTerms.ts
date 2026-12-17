// Keyword helpers for retrieval (Step 4 of docs/rag-improvement-plan.md). Spanish by default;
// pass lang "en" for the English document rows (scripts/translateDocs.ts).
// The embedding model (all-minilm) is weak in Spanish, so keywords back it up:
//   - keywordTokens(): stopwords out, light stemming ("desparasitado" ≈ "desparasitados")
//   - expandQuery(): words people use → words the SENASICA documents use ("comida" → "alimento")
//   - keywordQuery(): the same, as a websearch_to_tsquery string for Postgres full-text search
//   - isDirectoryChunk()/wantsDirectory(): keep the vet directory out unless the question is about vets
//
import type { Lang } from "./language.ts";

// GLOSSARY rule: add an entry only for a real wording gap seen in user questions or the tuning
// questions, never for an eval question with "set": "holdout".

const STOPWORDS = new Set(
  (
    "a al algo algun alguna como con cual cuales cuando cuanto cuantos de del donde el ella en entre es esa ese esta este " +
    "estar estoy ser ha hay la las le les lo los mas me mi mis muy no nos o para pero por porque puede puedo que se si sin sobre " +
    "son su sus te tengo tiene tu tus un una uno unos y ya yo debe deben debo hacer hago necesito quiero voy vengo llevo " +
    // Generic to every document: they only add noise to keyword matching.
    "perro perros perrito mascota mascotas viajar viaje viajo mexico"
  ).split(" "),
);

const ENGLISH_STOPWORDS = new Set(
  (
    "a about all am an and any are as at be been but by can could do does did for from get got had has have how i if in " +
    "into is it its just me must my need needs of on or our should so some than that the their them then there these they " +
    "this to too was we were what when where which who will with would you your yours also want going take bring " +
    // Generic to every document.
    "dog dogs pet pets travel traveling travelling trip"
  ).split(" "),
);

const ENGLISH_SUFFIXES = ["ations", "ation", "ated", "ments", "ment", "ing", "ed"];

/** Light English stemmer: plurals and -ing/-ed/-ation families ("vaccines" ≈ "vaccinated" ≈ "vaccination"). */
export function stemEnglish(token: string): string {
  let value = token;
  if (value.endsWith("ies") && value.length > 4) value = `${value.slice(0, -3)}y`;
  else if (value.endsWith("s") && !value.endsWith("ss") && value.length > 3) value = value.slice(0, -1);
  for (const suffix of ENGLISH_SUFFIXES) {
    if (value.endsWith(suffix) && value.length - suffix.length >= 4) {
      value = value.slice(0, -suffix.length);
      break;
    }
  }
  return value.endsWith("e") && value.length > 4 ? value.slice(0, -1) : value;
}

/** Wording gaps: user word (accent-free, lowercase) → document words. */
const GLOSSARY: Array<[RegExp, string]> = [
  [/\b(comida|comer|croquetas?)\b/, "alimento"],
  [/\b(renuevo|renueva|renovar|renovarlo)\b/, "renovación"],
  [/\b(dura|durar|duracion)\b/, "vigencia"],
  [/\b(europa|asia|africa|oceania|sudamerica|centroamerica|extranjero)\b/, "otro país exportación"],
];

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");
}

const SUFFIXES = ["aciones", "acion", "iciones", "icion", "amientos", "amiento", "mente", "ados", "adas", "idos", "idas", "ado", "ada", "ido", "ida", "ar", "er", "ir", "es", "s", "a", "o", "e"];

/** Light Spanish stemmer: enough for plurals, gender and -ación/-ado families. */
export function stem(token: string): string {
  for (const suffix of SUFFIXES) {
    if (token.endsWith(suffix) && token.length - suffix.length >= 4) return token.slice(0, -suffix.length);
  }
  return token;
}

export function expandQuery(query: string, lang: Lang = "es"): string {
  if (lang === "en") return query;
  const normalized = normalizeText(query);
  const additions = GLOSSARY.filter(([pattern]) => pattern.test(normalized)).map(([, words]) => words);
  return additions.length ? `${query} ${additions.join(" ")}` : query;
}

export function keywordTokens(text: string, lang: Lang = "es"): string[] {
  const stopwords = lang === "en" ? ENGLISH_STOPWORDS : STOPWORDS;
  const stemmer = lang === "en" ? stemEnglish : stem;
  return normalizeText(text)
    .split(/\s+/)
    .filter((token) => token.length > 2 && !stopwords.has(token))
    .map(stemmer);
}

/** websearch_to_tsquery input: any keyword may match ("a or b or c"); Postgres does the stemming. */
export function keywordQuery(query: string, lang: Lang = "es"): string {
  const stopwords = lang === "en" ? ENGLISH_STOPWORDS : STOPWORDS;
  // Accents are kept: Postgres' Spanish stemmer expects real Spanish ("vacunación").
  const words = expandQuery(query, lang)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !stopwords.has(normalizeText(token).trim()));
  return [...new Set(words)].join(" or ");
}

/** A chunk of SENASICA's MVRA vet directory: names, municipalities, emails, phone numbers. */
export function isDirectoryChunk(content: string): boolean {
  if (/DIRECTORIO DE MVRA|ESTADO\s+MUNICIPIO\s+NOMBRE/i.test(content)) return true;
  const emails = (content.match(/@[a-z0-9-]+(\s*\.\s*[a-z]{2,})+/gi) ?? []).length;
  const words = content.split(/\s+/).filter((word) => /\p{L}{3,}/u.test(word));
  const upper = words.filter((word) => word === word.toUpperCase()).length;
  return emails >= 1 && words.length > 0 && upper / words.length > 0.35;
}

export function wantsDirectory(query: string): boolean {
  return /veterinari|\bvets?\b|mvra|directorio|directory|clinica|clinic|hospital|quien (puede|me) (expedir|firmar|emitir|hacer)|who (can|will) (issue|sign)/.test(
    normalizeText(query),
  );
}
