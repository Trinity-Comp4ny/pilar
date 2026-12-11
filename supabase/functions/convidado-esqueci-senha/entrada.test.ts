import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { lerEntrada } from "./entrada.ts";

Deno.test("normaliza o e-mail dos dois produtos", () => {
  assertEquals(lerEntrada({ produto: "portal", email: "  Ana@Obra.com " }), {
    produto: "portal",
    email: "ana@obra.com",
  });
  assertEquals(lerEntrada({ produto: "campo", email: "joao@obra.com" }), { produto: "campo", email: "joao@obra.com" });
});

Deno.test("recusa produto desconhecido, e-mail inválido e corpo vazio", () => {
  assertEquals(lerEntrada({ produto: "app", email: "ana@obra.com" }), null);
  assertEquals(lerEntrada({ produto: "campo", email: "ana" }), null);
  assertEquals(lerEntrada({ produto: "campo", email: 10 }), null);
  assertEquals(lerEntrada(null), null);
});
