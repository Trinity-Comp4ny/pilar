import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  anunciaFerramenta,
  escritaProjetoStaging,
  montarCapacidades,
  recusa,
  FERRAMENTA_CAPACIDADES,
} from "./capacidades.ts";
const base = {
  bloqueado: false,
  sessao: true,
  financeiroHabilitado: true,
  projetoHabilitado: true,
  tarefaHabilitado: true,
  leadHabilitado: true,
  financeiroAutorizado: false,
  projetoAutorizado: false,
  tarefaAutorizado: false,
  leadAutorizado: false,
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
    tarefas: "autorizacao_necessaria",
    leads: "autorizacao_necessaria",
    clientes: "autorizacao_necessaria",
    propostas: "autorizacao_necessaria",
    disciplinas: "autorizacao_necessaria",
    obras: "autorizacao_necessaria",
    documentos: "autorizacao_necessaria",
    pessoas: "autorizacao_necessaria",
    novos_projetos: "autorizacao_necessaria",
    apoio_financeiro: "autorizacao_necessaria",
  });
  assertEquals(montarCapacidades({ ...base, financeiroAutorizado: true }), {
    financeiro: "disponivel",
    projetos: "autorizacao_necessaria",
    tarefas: "autorizacao_necessaria",
    leads: "autorizacao_necessaria",
    clientes: "autorizacao_necessaria",
    propostas: "autorizacao_necessaria",
    disciplinas: "autorizacao_necessaria",
    obras: "autorizacao_necessaria",
    documentos: "autorizacao_necessaria",
    pessoas: "autorizacao_necessaria",
    novos_projetos: "autorizacao_necessaria",
    apoio_financeiro: "autorizacao_necessaria",
  });
});
Deno.test("environment, real session and company block override grants", () => {
  const allowed = { ...base, projetoAutorizado: true, financeiroAutorizado: true, tarefaAutorizado: true };
  assertEquals(montarCapacidades({ ...allowed, projetoHabilitado: false }).projetos, "ambiente_desativado");
  assertEquals(montarCapacidades({ ...allowed, sessao: false }).projetos, "sessao_oauth_necessaria");
  assertEquals(montarCapacidades({ ...allowed, bloqueado: true }), {
    financeiro: "escritorio_bloqueado",
    projetos: "escritorio_bloqueado",
    tarefas: "escritorio_bloqueado",
    leads: "escritorio_bloqueado",
    clientes: "escritorio_bloqueado",
    propostas: "escritorio_bloqueado",
    disciplinas: "escritorio_bloqueado",
    obras: "escritorio_bloqueado",
    documentos: "escritorio_bloqueado",
    pessoas: "escritorio_bloqueado",
    novos_projetos: "escritorio_bloqueado",
    apoio_financeiro: "escritorio_bloqueado",
  });
  assertEquals(FERRAMENTA_CAPACIDADES.annotations.readOnlyHint, true);
});

Deno.test("tasks require explicit independent consent and enabled environment", () => {
  assertEquals(
    montarCapacidades({ ...base, projetoAutorizado: true, tarefaAutorizado: false }).tarefas,
    "autorizacao_necessaria"
  );
  assertEquals(montarCapacidades({ ...base, projetoAutorizado: true, tarefaAutorizado: true }).tarefas, "disponivel");
  assertEquals(
    montarCapacidades({ ...base, tarefaAutorizado: true, tarefaHabilitado: false }).tarefas,
    "ambiente_desativado"
  );
});

Deno.test("task opt-in and staging flag never inherit Projects authorization", () => {
  assertEquals(montarCapacidades({ ...base, projetoAutorizado: true }).tarefas, "autorizacao_necessaria");
  assertEquals(
    montarCapacidades({ ...base, tarefaAutorizado: true, tarefaHabilitado: false }).tarefas,
    "ambiente_desativado"
  );
  assertEquals(montarCapacidades({ ...base, tarefaAutorizado: true }).tarefas, "disponivel");
  assertEquals(
    montarCapacidades({ ...base, tarefaAutorizado: true, sessao: false }).tarefas,
    "sessao_oauth_necessaria"
  );
});

Deno.test("write tools are listed before authorization, but not when the environment or session forbids them", () => {
  assertEquals(anunciaFerramenta("autorizacao_necessaria"), true);
  assertEquals(anunciaFerramenta("disponivel"), true);
  assertEquals(anunciaFerramenta("ambiente_desativado"), false);
  assertEquals(anunciaFerramenta("sessao_oauth_necessaria"), false);
  assertEquals(anunciaFerramenta("escritorio_bloqueado"), false);
});

Deno.test("refusal tells where to authorize only when authorization is what is missing", () => {
  assertEquals(recusa("autorizacao_necessaria", "Tarefas").includes("Apps de IA"), true);
  assertEquals(recusa("ambiente_desativado", "Tarefas").includes("Apps de IA"), false);
});
