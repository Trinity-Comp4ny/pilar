import { formatDateLocal } from "@/lib/businessDays";
import { formatDate } from "@/lib/dateUtils";

/** Resposta de uma pessoa sobre a situação da disciplina (SPEC 177). */
export const RESPOSTAS = {
  a_fazer: "A fazer",
  em_andamento: "Em andamento",
  em_revisao: "Em revisão",
  concluida: "Concluída",
  bloqueada: "Bloqueada",
  nao_sei: "Não sei dizer",
} as const;
export type Resposta = keyof typeof RESPOSTAS;

/** Por que a Pilar perguntou. Vem da regra, nunca de modelo. */
const MOTIVOS: Record<string, string> = {
  arquivo_novo: "Apareceu arquivo novo na pasta da disciplina.",
  prazo: "O prazo está perto ou já passou.",
  sem_noticia: "Mais de 10 dias sem confirmação.",
  pedido: "Um colega pediu uma atualização.",
};
export const textoDoMotivo = (m: string | null | undefined) => (m && MOTIVOS[m]) || null;

export const nomeDaFonte = (f: unknown) => (f === "autodesk" ? "Autodesk" : "Google Drive");

export function resumoArquivos(novos: number | null | undefined, alterados: number | null | undefined): string {
  const partes = [
    novos ? `${novos} ${novos === 1 ? "arquivo novo" : "arquivos novos"}` : null,
    alterados ? `${alterados} ${alterados === 1 ? "alterado" : "alterados"}` : null,
  ].filter(Boolean);
  return partes.join(" e ") || "sem mudança";
}

/** "hoje", "ontem", "há 5 dias" ou a data, quando passou de um mês. */
export function haQuanto(iso: string, agora: Date = new Date()): string {
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(new Date(iso))) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return dias <= 30 ? `há ${dias} dias` : `em ${formatDate(formatDateLocal(new Date(iso)))}`;
}
