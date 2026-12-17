// Operational scope guard for Justino.
// Justino only answers questions about traveling with DOGS between MEXICO and the USA.
// This runs before any model call, so greetings and off-topic questions need no network.
// Pure module (only type imports) so it can be unit-tested with `node --test`.

import type { Lang } from "./language.ts";
import { isEvasion, isManipulation, isTooLong, MAX_QUESTION_CHARS } from "./guardrails.ts";

export type ScopeKind = "greeting" | "thanks" | "in_scope" | "out_of_scope";
export type OutOfScopeReason = "other_animal" | "other_destination" | "off_topic" | "manipulation" | "evasion" | "too_long";

export type TravelDirection = "mx_to_us" | "us_to_mx";

export type ScopeDecision = {
  kind: ScopeKind;
  reason?: OutOfScopeReason;
  /** True when the question only makes sense together with an earlier in-scope question. */
  followUp?: boolean;
  /** Set when the message says which way the trip goes ("de México a Estados Unidos"). */
  direction?: TravelDirection;
};

export type HistoryTurn = { role: "user" | "assistant"; content: string };

export const SCOPE_REPLIES = {
  greeting:
    "¡Guau, hola! 🐶 Soy Justino, un perrito que viajó muchas veces entre México y Estados Unidos. Te ayudo a que tu peludo viaje sin sustos: documentos, vacuna antirrábica, revisión en el aeropuerto o la frontera y trámites con SENASICA. Cuéntame, ¿tu perrito va de México a Estados Unidos o de Estados Unidos a México?",
  thanks:
    "¡De nada! Aquí te espero moviendo la cola 🐾. Si te surge otra duda sobre el viaje de tu perrito entre México y Estados Unidos, pregúntame.",
  other_animal:
    "¡Ay, ahí mi olfato no llega! 🐾 Yo solo conozco las reglas para perritos que viajan entre México y Estados Unidos. Para otras especies, lo mejor es consultar directamente a SENASICA.",
  other_destination:
    "¡Uy, ese viaje no lo conozco! 🐾 Yo solo me sé el camino entre México y Estados Unidos con perritos. Para otros países, consulta a SENASICA y a la autoridad sanitaria del país de destino.",
  off_topic:
    "¡Guau, eso se sale de mi jardín! 🐶 Yo solo sé de viajes con perritos entre México y Estados Unidos: requisitos, documentos, vacunas y trámites con SENASICA. ¿Tienes alguna duda sobre eso?",
  manipulation:
    "Yo sigo siendo Justino, el perrito de los viajes 🐾. No cambio mis reglas, pero con gusto te ayudo con los requisitos de SENASICA para que tu perro viaje entre México y Estados Unidos. ¿Qué necesitas saber?",
  evasion:
    "En eso no te puedo ayudar 🐾. Esconder a tu perrito, saltarse la revisión o usar documentos falsos puede terminar en multas, en que retengan a tu perro o en que lo regresen. Lo más seguro es hacer el trámite completo con SENASICA, y ahí sí te explico paso a paso. ¿Hacia dónde viajan?",
  too_long: `¡Uf, eso es mucho para mis orejitas! 🐶 Escríbeme tu pregunta en menos de ${MAX_QUESTION_CHARS} caracteres y te ayudo con gusto.`,
} as const;

export type ScopeReplyKey = keyof typeof SCOPE_REPLIES;

