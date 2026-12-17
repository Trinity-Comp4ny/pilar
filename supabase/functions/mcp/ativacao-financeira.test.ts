import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { escritaFinanceiraStaging, sessaoExternaVerificada } from "./ativacao-financeira.ts";

const staging = "https://rizaklgstyfrwgmdsldf.supabase.co";
const id = "15200000-0000-4000-8000-000000000021";

Deno.test("escrita financeira desativada por padrão e proibida em produção", () => {
  assertEquals(escritaFinanceiraStaging(staging, undefined), false);
  assertEquals(escritaFinanceiraStaging(staging, "false"), false);
  assertEquals(escritaFinanceiraStaging("https://producao.supabase.co", "true"), false);
  assertEquals(escritaFinanceiraStaging(staging + ".evil.example", "true"), false);
  assertEquals(escritaFinanceiraStaging(staging, "true"), true);
});

Deno.test("somente sessão OAuth externa com IDs UUID verificados", () => {
  assertEquals(sessaoExternaVerificada(null, id), null);
  assertEquals(sessaoExternaVerificada("invalid", id), null);
  assertEquals(sessaoExternaVerificada(id, null), null);
  assertEquals(sessaoExternaVerificada(id, "invalid"), null);
  assertEquals(sessaoExternaVerificada(id, id), id);
});
