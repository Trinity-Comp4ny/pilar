import type { PropostaDisciplinaInput } from "@/hooks/usePropostas";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";
import type { DisciplinaLinha } from "./disciplinasCalc";

/** Linha gravada, como vem de `proposta_disciplinas`. */
export type LinhaGravada = { id: string; disciplina: string } & {
  [K in Exclude<keyof PropostaDisciplinaInput, "disciplina">]?: number | string | null;
};

const numero = (v: unknown) => (v === null || v === undefined || v === "" ? undefined : Number(v));

export function linhaGravada(d: LinhaGravada): DisciplinaLinha {
  return {
    id: d.id,
    disciplina: d.disciplina,
    horas_estimadas: Number(d.horas_estimadas) || 0,
    custo_hora: Number(d.custo_hora) || 0,
    valor_venda: Number(d.valor_venda) || 0,
    entregaveis: (d.entregaveis as string | null | undefined) || undefined,
    prazo_dias: numero(d.prazo_dias),
    revisoes: numero(d.revisoes_incluidas),
    parcela_pct: numero(d.parcela_pct),
    etapa: numero(d.etapa),
  };
}

export function paraGravar(l: DisciplinaLinha): PropostaDisciplinaInput {
  return {
    disciplina: l.disciplina.trim(),
    horas_estimadas: l.horas_estimadas,
    custo_hora: l.custo_hora,
    valor_venda: l.valor_venda,
    entregaveis: l.entregaveis?.trim() || null,
    prazo_dias: l.prazo_dias ?? null,
    revisoes_incluidas: l.revisoes ?? null,
    parcela_pct: l.parcela_pct ?? null,
    etapa: l.etapa ?? null,
  };
}

/** O que o fluxo já sabe: disciplinas, entregáveis (checklist), prazo e paralelismo. */
export function linhasDoFluxo(disciplinas: FluxoDisciplinaTemplate[]): DisciplinaLinha[] {
  return [...disciplinas]
    .sort((a, b) => a.ordem - b.ordem)
    .map((d) => {
      const itens = d.checklist_padrao ?? [];
      const dias = itens.reduce((s, i) => s + (i.duracao_dias_uteis ?? 0), 0) || d.duracao_dias_uteis;
      return {
        id: crypto.randomUUID(),
        disciplina: d.nome,
        horas_estimadas: 0,
        custo_hora: 0,
        valor_venda: 0,
        entregaveis: itens.map((i) => i.texto).join(", ") || undefined,
        prazo_dias: dias || undefined,
        etapa: d.ordem,
      };
    });
}

/** Soma das etapas; dentro de uma etapa vale a disciplina mais longa. */
export function prazoTotal(linhas: DisciplinaLinha[]): number {
  const porEtapa = new Map<string, number>();
  for (const l of linhas) {
    const etapa = l.etapa === undefined ? l.id : String(l.etapa);
    porEtapa.set(etapa, Math.max(porEtapa.get(etapa) ?? 0, l.prazo_dias ?? 0));
  }
  return [...porEtapa.values()].reduce((s, v) => s + v, 0);
}

export const revisoesTotais = (linhas: DisciplinaLinha[]) => linhas.reduce((s, l) => s + (l.revisoes ?? 0), 0);

export function parcelaDa(linha: DisciplinaLinha, totalValor: number): number {
  if (linha.parcela_pct !== undefined) return linha.parcela_pct;
  return totalValor > 0 ? Math.round((linha.valor_venda / totalValor) * 100) : 0;
}

export function resumoParcelas(linhas: DisciplinaLinha[], totalValor: number): number {
  return linhas.filter((l) => l.disciplina.trim() && parcelaDa(l, totalValor) > 0).length;
}
