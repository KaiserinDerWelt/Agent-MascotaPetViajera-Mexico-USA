// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { detectLang, replyLang } from "./language.ts";

test("questions are recognized as English or Spanish", () => {
  assert.equal(detectLang("What do I need to fly with my dog to Mexico?"), "en");
  assert.equal(detectLang("Does my puppy need a rabies vaccine?"), "en");
  assert.equal(detectLang("¿Qué necesito para viajar con mi perro a Estados Unidos?"), "es");
  assert.equal(detectLang("Requisitos de SENASICA para importar un perro"), "es");
  assert.equal(detectLang("¿Cuánto dura el certificado?"), "es");
});

test("short or mixed messages don't decide the language", () => {
  assert.equal(detectLang("Hola"), undefined);
  assert.equal(detectLang("CZI"), undefined);
  assert.equal(detectLang("rabies?"), undefined);
});

test("the reply follows the question, and the switch when the question can't tell", () => {
  assert.equal(replyLang("Does my dog need a rabies vaccine to enter Mexico?", "es"), "en");
  assert.equal(replyLang("¿Mi perro necesita vacuna antirrábica para entrar a México?", "en"), "es");
  assert.equal(replyLang("CZI", "en"), "en");
  assert.equal(replyLang("CZI", "es"), "es");
});

test("a model answer in Spanish is caught when English was asked for", () => {
  const spanish = "¡Guau! Para viajar con tu perrito a Estados Unidos necesitas un certificado de salud expedido por un médico veterinario con cédula profesional.";
  const english = "Woof! To travel with your pup to the United States, you need a health certificate issued by a licensed veterinarian (cédula profesional).";
  assert.equal(detectLang(spanish), "es");
  assert.equal(detectLang(english), "en");
});
