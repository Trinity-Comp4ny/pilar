import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { executarConfirmacao, FERRAMENTA_CONFIRMAR, orientacao } from "./ferramenta-confirmar.ts";

const identidade = {
  empresaId: "11111111-1111-4111-8111-111111111111",
  usuarioId: "22222222-2222-4222-8222-222222222222",
  clientId: "33333333-3333-4333-8333-333333333333",
  sessionId: "44444444-4444-4444-8444-444444444444",
};
const pedido = { solicitacao_id: "55555555-5555-4555-8555-555555555555", tipo: "tarefa", confirma: true };
const tudo = { tarefa: true, projeto: true };
function fake(status: string) {
  const chamadas: unknown[] = [];
  const admin = {
    rpc: (nome: string, params: unknown) => {
      chamadas.push([nome, params]);
      return Promise.resolve({ data: { status }, error: null });
    },
  } as unknown as SupabaseClient;
  return { admin, chamadas };
}
Deno.test("confirm: uses the verified identity, never arguments", async () => {
  const f = fake("executed");
  const r = await executarConfirmacao(f.admin, identidade, tudo, pedido);
  assertEquals(r.structuredContent?.status, "executed");
  assertEquals(f.chamadas, [
    [
      "mcp_tarefas_confirmar",
      {
        p_run_id: pedido.solicitacao_id,
        p_usuario: identidade.usuarioId,
        p_client_id: identidade.clientId,
        p_session_id: identidade.sessionId,
        p_aprovar: true,
      },
    ],
  ]);
});
Deno.test("confirm: refuses extra fields, missing permission and missing session", async () => {
  const f = fake("executed");
  for (const [quem, pode, args] of [
    [identidade, tudo, { ...pedido, usuario_id: "outro" }],
    [identidade, { tarefa: false, projeto: true }, pedido],
    [{ ...identidade, sessionId: null }, tudo, pedido],
  ] as const)
    assertEquals((await executarConfirmacao(f.admin, quem, pode, args)).isError, true);
  assertEquals(f.chamadas.length, 0);
});
Deno.test("confirm: over the limit nothing is applied", async () => {
  const r = await executarConfirmacao(fake("precisa_pilar").admin, identidade, tudo, pedido);
  assertEquals(r.structuredContent?.status, "precisa_pilar");
  assertEquals(orientacao("pending_review", false).includes("Pilar"), true);
  assertEquals(FERRAMENTA_CONFIRMAR.annotations.destructiveHint, true);
});

const pendente = {
  status_destino: "concluida",
  itens: [{ titulo: "Revisar planta", status_anterior: "fazendo" }],
};
function fakeComPedido() {
  const f = fake("executed");
  const consulta: Record<string, unknown> = {};
  consulta.select = consulta.eq = () => consulta;
  consulta.maybeSingle = () => Promise.resolve({ data: { result: pendente }, error: null });
  (f.admin as unknown as Record<string, unknown>).from = () => consulta;
  return f;
}
const perguntar = (protocolo: Record<string, unknown>) => ({
  protocolo: { perguntaAoUsuario: true, ...protocolo },
  segredo: "segredo-de-teste",
});

Deno.test("native confirm: the model's yes only opens the question", async () => {
  const f = fakeComPedido();
  const r = (await executarConfirmacao(f.admin, identidade, tudo, pedido, perguntar({}))) as Record<string, never>;
  assertEquals(r.resultType, "input_required");
  assertEquals(JSON.stringify(r.inputRequests).includes("Revisar planta: Fazendo → Concluída"), true);
  assertEquals(f.chamadas.length, 0);
});

Deno.test("native confirm: applies what the user answered, only with the matching state", async () => {
  const f = fakeComPedido();
  const aberta = (await executarConfirmacao(f.admin, identidade, tudo, pedido, perguntar({}))) as {
    requestState: string;
  };
  const responder = (action: string, requestState: string) =>
    perguntar({ inputResponses: { confirmacao: { action } }, requestState });

  const outroPedido = { ...pedido, solicitacao_id: "66666666-6666-4666-8666-666666666666" };
  for (const [args, estado] of [
    [pedido, "1.forjado"],
    [outroPedido, aberta.requestState],
  ] as const) {
    const r = await executarConfirmacao(f.admin, identidade, tudo, args, responder("accept", estado));
    assertEquals((r as Record<string, unknown>).resultType, "input_required");
  }
  await executarConfirmacao(f.admin, identidade, tudo, pedido, responder("cancel", aberta.requestState));
  assertEquals(f.chamadas.length, 0);

  await executarConfirmacao(f.admin, identidade, tudo, pedido, responder("decline", aberta.requestState));
  await executarConfirmacao(f.admin, identidade, tudo, pedido, responder("accept", aberta.requestState));
  assertEquals(
    f.chamadas.map((c) => (c as [string, { p_aprovar: boolean }])[1].p_aprovar),
    [false, true]
  );
});

Deno.test("native confirm: describes a task edit before and after", async () => {
  const { descreverMudanca } = await import("./confirmacao-nativa.ts");
  const texto = descreverMudanca(
    { acao: "editar", antes: { titulo: "Planta", prazo: null }, depois: { prazo: "2027-01-10" } },
    null
  );
  assertEquals(texto.includes('Tarefa "Planta"\n• Prazo: nenhum → 10/01/2027'), true);
});

Deno.test("native confirm: describes a lead move", async () => {
  const { descreverMudanca } = await import("./confirmacao-nativa.ts");
  const texto = descreverMudanca(
    { acao: "mover", lead: "Marta", antes: { etapa: "Novo" }, depois: { etapa: "Visita" } },
    null
  );
  assertEquals(texto.includes('Lead "Marta"\n• Etapa: Novo → Visita'), true);
});
