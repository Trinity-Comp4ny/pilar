// Cálculo puro da cobrança por etapa, usado por Projetos e Financeiro (módulos não importam um do outro).

/** Valor da etapa sobre o contrato; a última leva o resto do arredondamento, como no banco. */
export function valorDoMarco(contrato: number, percentuais: number[], indice: number): number {
  const arred = (n: number) => Math.round(n * 100) / 100;
  if (indice === percentuais.length - 1) {
    const anteriores = percentuais.slice(0, indice).reduce((s, p) => s + arred((contrato * p) / 100), 0);
    return arred(contrato - anteriores);
  }
  return arred((contrato * percentuais[indice]) / 100);
}

export interface MarcoDatas {
  data_conclusao: string | null;
  prazo_limite: string | null;
}

export type SituacaoMarco = "concluida" | "prevista" | "sem_data";

/** Concluída gera título; prevista tem prazo limite; sem prazo cai em "A receber sem data". */
export function situacaoDoMarco(m: MarcoDatas): SituacaoMarco {
  if (m.data_conclusao) return "concluida";
  return m.prazo_limite ? "prevista" : "sem_data";
}
