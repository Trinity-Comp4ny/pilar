import type { KanbanColumnActions } from "@/components/kanban/KanbanColumnMenu";
import type { ProjetoEtapa } from "@/pages/projetos/hooks/useProjetoEtapas";

/** Menu da coluna de projetos, o mesmo no computador e no celular. */
export function acoesDaEtapa(
  etapa: ProjetoEtapa,
  idx: number,
  total: number,
  fazer: {
    onEditar: (etapa: ProjetoEtapa) => void;
    onReordenar: (etapaId: string, dir: -1 | 1) => void;
    onExcluir: (etapa: ProjetoEtapa) => void;
  }
): KanbanColumnActions {
  return {
    primeira: idx === 0,
    ultima: idx >= total - 1,
    onEditar: () => fazer.onEditar(etapa),
    onMover: (dir) => fazer.onReordenar(etapa.id, dir),
    onExcluir: () => fazer.onExcluir(etapa),
  };
}
