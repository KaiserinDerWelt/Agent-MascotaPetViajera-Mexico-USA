// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTranslationMessages, checkTranslation, factTokens } from "./translation.ts";

const SPANISH =
  "[Si viajas a Estados Unidos de América con tu perro · SENASICA, 2024] El certificado de salud tiene una vigencia de 10 días. Informes: atencion.ciudadana@senasica.gob.mx o https://www.gob.mx/senasica.";

test("facts are numbers, URLs and emails", () => {
  const facts = factTokens(SPANISH);
  for (const fact of ["2024", "10", "atencion.ciudadana@senasica.gob.mx", "https://www.gob.mx/senasica"]) {
    assert.ok(facts.includes(fact), fact);
  }
  assert.deepEqual(factTokens("costo de $1,500.00"), ["150000"]);
  assert.deepEqual(factTokens("15 de marzo de 2024"), factTokens("March 15, 2024"));
  assert.deepEqual(factTokens("al 800 987 9879"), ["800", "987", "9879"]);
});

test("a faithful translation is accepted", () => {
  const english =
    "[If you travel to the United States of America with your dog · SENASICA, 2024] The health certificate is valid for 10 days. Information: atencion.ciudadana@senasica.gob.mx or https://www.gob.mx/senasica.";
  assert.deepEqual(checkTranslation(SPANISH, english), { ok: true, text: english });
});

test("translations that drop facts, the label or text are rejected", () => {
  const changedNumber = checkTranslation(
    SPANISH,
    "[If you travel to the United States of America with your dog · SENASICA, 2024] The health certificate is valid for 30 days. Information: atencion.ciudadana@senasica.gob.mx or https://www.gob.mx/senasica.",
  );
  assert.equal(changedNumber.ok, false);
  assert.equal(checkTranslation(SPANISH, "The certificate is valid for 10 days.").ok, false);
  assert.equal(checkTranslation(SPANISH, "").ok, false);
});

test("thinking and a 'Translation:' prefix are removed", () => {
  const english =
    "<think>ok</think>Translation: [If you travel to the United States of America with your dog · SENASICA, 2024] The health certificate is valid for 10 days. Information: atencion.ciudadana@senasica.gob.mx or https://www.gob.mx/senasica.";
  const result = checkTranslation(SPANISH, english);
  assert.ok(result.ok && result.text.startsWith("[If you travel"));
});

test("the translation prompt keeps official names and facts", () => {
  const [system, user] = buildTranslationMessages(SPANISH);
  assert.match(system.content, /Keep every number/);
  assert.match(system.content, /Certificado Zoosanitario para Importación \(CZI/);
  assert.equal(user.content, SPANISH);
});
