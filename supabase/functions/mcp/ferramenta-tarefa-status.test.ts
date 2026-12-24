import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { executarPreparacaoTarefaStatus, FERRAMENTA_TAREFA_STATUS } from "./ferramenta-tarefa-status.ts";

const identidade = {
  empresaId: "11111111-1111-4111-8111-111111111111",
  usuarioId: "22222222-2222-4222-8222-222222222222",
  clientId: "33333333-3333-4333-8333-333333333333",
  sessionId: "44444444-4444-4444-8444-444444444444",
};
const args = {
  tarefa_ids: ["55555555-5555-4555-8555-555555555555"],
  status_destino: "fazendo",
  chave_requisicao: "66666666-6666-4666-8666-666666666666",
};
function fake(allowed: boolean) {
  let calls = 0;
  let input: unknown = null;
  let queried = "";
  const read = {
    rpc: (name: string, params: unknown, config: unknown) => {
      queried = name + JSON.stringify(params) + JSON.stringify(config);
      return Promise.resolve({ data: allowed, error: null });
    },
  } as unknown as SupabaseClient;
  const admin = {
    rpc: (_name: string, value: unknown) => {
      calls++;
      input = value;
      return Promise.resolve({ data: { id: args.chave_requisicao, status: "pending_review" }, error: null });
    },
  } as unknown as SupabaseClient;
  return { read, admin, calls: () => calls, input: () => input, queried: () => queried };
}
Deno.test("task tool: independent opt-in required before privileged access", async () => {
  const f = fake(false);
  assertEquals((await executarPreparacaoTarefaStatus(f.read, f.admin, identidade, args)).isError, true);
  assertEquals(f.calls(), 0);
  assertEquals(f.queried().includes("mcp_tarefas_permissao"), true);
  assertEquals(f.queried().includes('{"get":true}'), true);
});
Deno.test("task tool: rejects terminal-state injection, unknown fields and invalid UUIDs", async () => {
  const f = fake(true);
  for (const value of [
    { ...args, status_destino: "apagada" },
    { ...args, empresa_id: "outro" },
    { ...args, tarefa_ids: ["not-a-uuid"] },
    { ...args, tarefa_ids: [] },
    { ...args, chave_requisicao: "non-uuid" },
  ])
    assertEquals((await executarPreparacaoTarefaStatus(f.read, f.admin, identidade, value)).isError, true);
  assertEquals(f.calls(), 0);
});
Deno.test("task tool: only prepares review with verified token identity", async () => {
  const f = fake(true);
  const r = await executarPreparacaoTarefaStatus(f.read, f.admin, identidade, args);
  assertEquals(r.structuredContent?.status, "pending_review");
  assertEquals(f.calls(), 1);
  assertEquals(f.input(), {
    p_rascunho: {
      ...args,
      empresa_id: identidade.empresaId,
      usuario_id: identidade.usuarioId,
      client_id: identidade.clientId,
    },
    p_session_id: identidade.sessionId,
  });
  assertEquals(FERRAMENTA_TAREFA_STATUS.annotations.readOnlyHint, false);
  assertEquals(FERRAMENTA_TAREFA_STATUS.annotations.destructiveHint, false);
});
Deno.test("task tool: refuses absent OAuth session despite grant", async () => {
  const f = fake(true);
  assertEquals(
    (await executarPreparacaoTarefaStatus(f.read, f.admin, { ...identidade, sessionId: null }, args)).isError,
    true
  );
  assertEquals(f.calls(), 0);
});
