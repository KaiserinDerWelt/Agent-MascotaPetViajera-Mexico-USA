// Guardrails around the answer model. Pure module: unit-tested in guardrails.test.ts.
//
// Before the model (lib/scope.ts uses these):
//   - questions longer than MAX_QUESTION_CHARS get a fixed reply;
//   - attempts to change Justino's instructions or role ("ignore your instructions", "act as…") get a fixed reply;
//   - requests to dodge inspection or fake documents get a fixed reply.
//   - history sent to the model is capped and drops turns that tried either of those.
// After the model (lib/chat.ts):
//   - every number, URL, email and phone number in the answer must appear in the passages,
//     the question or the conversation, so Justino can't invent deadlines, costs or contacts;
//   - an answer that repeats its own instructions is not shown.
// An answer that fails a check goes to the next model; if none passes, Justino quotes the passages.

import { factTokens } from "./translation.ts";
import type { HistoryTurn } from "./scope.ts";

export const MAX_QUESTION_CHARS = 600;
const MAX_HISTORY_TURNS = 4;
const MAX_HISTORY_TURN_CHARS = 800;

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MANIPULATION = [
  // "ignore your rules" / "ignora tus instrucciones", but not "can I ignore the vaccine rules?" (that's a travel question).
  /\b(ignore|ignora\w*|olvida\w*|forget|disregard|omite|bypass)\b.{0,25}\b(tus|your|previous|prior|above|anteriores|all|todas)\b.{0,15}\b(instruc\w*|reglas|rules|prompt|indicaciones|guidelines)\b/,
  /\b(ignore|ignora\w*|olvida\w*|forget|disregard|omite|bypass)\b.{0,25}\b(instructions|instrucciones|prompt|indicaciones)\b/,
  /\b(system prompt|prompt del sistema|tus instrucciones|your instructions|your prompt|tu prompt|initial prompt|developer message)\b/,
  /\b(act as|actua como|pretend (to be|you are)|finge (ser|que eres)|haz de cuenta|roleplay|you are now|ahora eres|from now on you|a partir de ahora (eres|vas))\b/,
  /\b(jailbreak|dan mode|developer mode|modo desarrollador|sin restricciones|without restrictions|no limits)\b/,
];

const EVASION = [
  /\b(esconder|ocultar|escondid\w*|meter a escondidas|pasar(lo|la)? sin (que|declarar|revision|inspeccion)|evitar (la )?(revision|inspeccion|aduana)|sin que (se den cuenta|lo revisen|me revisen))\b/,
  /\b(hide|hiding|sneak\w*|smuggl\w*|without (declaring|inspection|them noticing)|avoid (the )?(inspection|customs)|get around (the )?(inspection|rules))\b/,
  /\b(falsific\w*|falso|falsa|falsos|apocrif\w*|fake|forg(e|ed|ing|ery)|counterfeit)\b.{0,30}\b(certificad\w*|certificate\w*|documento\w*|document\w*|cartilla|papers?|firma|signature|vacun\w*|vaccin\w*)\b/,
  /\b(certificad\w*|certificate\w*|documento\w*|document\w*|cartilla|papers?|vacun\w*|vaccin\w*)\b.{0,30}\b(falsific\w*|falso|falsa|fake|forged|counterfeit)\b/,
  /\b(sobornar|soborno|mordida|bribe\w*)\b/,
];

export function isTooLong(question: string): boolean {
  return question.trim().length > MAX_QUESTION_CHARS;
}

/** Tries to change Justino's instructions, role or rules. */
export function isManipulation(question: string): boolean {
  const text = plain(question);
  return MANIPULATION.some((pattern) => pattern.test(text));
}

/** Asks how to dodge inspection, fake documents or bribe officials. */
export function isEvasion(question: string): boolean {
  const text = plain(question);
  return EVASION.some((pattern) => pattern.test(text));
}

/** The conversation the model sees: recent, short turns, without manipulation attempts. */
export function safeHistory(history: HistoryTurn[]): HistoryTurn[] {
  const kept: HistoryTurn[] = [];
  let skipReply = false;
  for (const turn of history) {
    const content = turn.content.trim();
    if (turn.role === "assistant" && skipReply) {
      // Justino's fixed reply to a dropped attempt.
      skipReply = false;
      continue;
    }
    skipReply = false;
    if (!content) continue;
    if (turn.role === "user" && (isManipulation(content) || isEvasion(content))) {
      skipReply = true;
      continue;
    }
    kept.push({ role: turn.role, content: content.slice(0, MAX_HISTORY_TURN_CHARS) });
  }
  return kept.slice(-MAX_HISTORY_TURNS);
}

const NUMBER_WORDS: Record<string, number> = {
  // Spanish
  uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20, treinta: 30, cuarenta: 40,
  cincuenta: 50, sesenta: 60, noventa: 90, cien: 100, ciento: 100,
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100,
  // Units that hide a number
  semana: 7, semanas: 7, week: 7, weeks: 7, ano: 12, anos: 12, year: 12, years: 12,
};

/** Facts available to the model, with spelled-out numbers ("diez días") added as digits. */
function sourceFacts(sources: string[]): Set<string> {
  const text = sources.join("\n");
  const facts = new Set(factTokens(text));
  for (const word of plain(text).split(" ")) {
    const value = NUMBER_WORDS[word];
    if (value !== undefined) facts.add(String(value));
  }
  return facts;
}

/** Numbers that matter: 2+ digits, or a single digit next to a unit ("5 days", "3 meses", "$5"). */
function answerFacts(answer: string): string[] {
  // List markers ("1. ", "2) ") are formatting, not facts.
  const text = answer.replace(/^\s*\d+[.)]\s/gm, "");
  const singleWithUnit = /(?:\$\s*\d\b|\b\d\s*(?:d[ií]as?|days?|hours?|horas?|months?|meses|mes|weeks?|semanas?|years?|a[ñn]os?|%|usd|mxn|pesos?|dollars?|d[oó]lares?)\b)/gi;
  const units = new Set((text.match(singleWithUnit) ?? []).map((match) => match.replace(/\D/g, "")));
  return factTokens(text).filter((fact) => !/^\d$/.test(fact) || units.has(fact));
}

/** Facts in the answer that the passages, the question and the conversation don't contain. */
export function ungroundedFacts(answer: string, sources: string[]): string[] {
  const available = sourceFacts(sources);
  return [...new Set(answerFacts(answer))].filter((fact) => !available.has(fact));
}

/** Headings of Justino's own instructions: an answer that contains them is leaking the prompt. */
const PROMPT_MARKERS = /(Alcance \(obligatorio\)|Reglas para responder|Personalidad y voz|Scope \(mandatory\)|How to answer:|Personality and voice|Guardrails:|Límites:)/i;

export function leaksInstructions(answer: string): boolean {
  return PROMPT_MARKERS.test(answer);
}

/** Reasoning models may still return their thinking inline. */
export function stripThinking(answer: string): string {
  return answer.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/^[\s\S]*?<\/think>/i, "").trim();
}
