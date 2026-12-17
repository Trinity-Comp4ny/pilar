/**
 * Adaptador de persistência do domínio financeiro MCP. Não registrar no transporte
 * antes dos grants granulares, das políticas RLS e da aprovação transacional.
 * O cliente privilegiado é usado exclusivamente na tabela agent_runs.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import type { RascunhoFinanceiro } from "./solicitacao-financeira.ts";

const ERRO = "Não foi possível preparar a solicitação financeira. Tente novamente em instantes.";
const TIPO = "mcp_lancamento_financeiro";
const CAMPOS = "id,status,input,empresa_id,created_by,agent_type,idempotency_key";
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

export function dependenciasFinanceiras(comoUsuario: SupabaseClient, admin: SupabaseClient) {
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
        // Inserção simples: um retry nunca substitui o pedido original. O índice
        // único (empresa_id, idempotency_key) é o árbitro inclusive sob concorrência.
        const { data, error } = await admin.from("agent_runs")
          .insert({
            empresa_id: rascunho.empresa_id,
            created_by: rascunho.created_by,
            agent_type: TIPO,
            status: "pending_review",
            entity_type: rascunho.result.tipo,
            idempotency_key: rascunho.idempotency_key,
            input: rascunho.input,
            result: rascunho.result,
          })
          .select(CAMPOS)
          .single();
        if (!error) return exigirRegistro(data, rascunho);
        if (error.code !== "23505") throw new Error(ERRO);

        // O conflito pode ser em outro índice ou outro tipo de run. Não retornar
        // informação de nenhum registro que não pertença a este usuário/app.
        const existente = await admin.from("agent_runs").select(CAMPOS)
          .eq("empresa_id", rascunho.empresa_id)
          .eq("created_by", rascunho.created_by)
          .eq("agent_type", TIPO)
          .eq("idempotency_key", rascunho.idempotency_key)
          .eq("input->>client_id", rascunho.input.client_id)
          .maybeSingle();
        if (existente.error) throw new Error(ERRO);
        return exigirRegistro(existente.data, rascunho);
      } catch {
        // Nem detalhes do PostgREST, nem valores financeiros chegam ao cliente.
        throw new Error(ERRO);
      }
    },
  };
}
