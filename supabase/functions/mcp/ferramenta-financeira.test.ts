import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { executarPreparacaoFinanceira, FERRAMENTA_FINANCEIRA, permissaoFinanceiraAtiva } from "./ferramenta-financeira.ts";

const clientId = "15200000-0000-4000-8000-000000000021";
const identidade = { empresaId: "empresa-a", usuarioId: "usuario-a", clientId, sessionId: "15200000-0000-4000-8000-000000000042" };
const db = (data: unknown, error: unknown = null) => ({
  rpc(nome: string, args: unknown, options: unknown) {
    assertEquals(nome, "mcp_financeiro_permissao");
    assertEquals(args, { p_client_id: clientId });
    assertEquals(options, { get: true });
    return Promise.resolve({ data, error });
  },
  from() { throw new Error("não deve consultar ou gravar"); },
}) as unknown as SupabaseClient;

Deno.test("a ferramenta anuncia escrita de rascunho, não pagamento", () => {
  assertEquals(FERRAMENTA_FINANCEIRA.annotations.readOnlyHint, false);
  assertEquals(FERRAMENTA_FINANCEIRA.annotations.destructiveHint, false);
  assertEquals(FERRAMENTA_FINANCEIRA.inputSchema.additionalProperties, false);
});

Deno.test("permissão exige client válido, retorno booleano verdadeiro e sem erro", async () => {
  assertEquals(await permissaoFinanceiraAtiva(db(true), clientId), true);
  assertEquals(await permissaoFinanceiraAtiva(db(true), null), false);
  assertEquals(await permissaoFinanceiraAtiva(db(true), "inválido"), false);
  assertEquals(await permissaoFinanceiraAtiva(db(false), clientId), false);
  assertEquals(await permissaoFinanceiraAtiva(db("true"), clientId), false);
  assertEquals(await permissaoFinanceiraAtiva(db(true, { message: "falha" }), clientId), false);
});

Deno.test("grant negado e campos de execução não alcançam persistência", async () => {
  const entrada = { tipo: "receita", descricao: "Honorários", valor_centavos: 12345, data_vencimento: "2026-12-17", chave_requisicao: "15200000-0000-4000-8000-000000000099" };
  for (const [usuario, args] of [[db(false), entrada], [db(true), { ...entrada, status: "Recebido" }], [db(true), { ...entrada, valor_centavos: "12345" }]] as const) {
    const r = await executarPreparacaoFinanceira(usuario, db(false), identidade, args);
    assertEquals(r.isError, true);
  }
});
