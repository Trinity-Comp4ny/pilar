/**
 * SLA de primeira resposta dos chamados (DECISOES.md, 2026-12-15). O prazo conta em horas
 * úteis: segunda a sexta, 8h às 18h, horário de Brasília (sem horário de verão desde 2019,
 * então o fuso é um deslocamento fixo de -3h e não depende do fuso do navegador).
 * Feriados não entram no calendário. O prazo vale pela prioridade atual do chamado.
 */

const HORA_MS = 3_600_000;
const BRASILIA_MS = -3 * HORA_MS;
const INICIO_EXPEDIENTE = 8;
const FIM_EXPEDIENTE = 18;

/** Horas úteis permitidas até a primeira resposta, por prioridade. */
export const PRAZO_PRIMEIRA_RESPOSTA_H: Record<string, number> = {
  urgente: 1,
  alta: 4,
  normal: 8,
  baixa: 24,
};

export const prazoDaPrioridade = (prioridade: string): number =>
  PRAZO_PRIMEIRA_RESPOSTA_H[prioridade] ?? PRAZO_PRIMEIRA_RESPOSTA_H.normal;

/** Relógio de Brasília como se fosse UTC: os getters UTC passam a dizer a hora local de lá. */
const brasilia = (ms: number) => new Date(ms + BRASILIA_MS);
const diaUtil = (d: Date) => d.getUTCDay() >= 1 && d.getUTCDay() <= 5;

/** Horas úteis entre dois instantes (0 se `fim` não passa de `inicio`). */
export function horasUteisEntre(inicio: number, fim: number): number {
  if (fim <= inicio) return 0;
  const cursor = brasilia(inicio);
  cursor.setUTCHours(0, 0, 0, 0);
  const limite = brasilia(fim).getTime();
  const comeco = brasilia(inicio).getTime();
  let total = 0;
  for (let dia = cursor.getTime(); dia < limite; dia += 24 * HORA_MS) {
    if (!diaUtil(new Date(dia))) continue;
    const abre = dia + INICIO_EXPEDIENTE * HORA_MS;
    const fecha = dia + FIM_EXPEDIENTE * HORA_MS;
    const de = Math.max(abre, comeco);
    const ate = Math.min(fecha, limite);
    if (ate > de) total += (ate - de) / HORA_MS;
  }
  return total;
}

export type ChamadoComSla = {
  createdAt: string;
  atendimento: string;
  prioridade: string;
  primeiraRespostaEm: string | null;
};

export type SituacaoSla =
  /** Respondido dentro do prazo. */
  | "dentro"
  /** Respondido depois do prazo. */
  | "fora"
  /** Sem resposta, prazo ainda correndo. */
  | "correndo"
  /** Sem resposta e prazo estourado. */
  | "vencido"
  /** Sem resposta, mas aguardando o cliente: o relógio está parado. */
  | "pausado";

export function situacaoSla(c: ChamadoComSla, agora: number): SituacaoSla {
  const prazo = prazoDaPrioridade(c.prioridade);
  const aberto = Date.parse(c.createdAt);
  if (c.primeiraRespostaEm) {
    return horasUteisEntre(aberto, Date.parse(c.primeiraRespostaEm)) <= prazo ? "dentro" : "fora";
  }
  // Resolvido ou encerrado sem resposta registrada não é mais fila da Pilar.
  if (c.atendimento === "aguardando_cliente") return "pausado";
  return horasUteisEntre(aberto, agora) > prazo ? "vencido" : "correndo";
}

export type ResumoSla = {
  /** Respondidos (dentro + fora): a base do percentual. */
  respondidos: number;
  dentro: number;
  /** null sem respondidos. */
  percentualDentro: number | null;
  vencidos: number;
  pausados: number;
};

const FECHADOS = ["resolvido", "encerrado"];

export function resumirSla(chamados: ChamadoComSla[], agora: number): ResumoSla {
  const cont = { dentro: 0, fora: 0, vencido: 0, pausado: 0 };
  for (const c of chamados) {
    // Fechado sem resposta (histórico anterior ao registro) não entra em nenhuma conta.
    if (!c.primeiraRespostaEm && FECHADOS.includes(c.atendimento)) continue;
    const s = situacaoSla(c, agora);
    if (s === "dentro" || s === "fora" || s === "vencido" || s === "pausado") cont[s] += 1;
  }
  const respondidos = cont.dentro + cont.fora;
  return {
    respondidos,
    dentro: cont.dentro,
    percentualDentro: respondidos ? Math.round((cont.dentro / respondidos) * 100) : null,
    vencidos: cont.vencido,
    pausados: cont.pausado,
  };
}
