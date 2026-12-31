import { useOrdemQuadro } from "@/hooks/useOrdemQuadro";
import type { KanbanSort } from "@/lib/kanbanSort";
import { TAREFAS_SORT_ACESSORES, TAREFAS_SORT_DA_ORDEM } from "./ordenacao";
import { colunaDaEtapa, type ItemTrabalho } from "./useItensTrabalho";
import type { Etapa } from "@/hooks/tarefas/useEtapas";

const chaveDoItem = (i: ItemTrabalho) => i.key;

type Opcoes = {
  sort: KanbanSort;
  onSort: (sort: KanbanSort) => void;
  itens: ItemTrabalho[];
  /** Todos os itens, sem filtro: a ordem é guardada sobre a coluna inteira. */
  todos: ItemTrabalho[];
  etapas: Etapa[];
  onMover: (item: ItemTrabalho, destinoEtapaId: string) => void;
};

/** A ordem das tarefas, a mesma no quadro e na lista: ordena a coluna e trata o soltar. */
export function useOrdemTarefas({ sort, onSort, itens, todos, etapas, onMover }: Opcoes) {
  const { ordenar, soltar } = useOrdemQuadro<ItemTrabalho>({
    quadro: "tarefas",
    sort,
    setSort: onSort,
    padrao: TAREFAS_SORT_DA_ORDEM,
    acessores: TAREFAS_SORT_ACESSORES,
    idDe: chaveDoItem,
  });

  const mover = (key: string, etapaId: string, antesDe: string | null) => {
    const item = itens.find((i) => i.key === key);
    if (!item) return;
    const origem = colunaDaEtapa(item, etapas);
    const naColuna = todos.filter((i) => colunaDaEtapa(i, etapas) === etapaId);
    soltar(etapaId, key, antesDe, naColuna);
    if (origem !== etapaId) onMover(item, etapaId);
  };

  return { ordenar, mover };
}
