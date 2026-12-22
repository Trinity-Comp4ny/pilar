import { normalizar } from "@/lib/ajudaBusca";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";
import type { DisciplinaLinha } from "./disciplinasCalc";
import { linhasDoFluxo } from "./escopo";

export const MIN_BRIEFING = 20;
export const MAX_BRIEFING = 12000;

export interface ItemDoRascunho {
  nome: string;
  entregaveis: string[];
  trecho: string;
}

export interface RascunhoDeEscopo {
  local: string | null;
  area_m2: number | null;
  itens: ItemDoRascunho[];
  perguntas: string[];
}

const chave = (t: string) => normalizar(t.trim());

/** O que já está anotado no lead, do mais antigo ao mais novo, para a pessoa conferir antes de mandar ler. */
export function briefingDoLead(notas: string | null | undefined, atividades: { texto: string }[]): string {
  return [notas, ...atividades.map((a) => a.texto)]
    .map((t) => t?.trim())
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_BRIEFING);
}

/**
 * Leva os itens escolhidos para o escopo. O que a pessoa já preencheu fica: disciplina repetida só ganha entregáveis se
 * estava sem. Prazo vem do fluxo do escritório, nunca do briefing, e valor fica em branco.
 */
export function juntarAoEscopo(
  linhas: DisciplinaLinha[],
  itens: ItemDoRascunho[],
  disciplinasDoFluxo: FluxoDisciplinaTemplate[]
): DisciplinaLinha[] {
  const doFluxo = new Map(linhasDoFluxo(disciplinasDoFluxo).map((l) => [chave(l.disciplina), l]));
  const resultado = linhas.filter((l) => l.disciplina.trim() || l.valor_venda || l.entregaveis || l.prazo_dias);
  for (const item of itens) {
    const entregaveis = item.entregaveis.join(", ") || undefined;
    const i = resultado.findIndex((l) => chave(l.disciplina) === chave(item.nome));
    if (i >= 0) {
      if (!resultado[i].entregaveis?.trim()) resultado[i] = { ...resultado[i], entregaveis };
      continue;
    }
    const padrao = doFluxo.get(chave(item.nome));
    resultado.push({
      id: crypto.randomUUID(),
      disciplina: item.nome,
      horas_estimadas: 0,
      custo_hora: 0,
      valor_venda: 0,
      ...padrao,
      ...(entregaveis ? { entregaveis } : {}),
    });
  }
  return resultado;
}
