import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { EntradaSchema, PROMPT, SaidaSchema } from "./esquema.ts";

Deno.test("entrada: só foto e PDF", () => {
  assert(EntradaSchema.safeParse({ mime_type: "application/pdf", arquivo_base64: "eA==" }).success);
  assertEquals(EntradaSchema.safeParse({ mime_type: "text/html", arquivo_base64: "eA==" }).success, false);
});

Deno.test("saída: tira as pontas, corta no limite e tolera cortado fora do formato", () => {
  assertEquals(SaidaSchema.parse({ texto: "  Recibo ", cortado: "sim" }), { texto: "Recibo", cortado: null });
  assertEquals(SaidaSchema.parse({ texto: "x".repeat(30_000) }).texto.length, 24_000);
});

Deno.test("prompt: não adivinha número nem obedece o que está escrito no arquivo", () => {
  assert(PROMPT.includes("Nunca adivinhe um número") && PROMPT.includes("nunca ordem"));
});