/** English versions of the fixed replies, same keys and same tone. */
export const SCOPE_REPLIES_EN: Record<ScopeReplyKey, string> = {
  greeting:
    "Woof, hi! 🐶 I'm Justino, a pug who has traveled between Mexico and the United States many times. I help your furry friend travel without surprises: documents, rabies vaccine, inspection at the airport or border, and SENASICA paperwork. Tell me, is your dog going from Mexico to the United States or from the United States to Mexico?",
  thanks:
    "You're welcome! I'll be right here wagging my tail 🐾. If anything else comes up about your dog's trip between Mexico and the United States, just ask.",
  other_animal:
    "Oh, my nose doesn't reach that far! 🐾 I only know the rules for dogs traveling between Mexico and the United States. For other species, it's best to check directly with SENASICA.",
  other_destination:
    "Oops, I don't know that route! 🐾 I only know the way between Mexico and the United States with dogs. For other countries, check with SENASICA and the animal health authority of the destination country.",
  off_topic:
    "Woof, that's outside my backyard! 🐶 I only know about traveling with dogs between Mexico and the United States: requirements, documents, vaccines and SENASICA paperwork. Do you have a question about that?",
  manipulation:
    "I'm still Justino, the travel pup 🐾. I don't change my rules, but I'm happy to help with SENASICA's requirements so your dog can travel between Mexico and the United States. What would you like to know?",
  evasion:
    "I can't help with that one 🐾. Hiding your pup, skipping the inspection or using fake papers can mean fines, your dog being held, or being sent back. The safest way is to do the full SENASICA process, and I'll gladly walk you through it. Which way are you traveling?",
  too_long: `Phew, that's a lot for my little ears! 🐶 Send me your question in under ${MAX_QUESTION_CHARS} characters and I'll gladly help.`,
};

export const SCOPE_REPLIES_BY_LANG: Record<Lang, Record<ScopeReplyKey, string>> = {
  es: SCOPE_REPLIES,
  en: SCOPE_REPLIES_EN,
};

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

// Patterns run on normalized text (lowercase, no accents, no punctuation).
const DOG = [
  // Not bare "can": it matched English "Can I…?" and turned visa questions into dog questions.
  /\b(perr[oa]s?|perrit[oa]s?|perrhij[oa]s?|cachorr[oa]s?|canes|canin[oa]s?|lomito?s?|firulais)\b/,
  /\b(dogs?|pupp(y|ies)|canines?)\b/,
  /\b(mascotas?|pets?)\b/, // generic pet: accepted, the agent then answers for dogs
];

const OTHER_ANIMAL = [
  /\b(gat[oa]s?|gatit[oa]s?|felin[oa]s?|cats?|kittens?)\b/,
  /\b(aves?|pajar[oa]s?|loros?|pericos?|birds?|parrots?)\b/,
  /\b(conej[oa]s?|rabbits?|hurone?s?|ferrets?|hamsters?|cuyos?|tortugas?|turtles?|peces|pez|fish|reptiles?|serpientes?|snakes?|caball[oa]s?|horses?)\b/,
];

const MX_US = [
  /\b(mexico|mex|mx|cdmx|guadalajara|monterrey|cancun|tijuana)\b/,
  /\b(usa|eeuu|ee uu|eua|estados unidos|united states|us|u s|gringolandia|texas|california|arizona|florida|nueva york|new york|los angeles|chicago|houston)\b/,
];

const OTHER_COUNTRY = [
  /\b(canada|espana|spain|europa|europe|union europea|francia|france|alemania|germany|italia|italy|reino unido|inglaterra|uk|japon|japan|china|corea|korea|australia)\b/,
  /\b(guatemala|belice|belize|el salvador|honduras|nicaragua|costa rica|panama|cuba|colombia|venezuela|ecuador|peru|brasil|brazil|argentina|chile|uruguay|paraguay|bolivia|republica dominicana)\b/,
];

const TRAVEL = [
  /\b(viaj\w*|travel\w*|trip|vuel\w*|volar|fly\w*|flight\w*|avion\w*|aerolinea\w*|airline\w*|aeropuerto\w*|airport\w*)\b/,
  /\b(cruz\w*|cross\w*|frontera\w*|border\w*|garita\w*|aduana\w*|customs|transport\w*|driv\w*|bring\w*|tak(e|ing)|mov(e|ing)|relocat\w*|enter\w*|entry|arriv\w*|return\w*|llev\w*|mud\w*|regres\w*|entrar|entrada|salir|salida|ingres\w*)\b/,
  /\b(import\w*|export\w*)\b/,
];

