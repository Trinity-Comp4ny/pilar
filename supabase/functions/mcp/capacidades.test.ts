import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { escritaProjetoStaging, montarCapacidades, FERRAMENTA_CAPACIDADES } from "./capacidades.ts";
const base = {
  bloqueado: false,
  sessao: true,
  financeiroHabilitado: true,
  projetoHabilitado: true,
  financeiroAutorizado: false,
  projetoAutorizado: false,
};
Deno.test("project beta is off by default and never available outside staging", () => {
  const s = "https://rizaklgstyfrwgmdsldf.supabase.co";
  assertEquals(escritaProjetoStaging(s, undefined), false);
  assertEquals(escritaProjetoStaging(s, "false"), false);
  assertEquals(escritaProjetoStaging(s, "true"), true);
  assertEquals(escritaProjetoStaging(s + ".evil.example", "true"), false);
  assertEquals(escritaProjetoStaging("https://prod.supabase.co", "true"), false);
});
Deno.test("independent grants do not unlock the other domain", () => {
  assertEquals(montarCapacidades({ ...base, projetoAutorizado: true }), {
    financeiro: "autorizacao_necessaria",
    projetos: "disponivel",
  });
  assertEquals(montarCapacidades({ ...base, financeiroAutorizado: true }), {
    financeiro: "disponivel",
    projetos: "autorizacao_necessaria",
  });
});
Deno.test("environment, real session and company block override grants", () => {
  const allowed = { ...base, projetoAutorizado: true, financeiroAutorizado: true };
  assertEquals(montarCapacidades({ ...allowed, projetoHabilitado: false }).projetos, "ambiente_desativado");
  assertEquals(montarCapacidades({ ...allowed, sessao: false }).projetos, "sessao_oauth_necessaria");
  assertEquals(montarCapacidades({ ...allowed, bloqueado: true }), {
    financeiro: "escritorio_bloqueado",
    projetos: "escritorio_bloqueado",
  });
  assertEquals(FERRAMENTA_CAPACIDADES.annotations.readOnlyHint, true);
});
