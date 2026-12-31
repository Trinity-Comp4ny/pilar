/** Frases dos pedidos que um app de IA preparou, para a fila de aprovação e o histórico. */
export const STATUS_TAREFA = { a_fazer: "A fazer", fazendo: "Fazendo", concluida: "Concluída" } as const;
export type StatusTarefa = keyof typeof STATUS_TAREFA;

export function ehStatusTarefa(valor: unknown): valor is StatusTarefa {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(STATUS_TAREFA, valor);
}

export function tituloTarefas(quantidade: number, destino: StatusTarefa): string {
  const tarefas = quantidade === 1 ? "1 tarefa" : `${quantidade} tarefas`;
  return destino === "concluida" ? `Concluir ${tarefas}` : `Mover ${tarefas} para ${STATUS_TAREFA[destino]}`;
}

/** Título do pedido de converter ou convidar, igual em Pendências e em Integrações. */
export function tituloOperacao(operacao: string, nome: string): string {
  if (operacao === "converter_lead") return `Virar cliente: ${nome}`;
  if (operacao === "converter_proposta") return `Virar projeto: ${nome}`;
  return `Convidar para o portal: ${nome}`;
}
