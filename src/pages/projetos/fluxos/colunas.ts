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
