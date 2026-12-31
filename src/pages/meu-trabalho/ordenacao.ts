import { ORDEM_DO_QUADRO, type KanbanSort, type KanbanSortAccessors, type KanbanSortKey } from "@/lib/kanbanSort";
import { PRIORIDADE_ORDER } from "@/lib/tarefas/status";
import type { ItemTrabalho } from "./useItensTrabalho";

/** Chaves de ordenação que o quadro de Tarefas sabe aplicar (sem valor em R$). */
export const TAREFAS_SORT_KEYS: readonly KanbanSortKey[] = ["manual", "priority", "dueDate", "name", "created"];
export const TAREFAS_SORT_PADRAO: KanbanSort = ORDEM_DO_QUADRO;
/** Card que ninguém arrastou entra pela previsão. A lista também usa isto na ordem manual. */
export const TAREFAS_SORT_DA_ORDEM: KanbanSort = { key: "dueDate", dir: "asc" };

export const TAREFAS_SORT_ACESSORES: KanbanSortAccessors<ItemTrabalho> = {
  priority: (i) => PRIORIDADE_ORDER.indexOf(i.prioridade),
  dueDate: (i) => i.prazo,
  name: (i) => i.titulo,
  // Só a tarefa tem número sequencial; disciplina vai para o fim.
  created: (i) => i.numero,
};
