import { differenceInCalendarDays } from "date-fns";
import { parseDateLocal } from "@/lib/businessDays";

export interface DisciplinaDoRelatorio {
  id: string;
  nome: string;
  projetoId: string;
  projeto: string;
  responsaveis: string[];
  inicio: string | null;
  /** Data combinada (linha de base); sem ela, a prevista. */
  combinado: string | null;
  /** Só existe quando a disciplina foi concluída. */
  concluida: string | null;
  incluidas: number | null;
  /** Da mais antiga para a mais nova: a posição é o número da revisão. */
  revisoes: { em: string; causa: string | null }[];
}

export interface Periodo {
  de?: string;
  ate?: string;
}

export interface LinhaPrazo {
  chave: string;
  rotulo: string;
  /** Concluídas no período com data combinada: a base das contas de prazo. */
  concluidas: number;
  noPrazo: number;
  /** Média de dias só das que atrasaram; sem atraso, `null`. */
  atrasoMedio: number | null;
  /** Dias trabalhados a mais (ou a menos) que o combinado: 0,17 é 17% a mais. */
  desvio: number | null;
  revisoes: number;
  alem: number;
  alemDoCliente: number;
}

export type AgruparPor = "disciplina" | "projeto" | "responsavel";
export const SEM_RESPONSAVEL = "Sem responsável";

const dias = (de: string, ate: string) => differenceInCalendarDays(parseDateLocal(ate), parseDateLocal(de));
const dentro = (dia: string, { de, ate }: Periodo) => (!de || dia >= de) && (!ate || dia <= ate);

function somar(disciplinas: DisciplinaDoRelatorio[], periodo: Periodo): Omit<LinhaPrazo, "chave" | "rotulo"> {
  let concluidas = 0;
  let noPrazo = 0;
  let diasDeAtraso = 0;
  let diasCombinados = 0;
  let diasReais = 0;
  let revisoes = 0;
  let alem = 0;
  let alemDoCliente = 0;
  for (const d of disciplinas) {
    if (d.concluida && d.combinado && dentro(d.concluida, periodo)) {
      concluidas++;
      const atraso = dias(d.combinado, d.concluida);
      if (atraso > 0) diasDeAtraso += atraso;
      else noPrazo++;
      // Data de início fora de ordem não mede duração.
      if (d.inicio && d.inicio <= d.combinado && d.inicio <= d.concluida) {
        diasCombinados += dias(d.inicio, d.combinado) + 1;
        diasReais += dias(d.inicio, d.concluida) + 1;
      }
    }
    d.revisoes.forEach((r, i) => {
      if (!dentro(r.em, periodo)) return;
      revisoes++;
      if (d.incluidas === null || i < d.incluidas) return;
      alem++;
      if (r.causa === "cliente") alemDoCliente++;
    });
  }
  const atrasadas = concluidas - noPrazo;
  return {
    concluidas,
    noPrazo,
    atrasoMedio: atrasadas ? diasDeAtraso / atrasadas : null,
    desvio: diasCombinados ? diasReais / diasCombinados - 1 : null,
    revisoes,
    alem,
    alemDoCliente,
  };
}

const GRUPOS: Record<AgruparPor, (d: DisciplinaDoRelatorio) => { chave: string; rotulo: string }[]> = {
  disciplina: (d) => [{ chave: d.nome.trim().toLocaleLowerCase("pt-BR"), rotulo: d.nome.trim() }],
  projeto: (d) => [{ chave: d.projetoId, rotulo: d.projeto }],
  // Quem divide a disciplina aparece nas duas linhas; o total não soma duas vezes.
  responsavel: (d) =>
    (d.responsaveis.length ? d.responsaveis : [SEM_RESPONSAVEL]).map((nome) => ({ chave: nome, rotulo: nome })),
};

/** Prazo e revisões por grupo. Fica de fora o grupo sem conclusão nem revisão no período. */
export function montarPrazos(disciplinas: DisciplinaDoRelatorio[], por: AgruparPor, periodo: Periodo) {
  const grupos = new Map<string, { rotulo: string; itens: DisciplinaDoRelatorio[] }>();
  for (const d of disciplinas) {
    for (const { chave, rotulo } of GRUPOS[por](d)) {
      const grupo = grupos.get(chave) ?? { rotulo, itens: [] };
      grupo.itens.push(d);
      grupos.set(chave, grupo);
    }
  }
  const linhas: LinhaPrazo[] = [...grupos]
    .map(([chave, g]) => ({ chave, rotulo: g.rotulo, ...somar(g.itens, periodo) }))
    .filter((l) => l.concluidas > 0 || l.revisoes > 0)
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  const semLimite = disciplinas.filter(
    (d) => d.incluidas === null && d.revisoes.some((r) => dentro(r.em, periodo))
  ).length;
  return { linhas, total: somar(disciplinas, periodo), semLimite };
}

export const textoDoDesvio = (v: number | null) => {
  if (v === null) return "–";
  const pct = Math.round(v * 100);
  return pct === 0 ? "Igual" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
};
export const textoDoAtraso = (v: number | null) => {
  if (v === null) return "–";
  const n = Math.max(1, Math.round(v));
  return `${n} ${n === 1 ? "dia" : "dias"}`;
};

/** Célula que começa como fórmula vira texto na planilha. */
const celula = (v: string | number) => {
  const s = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function prazosEmCsv(titulo: string, linhas: LinhaPrazo[]): string {
  const decimal = (v: number | null, vezes = 1) => (v === null ? "" : (v * vezes).toFixed(1).replace(".", ","));
  return [
    [
      titulo,
      "Concluídas",
      "No prazo",
      "Atraso médio (dias)",
      "Prazo real x combinado (%)",
      "Revisões",
      "Além do contrato",
      "Além, pedidas pelo cliente",
    ],
    ...linhas.map((l) => [
      l.rotulo,
      l.concluidas,
      l.noPrazo,
      decimal(l.atrasoMedio),
      // Número com sinal não é fórmula: vai sem o apóstrofo de proteção.
      { numero: decimal(l.desvio, 100) },
      l.revisoes,
      l.alem,
      l.alemDoCliente,
    ]),
  ]
    .map((linha) => linha.map((c) => (typeof c === "object" ? c.numero : celula(c))).join(";"))
    .join("\n");
}
