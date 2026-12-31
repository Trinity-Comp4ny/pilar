// Nível "Sem acesso": o que o app conectado não pode consultar. Na dúvida (erro ao ler), nada sai.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export const AREAS_DE_CONSULTA = [
  "leads",
  "clientes",
  "propostas",
  "projetos",
  "tarefas",
  "disciplinas",
  "documentos",
  "obras",
  "pessoas",
  "apoio_financeiro",
  "financeiro",
] as const;
export type AreaDeConsulta = (typeof AREAS_DE_CONSULTA)[number];

export const NOME_DA_AREA: Record<AreaDeConsulta, string> = {
  leads: "Leads",
  clientes: "Clientes",
  propostas: "Propostas",
  projetos: "Projetos",
  tarefas: "Tarefas",
  disciplinas: "Disciplinas",
  documentos: "Documentos",
  obras: "Obras e compras",
  pessoas: "Pessoas",
  apoio_financeiro: "Fornecedores e categorias",
  financeiro: "Lançamentos",
};

export const semAcesso = (area: AreaDeConsulta): string =>
  `O acesso a ${NOME_DA_AREA[area]} está desligado para este app. Para mudar: Pilar, Configurações > Integrações > Apps de IA.`;

export async function areasBloqueadas(
  db: SupabaseClient,
  clientId: string | null
): Promise<ReadonlySet<AreaDeConsulta>> {
  // Sessão do próprio app da Pilar (sem client_id) não é um app conectado.
  if (!clientId) return new Set();
  try {
    const { data, error } = await db.rpc("mcp_consulta_bloqueios", { p_client_id: clientId }, { get: true });
    if (error || !Array.isArray(data)) return new Set(AREAS_DE_CONSULTA);
    return new Set(AREAS_DE_CONSULTA.filter((a) => data.includes(a)));
  } catch {
    return new Set(AREAS_DE_CONSULTA);
  }
}

/** Área de cada fonte de consultar_dados. Fonte fora daqui não sai quando há algum bloqueio. */
export const AREA_DA_FONTE: Record<string, AreaDeConsulta> = {
  projetos: "projetos",
  escopos_e_aditivos: "projetos",
  apontamentos: "projetos",
  horas_trabalhadas: "projetos",
  disciplinas: "disciplinas",
  confirmacoes_de_disciplina: "disciplinas",
  tarefas: "tarefas",
  lancamentos: "financeiro",
  contas: "financeiro",
  marcos_faturamento: "financeiro",
  folha_pagamento: "financeiro",
  fornecedores: "apoio_financeiro",
  propostas: "propostas",
  leads: "leads",
  clientes: "clientes",
  obras: "obras",
  diario_de_obra: "obras",
  orcamento_da_obra: "obras",
  custos_da_obra: "obras",
  cotacoes: "obras",
  respostas_de_cotacao: "obras",
  movimentos_de_material: "obras",
  estimativas_de_obra: "obras",
  equipe: "pessoas",
};

export const AREA_DA_FERRAMENTA: Record<string, AreaDeConsulta> = {
  buscar_projetos: "projetos",
  detalhar_projeto: "projetos",
  buscar_propostas: "propostas",
  buscar_leads: "leads",
  buscar_clientes: "clientes",
  resumo_financeiro: "financeiro",
  buscar_tarefas_projeto: "tarefas",
  buscar_disciplinas_projeto: "disciplinas",
};

export function fonteLiberada(fonte: string, bloqueadas: ReadonlySet<AreaDeConsulta>): boolean {
  if (bloqueadas.size === 0) return true;
  return Object.hasOwn(AREA_DA_FONTE, fonte) && !bloqueadas.has(AREA_DA_FONTE[fonte]);
}
