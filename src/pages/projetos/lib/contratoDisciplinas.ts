import type { StatusTone } from "@/lib/status";
import type { ProjetoDisciplinaDB } from "@/types/projetos";

export const CAUSAS = [
  { value: "cliente", label: "Pedido do cliente" },
  { value: "interno", label: "Erro ou ajuste interno" },
  { value: "terceiro", label: "Terceiro" },
] as const;
export type CausaRevisao = (typeof CAUSAS)[number]["value"];

export type RevisaoDoProjeto = {
  id: string;
  disciplinaId: string;
  motivo: string;
  causa: CausaRevisao | null;
  solicitadaEm: string;
  concluidaEm: string | null;
};

export type LinhaContrato = {
  id: string;
  nome: string;
  /** Da mais antiga para a mais nova: a posição é o número da revisão. */
  revisoes: RevisaoDoProjeto[];
  incluidas: number | null;
  combinado: string | null;
  previsto: string | null;
  situacao: { tom: StatusTone; texto: string };
};

/** Só há extraescopo quando alguém informou o limite do contrato. É hipótese até a pessoa classificar. */
function situacao(revisoes: RevisaoDoProjeto[], incluidas: number | null, atrasou: boolean): LinhaContrato["situacao"] {
  const alem = incluidas === null ? [] : revisoes.slice(incluidas);
  if (alem.some((r) => !r.causa)) return { tom: "attention", texto: "Definir causa" };
  if (alem.some((r) => r.causa === "cliente")) return { tom: "danger", texto: "Além do contrato" };
  if (alem.length > 0) return { tom: "attention", texto: "Além do contrato, sem cobrança" };
  if (atrasou) return { tom: "attention", texto: "Prazo mudou" };
  if (incluidas === null) return { tom: "neutral", texto: "Limite não informado" };
  return { tom: "done", texto: "Dentro do contrato" };
}

export function compararComContrato(disciplinas: ProjetoDisciplinaDB[], revisoes: RevisaoDoProjeto[]): LinhaContrato[] {
  return disciplinas.map((d) => {
    const dela = revisoes.filter((r) => r.disciplinaId === d.id);
    const incluidas = d.revisoes_incluidas ?? null;
    const combinado = d.data_fim_base ?? null;
    const previsto = d.data_fim_real ?? d.data_fim;
    return {
      id: d.id,
      nome: d.nome,
      revisoes: dela,
      incluidas,
      combinado,
      previsto,
      situacao: situacao(dela, incluidas, !!combinado && !!previsto && previsto > combinado),
    };
  });
}

export function contarCausas(revisoes: RevisaoDoProjeto[]): Record<CausaRevisao | "sem", number> {
  const total = { cliente: 0, interno: 0, terceiro: 0, sem: 0 };
  for (const r of revisoes) total[r.causa ?? "sem"]++;
  return total;
}
