import { duracaoEfetiva } from "@/lib/fluxoCascata";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";

/** Etapas (posições `ordem`) derivadas das disciplinas: não existe entidade "etapa" persistida. */
export function colunas(disciplinas: { ordem: number }[]): number[] {
  return Array.from(new Set(disciplinas.map((d) => d.ordem))).sort((a, b) => a - b);
}

/**
 * Prazo do fluxo em dias úteis: etapas em sequência, e cada etapa dura o que dura a disciplina
 * mais longa dela. Sem nenhuma duração informada, devolve `null` (não é zero dia).
 */
export function prazoPrevisto(disciplinas: FluxoDisciplinaTemplate[]): number | null {
  const total = colunas(disciplinas).reduce(
    (soma, ordem) =>
      soma + Math.max(0, ...disciplinas.filter((d) => d.ordem === ordem).map((d) => duracaoEfetiva(d) ?? 0)),
    0
  );
  return total > 0 ? total : null;
}

/** Reatribui `ordem` para ficar contígua (1..N), sem buracos depois de tirar ou mover. */
export function renumerar<T extends { ordem: number }>(disciplinas: T[]): T[] {
  const nova = new Map(colunas(disciplinas).map((ordem, i) => [ordem, i + 1]));
  return disciplinas.map((d) => ({ ...d, ordem: nova.get(d.ordem)! }));
}

export interface OpcaoDepoisDe {
  /** Quantas etapas vêm antes: 0 começa o fluxo. */
  valor: number;
  rotulo: string;
}

/** De quais etapas a disciplina pode depender e qual vale hoje. A própria disciplina fica de fora. */
export function depoisDe(disciplinas: { ordem: number; nome: string }[], indice: number) {
  const outras = disciplinas.filter((_, i) => i !== indice);
  const etapas = colunas(outras);
  const opcoes: OpcaoDepoisDe[] = [
    { valor: 0, rotulo: "Começa o fluxo" },
    ...etapas.map((ordem, i) => ({
      valor: i + 1,
      rotulo: outras
        .filter((d) => d.ordem === ordem)
        .map((d) => d.nome)
        .join(", "),
    })),
  ];
  return { opcoes, atual: etapas.filter((ordem) => ordem < disciplinas[indice].ordem).length };
}

/** Faz a disciplina começar quando a etapa escolhida terminar, em paralelo com quem já está ali. */
export function colocarDepoisDe<T extends { ordem: number; nome: string }>(
  disciplinas: T[],
  indice: number,
  valor: number
): T[] {
  // Sozinha na etapa, reescolher a mesma dependência a juntaria com a etapa seguinte.
  if (valor === depoisDe(disciplinas, indice).atual) return disciplinas;
  const etapas = colunas(disciplinas.filter((_, i) => i !== indice));
  const ordem = etapas[valor] ?? (etapas.at(-1) ?? 0) + 1;
  return renumerar(disciplinas.map((d, i) => (i === indice ? { ...d, ordem } : d)));
}

/** Troca a etapa inteira de lugar com a vizinha. */
export function moverEtapa<T extends { ordem: number }>(disciplinas: T[], ordem: number, passo: -1 | 1): T[] {
  const ordens = colunas(disciplinas);
  const vizinha = ordens[ordens.indexOf(ordem) + passo];
  if (vizinha === undefined) return disciplinas;
  return disciplinas.map((d) =>
    d.ordem === ordem ? { ...d, ordem: vizinha } : d.ordem === vizinha ? { ...d, ordem } : d
  );
}

/** Leva a etapa inteira de uma posição para outra (arraste); as do meio andam uma casa. */
export function moverEtapaPara<T extends { ordem: number }>(disciplinas: T[], de: number, para: number): T[] {
  const ordens = colunas(disciplinas);
  if (de === para || ordens[de] === undefined || ordens[para] === undefined) return disciplinas;
  ordens.splice(para, 0, ...ordens.splice(de, 1));
  return disciplinas.map((d) => ({ ...d, ordem: ordens.indexOf(d.ordem) + 1 }));
}
