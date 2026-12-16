// English question → Spanish search terms.
// The SENASICA documents are Spanish and search is Spanish-only: full-text search uses Postgres'
// Spanish config and the keyword re-ranker uses a Spanish stemmer (lib/searchTerms.ts), so an
// English question like "Does my dog need a rabies vaccine?" matches nothing on keywords.
// This deterministic glossary adds the words SENASICA uses, with no network call and no model,
// so it also works when the answer model is down. Pure module: unit-tested in queryBridge.test.ts.
//
// Rule: add terms for general wording, never to fit one eval question; keep entries generic.

import { normalizeText } from "./searchTerms.ts";

/** English pattern (on lowercase, accent-free text) → Spanish document wording. Order = output order. */
const EN_TO_ES: Array<[RegExp, string]> = [
  // Directions and places first: they decide which SENASICA page applies.
  [/\b(into|enter\w*|entry|arriv\w*|coming to|bring\w* .*\bto) mexico\b|\bmexico (entry|arrival)\b/, "ingresar a México importación"],
  [/\b(to|into|enter\w*|entry) (the )?(us|usa|u s|united states|states|america)\b/, "viajar a Estados Unidos de América exportación"],
  [/\bfrom (the )?(us|usa|u s|united states|texas|california|arizona)\b/, "origen Estados Unidos ingresar a México"],
  [/\bfrom mexico\b/, "salir de México exportación"],
  [/\bmexico\b/, "México"],
  [/\b(us|usa|u s|united states|america)\b/, "Estados Unidos"],

  // Animals and travel.
  [/\b(dogs?|pupp(y|ies)|canines?|pups?)\b/, "perro"],
  [/\bpets?\b/, "mascota"],
  [/\b(fly\w*|flights?|plane|airlines?|by air)\b/, "avión vuelo aerolínea"],
  [/\bairports?\b/, "aeropuerto"],
  [/\b(drive|driving|car|by land|border|crossing|cross)\b/, "frontera cruce terrestre"],
  [/\bcustoms\b/, "aduana"],
  [/\b(inspect\w*|check\w*|review\w*)\b/, "inspección revisión física"],
  [/\b(return\w*|coming back|back home)\b/, "regresar retorno"],

  // Documents and procedures.
  [/\bhealth certificates?\b/, "certificado de salud"],
  [/\b(import certificates?|import permits?)\b/, "Certificado Zoosanitario para Importación"],
  [/\b(export certificates?|export permits?)\b/, "Certificado Zoosanitario para Exportación"],
  [/\b(zoosanitary|animal health)\b/, "zoosanitario"],
  [/\b(certificates?|certification)\b/, "certificado"],
  [/\b(documents?|paperwork|papers)\b/, "documentos"],
  [/\b(requirements?|required|need|needs|must)\b/, "requisitos"],
  [/\b(permits?|authoriz\w*)\b/, "permiso"],
  [/\b(procedures?|process|apply|application|steps)\b/, "trámite"],
  [/\b(imports?|importing)\b/, "importación"],
  [/\b(exports?|exporting)\b/, "exportación"],
  [/\b(offices?|appointments?|where (do|can) i)\b/, "oficina OISA cita"],
  [/\b(frequent travel\w*|travel\w* (often|frequently))\b/, "programa mascota viajero frecuente"],

  // Health.
  [/\brabies\b/, "rabia vacuna antirrábica"],
  [/\b(vaccin\w*|shots?|immuniz\w*)\b/, "vacuna vacunación"],
  [/\b(deworm\w*|parasit\w*|flea\w*|ticks?)\b/, "desparasitación parásitos ectoparásitos"],
  [/\bscrew ?worms?\b|\bmyiasis\b/, "gusano barrenador"],
  [/\bmicrochips?\b/, "microchip"],
  [/\bquarantine\b/, "cuarentena"],
  [/\b(sick|disease\w*|illness|healthy|health)\b/, "salud enfermedad"],
  [/\b(vets?|veterinar\w*)\b/, "médico veterinario"],
  [/\b(authorized vet\w*|accredited vet\w*|usda vet\w*|who can (sign|issue))\b/, "Médico Veterinario Responsable Autorizado MVRA"],

  // Time, age and money.
  [/\b(valid\w*|expir\w*|how long|last)\b/, "vigencia días"],
  [/\b(days?|before (the )?(trip|travel\w*|flight))\b/, "días antes"],
  [/\b(old|age|months?|young)\b/, "edad meses"],
  [/\b(cost|costs|fees?|price|pay\w*|how much)\b/, "costo pago derechos"],

  // Things in the luggage or crate.
  [/\b(food|kibble|treats?)\b/, "alimento"],
  [/\b(crates?|kennels?|carriers?|cages?)\b/, "transportadora jaula"],
  [/\b(beds?|bedding|blankets?|toys?|accessor\w*|leash\w*)\b/, "camas accesorios juguetes"],
  [/\b(medicin\w*|medication\w*|drugs?)\b/, "medicamentos"],
];

/** Common English words: when there are enough of them, the question is treated as English. */
const ENGLISH_HINTS = /\b(the|my|do|does|i|is|are|what|how|can|need|to|with|from|for|dog|dogs|puppy|into)\b/g;
const SPANISH_HINTS = /\b(el|la|los|las|mi|que|como|necesito|para|con|desde|perro|perrito|puedo|debo|de)\b/g;

/** Rough language check for one question: used when the UI language and the question differ. */
export function looksEnglish(query: string): boolean {
  const text = normalizeText(query);
  const english = text.match(ENGLISH_HINTS)?.length ?? 0;
  const spanish = text.match(SPANISH_HINTS)?.length ?? 0;
  return english >= 2 && english > spanish;
}

/** Spanish search terms for an English question ("" when nothing matched). */
export function spanishTermsFor(query: string): string {
  const text = normalizeText(query).replace(/\s+/g, " ");
  const terms = EN_TO_ES.filter(([pattern]) => pattern.test(text)).map(([, spanish]) => spanish);
  return [...new Set(terms.join(" ").split(" "))].join(" ");
}

/**
 * What search should look for: Spanish terms first (they carry the keyword match), then the
 * original question (the embedding model, all-MiniLM-L6-v2, was trained mostly on English).
 * Spanish questions pass through unchanged.
 */
export function bridgeQuery(query: string): string {
  if (!looksEnglish(query)) return query;
  const terms = spanishTermsFor(query);
  return terms ? `${terms} ${query}` : query;
}
