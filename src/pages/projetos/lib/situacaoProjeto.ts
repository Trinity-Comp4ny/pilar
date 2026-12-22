import type { Evidencia } from "@/hooks/useConfirmacoes";
import type { StatusTone } from "@/lib/status";
import { getDeadlineStatus, type DisciplinaResponsavel, type Projeto } from "@/types/projetos";

/** O que as fontes e a equipe disseram do projeto: a última mudança de arquivo e o que falta confirmar. */
export type ResumoEvidencia = { arquivo: Evidencia | null; semConfirmacao: number; comFonte: boolean };

export function resumirEvidencias(evidencias: Map<string, Evidencia> | undefined): Map<string, ResumoEvidencia> {
  const porProjeto = new Map<string, ResumoEvidencia>();
  for (const e of evidencias?.values() ?? []) {
    const r = porProjeto.get(e.projeto_id) ?? { arquivo: null, semConfirmacao: 0, comFonte: false };
    if (e.fonte) r.comFonte = true;
    if (e.sem_confirmacao) r.semConfirmacao++;
    if (e.arquivo_em && (!r.arquivo || e.arquivo_em > r.arquivo.arquivo_em)) r.arquivo = e;
    porProjeto.set(e.projeto_id, r);
  }
  return porProjeto;
}

/** Disciplina que puxa o projeto agora: a aberta de prazo mais próximo; quem já começou vem antes. */
export function disciplinaAtual(disciplinas: DisciplinaResponsavel[] | undefined): DisciplinaResponsavel | null {
  const abertas = (disciplinas ?? []).filter((d) => d.status !== "Concluído" && !d.data_final);
  const parada = (d: DisciplinaResponsavel) => Number(!d.status || d.status === "Não Iniciado");
  return (
    [...abertas].sort(
      (a, b) => parada(a) - parada(b) || (a.data_previsao ?? "9999").localeCompare(b.data_previsao ?? "9999")
    )[0] ?? null
  );
}

/** Situação em uma frase. Atraso vem antes de tudo; falta de notícia só quando o prazo não grita. */
export function situacaoDoProjeto(
  projeto: Projeto,
  resumo: ResumoEvidencia | undefined
): { tom: StatusTone; texto: string } {
  if (projeto.status === "Cancelado") return { tom: "neutral", texto: "Cancelado" };
  const prazo = getDeadlineStatus(projeto);
  switch (prazo?.status_data) {
    case "em_atraso":
      return { tom: "danger", texto: `${prazo.days} ${prazo.days === 1 ? "dia" : "dias"} de atraso` };
    case "pausado":
      return { tom: "neutral", texto: "Pausado" };
    case "concluido_com_atraso":
      return { tom: "neutral", texto: "Concluído com atraso" };
    case "concluido_no_prazo":
      return { tom: "done", texto: "Concluído" };
  }
  if (projeto.status === "Concluído" || projeto.data_final) return { tom: "done", texto: "Concluído" };
  if (resumo?.semConfirmacao) return { tom: "attention", texto: "Sem confirmação" };
  if (prazo?.status_data === "atencao") {
    return { tom: "attention", texto: prazo.days === 0 ? "Vence hoje" : `Vence em ${prazo.days} dias` };
  }
  return prazo ? { tom: "done", texto: "No prazo" } : { tom: "neutral", texto: "Sem prazo" };
}

/** Aberto e sem pasta ligada: a Pilar não sabe se houve entrega. Não é atraso nem avanço. */
export function semFonteVinculada(resumo: ResumoEvidencia | undefined): boolean {
  return !!resumo && !resumo.comFonte;
}

/** Atrasado, vencendo ou sem notícia da equipe. Pausado e concluído não pedem nada agora. */
export function pedeAtencao(projeto: Projeto, resumo: ResumoEvidencia | undefined): boolean {
  const { tom } = situacaoDoProjeto(projeto, resumo);
  return tom === "danger" || tom === "attention";
}
