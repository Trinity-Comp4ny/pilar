import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { executarPreparacaoEdicaoTarefa } from "./ferramenta-tarefa-edicao.ts";

const identidade = {
  empresaId: "11111111-1111-4111-8111-111111111111",
  usuarioId: "22222222-2222-4222-8222-222222222222",
  clientId: "33333333-3333-4333-8333-333333333333",
  sessionId: "44444444-4444-4444-8444-444444444444",
};
const tarefa = "55555555-5555-4555-8555-555555555555";
const chave = "66666666-6666-4666-8666-666666666666";
const comoUsuario = { rpc: () => Promise.resolve({ data: true, error: null }) } as unknown as SupabaseClient;
function fake(data: unknown) {
  const chamadas: unknown[] = [];
  const admin = {
    rpc: (_nome: string, params: { p_rascunho: unknown }) => {
      chamadas.push(params.p_rascunho);
      return Promise.resolve({ data, error: null });
    },
  } as unknown as SupabaseClient;
  return { admin, chamadas };
}

Deno.test("edit: sends only what changes, with the verified identity", async () => {
  const f = fake({ id: tarefa, status: "pending_review", pode_confirmar_na_conversa: true });
  await executarPreparacaoEdicaoTarefa(comoUsuario, f.admin, identidade, "preparar_edicao_tarefa", {
    tarefa_id: tarefa,
    prazo: null,
    chave_requisicao: chave,
  });
  assertEquals(f.chamadas, [
    {
      tarefa_id: tarefa,
      prazo: null,
      chave_requisicao: chave,
      empresa_id: identidade.empresaId,
      usuario_id: identidade.usuarioId,
      client_id: identidade.clientId,
    },
  ]);
});

Deno.test("edit: refuses empty or extra fields and lists ambiguous names", async () => {
  const f = fake({ status: "responsavel_indefinido", opcoes: ["Ana Lima", "Ana Souza"] });
  for (const extra of [{}, { prazo: "amanhã" }, { titulo: "x", empresa_id: "outra" }]) {
    const r = await executarPreparacaoEdicaoTarefa(comoUsuario, f.admin, identidade, "preparar_edicao_tarefa", {
      tarefa_id: tarefa,
      chave_requisicao: chave,
      ...extra,
    });
    assertEquals(r.isError, true);
  }
  assertEquals(f.chamadas.length, 0);
  const r = await executarPreparacaoEdicaoTarefa(comoUsuario, f.admin, identidade, "preparar_edicao_tarefa", {
    tarefa_id: tarefa,
    responsavel: "Ana",
    chave_requisicao: chave,
  });
  assertEquals(JSON.stringify(r.content).includes("Ana Souza"), true);
});
