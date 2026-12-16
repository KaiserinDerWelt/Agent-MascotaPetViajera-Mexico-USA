// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { bridgeQuery, looksEnglish, spanishTermsFor } from "./queryBridge.ts";
import { keywordTokens, stem } from "./searchTerms.ts";

test("English questions are recognized, Spanish ones are not", () => {
  assert.equal(looksEnglish("What do I need to fly with my dog to Mexico?"), true);
  assert.equal(looksEnglish("Does my puppy need a rabies vaccine?"), true);
  assert.equal(looksEnglish("¿Qué necesito para viajar con mi perro a Estados Unidos?"), false);
  assert.equal(looksEnglish("Requisitos de SENASICA para importar un perro"), false);
});

test("Spanish questions pass through unchanged", () => {
  const question = "¿Mi perro necesita la vacuna de la rabia para cruzar la frontera?";
  assert.equal(bridgeQuery(question), question);
});

test("English questions gain the words SENASICA's Spanish pages use", () => {
  const cases: Array<[string, string[]]> = [
    ["Does my dog need a rabies vaccine to enter Mexico?", ["rabia", "vacuna", "ingresar", "importación"]],
    ["How long is the health certificate valid to enter the United States?", ["certificado", "salud", "vigencia", "Estados"]],
    ["Does my dog need a screwworm inspection to come from Texas?", ["gusano", "barrenador", "inspección"]],
    ["Can I bring dog food and a blanket in the crate?", ["alimento", "camas", "transportadora"]],
  ];
  for (const [question, expected] of cases) {
    const terms = spanishTermsFor(question).split(" ");
    for (const word of expected) assert.ok(terms.includes(word), `${question} → missing "${word}" in "${terms.join(" ")}"`);
  }
});

test("bridged queries keep the original question and match Spanish keywords", () => {
  const question = "Does a puppy need a rabies vaccine?";
  const bridged = bridgeQuery(question);
  assert.ok(bridged.endsWith(question));
  // The keyword re-ranker now sees Spanish stems it can match in the documents.
  assert.ok(keywordTokens(bridged).includes(stem("vacuna")));
  assert.ok(keywordTokens(bridged).includes(stem("rabia")));
});
