// Cobrança por etapa: percentual do contrato, prazo limite e conclusão que gera o título a receber.
// A regra de dinheiro mora no banco (rpc_concluir_marco_cobranca); aqui fica só a leitura e a validação do form.

import { situacaoDoMarco, valorDoMarco, type SituacaoMarco } from "@/lib/marcosCobrancaCalculo";

export { situacaoDoMarco, valorDoMarco, type SituacaoMarco };

export interface MarcoCobranca {
  id: string;
  ordem: number;
  nome: string;
  percentual: number;
  prazo_limite: string | null;
  dias_para_pagar: number;
  data_conclusao: string | null;
  receita_id: string | null;
}

/** Linha do editor (antes de salvar): percentual e dias como texto digitado. */
export interface MarcoRascunho {
  chave: string;
  nome: string;
  percentual: string;
  prazo_limite: string;
  dias_para_pagar: string;
}

export const DIAS_PARA_PAGAR_PADRAO = 5;

export function novoMarco(nome = "", percentual = ""): MarcoRascunho {
  return {
    chave: Math.random().toString(36).slice(2, 10),
    nome,
    percentual,
    prazo_limite: "",
    dias_para_pagar: String(DIAS_PARA_PAGAR_PADRAO),
  };
}

const num = (v: string) => {
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

export function somaPercentuais(marcos: Pick<MarcoRascunho, "percentual">[]): number {
  return Math.round(marcos.reduce((s, m) => s + num(m.percentual), 0) * 100) / 100;
}

/** Motivo de o conjunto de etapas não poder ser salvo; null quando está válido. */
export function erroDosMarcos(marcos: MarcoRascunho[]): string | null {
  if (marcos.length === 0) return "Inclua ao menos uma etapa.";
  if (marcos.some((m) => !m.nome.trim())) return "Dê um nome a cada etapa.";
  if (marcos.some((m) => num(m.percentual) <= 0)) return "Cada etapa precisa de um percentual maior que zero.";
  const soma = somaPercentuais(marcos);
  if (soma !== 100) return `A soma dos percentuais é ${soma}%: precisa fechar 100%.`;
  return null;
}

/** Formato que o banco espera em rpc_salvar_marcos_cobranca. */
export function marcosParaRpc(marcos: MarcoRascunho[]) {
  return marcos.map((m) => ({
    nome: m.nome.trim(),
    percentual: num(m.percentual),
    prazo_limite: m.prazo_limite || null,
    dias_para_pagar: Math.max(0, Math.round(num(m.dias_para_pagar))),
  }));
}

export const SITUACAO_MARCO_LABEL: Record<SituacaoMarco, string> = {
  concluida: "Concluída",
  prevista: "Prevista",
  sem_data: "A receber sem data",
};
