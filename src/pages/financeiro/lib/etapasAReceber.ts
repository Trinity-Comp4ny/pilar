// Etapas de cobrança por etapa ainda não concluídas, vistas pelo Financeiro.
// Concluída vira receita (lançamento) e não entra aqui, para não contar duas vezes.
import { situacaoDoMarco, valorDoMarco } from "@/pages/projetos/lib/marcosCobranca";
import type { PendenciaMes } from "../hooks/usePendenciasMensais";

export interface LinhaMarco {
  id: string;
  ordem: number;
  nome: string;
  percentual: number;
  prazo_limite: string | null;
  data_conclusao: string | null;
  projeto_id: string;
  projeto_nome: string;
  valor_contrato: number;
}

export type SituacaoEtapa = "prevista" | "sem_data";

export interface EtapaAReceber {
  id: string;
  projetoId: string;
  projeto: string;
  etapa: string;
  situacao: SituacaoEtapa;
  /** Prazo limite (AAAA-MM-DD); null quando "A receber sem data". */
  data: string | null;
  valor: number;
}

/** Valor sobre o contrato, com o resto do arredondamento na última etapa (como no banco). */
export function etapasAReceber(linhas: LinhaMarco[]): EtapaAReceber[] {
  const porProjeto = new Map<string, LinhaMarco[]>();
  for (const l of linhas) porProjeto.set(l.projeto_id, [...(porProjeto.get(l.projeto_id) ?? []), l]);

  const saida: EtapaAReceber[] = [];
  for (const marcos of porProjeto.values()) {
    const ordenados = [...marcos].sort((a, b) => a.ordem - b.ordem);
    const percentuais = ordenados.map((m) => m.percentual);
    ordenados.forEach((m, i) => {
      const situacao = situacaoDoMarco(m);
      if (situacao === "concluida") return;
      const valor = valorDoMarco(m.valor_contrato, percentuais, i);
      if (valor <= 0) return;
      saida.push({
        id: m.id,
        projetoId: m.projeto_id,
        projeto: m.projeto_nome,
        etapa: m.nome,
        situacao,
        data: m.prazo_limite,
        valor,
      });
    });
  }
  // Com data primeiro (mais próxima antes), "sem data" por último.
  return saida.sort((a, b) => {
    if (a.data && b.data) return a.data.localeCompare(b.data);
    if (a.data) return -1;
    if (b.data) return 1;
    return a.projeto.localeCompare(b.projeto);
  });
}

export function totalSemData(etapas: EtapaAReceber[]): number {
  return etapas.filter((e) => e.situacao === "sem_data").reduce((s, e) => s + e.valor, 0);
}

/** Soma o previsto de cada mês (pelo prazo limite) nas barras do gráfico; "sem data" não tem mês. */
export function comPrevistas(pendencias: PendenciaMes[], etapas: EtapaAReceber[]): PendenciaMes[] {
  return pendencias.map((p) => ({
    ...p,
    previstas: etapas
      .filter((e) => e.situacao === "prevista" && e.data?.slice(0, 7) === p.chave)
      .reduce((s, e) => s + e.valor, 0),
  }));
}
