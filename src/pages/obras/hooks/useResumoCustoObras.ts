import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { realizadoPorEtapa, SEM_ETAPA } from "@/lib/obras";
import { montarOrcadoRealizado, type NoFinanceiro } from "@/lib/orcadoRealizado";
import { emPaginas } from "@/lib/emPaginas";
import type { ResumoCusto } from "@/pages/obras/lib/semaforoCusto";

/** Previsto e realizado de cada obra da empresa, para o semáforo dos cards. Três consultas em páginas, sem N+1. */
export function useResumoCustoObras() {
  return useQuery({
    queryKey: ["obras", "resumo-custo"],
    queryFn: async (): Promise<Map<string, ResumoCusto>> => {
      const [nos, orcamentos, lancamentos] = await Promise.all([
        emPaginas((de, ate) =>
          supabase
            .from("obra_frente")
            .select("id, obra_id, parent_id, nivel, nome, ordem, created_at")
            .order("id")
            .range(de, ate)
        ),
        emPaginas((de, ate) =>
          supabase
            .from("obra_orcamento_etapa")
            .select("obra_id, obra_frente_id, valor_previsto")
            .order("obra_frente_id")
            .range(de, ate)
        ),
        emPaginas((de, ate) =>
          supabase
            .from("obra_conta_lancamento")
            .select("obra_id, tipo, valor, obra_frente_id")
            .eq("tipo", "despesa")
            .order("id")
            .range(de, ate)
        ),
      ]);

      const porObra = <T extends { obra_id: string }>(linhas: T[]) => {
        const m = new Map<string, T[]>();
        for (const l of linhas) m.set(l.obra_id, [...(m.get(l.obra_id) ?? []), l]);
        return m;
      };
      const nosPorObra = porObra(nos);
      const orcPorObra = porObra(orcamentos);
      const lancPorObra = porObra(lancamentos);

      const resumo = new Map<string, ResumoCusto>();
      for (const obraId of new Set([...nosPorObra.keys(), ...lancPorObra.keys()])) {
        const previsto = new Map<string, number>();
        for (const o of orcPorObra.get(obraId) ?? []) previsto.set(o.obra_frente_id, Number(o.valor_previsto));
        const realizado = realizadoPorEtapa(lancPorObra.get(obraId) ?? []);
        const arvore = montarOrcadoRealizado(
          (nosPorObra.get(obraId) ?? []) as NoFinanceiro[],
          previsto,
          realizado,
          realizado[SEM_ETAPA] ?? 0
        );
        resumo.set(obraId, { previsto: arvore.totalPrevisto, realizado: arvore.totalRealizado });
      }
      return resumo;
    },
    staleTime: 1000 * 60 * 3,
  });
}
