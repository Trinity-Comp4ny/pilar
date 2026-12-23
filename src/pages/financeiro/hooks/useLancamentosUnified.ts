// Tipos do domínio de lançamentos financeiros — compartilhados entre
// LancamentosTable, LancamentoFormDialog, LancamentoDetailSheet,
// GrupoParcelaActions e useLancamentosPaginados.
//
// Arquitetura de dados financeiros:
//   useLancamentosPaginados  → tabela paginada (keyset cursor, TanStack Query infinite)
//   useFinanceItems          → listas completas para Despesas/Receitas (TanStack Query)
//   useFinanceData           → KPIs e gráficos da VisaoGeral (TanStack Query)
//   useFinanceAuxData        → dados auxiliares do formulário (TanStack Query, staleTime 10min)

export type TipoLancamento = "receita" | "despesa" | "transferencia";
export type GrupoTipo = "finito" | "recorrente" | null;
export type GrupoStatus = "aberto" | "parcial" | "quitado" | "cancelado" | null;

export interface Lancamento {
  id: string;
  tipo: TipoLancamento;
  data_vencimento: string;
  data_efetivacao: string | null;
  data_competencia: string | null;
  descricao: string;
  valor: number;
  status: string;
  categoria_id: string | null;
  categoria_nome: string | null;
  projeto_id: string | null;
  projeto_nome: string | null;
  centro_custo_id: string | null;
  conta_id: string | null;
  conta_nome: string | null;
  contraparte_id: string | null;
  contraparte_tipo: string | null;
  contraparte_nome: string | null;
  forma_pagamento: string | null;
  cartao_id: string | null;
  parcela_numero: number | null;
  parcela_total: number | null;
  grupo_parcela: string | null;
  grupo_tipo: GrupoTipo;
  grupo_status: GrupoStatus;
  grupo_total_original: number | null;
  tags: string[] | null;
  transferencia_par_id: string | null;
  /**
   * A view `lancamentos` já tem essas colunas (get_lancamentos_pagina devolve o
   * SETOF inteiro e useLancamentosPaginados espalha a linha crua sem cortar
   * campo), só não estavam declaradas aqui. Opcionais só porque um objeto
   * `Lancamento` construído à mão (fora do spread do RPC) pode não trazê-las.
   */
  nota_fiscal?: string | null;
  observacao?: string | null;
  /** Compra no cartão: a fatura em que ela entra. É a fatura que vence e se paga. */
  fatura_id?: string | null;
  /** Valor cheio do título, quando difere de `valor` (parte já paga, ou juros e desconto na quitação). */
  valor_original?: number | null;
  /** Este lançamento é um pagamento parcial do título apontado (SPEC 204). */
  baixa_de_id?: string | null;
  juros?: number | null;
  multa?: number | null;
  desconto?: number | null;
  /** Venda no cartão (SPEC 212): `valor` é o cheio, e no banco cai `valor` menos `taxa_maquininha`. */
  maquininha_id?: string | null;
  maquininha_nome?: string | null;
  maquininha_parcelas?: number | null;
  maquininha_taxa_pct?: number | null;
  taxa_maquininha?: number | null;
  /** Esta despesa é a taxa do cartão da receita apontada: só muda por ela. */
  taxa_de_receita_id?: string | null;
  recorrente?: boolean;
  periodicidade?: string | null;
}
