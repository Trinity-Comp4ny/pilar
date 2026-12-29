import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { executarPreparacaoLead, FERRAMENTA_NOVO_LEAD } from "./ferramenta-lead.ts";

const id = "11111111-1111-4111-8111-111111111111";
const quem = { empresaId: id, usuarioId: id, clientId: id, sessionId: id };
const db = (permitido: boolean) => ({ rpc: () => Promise.resolve({ data: permitido, error: null }) }) as never;

Deno.test("lead tool: refuses without the Leads permission", async () => {
  const r = await executarPreparacaoLead(db(false), db(false), quem, FERRAMENTA_NOVO_LEAD.name, {});
  assertEquals(r.isError, true);
});

Deno.test("lead tool: sends the lead columns and returns a pending request", async () => {
  let enviado: Record<string, unknown> = {};
  const admin = {
    rpc: (_: string, args: { p_rascunho: Record<string, unknown> }) => {
      enviado = args.p_rascunho;
      return Promise.resolve({ data: { id, status: "pending_review", mudanca: {} }, error: null });
    },
  } as never;
  const r = await executarPreparacaoLead(db(true), admin, quem, FERRAMENTA_NOVO_LEAD.name, {
    nome: "Marta",
    empresa: "Obra Marta",
    telefone: "11 90000-0000",
    chave_requisicao: id,
  });
  assertEquals(r.isError ?? false, false);
  assertEquals([enviado.empresa_lead, enviado.contato, "empresa" in enviado], ["Obra Marta", "11 90000-0000", false]);
});
