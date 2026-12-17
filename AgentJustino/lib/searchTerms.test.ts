// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { keywordQuery, keywordTokens, stemEnglish, wantsDirectory } from "./searchTerms.ts";

test("English keywords drop stopwords and share stems", () => {
  assert.deepEqual(keywordTokens("Does my dog need a rabies vaccination?", "en"), [stemEnglish("rabies"), "vaccin"]);
  for (const family of [["vaccine", "vaccines", "vaccinated", "vaccination"], ["certificate", "certificates"], ["inspection", "inspections"]]) {
    assert.equal(new Set(family.map(stemEnglish)).size, 1, family.join(", "));
  }
});

test("English full-text query keeps the topic words only", () => {
  assert.equal(keywordQuery("What documents do I need to enter Mexico with my dog?", "en"), "documents or enter or mexico");
});

test("Spanish stays the default", () => {
  assert.ok(keywordTokens("¿Mi perro debe estar desparasitado?").includes("desparasit"));
  assert.match(keywordQuery("¿Qué comida puedo llevar?"), /alimento/);
});

test("questions about vets include the directory in both languages", () => {
  assert.equal(wantsDirectory("Which vet can issue the certificate?"), true);
  assert.equal(wantsDirectory("¿Qué veterinario puede expedir el certificado?"), true);
  assert.equal(wantsDirectory("Does my dog need a rabies vaccine?"), false);
});
