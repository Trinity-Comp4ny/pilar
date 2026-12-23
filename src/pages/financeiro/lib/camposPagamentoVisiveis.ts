import { ehCartao } from "@/lib/maquininha";

/** Que campos do pagamento aparecem. Fora do componente porque o formulário precisa contar para fechar a grade. */

export const mostraMaquininha = (isReceita: boolean, forma: string | undefined, maquininhas: unknown[]) =>
  isReceita && ehCartao(forma) && maquininhas.length > 0;

/** No crédito quem se paga é a fatura; na maquininha, o depósito ainda não caiu. */
export const mostraSituacao = (c: { noCredito: boolean; status: string; caiDepois: boolean }) =>
  !c.caiDepois && (!c.noCredito || c.status === "Pago");

/** Na edição só interessa em quantas vezes o cliente passou, porque muda a taxa. Débito é sempre uma. */
export const mostraParcelas = (c: { isEdit: boolean; venda: unknown; forma: string | undefined }) =>
  c.venda ? c.forma === "Cartão de Crédito" : !c.isEdit;
