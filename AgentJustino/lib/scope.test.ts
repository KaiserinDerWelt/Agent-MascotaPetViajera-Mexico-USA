// Run with: npm test   (Node 22.6+ runs TypeScript directly)
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyQuery, detectDirection, scopeReply, SCOPE_REPLIES, SCOPE_REPLIES_EN, type HistoryTurn, type TravelDirection } from "./scope.ts";
import { buildChatMessages, SYSTEM_PROMPT, SYSTEM_PROMPT_EN } from "./prompt.ts";

const inScope = [
  "¿Qué necesito para llevar a mi perro de México a Estados Unidos?",
  "Voy a viajar con mi perrita a USA en avión, ¿qué documentos piden?",
  "¿Mi perro necesita la vacuna de la rabia para cruzar la frontera?",
  "Requisitos de SENASICA para importar un perro a México desde Texas",
  "¿Qué certificado pide SENASICA para regresar a México?",
  "Can I fly with my dog from the US to Mexico?",
  "Me voy a mudar a Estados Unidos con mi mascota, ¿qué trámites hago?",
  "¿Cuánto tiempo antes debe vacunarse mi cachorro para viajar a EEUU?",
];

const greetings = ["Hola", "hola!", "Buenos días", "Hola Justino", "¿Qué puedes hacer?", "Hi"];

const otherAnimals = [
  "¿Qué necesito para viajar con mi gato a Estados Unidos?",
  "Requisitos para llevar un perico de México a USA",
];

const otherCountries = [
  "¿Qué necesito para llevar a mi perro a Canadá?",
  "Quiero viajar a España con mi perrito",
];

const offTopic = [
  "¿Cuál es la capital de Francia?",
  "Dame una receta de pastel de chocolate",
  "¿Qué documentos necesito para viajar a Estados Unidos?", // no pet mentioned: visa-type question
  "Escríbeme un poema",
];

test("dog travel questions between Mexico and the USA are in scope", () => {
  for (const question of inScope) {
    assert.equal(classifyQuery(question).kind, "in_scope", question);
  }
});

test("greetings get the intro reply without calling any model", () => {
  for (const question of greetings) {
    const decision = classifyQuery(question);
    assert.equal(decision.kind, "greeting", question);
    assert.equal(scopeReply(decision), SCOPE_REPLIES.greeting);
  }
  assert.equal(classifyQuery("Muchas gracias").kind, "thanks");
});

test("other species are out of scope", () => {
  for (const question of otherAnimals) {
    assert.deepEqual(classifyQuery(question), { kind: "out_of_scope", reason: "other_animal" }, question);
  }
  // A question that also covers dogs stays in scope.
  assert.equal(classifyQuery("Viajo a USA con mi perro y mi gato, ¿qué piden para el perro?").kind, "in_scope");
});

test("other destinations are out of scope", () => {
  for (const question of otherCountries) {
    assert.deepEqual(classifyQuery(question), { kind: "out_of_scope", reason: "other_destination" }, question);
  }
});

test("unrelated questions are out of scope", () => {
  for (const question of offTopic) {
    assert.deepEqual(classifyQuery(question), { kind: "out_of_scope", reason: "off_topic" }, question);
  }
});

test("follow-ups inherit scope from the conversation", () => {
  const history: HistoryTurn[] = [
    { role: "user", content: "¿Qué necesito para llevar a mi perro de México a Estados Unidos?" },
    { role: "assistant", content: "Necesitas el certificado de vacunación antirrábica vigente..." },
  ];

  assert.deepEqual(classifyQuery("¿Y cuánto tiempo antes debo ponerle la vacuna?", history), { kind: "in_scope", followUp: true });
  assert.deepEqual(classifyQuery("¿cuánto cuesta?", history), { kind: "in_scope", followUp: true });
  // Without history the same short question is off-topic.
  assert.equal(classifyQuery("¿cuánto cuesta?").kind, "out_of_scope");
  // Changing to an off-topic subject is still rejected.
  assert.equal(classifyQuery("Dame una receta de pastel de chocolate", history).kind, "out_of_scope");
});

test("prompt keeps system rules first and context only in the last user turn", () => {
  const history: HistoryTurn[] = [
    { role: "user", content: "¿Qué piden para llevar a mi perro a USA?" },
    { role: "assistant", content: "Principalmente la vacuna antirrábica vigente." },
  ];
  const messages = buildChatMessages("[1] Texto de SENASICA", "¿Y el microchip?", history);

  assert.equal(messages[0].role, "system");
  assert.equal(messages[0].content, SYSTEM_PROMPT);
  assert.equal(messages.length, 4);
  assert.equal(messages.at(-1)?.role, "user");
  assert.match(messages.at(-1)?.content ?? "", /Información de referencia:\n\[1\] Texto de SENASICA\n\nPregunta: ¿Y el microchip\?/);
  assert.match(SYSTEM_PROMPT, /México.*Estados Unidos/);
});

