import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { aplicarPlanoFluxoNoProjeto } from "@/hooks/useProjetoDisciplinas";
import { marcarFluxoVisto } from "@/pages/projetos/hooks/versaoDoFluxo";
import { planoDoProjeto, type PlanoDoProjeto } from "@/pages/projetos/lib/planoDoFluxo";
import { normalizeFluxoDisciplinas } from "@/types/fluxoDisciplinas";

export interface AvisoDoFluxo extends PlanoDoProjeto {
  fluxoId: string;
  nomeFluxo: string;
}

/** `null` quando não há o que avisar: sem fluxo, já conferido ou sem diferença. */
export function useAvisoDoFluxo(projetoId: string, enabled: boolean) {
  return useQuery({
    // Prefixo "projeto-disciplinas": mudar uma disciplina refaz a comparação.
    queryKey: ["projeto-disciplinas", "aviso-fluxo", projetoId],
    enabled,
    queryFn: async (): Promise<AvisoDoFluxo | null> => {
      const { data: projeto, error } = await supabase
        .from("projetos")
        .select("fluxo_id, fluxo_visto_em, status, data_inicio")
        .eq("id", projetoId)
        .single();
      if (error) throw error;
      if (!projeto.fluxo_id) return null;

      const { data: fluxo, error: erroFluxo } = await supabase
        .from("fluxos_disciplinas")
        .select("nome, etapas, updated_at")
        .eq("id", projeto.fluxo_id)
        .is("deleted_at", null)
        .maybeSingle();
      if (erroFluxo) throw erroFluxo;
      if (!fluxo) return null;
      const visto = projeto.fluxo_visto_em;
      if (visto && fluxo.updated_at && new Date(visto) >= new Date(fluxo.updated_at)) return null;

      const { data: disciplinas, error: erroDiscs } = await supabase
        .from("projeto_disciplinas")
        .select("id, nome, ordem_etapa, status, etapa_manual")
        .eq("projeto_id", projetoId);
      if (erroDiscs) throw erroDiscs;

      const r = planoDoProjeto(normalizeFluxoDisciplinas(fluxo.etapas), projeto, disciplinas ?? []);
      return r.temAlgo ? { ...r, fluxoId: projeto.fluxo_id, nomeFluxo: fluxo.nome } : null;
    },
  });
}

export function useResolverAvisoDoFluxo(projetoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ aviso, aplicar }: { aviso: AvisoDoFluxo; aplicar: boolean }) => {
      if (aplicar) await aplicarPlanoFluxoNoProjeto(projetoId, aviso.plano);
      await marcarFluxoVisto(projetoId, aviso.fluxoId);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["projeto-disciplinas"] });
      qc.invalidateQueries({ queryKey: ["projetos"] });
    },
  });
}
