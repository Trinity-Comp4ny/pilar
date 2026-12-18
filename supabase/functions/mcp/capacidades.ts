import type { DescricaoFerramenta } from "./protocolo.ts";

/** Staging-only opt-in beta. Production stays closed even when the flag is set. */
export function escritaProjetoStaging(url: string, flag: string | undefined): boolean {
  return flag === "true" && url.replace(/\/$/, "") === "https://rizaklgstyfrwgmdsldf.supabase.co";
}

type Estado =
  "disponivel" | "ambiente_desativado" | "sessao_oauth_necessaria" | "autorizacao_necessaria" | "escritorio_bloqueado";
export function montarCapacidades(p: {
  bloqueado: boolean;
  sessao: boolean;
  financeiroHabilitado: boolean;
  projetoHabilitado: boolean;
  financeiroAutorizado: boolean;
  projetoAutorizado: boolean;
}): { financeiro: Estado; projetos: Estado } {
  const estado = (habilitado: boolean, autorizado: boolean): Estado => {
    if (p.bloqueado) return "escritorio_bloqueado";
    if (!habilitado) return "ambiente_desativado";
    if (!p.sessao) return "sessao_oauth_necessaria";
    return autorizado ? "disponivel" : "autorizacao_necessaria";
  };
  return {
    financeiro: estado(p.financeiroHabilitado, p.financeiroAutorizado),
    projetos: estado(p.projetoHabilitado, p.projetoAutorizado),
  };
}

export const FERRAMENTA_CAPACIDADES: DescricaoFerramenta = {
  name: "consultar_capacidades",
  title: "Consultar capacidades da Pilar",
  description:
    "Mostra quais operações estão disponíveis neste momento e por que a preparação de alterações pode estar indisponível. Use antes de dizer que o conector é somente leitura. Não altera dados.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};
