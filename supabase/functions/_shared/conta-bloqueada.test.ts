import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { contaBloqueada, perfilBloqueado } from "./conta-bloqueada.ts";

Deno.test("perfilBloqueado: conta desativada e empresa fora do ar", () => {
  assertEquals(perfilBloqueado({ role: "admin", desativado_em: "2026-12-01" }), true);
  assertEquals(perfilBloqueado({ role: "admin", empresas: { status: "suspended" } }), true);
  assertEquals(perfilBloqueado({ role: "user", empresas: { status: "cancelled" } }), true);
  assertEquals(perfilBloqueado({ role: "admin", empresas: { status: "active" } }), false);
  assertEquals(perfilBloqueado({ role: "ultra_admin", empresas: { status: "suspended" } }), false);
  assertEquals(perfilBloqueado(null), false);
});

Deno.test("contaBloqueada: erro de leitura não derruba a função", async () => {
  assertEquals(await contaBloqueada({}, "x"), false);
});
