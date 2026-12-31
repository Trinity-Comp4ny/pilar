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

const OPERACOES_MCP = {
  converter_lead: "Virar cliente",
  converter_proposta: "Virar projeto",
  convidar_portal: "Convidar para o portal",
  marcar_recebido: "Marcar como recebida",
  marcar_pago: "Marcar como paga",
  quitar_parcela: "Quitar parcelas",
  pagar_fatura: "Pagar",
  criar_conta: "Criar conta",
  criar_cartao: "Criar cartão",
  criar_marco: "Criar marco",
  criar_aditivo: "Criar aditivo",
  criar_pessoa: "Cadastrar pessoa",
  fechar_folha: "Fechar folha",
} as const;
export type OperacaoMcp = keyof typeof OPERACOES_MCP;

export function ehOperacaoMcp(valor: unknown): valor is OperacaoMcp {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(OPERACOES_MCP, valor);
}

/** Título do pedido, igual em Pendências e em Integrações. */
export function tituloOperacao(operacao: string, nome: string): string {
  return `${ehOperacaoMcp(operacao) ? OPERACOES_MCP[operacao] : "Pedido"}: ${nome}`;
}