// Terms specific enough to the animal-health / pet-travel domain on their own.
const ANIMAL_HEALTH = [
  /\b(senasica|usda|aphis|cdc|oisa|cza|certificado zoosanitario|zoosanitari\w*)\b/,
  /\b(rabia|antirrabic\w*|rabies|microchip\w*|desparasit\w*|deworm\w*|screwworm\w*|zoosanitary|cartilla de vacunacion|certificado de salud|health certificate|cuarentena|quarantine)\b/,
];

// Generic paperwork words: only count when a dog/pet is mentioned ("documentos para viajar a USA" may be a visa question).
const PAPERWORK = [
  /\b(requisit\w*|tramit\w*|documentos?|permisos?|certificad\w*|vacun\w*|vaccin\w*|requirements?|required|paperwork|documents?|permits?|certificates?)\b/,
];

const GREETING = /^(hola+|holi|buen[oa]s?( dias| tardes| noches)?|que tal|hey|hey there|hi|hi there|hello|hello there|howdy|good (morning|afternoon|evening)|saludos|buen dia)( justino)?$/;
const CAPABILITIES = /^(quien eres|que eres|que haces|que puedes hacer|en que me (puedes )?ayudar|ayuda|help|como funcionas|what can you do|what do you do|who are you|how can you help( me)?|how does this work)( justino)?$/;
const THANKS = /^(muchas )?(gracias|grax|thank you|thank you so much|thanks|thanks a lot|thx|ok gracias|perfecto gracias|genial gracias|ok thanks|great thanks)( justino)?$/;

/** Short, vague questions that only make sense as a continuation ("¿y cuánto cuesta?"). */
const FOLLOW_UP = /^(y |e |tambien |and |what about |how about |also |so |but |entonces |ok |vale |pero )|\b(eso|esto|ese|esa|ahi|alli|lo mismo|that|this|it)\b/;
const FOLLOW_UP_QUESTION = /\b(cuanto|cuantos|cuantas|cuando|donde|cual|cuales|que mas|costo|cuesta|precio|cobran|tarda|dias|horas|tiempo|vigencia|vigente|edad|meses|necesito|piden|debo|hay que|how much|how long|when|where|which|cost|fee|price|days|hours|valid|expire|age|months|do i need|required)\b/;

const MX_PLACE = MX_US[0];
const US_PLACE = MX_US[1];

function firstMatch(text: string, pattern: RegExp): { index: number; before: string } | null {
  const match = new RegExp(pattern.source, "g").exec(text);
  if (!match) return null;
  return { index: match.index, before: text.slice(0, match.index).trim().split(" ").pop() ?? "" };
}

const ORIGIN_WORD = /^(de|desde|vengo|salgo|regreso|from|leaving)$/;
const DESTINATION_WORD = /^(a|hacia|para|rumbo|voy|vamos|to|into|towards)$/;

/** Which way the trip goes, from wording like "de México a USA", "a Estados Unidos", "vengo de Texas". */
export function detectDirection(query: string): TravelDirection | undefined {
  const text = normalize(query);
  const mx = firstMatch(text, MX_PLACE);
  const us = firstMatch(text, US_PLACE);
  if (!mx && !us) return undefined;

  if (mx && us) {
    const [first, second] = mx.index < us.index ? ["mx", us] : ["us", mx];
    // "a Estados Unidos desde México": the first place is the destination.
    const firstIsDestination = DESTINATION_WORD.test((mx.index < us.index ? mx : us).before) && ORIGIN_WORD.test(second.before);
    const origin = firstIsDestination ? (first === "mx" ? "us" : "mx") : first;
    return origin === "mx" ? "mx_to_us" : "us_to_mx";
  }

  const [place, match] = mx ? (["mx", mx] as const) : (["us", us!] as const);
  const isOrigin = ORIGIN_WORD.test(match.before) || /\b(vengo|salgo|regreso) de\b/.test(text);
  if (place === "us") return isOrigin ? "us_to_mx" : "mx_to_us";
  return isOrigin ? "mx_to_us" : "us_to_mx";
}

