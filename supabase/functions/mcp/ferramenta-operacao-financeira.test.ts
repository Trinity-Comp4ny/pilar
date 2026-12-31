import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { executarOperacaoFinanceira, FERRAMENTA_BAIXA } from "./ferramenta-operacao-financeira.ts";

const id = "11111111-1111-4111-8111-111111111111";
const quem = { empresaId: id, usuarioId: id, clientId: id, sessionId: id };
const banco = (linhas: unknown[], chamadas: string[]) => {
  const consulta: Record<string, unknown> = {
    then: (ok: (r: unknown) => unknown) => ok({ data: linhas, error: null }),
  };
  for (const m of ["select", "eq", "is", "in", "not", "neq", "ilike", "order", "limit"]) consulta[m] = () => consulta;
  return {
    from: () => consulta,
    rpc: (nome: string) => {
      chamadas.push(nome);
      return Promise.resolve({ data: { id, status: "pending_review", mudanca: {} }, error: null });
    },
  } as never;
};

Deno.test("money tools: two matches prepare nothing and list the options", async () => {
  const chamadas: string[] = [];
  const linhas = [{ id, descricao: "Lima 1" }, { id, descricao: "Lima 2" }];
  const r = await executarOperacaoFinanceira(banco(linhas, chamadas), quem, FERRAMENTA_BAIXA.name, {
    operacao: "marcar_recebido",
    busca: "Lima",
    chave_requisicao: id,
  });
  assertEquals(r.isError ?? false, false);
  assertEquals(chamadas, []);
});

Deno.test("money tools: a single match goes to approval", async () => {
  const chamadas: string[] = [];
  await executarOperacaoFinanceira(banco([{ id, descricao: "Lima", valor: 10 }], chamadas), quem, FERRAMENTA_BAIXA.name, {
    operacao: "marcar_recebido",
    busca: "Lima",
    chave_requisicao: id,
  });
  assertEquals(chamadas, ["mcp_operacao_preparar_financeiro"]);
});

Deno.test("money tools: without a session nothing is prepared", async () => {
  const chamadas: string[] = [];
  const r = await executarOperacaoFinanceira(
    banco([], chamadas),
    { ...quem, sessionId: null },
    FERRAMENTA_BAIXA.name,
    {}
  );
  assertEquals(r.isError, true);
  assertEquals(chamadas, []);
});
