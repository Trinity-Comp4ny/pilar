import { FileSpreadsheet, FileText, Image, type LucideIcon } from "lucide-react";
import type { TipoDeArquivo } from "./chatTipos";

/**
 * Arquivos em uso na conversa aberta. Ficam só na memória da aba: o chat lê o arquivo e não guarda.
 * O conteúdo que vai para o agente sai daqui, a cada pergunta (ver conteudo.ts).
 * Ele só é salvo quando a pessoa o anexa a um lançamento.
 */
const memoria = new Map<string, File>();

export const lembrarArquivo = (chave: string, arquivo: File) => void memoria.set(chave, arquivo);
export const arquivoDo = (chave: string): File | undefined => memoria.get(chave);

export const ACEITA_PLANILHA = ".xlsx,.xls,.csv,.ofx";
const MB = 1024 * 1024;
/** Os limites de quem lê: PDF vai para a IA, planilha é lida no navegador. A foto é reduzida antes. */
const LIMITE: Record<TipoDeArquivo, number> = { pdf: 6 * MB, planilha: 5 * MB, imagem: 30 * MB };

export const VISUAL_DO_ARQUIVO: Record<TipoDeArquivo, { rotulo: string; icone: LucideIcon; lidoDe: string }> = {
  pdf: { rotulo: "PDF", icone: FileText, lidoDe: "do PDF" },
  planilha: { rotulo: "Planilha", icone: FileSpreadsheet, lidoDe: "da planilha" },
  imagem: { rotulo: "Imagem", icone: Image, lidoDe: "da imagem" },
};

export function tipoDoArquivo(arquivo: File): TipoDeArquivo | null {
  if (/\.(xlsx|xls|csv|ofx)$/i.test(arquivo.name)) return "planilha";
  if (arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name)) return "pdf";
  return arquivo.type.startsWith("image/") ? "imagem" : null;
}

/** Motivo da recusa, ou null se dá para ler. */
export function erroDoAnexo(arquivo: File): string | null {
  const tipo = tipoDoArquivo(arquivo);
  if (!tipo) return "Mande uma planilha, um PDF ou uma imagem.";
  if (arquivo.size === 0) return "O arquivo está vazio.";
  if (arquivo.size > LIMITE[tipo]) return `O limite para ${VISUAL_DO_ARQUIVO[tipo].rotulo} é ${LIMITE[tipo] / MB} MB.`;
  return null;
}
