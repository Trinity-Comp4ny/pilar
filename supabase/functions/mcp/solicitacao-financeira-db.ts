/**
 * Adaptador de persistência do domínio financeiro MCP. Não registrar no transporte
 * antes dos grants granulares, das políticas RLS e da aprovação transacional.
 * O cliente privilegiado só chama a RPC de preparação restrita.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import type { RascunhoFinanceiro } from "./solicitacao-financeira.ts";

const ERRO = "Não foi possível preparar a solicitação financeira. Tente novamente em instantes.";
const TIPO = "mcp_lancamento_financeiro";
const STATUS = new Set(["pending_review", "approved", "executed", "rejected", "failed"]);

type Registro = { id: string; fingerprint: string; status: string };

function exigirRegistro(data: unknown, esperado: RascunhoFinanceiro): Registro {
  if (!data || typeof data !== "object") throw new Error(ERRO);
  const r = data as Record<string, unknown>;
  const input = r.input as Record<string, unknown> | null;
  if (r.empresa_id !== esperado.empresa_id || r.created_by !== esperado.created_by ||
      r.agent_type !== TIPO || r.idempotency_key !== esperado.idempotency_key ||
      input?.origem !== "mcp" || input?.client_id !== esperado.input.client_id ||
      typeof input?.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(input.fingerprint) ||
      typeof r.id !== "string" || typeof r.status !== "string" || !STATUS.has(r.status)) {
    throw new Error(ERRO);
  }
  return { id: r.id, fingerprint: input.fingerprint, status: r.status };
}

export function dependenciasFinanceiras(comoUsuario: SupabaseClient, admin: SupabaseClient, sessionId: string) {
  return {
    async projetoVisivel(projetoId: string, empresaId: string): Promise<boolean> {
      try {
        const { data, error } = await comoUsuario.from("projetos_safe")
          .select("id,empresa_id")
          .eq("id", projetoId)
          .eq("empresa_id", empresaId)
          .is("deleted_at", null)
          .maybeSingle();
        if (error) throw new Error(ERRO);
        return data?.id === projetoId && data?.empresa_id === empresaId;
      } catch {
        throw new Error(ERRO);
      }
    },

    async persistirOuEncontrar(rascunho: RascunhoFinanceiro): Promise<Registro> {
      try {
        // A RPC service-only revalida e bloqueia o grant/sessão na mesma
        // transação que insere ou recupera a chave, sem POST do token externo.
        const { data, error } = await admin.rpc("mcp_financeiro_preparar", {
          p_rascunho: rascunho,
          p_session_id: sessionId,
        });
        if (error) throw new Error(ERRO);
        return exigirRegistro(data, rascunho);
      } catch {
        // Nem detalhes do PostgREST, nem valores financeiros chegam ao cliente.
        throw new Error(ERRO);
      }
    },
  };
}
