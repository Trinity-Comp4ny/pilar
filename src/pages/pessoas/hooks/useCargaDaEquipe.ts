import { useQuery } from "@tanstack/react-query";
import { PROJECT_STATUS } from "@/constants";
import { supabase } from "@/integrations/supabase/client";
import { calcularCargas, type Carga, type TrabalhoAberto } from "../lib/cargaDaEquipe";

/** Projeto encerrado ou parado não pesa na semana de ninguém. */
const FORA = `("${PROJECT_STATUS.CONCLUIDO}","${PROJECT_STATUS.CANCELADO}","${PROJECT_STATUS.PARALISADO}")`;

/** Disciplinas e tarefas abertas por pessoa. A RLS decide o que cada um enxerga. */
export function useCargaDaEquipe() {
  return useQuery({
    queryKey: ["pessoas", "carga"],
    staleTime: 1000 * 60,
    queryFn: async (): Promise<Map<string, Carga>> => {
      const [disciplinas, tarefas] = await Promise.all([
        supabase
          .from("projeto_disciplina_responsaveis")
          .select(
            "pessoa_id, disciplina:projeto_disciplinas!inner(projeto_id, data_fim, status, projeto:projetos!inner(id))"
          )
          .is("disciplina.data_fim_real", null)
          .is("disciplina.projeto.deleted_at", null)
          .not("disciplina.projeto.status", "in", FORA),
        supabase
          .from("tarefa_responsaveis")
          .select("pessoa_id, tarefa:tarefas!inner(prazo, projeto_id, obra_id)")
          .neq("tarefa.status", "concluida"),
      ]);
      if (disciplinas.error) throw disciplinas.error;
      if (tarefas.error) throw tarefas.error;
      const abertos: TrabalhoAberto[] = [
        ...(disciplinas.data ?? [])
          .filter((d) => d.disciplina.status !== "Concluído")
          .map((d) => ({
            pessoaId: d.pessoa_id,
            prazo: d.disciplina.data_fim,
            projetoId: d.disciplina.projeto_id,
            obraId: null,
          })),
        ...(tarefas.data ?? []).map((t) => ({
          pessoaId: t.pessoa_id,
          prazo: t.tarefa.prazo,
          projetoId: t.tarefa.projeto_id,
          obraId: t.tarefa.obra_id,
        })),
      ];
      return calcularCargas(abertos);
    },
  });
}
