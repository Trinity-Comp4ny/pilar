import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { executarPreparacaoProjetoStatus, FERRAMENTA_PROJETO_STATUS } from "./ferramenta-projeto-status.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const user = "11111111-1111-4111-8111-111111111111";
const client = "22222222-2222-4222-8222-222222222222";
const session = "33333333-3333-4333-8333-333333333333";
const empresa = "44444444-4444-4444-8444-444444444444";
const projeto = "55555555-5555-4555-8555-555555555555";
const chave = "66666666-6666-4666-8666-666666666666";
const identidade = { empresaId: empresa, usuarioId: user, clientId: client, sessionId: session };
const args = { projeto_id: projeto, status_destino: "Revisão", chave_requisicao: chave };

function fake(permitido: boolean) {
  let writes = 0;
  let payload: unknown;
  const read = { rpc: () => Promise.resolve({ data: permitido, error: null }) } as unknown as SupabaseClient;
  const admin = {
    rpc: (_nome: string, dados: unknown) => {
      writes++;
      payload = dados;
      return Promise.resolve({ data: { id: chave, status: "pending_review" }, error: null });
    },
  } as unknown as SupabaseClient;
  return { read, admin, calls: () => writes, payload: () => payload };
}
Deno.test("status de projeto nunca concede escrita sem opt-in", async () => {
  const f = fake(false);
  assertEquals((await executarPreparacaoProjetoStatus(f.read, f.admin, identidade, args)).isError, true);
  assertEquals(f.calls(), 0);
});
Deno.test("nega estados terminais e identidade injetada pelo modelo", async () => {
  const f = fake(true);
  for (const entrada of [
    { ...args, status_destino: "Concluído" },
    { ...args, empresa_id: "outro" },
  ]) {
    assertEquals((await executarPreparacaoProjetoStatus(f.read, f.admin, identidade, entrada)).isError, true);
  }
  assertEquals(f.calls(), 0);
});
Deno.test("encaminha exclusivamente pedido imutável com identidade do token", async () => {
  const f = fake(true);
  const r = await executarPreparacaoProjetoStatus(f.read, f.admin, identidade, args);
  assertEquals(r.structuredContent?.status, "pending_review");
  assertEquals(f.payload(), {
    p_rascunho: { ...args, empresa_id: empresa, usuario_id: user, client_id: client },
    p_session_id: session,
  });
  assertEquals(FERRAMENTA_PROJETO_STATUS.annotations.readOnlyHint, false);
});
