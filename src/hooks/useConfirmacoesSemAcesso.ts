import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useEvidencias } from "@/hooks/useConfirmacoes";
import { supabase } from "@/integrations/supabase/client";

export type PedidoSemAcesso = {
  id: string;
  disciplina_id: string;
  projeto_id: string;
  disciplina: string;
  projeto: string;
  prazo: string | null;
  responsaveis: string;
};

const DISCIPLINA = "nome, data_fim, projeto_disciplina_responsaveis(pessoas(nome))";

type ComResponsaveis = { projeto_disciplina_responsaveis?: { pessoas: { nome: string } | null }[] | null } | null;

const nomes = (d: ComResponsaveis) =>
  (d?.projeto_disciplina_responsaveis ?? []).flatMap((r) => r.pessoas?.nome ?? []).join(", ");

/** Pedidos que ficaram com os administradores porque o responsável não tem acesso à Pilar. */
export function useConfirmacoesSemAcesso(ligado = true) {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["disciplina_confirmacoes", "sem-acesso", profile?.empresa_id, user?.id],
    enabled: ligado && !!user?.id && !!profile?.empresa_id,
    queryFn: async (): Promise<PedidoSemAcesso[]> => {
      const { data, error } = await supabase
        .from("disciplina_confirmacoes")
        .select(`id, disciplina_id, projeto_id, projeto_disciplinas(${DISCIPLINA}), projetos(nome, deleted_at)`)
        .eq("empresa_id", profile!.empresa_id!)
        .eq("origem", "pilar")
        .is("pedido_a", null)
        .is("respondido_em", null)
        .is("encerrado_em", null);
      if (error) throw error;
      return (data ?? [])
        .filter((c) => c.projetos && !c.projetos.deleted_at)
        .map((c) => ({
          id: c.id,
          disciplina_id: c.disciplina_id,
          projeto_id: c.projeto_id,
          disciplina: c.projeto_disciplinas?.nome ?? "Disciplina",
          projeto: c.projetos?.nome ?? "Projeto",
          prazo: c.projeto_disciplinas?.data_fim ?? null,
          responsaveis: nomes(c.projeto_disciplinas),
        }))
        .sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999"));
    },
  });
}

export type PrevisaoAlemDoPrazo = {
  confirmacao_id: string;
  projeto_id: string;
  disciplina: string;
  projeto: string;
  prazo: string;
  previsao: string;
  informadaPor: string;
};

/** Previsões informadas que passam do prazo da disciplina e ainda esperam decisão. */
export function usePrevisoesAlemDoPrazo(ligado = true) {
  const { user, profile } = useAuth();
  const evidencias = useEvidencias(undefined, ligado);
  const abertas = [...(evidencias.data?.values() ?? [])].filter((e) => e.previsao && !e.previsao_aplicada);
  const ids = abertas.map((e) => e.confirmacao_id).sort();
  return useQuery({
    queryKey: ["disciplina_confirmacoes", "previsoes", profile?.empresa_id, user?.id, ids],
    enabled: ligado && !!profile?.empresa_id && ids.length > 0,
    queryFn: async (): Promise<PrevisaoAlemDoPrazo[]> => {
      const { data, error } = await supabase
        .from("disciplina_confirmacoes")
        .select(`id, origem, pedido_a, projeto_id, projeto_disciplinas(${DISCIPLINA}), projetos(nome, deleted_at)`)
        .eq("empresa_id", profile!.empresa_id!)
        .in("id", ids);
      if (error) throw error;
      const porId = new Map(abertas.map((e) => [e.confirmacao_id, e]));
      return (data ?? []).flatMap((c) => {
        const e = porId.get(c.id);
        const prazo = c.projeto_disciplinas?.data_fim;
        if (!e?.previsao || !prazo || e.previsao <= prazo || !c.projetos || c.projetos.deleted_at) return [];
        const responsaveis = c.origem === "pilar" && !c.pedido_a ? nomes(c.projeto_disciplinas) : "";
        const quem = e.confirmado_por ?? "Alguém da equipe";
        return [
          {
            confirmacao_id: c.id,
            projeto_id: c.projeto_id,
            disciplina: c.projeto_disciplinas?.nome ?? "Disciplina",
            projeto: c.projetos.nome,
            prazo,
            previsao: e.previsao,
            informadaPor: responsaveis ? `${quem}, em nome de ${responsaveis}` : quem,
          },
        ];
      });
    },
  });
}

/** Mantém o prazo: a resposta fica no histórico e a proposta de data some. */
export function useRecusarPrevisao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (confirmacaoId: string) => {
      const { error } = await supabase.rpc("disciplina_previsao_recusar", { p_confirmacao: confirmacaoId });
      if (error) throw error;
    },
    onSuccess: () =>
      Promise.all(
        ["disciplinas_evidencias", "disciplina_confirmacoes"].map((k) => qc.invalidateQueries({ queryKey: [k] }))
      ),
  });
}
