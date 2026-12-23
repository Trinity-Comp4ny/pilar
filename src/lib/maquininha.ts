import { addDays } from "date-fns";
import { taxaDoMeio, type MeioRecebimento } from "@/lib/margemLiquida";

/** Maquininha de cartão cadastrada na Carteira (SPEC 212). */
export interface Maquininha {
  id: string;
  nome: string;
  conta_id: string | null;
  taxa_debito: number;
  dias_debito: number;
  /** Taxa (%) por número de parcelas. Vale a maior faixa que não passa do número. */
  taxas_credito: Record<string, number>;
  dias_credito: number;
  /** Venda parcelada: cai tudo de uma vez ou uma parcela a cada 30 dias. */
  recebimento: "de_uma_vez" | "mes_a_mes";
}

export const ehCartao = (forma: string | null | undefined) =>
  forma === "Cartão de Crédito" || forma === "Cartão de Débito";

/** A calculadora de margem das propostas usa as mesmas taxas: uma opção por forma. */
export const meiosDaMaquininha = (m: Maquininha): MeioRecebimento[] => [
  { id: `${m.id}-credito`, nome: `${m.nome}, crédito`, taxa_pct: 0, faixas: m.taxas_credito },
  { id: `${m.id}-debito`, nome: `${m.nome}, débito`, taxa_pct: m.taxa_debito },
];

const cent = (v: number) => Math.round(v * 100);

/** Mesma conta da coluna `receitas.taxa_maquininha`, em inteiros para o meio centavo não escorregar. */
export const valorDaTaxa = (valor: number, taxaPct: number) => Math.round((cent(valor) * cent(taxaPct)) / 10000) / 100;

export interface VendaNoCartao {
  forma: string;
  valor: number;
  parcelas: number;
  /** Dia em que o cliente passou o cartão. */
  data: Date;
}

export interface Recebimento {
  taxaPct: number;
  /** Em quantas vezes o cliente pagou (débito é sempre uma). */
  parcelas: number;
  /** O que cai na conta: uma parte por depósito, com o valor cheio e a sua taxa. */
  partes: { data: Date; valor: number; taxa: number }[];
  taxa: number;
  liquido: number;
}

/** Quanto e quando a venda cai na conta. A última parte absorve o arredondamento. */
export function recebimentoDaVenda(m: Maquininha, venda: VendaNoCartao): Recebimento {
  const debito = venda.forma === "Cartão de Débito";
  const parcelas = debito ? 1 : venda.parcelas;
  const taxaPct = debito ? m.taxa_debito : taxaDoMeio(meiosDaMaquininha(m)[0], parcelas);
  const primeira = addDays(venda.data, debito ? m.dias_debito : m.dias_credito);
  const n = m.recebimento === "mes_a_mes" ? parcelas : 1;
  const total = cent(venda.valor);
  const parte = Math.round(total / n);
  const partes = Array.from({ length: n }, (_, i) => {
    const valor = (i === n - 1 ? total - parte * (n - 1) : parte) / 100;
    return { data: addDays(primeira, i * 30), valor, taxa: valorDaTaxa(valor, taxaPct) };
  });
  const taxa = partes.reduce((s, p) => s + cent(p.taxa), 0) / 100;
  return { taxaPct, parcelas, partes, taxa, liquido: (total - cent(taxa)) / 100 };
}