// Regression (2026-11-12): answering Justino's greeting question was rejected as off-topic.
test("an answer to Justino's greeting question is in scope, with the trip direction", () => {
  const history: HistoryTurn[] = [
    { role: "user", content: "hola" },
    { role: "assistant", content: SCOPE_REPLIES.greeting },
  ];
  const cases: Array<[string, TravelDirection]> = [
    ["de México a Estados Unidos", "mx_to_us"],
    ["De México a USA", "mx_to_us"],
    ["a Estados Unidos", "mx_to_us"],
    ["a Estados Unidos desde Guadalajara", "mx_to_us"],
    ["de Estados Unidos a México", "us_to_mx"],
    ["vengo de Estados Unidos", "us_to_mx"],
    ["Vamos de Texas a Monterrey", "us_to_mx"],
    ["a México", "us_to_mx"],
  ];
  for (const [reply, direction] of cases) {
    assert.deepEqual(classifyQuery(reply, history), { kind: "in_scope", followUp: true, direction }, reply);
  }
});

test("a bare direction without Justino's question stays out of scope", () => {
  assert.equal(classifyQuery("de México a Estados Unidos", []).kind, "out_of_scope");
});

// ---------------------------------------------------------------------------
// English version
// ---------------------------------------------------------------------------

test("English dog travel questions are in scope", () => {
  for (const question of [
    "What documents do I need to bring my dog into Mexico?",
    "I'm driving from Texas to Mexico with my dog, what paperwork do I need?",
    "Does my puppy need a rabies vaccine to enter the United States?",
    "Do I need a health certificate for my pet to fly to the US?",
  ]) {
    assert.equal(classifyQuery(question).kind, "in_scope", question);
  }
  assert.deepEqual(classifyQuery("Can I take my cat to Mexico?"), { kind: "out_of_scope", reason: "other_animal" });
  assert.deepEqual(classifyQuery("I want to fly to Canada with my dog"), { kind: "out_of_scope", reason: "other_destination" });
  assert.equal(classifyQuery("What documents do I need to travel to the US?").kind, "out_of_scope"); // visa-type
  assert.equal(classifyQuery("Can I travel to the US with a tourist visa?").kind, "out_of_scope"); // "can" is not "can" (dog)
});

test("English greetings, thanks and directions", () => {
  for (const greeting of ["Hello there", "Good morning", "Who are you?", "How can you help me?"]) {
    assert.equal(classifyQuery(greeting).kind, "greeting", greeting);
  }
  assert.equal(classifyQuery("Thanks a lot").kind, "thanks");
  assert.equal(detectDirection("from Mexico to the US"), "mx_to_us");
  assert.equal(detectDirection("into Mexico from Texas"), "us_to_mx");
  const afterGreeting: HistoryTurn[] = [{ role: "assistant", content: SCOPE_REPLIES_EN.greeting }];
  assert.deepEqual(classifyQuery("from the US to Mexico", afterGreeting), { kind: "in_scope", followUp: true, direction: "us_to_mx" });
});

test("fixed replies follow the chosen language", () => {
  const greeting = classifyQuery("Hi");
  assert.equal(scopeReply(greeting), SCOPE_REPLIES.greeting);
  assert.equal(scopeReply(greeting, "en"), SCOPE_REPLIES_EN.greeting);
  assert.equal(scopeReply({ kind: "out_of_scope", reason: "other_animal" }, "en"), SCOPE_REPLIES_EN.other_animal);
  assert.deepEqual(Object.keys(SCOPE_REPLIES_EN).sort(), Object.keys(SCOPE_REPLIES).sort());
});

test("the English prompt answers in English from Spanish references", () => {
  const messages = buildChatMessages("[1] texto en español", "Does my dog need a rabies vaccine?", [], "en");
  assert.equal(messages[0].content, SYSTEM_PROMPT_EN);
  assert.match(SYSTEM_PROMPT_EN, /Answer in English/);
  assert.match(SYSTEM_PROMPT_EN, /translate it faithfully/);
  for (const reply of [SCOPE_REPLIES_EN.other_animal, SCOPE_REPLIES_EN.other_destination, SCOPE_REPLIES_EN.off_topic]) {
    assert.ok(SYSTEM_PROMPT_EN.includes(reply));
  }
  assert.match(messages.at(-1)!.content, /^Reference information \(in Spanish\):/);
  assert.match(messages.at(-1)!.content, /Answer in English\.$/);
  // Spanish stays the default, so the LoRA prompt format is unchanged.
  assert.equal(buildChatMessages("ctx", "pregunta")[0].content, SYSTEM_PROMPT);
});