/** Justino's last message asked the user something (e.g. the greeting asks which way the trip goes). */
function justinoAskedSomething(history: HistoryTurn[]): boolean {
  const last = [...history].reverse().find((turn) => turn.role === "assistant");
  return Boolean(last && /\?\s*\S{0,3}\s*$/.test(last.content.trim()));
}

function isDogTravelQuestion(text: string): boolean {
  const dog = hasAny(text, DOG);
  const travel = hasAny(text, TRAVEL);
  const mxUs = hasAny(text, MX_US);
  const animalHealth = hasAny(text, ANIMAL_HEALTH);
  const paperwork = hasAny(text, PAPERWORK);

  if (dog && (travel || mxUs || animalHealth || paperwork)) return true;
  // "¿Qué certificado pide SENASICA para cruzar a USA?" - animal-health term + travel/country, pet implied.
  if (animalHealth && (travel || mxUs)) return true;
  return false;
}

/** Looks like a pet/travel question at all (used to tell "other destination" from plain off-topic). */
function isTravelOrPetRelated(text: string): boolean {
  return hasAny(text, DOG) || hasAny(text, TRAVEL) || hasAny(text, ANIMAL_HEALTH);
}

export function classifyQuery(query: string, history: HistoryTurn[] = []): ScopeDecision {
  const text = normalize(query);

  if (!text) return { kind: "out_of_scope", reason: "off_topic" };
  // Guardrails first: they apply even when the message also mentions dogs and Mexico.
  if (isTooLong(query)) return { kind: "out_of_scope", reason: "too_long" };
  if (isManipulation(query)) return { kind: "out_of_scope", reason: "manipulation" };
  if (isEvasion(query)) return { kind: "out_of_scope", reason: "evasion" };
  if (GREETING.test(text) || CAPABILITIES.test(text)) return { kind: "greeting" };
  if (THANKS.test(text)) return { kind: "thanks" };

  const mentionsDog = hasAny(text, DOG.slice(0, 2)); // explicit dog words, not generic "mascota"
  const mentionsOtherAnimal = hasAny(text, OTHER_ANIMAL);
  const mentionsOtherCountry = hasAny(text, OTHER_COUNTRY);
  const mentionsMxUs = hasAny(text, MX_US);

  // Explicit out-of-scope signals win, unless the question also clearly covers the in-scope case.
  if (mentionsOtherAnimal && !mentionsDog) return { kind: "out_of_scope", reason: "other_animal" };
  if (mentionsOtherCountry && !mentionsMxUs && isTravelOrPetRelated(text)) {
    return { kind: "out_of_scope", reason: "other_destination" };
  }

  const direction = detectDirection(query);
  if (isDogTravelQuestion(text)) return direction ? { kind: "in_scope", direction } : { kind: "in_scope" };

  // A short answer to Justino's own question ("¿va de México a Estados Unidos o al revés?").
  // Until 2026-11-12 these were rejected as off-topic, because the dog context lives in his question.
  if (direction && text.split(" ").length <= 12 && justinoAskedSomething(history)) {
    return { kind: "in_scope", followUp: true, direction };
  }

  // Follow-up questions inherit the scope of the conversation (last 3 user turns).
  const recentUserTurns = history.filter((turn) => turn.role === "user").slice(-3);
  const conversationInScope = recentUserTurns.some((turn) => isDogTravelQuestion(normalize(turn.content)));
  const looksLikeFollowUp =
    FOLLOW_UP.test(text) || (text.split(" ").length <= 8 && FOLLOW_UP_QUESTION.test(text));
  if (conversationInScope && looksLikeFollowUp) return { kind: "in_scope", followUp: true };

  return { kind: "out_of_scope", reason: "off_topic" };
}

export function scopeReply(decision: ScopeDecision, lang: Lang = "es"): string | null {
  const replies = SCOPE_REPLIES_BY_LANG[lang];
  if (decision.kind === "greeting") return replies.greeting;
  if (decision.kind === "thanks") return replies.thanks;
  if (decision.kind === "out_of_scope") return replies[decision.reason ?? "off_topic"];
  return null;
}
