import type { RdoRow } from "@/pages/obras/hooks/useObraRdo";
import type { TarefaRow } from "@/pages/obras/hooks/useObraTarefas";
import { calcularAvanco } from "@/lib/obras";
import { periodoPadrao, rdosDoPeriodo } from "./relatorioDiario";

const MAX_PROXIMAS = 5;
const diaMes = (iso: string) => iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/");

type Tarefa = Pick<TarefaRow, "titulo" | "status" | "data_inicio" | "prazo">;

export interface RelatorioSemanal {
  texto: string;
  /** Dias com registro no diário nos últimos sete. */
  dias: number;
  /** Tarefas concluídas sobre o total; null quando a obra não tem tarefa. */
  avanco: number | null;
}

/**
 * Rascunho do relatório da semana (SPEC 201), só com o que já está registrado: atividades do diário,
 * avanço das tarefas e o que começa nos próximos sete dias. Ocorrência, pendência e valor ficam de
 * fora: são assunto do escritório, e a pessoa inclui se quiser.
 */
export function montarRelatorioSemanal(rdos: RdoRow[], tarefas: Tarefa[], hoje: Date = new Date()): RelatorioSemanal {
  const periodo = periodoPadrao(hoje);
  const dias = rdosDoPeriodo(rdos, periodo);
  const fim = new Date(hoje);
  fim.setDate(fim.getDate() + 7);
  const ate = periodoPadrao(fim).ate;

  const feitas = dias.filter((d) => d.atividades?.trim()).map((d) => `${diaMes(d.data)}: ${d.atividades!.trim()}`);
  const proximas = tarefas
    .filter((t) => t.status !== "concluida" && t.data_inicio && t.data_inicio > periodo.ate && t.data_inicio <= ate)
    .sort((a, b) => a.data_inicio!.localeCompare(b.data_inicio!))
    .slice(0, MAX_PROXIMAS)
    .map((t) => `${t.titulo}, a partir de ${diaMes(t.data_inicio!)}`);
  const avanco = tarefas.length ? calcularAvanco(tarefas) : null;

  const partes = [`Semana de ${diaMes(periodo.de)} a ${diaMes(periodo.ate)}`];
  if (feitas.length) partes.push(`O que foi feito\n${feitas.join("\n")}`);
  if (proximas.length) partes.push(`Próximos 7 dias\n${proximas.join("\n")}`);
  if (avanco !== null) partes.push(`Andamento: ${avanco}% das tarefas concluídas.`);
  return { texto: partes.join("\n\n"), dias: dias.length, avanco };
}
