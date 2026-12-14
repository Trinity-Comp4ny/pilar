/** Param de URL que abre o painel de um lançamento (link direto para a parcela). */
export const PARAM_LANCAMENTO = "lancamento";

/** Link direto para o detalhe de um lançamento na aba Lançamentos do Financeiro. */
export const linkDoLancamento = (id: string) =>
  `/gestao/financeiro?tab=lancamentos&${PARAM_LANCAMENTO}=${encodeURIComponent(id)}`;
