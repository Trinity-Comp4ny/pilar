import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CausaRevisao, RevisaoDoProjeto } from "@/pages/projetos/lib/contratoDisciplinas";

/** Todas as revisões do projeto, da mais antiga para a mais nova (SPEC 183). */
export function useRevisoesDoProjeto(projetoId: string) {
  return useQuery({
    queryKey: ["revisoes-do-projeto", projetoId],
    queryFn: async (): Promise<RevisaoDoProjeto[]> => {
      const { data, error } = await supabase
        .from("projeto_disciplina_revisoes")
        .select(
          "id, projeto_disciplina_id, motivo, causa, solicitada_em, concluida_em, projeto_disciplinas!inner(projeto_id)"
        )
        .eq("projeto_disciplinas.projeto_id", projetoId)
        .order("solicitada_em")
        .order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => ({
        id: r.id,
        disciplinaId: r.projeto_disciplina_id,
        motivo: r.motivo,
        causa: r.causa as CausaRevisao | null,
        solicitadaEm: r.solicitada_em,
        concluidaEm: r.concluida_em,
      }));
    },
  });
}

export function useDefinirCausa(projetoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ revisaoId, causa }: { revisaoId: string; causa: CausaRevisao }) => {
      const { error } = await supabase.rpc("rpc_definir_causa_revisao", { p_revisao_id: revisaoId, p_causa: causa });
      if (error) throw error;
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["revisoes-do-projeto", projetoId] }),
        qc.invalidateQueries({ queryKey: ["disciplina-revisoes"] }),
      ]),
  });
}

/** Limite de revisões do contrato. `null` volta a "não informado". */
export function useDefinirRevisoesIncluidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ disciplinaId, incluidas }: { disciplinaId: string; incluidas: number | null }) => {
      const { error } = await supabase
        .from("projeto_disciplinas")
        .update({ revisoes_incluidas: incluidas })
        .eq("id", disciplinaId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projeto-disciplinas"] }),
  });
}
