import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { Resposta } from "@/lib/confirmacao";

/** Evidência e última confirmação de uma disciplina aberta (SPEC 177). */
export type Evidencia = Database["public"]["Functions"]["disciplinas_evidencias"]["Returns"][number];

/** Mapa por id da disciplina. Sem `projetoId`, traz a empresa toda. */
export function useEvidencias(projetoId?: string, ligado = true) {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["disciplinas_evidencias", profile?.empresa_id, user?.id, projetoId ?? null],
    enabled: ligado && !!user?.id && !!profile?.empresa_id,
    queryFn: async (): Promise<Map<string, Evidencia>> => {
      const { data, error } = await supabase.rpc("disciplinas_evidencias", projetoId ? { p_projeto: projetoId } : {});
      if (error) throw error;
      return new Map((data ?? []).map((e) => [e.disciplina_id, e]));
    },
  });
}

export type PedidoParaMim = {
  id: string;
  disciplina_id: string;
  projeto_id: string;
  motivo: string | null;
  evidencia: Record<string, unknown>;
  pedido_em: string;
  disciplina: string;
  projeto: string;
};

/** Pedidos de confirmação abertos para quem está logado. */
export function usePedidosParaMim() {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["disciplina_confirmacoes", "para-mim", profile?.empresa_id, user?.id],
    enabled: !!user?.id && !!profile?.empresa_id,
    queryFn: async (): Promise<PedidoParaMim[]> => {
      const { data, error } = await supabase
        .from("disciplina_confirmacoes")
        .select(
          "id, disciplina_id, projeto_id, motivo, evidencia, pedido_em, projeto_disciplinas(nome), projetos(nome, deleted_at)"
        )
        .eq("empresa_id", profile!.empresa_id!)
        .eq("pedido_a", user!.id)
        .is("respondido_em", null)
        .is("encerrado_em", null)
        .order("pedido_em");
      if (error) throw error;
      return (data ?? [])
        .filter((c) => c.projetos && !c.projetos.deleted_at)
        .map((c) => ({
          id: c.id,
          disciplina_id: c.disciplina_id,
          projeto_id: c.projeto_id,
          motivo: c.motivo,
          evidencia: (c.evidencia ?? {}) as Record<string, unknown>,
          pedido_em: c.pedido_em,
          disciplina: c.projeto_disciplinas?.nome ?? "Disciplina",
          projeto: c.projetos?.nome ?? "Projeto",
        }));
    },
  });
}

export type RespostaDisciplina = {
  disciplinaId: string;
  resposta: Resposta;
  previsao?: string | null;
  observacao?: string | null;
};

/** Tudo que mostra a situação da disciplina ou o trabalho dos agentes. */
const TELAS = [
  "disciplinas_evidencias",
  "disciplina_confirmacoes",
  "agentes_servicos",
  "agentes_historico",
  "projetos",
  "projeto-detail",
  "projeto-disciplinas",
  "projeto-timeline",
];

function useAtualizarTelas() {
  const qc = useQueryClient();
  return () => Promise.all(TELAS.map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

/** Única porta da confirmação para o status da disciplina. */
export function useConfirmarDisciplina() {
  const atualizar = useAtualizarTelas();
  return useMutation({
    mutationFn: async ({ disciplinaId, resposta, previsao, observacao }: RespostaDisciplina) => {
      const { error } = await supabase.rpc("disciplina_confirmar", {
        p_disciplina: disciplinaId,
        p_resposta: resposta,
        ...(previsao ? { p_previsao: previsao } : {}),
        ...(observacao?.trim() ? { p_observacao: observacao.trim() } : {}),
      });
      if (error) throw error;
    },
    onSuccess: atualizar,
  });
}

export function usePedirConfirmacao() {
  const atualizar = useAtualizarTelas();
  return useMutation({
    mutationFn: async (disciplinaId: string) => {
      const { error } = await supabase.rpc("disciplina_confirmacao_pedir", { p_disciplina: disciplinaId });
      if (error) throw error;
    },
    onSuccess: atualizar,
  });
}

/** Disciplina que depende da que mudou, com as datas sugeridas pelo cálculo do fluxo. */
export type SucessoraReprogramada = { id: string; inicio: string; fim: string };

/** Leva a previsão informada para a data da disciplina (e das dependentes). O prazo do contrato não muda. */
export function useAplicarPrevisao() {
  const atualizar = useAtualizarTelas();
  return useMutation({
    mutationFn: async ({
      confirmacaoId,
      sucessoras,
    }: {
      confirmacaoId: string;
      sucessoras?: SucessoraReprogramada[];
    }) => {
      const { error } = await supabase.rpc("disciplina_previsao_aplicar", {
        p_confirmacao: confirmacaoId,
        ...(sucessoras?.length ? { p_sucessoras: sucessoras } : {}),
      });
      if (error) throw error;
    },
    onSuccess: atualizar,
  });
}
