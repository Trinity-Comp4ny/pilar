// Contrato de preparação; a RPC continua sendo a autoridade final da transição.
export const STATUS_PROJETO_ATIVO = ["Planejamento", "Em andamento", "Execução", "Revisão"] as const;
export type StatusProjetoAtivo = (typeof STATUS_PROJETO_ATIVO)[number];
export function ehStatusProjetoAtivo(valor: unknown): valor is StatusProjetoAtivo {
  return typeof valor === "string" && STATUS_PROJETO_ATIVO.some((status) => status === valor);
}

/** Beta fechado em produção mesmo se a flag for configurada incorretamente. */
export function escritaProjetoStaging(url: string, flag: string | undefined): boolean {
  return flag === "true" && url.replace(/\/$/, "") === "https://rizaklgstyfrwgmdsldf.supabase.co";
}
