import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { emPaginas } from "@/lib/emPaginas";
import type { DisciplinaDoRelatorio } from "./prazos";

/** Disciplinas de todos os projetos, com revisões e responsáveis (SPEC 209). Projeto de exemplo fica de fora. */
export function useRelatorioPrazos() {
  return useQuery({
    queryKey: ["relatorio-prazos"],
    staleTime: 2 * 60 * 1000,
    queryFn: async (): Promise<DisciplinaDoRelatorio[]> => {
      const linhas = await emPaginas((de, ate) =>
        supabase
          .from("projeto_disciplinas")
          .select(
            "id, nome, data_inicio, data_fim, data_fim_base, data_fim_real, revisoes_incluidas, projetos!inner(id, nome, exemplo, deleted_at), projeto_disciplina_responsaveis(pessoas(nome)), projeto_disciplina_revisoes(solicitada_em, causa, created_at)"
          )
          .is("projetos.deleted_at", null)
          .eq("projetos.exemplo", false)
          .order("id")
          .range(de, ate)
      );
      return linhas.map((d) => ({
        id: d.id,
        nome: d.nome,
        projetoId: d.projetos.id,
        projeto: d.projetos.nome,
        responsaveis: d.projeto_disciplina_responsaveis.flatMap((r) => (r.pessoas ? [r.pessoas.nome] : [])),
        inicio: d.data_inicio,
        combinado: d.data_fim_base ?? d.data_fim,
        concluida: d.data_fim_real,
        incluidas: d.revisoes_incluidas,
        revisoes: [...d.projeto_disciplina_revisoes]
          .sort((a, b) => a.solicitada_em.localeCompare(b.solicitada_em) || a.created_at.localeCompare(b.created_at))
          .map((r) => ({ em: r.solicitada_em, causa: r.causa })),
      }));
    },
  });
}
