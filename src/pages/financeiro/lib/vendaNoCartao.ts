import { parseCurrencyString } from "@/lib/currencyUtils";
import { ehCartao, recebimentoDaVenda, valorDaTaxa, type Maquininha, type Recebimento } from "@/lib/maquininha";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import type { FormInput } from "./lancamentoFormSchema";

/** As ativas e a do lançamento: excluir a maquininha não pode apagar a taxa de uma venda antiga ao editar. */
export function maquininhasDoForm(ativas: Maquininha[], lancamento: Lancamento | null | undefined): Maquininha[] {
  const id = lancamento?.maquininha_id;
  if (!id || ativas.some((m) => m.id === id)) return ativas;
  const taxa = lancamento.maquininha_taxa_pct ?? 0;
  return [
    ...ativas,
    {
      id,
      nome: lancamento.maquininha_nome ?? "Maquininha excluída",
      conta_id: null,
      taxa_debito: taxa,
      dias_debito: 0,
      taxas_credito: { "1": taxa },
      dias_credito: 0,
      recebimento: "de_uma_vez",
    },
  ];
}

/** O que a venda do formulário rende e quando cai. Null fora do cartão ou sem maquininha. */
export function vendaDoForm(
  d: Pick<FormInput, "maquininhaId" | "formaPagamento" | "parcelas" | "valorTotal" | "dataVencimento">,
  maquininhas: Maquininha[],
  lancamento: Lancamento | null | undefined
): Recebimento | null {
  const forma = d.formaPagamento ?? "";
  const m = ehCartao(forma) ? maquininhas.find((x) => x.id === d.maquininhaId) : undefined;
  if (!m || !d.dataVencimento) return null;
  const valor = parseCurrencyString(d.valorTotal);
  const parcelas = Math.min(60, Math.max(1, parseInt(d.parcelas || "1") || 1));
  const venda = recebimentoDaVenda(m, { forma, valor, parcelas, data: d.dataVencimento });
  if (!lancamento) return venda;

  // Editando, a linha já é um depósito: não se divide, e a data é a do vencimento. A taxa do dia da
  // venda só muda se a pessoa mudar a maquininha, a forma ou as parcelas.
  const mesma =
    lancamento.maquininha_id === m.id &&
    lancamento.forma_pagamento === forma &&
    lancamento.maquininha_parcelas === venda.parcelas;
  const taxaPct = mesma ? (lancamento.maquininha_taxa_pct ?? venda.taxaPct) : venda.taxaPct;
  const taxa = valorDaTaxa(valor, taxaPct);
  return {
    taxaPct,
    parcelas: venda.parcelas,
    partes: [{ data: d.dataVencimento, valor, taxa }],
    taxa,
    liquido: Math.round((valor - taxa) * 100) / 100,
  };
}
