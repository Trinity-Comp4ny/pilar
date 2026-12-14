import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { etapasAReceber, type EtapaAReceber, type LinhaMarco } from "../lib/etapasAReceber";

/**
 * Etapas de cobrança por etapa ainda não concluídas, de todos os projetos (previstas e sem data).
 * RLS de projeto_marcos_cobranca exige can_view_financeiro; sem acesso a lista vem vazia.
 */
export function useEtapasAReceber() {
  return useQuery({
    queryKey: ["financeiro-etapas-a-receber"],
    staleTime: 60 * 1000,
    queryFn: async (): Promise<EtapaAReceber[]> => {
      const { data, error } = await supabase
        .from("projeto_marcos_cobranca")
        .select(
          "id, ordem, nome, percentual, prazo_limite, data_conclusao, projeto_id, projetos_safe(nome, valor_contrato)"
        );
      if (error) throw error;
      const linhas: LinhaMarco[] = (data ?? []).map((m) => ({
        id: m.id,
        ordem: m.ordem,
        nome: m.nome,
        percentual: Number(m.percentual),
        prazo_limite: m.prazo_limite,
        data_conclusao: m.data_conclusao,
        projeto_id: m.projeto_id,
        projeto_nome: m.projetos_safe?.nome ?? "Projeto",
        valor_contrato: Number(m.projetos_safe?.valor_contrato ?? 0),
      }));
      return etapasAReceber(linhas);
    },
  });
}
