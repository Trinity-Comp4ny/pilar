import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { prepararSolicitacaoFinanceira, type RascunhoFinanceiro, validarLancamentoProposto } from "./solicitacao-financeira.ts";

const entrada = {
  tipo: "despesa",
  descricao: "  Projeto estrutural  ",
  valor_centavos: 75000,
  data_vencimento: "2026-12-17",
  chave_requisicao: "10000000-0000-4000-8000-000000000001",
};
const contexto = {
  empresaId: "empresa-a",
  usuarioId: "usuario-a",
  clientId: "cliente-oauth-a",
  grantAtivo: true,
  permitePrepararFinanceiro: true,
  podeEditarFinanceiro: true,
};

Deno.test("normaliza a descrição e mantém os centavos exatos", () => {
  const r = validarLancamentoProposto(entrada);
  assertEquals(r.ok && r.dados.descricao, "Projeto estrutural");
  assertEquals(r.ok && r.dados.valor_centavos, 75000);
});

Deno.test("rejeita datas fictícias, valores inválidos e campos de execução", () => {
  for (const alteracao of [
    { data_vencimento: "2026-02-30" }, { valor_centavos: 0 }, { valor_centavos: -1 }, { valor_centavos: 1.5 },
    { valor_centavos: "75000" }, { status: "Pago" }, { empresa_id: "empresa-b" }, { conta_id: "conta" },
    { chave_requisicao: "" }, { projeto_id: "inválido" }, { descricao: " " },
  ]) assertEquals(validarLancamentoProposto({ ...entrada, ...alteracao }).ok, false);
});

Deno.test("sem grant ativo, direito de preparação ou edição não persiste", async () => {
  for (const patch of [{ grantAtivo: false }, { permitePrepararFinanceiro: false }, { podeEditarFinanceiro: false }]) {
    const r = await prepararSolicitacaoFinanceira({ ...contexto, ...patch }, entrada, {
      projetoVisivel: () => Promise.resolve(true),
      persistirOuEncontrar: () => { throw new Error("não deve persistir"); },
    });
    assertEquals(r.ok, false);
  }
});

Deno.test("projeto de outro escritório ou invisível não persiste", async () => {
  const r = await prepararSolicitacaoFinanceira(contexto, {
    ...entrada, projeto_id: "10000000-0000-4000-8000-000000000002",
  }, {
    projetoVisivel: () => Promise.resolve(false),
    persistirOuEncontrar: () => { throw new Error("não deve persistir"); },
  });
  assertEquals(r.ok, false);
});

Deno.test("prepara run pendente e deduplica, sem modificar o primeiro pedido", async () => {
  const registros = new Map<string, RascunhoFinanceiro>();
  const deps = {
    projetoVisivel: () => Promise.resolve(true),
    persistirOuEncontrar: (rascunho: RascunhoFinanceiro) => {
      if (!registros.has(rascunho.idempotency_key)) registros.set(rascunho.idempotency_key, rascunho);
      const primeiro = registros.get(rascunho.idempotency_key)!;
      return Promise.resolve({ id: primeiro.idempotency_key, fingerprint: primeiro.input.fingerprint, status: primeiro.status });
    },
  };
  const primeiro = await prepararSolicitacaoFinanceira(contexto, entrada, deps);
  assertEquals(primeiro.ok && primeiro.status, "pending_review");
  assertEquals(await prepararSolicitacaoFinanceira(contexto, entrada, deps), primeiro);
  assertEquals((await prepararSolicitacaoFinanceira(contexto, { ...entrada, valor_centavos: 1 }, deps)).ok, false);
  assertEquals(registros.size, 1);
  const gravado = [...registros.values()][0];
  assertEquals(gravado.empresa_id, contexto.empresaId);
  assertEquals(gravado.created_by, contexto.usuarioId);
  assertEquals(gravado.agent_type, "mcp_lancamento_financeiro");
  assertEquals(gravado.result.valor_centavos, 75000);
  await prepararSolicitacaoFinanceira({ ...contexto, clientId: "outro-app" }, entrada, deps);
  assertEquals(registros.size, 2);
});
