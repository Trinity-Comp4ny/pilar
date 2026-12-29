import { type DominioCadastro, DOMINIOS } from "./ferramenta-cadastro.ts";
import type { DescricaoFerramenta } from "./protocolo.ts";

export { escritaProjetoStaging } from "../_shared/projeto-status-agentes.ts";

export type Estado =
  "disponivel" | "ambiente_desativado" | "sessao_oauth_necessaria" | "autorizacao_necessaria" | "escritorio_bloqueado";
export function montarCapacidades(p: {
  bloqueado: boolean;
  sessao: boolean;
  financeiroHabilitado: boolean;
  projetoHabilitado: boolean;
  tarefaHabilitado: boolean;
  leadHabilitado: boolean;
  financeiroAutorizado: boolean;
  projetoAutorizado: boolean;
  tarefaAutorizado: boolean;
  leadAutorizado: boolean;
  cadastrosAutorizados?: readonly DominioCadastro[];
}): { financeiro: Estado; projetos: Estado; tarefas: Estado; leads: Estado } & Record<DominioCadastro, Estado> {
  const estado = (habilitado: boolean, autorizado: boolean): Estado => {
    if (p.bloqueado) return "escritorio_bloqueado";
    if (!habilitado) return "ambiente_desativado";
    if (!p.sessao) return "sessao_oauth_necessaria";
    return autorizado ? "disponivel" : "autorizacao_necessaria";
  };
  return {
    financeiro: estado(p.financeiroHabilitado, p.financeiroAutorizado),
    projetos: estado(p.projetoHabilitado, p.projetoAutorizado),
    tarefas: estado(p.tarefaHabilitado, p.tarefaAutorizado),
    leads: estado(p.leadHabilitado, p.leadAutorizado),
    // Os cadastros seguem a mesma chave de ambiente dos leads.
    ...(Object.fromEntries(
      DOMINIOS.map((d) => [d, estado(p.leadHabilitado, p.cadastrosAutorizados?.includes(d) ?? false)])
    ) as Record<DominioCadastro, Estado>),
  };
}

/**
 * A ferramenta entra na lista mesmo antes de o usuário autorizar: os clientes guardam a lista
 * de quando conectaram, e reconectar cria um app novo, sem autorização. Executar continua
 * exigindo "disponivel".
 */
export function anunciaFerramenta(estado: Estado): boolean {
  return estado === "disponivel" || estado === "autorizacao_necessaria";
}

export function recusa(estado: Estado, area: "Financeiro" | "Projetos" | "Tarefas" | "Leads"): string {
  if (estado !== "autorizacao_necessaria") return "Operação indisponível neste momento. Nada mudou.";
  return `Ligue ${area} para este app na Pilar, em Configurações > Integrações > Apps de IA, e peça de novo. Nada mudou.`;
}

export const FERRAMENTA_CAPACIDADES: DescricaoFerramenta = {
  name: "consultar_capacidades",
  title: "Consultar capacidades da Pilar",
  description:
    "Mostra quais operações estão disponíveis neste momento e por que a preparação de alterações pode estar indisponível. Use antes de dizer que o conector é somente leitura. Não altera dados.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};
