import { differenceInCalendarDays } from "date-fns";
import { parseDateLocal } from "@/lib/businessDays";
import type { ProjetoLido } from "./importarProjetos";

/** O que a planilha do próprio escritório já diz (SPEC 211). Só fatos: nada é estimado. */
export interface DiagnosticoDaImportacao {
  emAndamento: number;
  /** Soma dos contratos em andamento que têm valor; `null` quando nenhum tem. */
  valorEmAndamento: number | null;
  /** Abertos com prazo vencido, do mais atrasado para o menos. */
  atrasados: { id: string; nome: string; dias: number }[];
  /** Abertos sem prazo: ficam fora da conta de atraso. */
  semPrazo: number;
  /** Concluídos com prazo e data de conclusão: a base da conta de entrega. */
  entregues: number;
  entreguesDepois: number;
  /** Média de dias só dos que atrasaram. */
  atrasoMedio: number | null;
}

const dias = (de: string, ate: string) => differenceInCalendarDays(parseDateLocal(ate), parseDateLocal(de));

/** `null` quando a planilha não tem prazo nenhum: sem data não há o que mostrar. */
export function diagnosticar(projetos: ProjetoLido[], hoje: string): DiagnosticoDaImportacao | null {
  const abertos = projetos.filter((p) => p.status !== "Concluído" && p.status !== "Cancelado");
  const entregues = projetos.flatMap((p) =>
    p.status === "Concluído" && p.previsao && p.conclusao ? [dias(p.previsao, p.conclusao)] : []
  );
  if (entregues.length === 0 && !abertos.some((p) => p.previsao)) return null;
  const emAndamento = abertos.filter((p) => p.status !== "Planejamento");
  const comValor = emAndamento.filter((p) => p.valor);
  const depois = entregues.filter((d) => d > 0);
  return {
    emAndamento: emAndamento.length,
    valorEmAndamento: comValor.length ? comValor.reduce((soma, p) => soma + (p.valor ?? 0), 0) : null,
    atrasados: abertos
      .flatMap((p) =>
        p.previsao && p.previsao < hoje ? [{ id: p.id, nome: p.nome, dias: dias(p.previsao, hoje) }] : []
      )
      .sort((a, b) => b.dias - a.dias),
    semPrazo: abertos.filter((p) => !p.previsao).length,
    entregues: entregues.length,
    entreguesDepois: depois.length,
    atrasoMedio: depois.length ? Math.round(depois.reduce((soma, d) => soma + d, 0) / depois.length) : null,
  };
}
