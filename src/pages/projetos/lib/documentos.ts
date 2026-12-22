import type { StatusTone } from "@/lib/status";

export type SituacaoVersao = "rascunho" | "em_revisao" | "liberada" | "reprovada" | "substituida";
export type AcaoVersao = "enviar" | "liberar" | "reprovar";

export interface VersaoDocumento {
  id: string;
  revisao: string;
  url: string;
  descricao: string | null;
  situacao: SituacaoVersao;
  motivo: string | null;
  enviada_por_nome: string | null;
  criada_em: string;
  decidida_por_nome: string | null;
  decidida_em: string | null;
}

export interface Documento {
  id: string;
  codigo: string;
  titulo: string;
  disciplina_id: string | null;
  para_cliente: boolean;
  /** Da mais nova para a mais antiga. */
  documento_versoes: VersaoDocumento[];
}

export const SITUACAO_VERSAO: Record<SituacaoVersao, { label: string; tom: StatusTone }> = {
  rascunho: { label: "Rascunho", tom: "neutral" },
  em_revisao: { label: "Em revisão", tom: "warning" },
  liberada: { label: "Liberada", tom: "positive" },
  reprovada: { label: "Reprovada", tom: "danger" },
  substituida: { label: "Substituída", tom: "neutral" },
};

export const liberada = (d: Documento) => d.documento_versoes.find((v) => v.situacao === "liberada");
export const atual = (d: Documento): VersaoDocumento | undefined => d.documento_versoes[0];

/** Sem disciplina não entra em revisão, e reprovada espera uma versão nova. */
export const pedeAtencao = (d: Documento) => !d.disciplina_id || !atual(d) || atual(d)?.situacao === "reprovada";

/** O que o cliente vê no portal: só a versão liberada, e só quando a coordenação publicou o documento. */
export function clienteVe(d: Documento): string {
  if (!d.para_cliente) return "Não";
  return liberada(d)?.revisao ?? "Nada liberado ainda";
}

export type RecorteDocumentos = "todos" | "revisao" | "liberados" | "atencao";
export const RECORTES_DOCUMENTOS: { value: RecorteDocumentos; label: string; vale: (d: Documento) => boolean }[] = [
  { value: "todos", label: "Todos", vale: () => true },
  { value: "revisao", label: "Em revisão", vale: (d) => d.documento_versoes.some((v) => v.situacao === "em_revisao") },
  { value: "liberados", label: "Com versão liberada", vale: (d) => !!liberada(d) },
  { value: "atencao", label: "Pedem atenção", vale: pedeAtencao },
];

const ORIGENS: [RegExp, string][] = [
  [/(^|\.)google\.com$/, "Google Drive"],
  [/(^|\.)(autodesk\.com|autodesk360\.com)$/, "Autodesk"],
  [/(^|\.)(sharepoint\.com|live\.com|1drv\.ms)$/, "OneDrive"],
  [/(^|\.)dropbox\.com$/, "Dropbox"],
];
export function origem(url: string): string {
  try {
    const host = new URL(url).hostname;
    return ORIGENS.find(([re]) => re.test(host))?.[1] ?? host.replace(/^www\./, "");
  } catch {
    return "Link";
  }
}

/** Sugere a revisão seguinte à mais nova: R01 vira R02. Sem número no fim, a pessoa digita. */
export function proximaRevisao(d?: Documento): string {
  const ultima = d && atual(d)?.revisao;
  if (!ultima) return "R00";
  const m = /^(.*?)(\d+)$/.exec(ultima);
  return m ? m[1] + String(Number(m[2]) + 1).padStart(m[2].length, "0") : "";
}
