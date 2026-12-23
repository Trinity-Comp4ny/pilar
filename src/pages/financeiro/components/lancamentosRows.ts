import { diffDays, parseDate, startOfWeek } from "@/lib/cronograma";
import { isPaidStatus } from "@/lib/pagamento";
import type { StatusTone } from "@/lib/status";
import type { Lancamento } from "../hooks/useLancamentosUnified";

export type FlatRow =
  | { kind: "item"; data: Lancamento; isChild: boolean }
  | { kind: "group"; groupId: string; items: Lancamento[] }
  | { kind: "semana"; id: string; rotulo: string };

/** Título em aberto que já recebeu parte do pagamento: quanto valia e quanto já foi pago (SPEC 204). */
export function parteJaPaga(l: Lancamento): { total: number; pago: number } | null {
  if (isPaidStatus(l) || l.status === "Cancelado" || !l.valor_original || l.valor_original <= l.valor) return null;
  return { total: l.valor_original, pago: Math.round((l.valor_original - l.valor) * 100) / 100 };
}

/** Venda no cartão: o que cai no banco. Null quando não há taxa a descontar. */
export const liquidoDaVenda = (l: Lancamento): number | null =>
  l.tipo === "receita" && l.taxa_maquininha ? Math.round((l.valor - l.taxa_maquininha) * 100) / 100 : null;

/** A taxa do cartão some e volta junto com a venda: marcada com ela, não precisa de exclusão própria. */
export const semTaxaDaVenda = (rows: Lancamento[]): Lancamento[] =>
  rows.filter((l) => !l.taxa_de_receita_id || !rows.some((r) => r.tipo === "receita" && r.id === l.taxa_de_receita_id));

export const isOverdue = (l: Lancamento): boolean => {
  // No cartão quem vence é a fatura, não a compra.
  if (isPaidStatus(l) || l.fatura_id) return false;
  if (!l.data_vencimento) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const venc = new Date(l.data_vencimento + "T00:00:00");
  return venc < today;
};

export const stripParcelaSuffix = (desc: string) => desc.replace(/\s*\(\d+\/\d+\)$/, "").trim();

export function rowKey(l: Lancamento): string {
  return `${l.tipo}-${l.id}`;
}

const ordemDaParcela = (a: Lancamento, b: Lancamento) => (a.parcela_numero ?? 0) - (b.parcela_numero ?? 0);

/**
 * Monta as linhas da tabela agrupando as parcelas de um mesmo plano (spec 033). A linha-grupo
 * resume só as parcelas do período; ao EXPANDIR, os filhos são o plano inteiro: as parcelas
 * que caem em outros meses entram junto (`parcelasDoPlano`), senão a pessoa vê só a parcela do
 * mês e não consegue editar as outras (BEZ-442). Parcela do período prevalece sobre a cópia do plano.
 */
export function montarLinhasAgrupadas(
  items: Lancamento[],
  expandedGroups: Set<string>,
  parcelasDoPlano: Map<string, Lancamento[]> = new Map()
): FlatRow[] {
  const ehParcela = (l: Lancamento) => !!l.grupo_parcela && !!l.parcela_total && l.parcela_total > 1;

  const grupos = new Map<string, Lancamento[]>();
  for (const l of items) {
    if (!ehParcela(l)) continue;
    const arr = grupos.get(l.grupo_parcela!) ?? [];
    arr.push(l);
    grupos.set(l.grupo_parcela!, arr);
  }

  const filhosDe = (gid: string, doPeriodo: Lancamento[]) => {
    const ids = new Set(doPeriodo.map(rowKey));
    const fora = (parcelasDoPlano.get(gid) ?? []).filter((p) => !ids.has(rowKey(p)));
    return [...doPeriodo, ...fora].sort(ordemDaParcela);
  };

  const emitidos = new Set<string>();
  const resultado: FlatRow[] = [];
  const emitirGrupo = (gid: string) => {
    emitidos.add(gid);
    const doPeriodo = [...grupos.get(gid)!].sort(ordemDaParcela);
    resultado.push({ kind: "group", groupId: gid, items: doPeriodo });
    if (expandedGroups.has(gid)) {
      for (const item of filhosDe(gid, doPeriodo)) resultado.push({ kind: "item", data: item, isChild: true });
    }
  };

  // O grupo aparece na posição da sua primeira parcela do período.
  const ancora = new Map<string, string>();
  for (const [gid, doPeriodo] of grupos) {
    const primeira = doPeriodo.reduce((best, cur) =>
      (cur.parcela_numero ?? Infinity) < (best.parcela_numero ?? Infinity) ? cur : best
    );
    ancora.set(gid, rowKey(primeira));
  }

  for (const l of items) {
    if (!ehParcela(l)) {
      resultado.push({ kind: "item", data: l, isChild: false });
    } else if (!emitidos.has(l.grupo_parcela!) && ancora.get(l.grupo_parcela!) === rowKey(l)) {
      emitirGrupo(l.grupo_parcela!);
    }
  }
  for (const gid of grupos.keys()) if (!emitidos.has(gid)) emitirGrupo(gid);
  return resultado;
}

/** Nome da semana de uma data, em relação a hoje. */
export function rotuloDaSemana(dia: string | null, hoje: Date = new Date()): string {
  const data = parseDate(dia);
  if (!data) return "Sem data";
  const inicio = startOfWeek(data);
  const semanas = Math.round(diffDays(startOfWeek(parseDate(chaveDoDia(hoje))!), inicio) / 7);
  if (semanas === 0) return "Esta semana";
  if (semanas === 1) return "Próxima semana";
  if (semanas === -1) return "Semana passada";
  return `Semana de ${inicio.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })}`;
}

const chaveDoDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Separa as linhas por semana. Só faz sentido com a lista ordenada por data, que no banco é a do
 * pagamento quando houve e a do vencimento quando não. A parcela aberta dentro do grupo segue o grupo.
 */
export function separarPorSemana(linhas: FlatRow[], hoje: Date = new Date()): FlatRow[] {
  const saida: FlatRow[] = [];
  let atual = "";
  for (const linha of linhas) {
    if (linha.kind !== "semana" && !(linha.kind === "item" && linha.isChild)) {
      const l = linha.kind === "group" ? linha.items[0] : linha.data;
      const rotulo = rotuloDaSemana(l.data_efetivacao ?? l.data_vencimento, hoje);
      if (rotulo !== atual) {
        atual = rotulo;
        saida.push({ kind: "semana", id: `${rotulo}-${saida.length}`, rotulo });
      }
    }
    saida.push(linha);
  }
  return saida;
}

/** Situação em palavras de quem cobra e paga. "Pendente" não dizia o que falta. */
export function situacaoDoLancamento(l: Lancamento): { rotulo: string; tom: StatusTone } {
  if (isPaidStatus(l)) return { rotulo: l.status, tom: "positive" };
  if (isOverdue(l)) return { rotulo: "Atrasado", tom: "danger" };
  if (l.status !== "Pendente" || l.tipo === "transferencia") return { rotulo: l.status, tom: "neutral" };
  if (parteJaPaga(l)) return { rotulo: "Parcial", tom: "warning" };
  return { rotulo: l.tipo === "receita" ? "A receber" : "A pagar", tom: "info" };
}
