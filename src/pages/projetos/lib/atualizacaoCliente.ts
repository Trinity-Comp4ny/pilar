import type { Evidencia } from "@/hooks/useConfirmacoes";
import type { ProjetoDisciplinaDB } from "@/types/projetos";
import { formatDate } from "@/lib/dateUtils";

/**
 * Rascunho da atualização ao cliente (SPEC 184). Regra fixa, sem modelo: só entra o que uma pessoa
 * confirmou. Custo, horas, responsável e motivo de parada nunca entram.
 */
const FRASES: Record<string, string> = {
  em_andamento: "em andamento",
  em_revisao: "em revisão",
  bloqueada: "em pausa no momento",
};

export type RascunhoCliente = {
  texto: string;
  /** Já deveriam ter situação: concluídas e as que começaram ou já tinham data para começar. */
  iniciadas: number;
  confirmadas: number;
  semConfirmacao: { id: string; nome: string }[];
};

type Disciplina = Pick<ProjetoDisciplinaDB, "id" | "nome" | "status" | "data_inicio" | "data_fim_real">;

function lista(nomes: string[]): string {
  return nomes.length < 2 ? (nomes[0] ?? "") : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

const comPrevisao = (frase: string, previsao: string | null | undefined) =>
  previsao ? `${frase}, previsão ${formatDate(previsao)}` : frase;

export function montarRascunho(
  disciplinas: Disciplina[],
  evidencias: Map<string, Evidencia>,
  hoje: string
): RascunhoCliente {
  const concluidas = disciplinas.filter((d) => d.status === "Concluído" || d.data_fim_real);
  const semConfirmacao: { id: string; nome: string }[] = [];
  const linhas: string[] = [];
  let futuras = 0;

  if (concluidas.length) {
    linhas.push(`${concluidas.length === 1 ? "Concluída" : "Concluídas"}: ${lista(concluidas.map((d) => d.nome))}.`);
  }
  for (const d of disciplinas) {
    if (concluidas.includes(d)) continue;
    const e = evidencias.get(d.id);
    const resposta = e?.confirmado_em && !e.sem_confirmacao ? e.resposta : null;
    const futura = d.status === "Não Iniciado" && !!d.data_inicio && d.data_inicio > hoje && !e?.arquivo_sem_resposta;
    if (!resposta && futura) futuras++;
    if (resposta === "a_fazer" || (!resposta && futura)) {
      linhas.push(`${d.nome}: a iniciar${d.data_inicio ? ` em ${formatDate(d.data_inicio)}` : ""}.`);
    } else if (resposta && FRASES[resposta]) {
      const previsao = resposta === "bloqueada" ? null : e?.previsao;
      linhas.push(`${d.nome}: ${comPrevisao(FRASES[resposta], previsao)}.`);
    } else {
      semConfirmacao.push({ id: d.id, nome: d.nome });
      linhas.push(`${d.nome}: situação ainda não confirmada pela equipe.`);
    }
  }
  return {
    texto: linhas.join("\n"),
    iniciadas: disciplinas.length - futuras,
    confirmadas: disciplinas.length - futuras - semConfirmacao.length,
    semConfirmacao,
  };
}
