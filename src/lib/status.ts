/**
 * Registry ÚNICO de status (ADR 0008, spec 003 onda 2).
 *
 * Todo status exibido em badge/chip resolve label e cor AQUI, por domínio.
 * Cor é sempre um TOM semântico (tokens.css), nunca paleta crua: "Pago" tem a
 * mesma cor em Financeiro, Relatórios, Portal e detalhe do projeto.
 * Os mapas legados por página (PROJECT_STATUS_CONFIG, PROPOSTA_STATUS_CONFIG...)
 * derivam daqui até a migração dos pontos de render terminar.
 */

export type StatusTone =
  "neutral" | "info" | "warning" | "attention" | "positive" | "danger" | "brand" | "done" | "highlight";

/** Badge/chip: fundo suave + texto forte (contraste AA nos tokens). */
export const TONE_BADGE: Record<StatusTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-info-soft text-info-strong",
  warning: "bg-warning-soft text-warning-strong",
  attention: "bg-attention-soft text-attention-strong",
  positive: "bg-positive/10 text-positive-strong",
  danger: "bg-danger-soft text-danger-strong",
  brand: "bg-brand text-ink",
  done: "bg-status-done/10 text-positive-strong",
  highlight: "bg-highlight-soft text-highlight-strong",
};

/** Ponto de status (`StatusBadge`): a cor sinaliza, o texto ao lado diz o que é. */
export const TONE_PONTO: Record<StatusTone, string> = {
  neutral: "bg-status-unknown",
  info: "bg-status-progress",
  warning: "bg-status-planning",
  attention: "bg-status-paused",
  positive: "bg-status-done",
  danger: "bg-status-cancelled",
  brand: "bg-brand",
  done: "bg-status-done",
  highlight: "bg-status-review",
};

/**
 * Cor do VALOR de um KPI por tom (spec 011). Só `positive`/`danger` colorem;
 * os demais ficam em tinta pra o número não virar semáforo. `text-brand` nunca
 * entra aqui (regra da marca: verde-500 só como fundo).
 */
export const TONE_VALUE: Record<StatusTone, string> = {
  neutral: "text-ink",
  info: "text-ink",
  warning: "text-ink",
  attention: "text-ink",
  positive: "text-positive-strong",
  danger: "text-negative-strong",
  brand: "text-ink",
  done: "text-ink",
  highlight: "text-ink",
};

/** Fundo de coluna kanban: tint mais leve do mesmo tom. */
export const TONE_COLUMN: Record<StatusTone, string> = {
  neutral: "bg-muted/50",
  info: "bg-info-soft/50",
  warning: "bg-warning-soft/50",
  attention: "bg-attention-soft/50",
  positive: "bg-positive/5",
  danger: "bg-danger-soft/50",
  brand: "bg-brand/5",
  done: "bg-status-done/5",
  highlight: "bg-highlight-soft/50",
};

export type StatusDomain =
  | "pessoa"
  | "projeto"
  | "proposta"
  | "lead"
  | "financeiro"
  | "tipo"
  | "obra"
  | "atendimento"
  | "atendimentoCliente"
  | "emailEnvio"
  | "projeto_arquivo"
  | "estimativa_obra"
  | "cotacao"
  | "cotacao_convite"
  | "escopo"
  | "status_componente"
  | "status_incidente"
  | "empresa_situacao"
  | "feedback"
  | "pedido_lgpd"
  | "release"
  | "novidade"
  | "ops_agente"
  | "saude_cliente"
  | "disciplina_fluxo";

type StatusDef = { label: string; tone: StatusTone };

export const STATUS_REGISTRY: Record<StatusDomain, Record<string, StatusDef>> = {
  projeto: {
    Planejamento: { label: "Planejamento", tone: "warning" },
    "Em andamento": { label: "Em andamento", tone: "info" },
    Revisão: { label: "Revisão", tone: "highlight" },
    Paralisado: { label: "Paralisado", tone: "attention" },
    Concluído: { label: "Concluído", tone: "done" },
    Cancelado: { label: "Cancelado", tone: "danger" },
  },
  pessoa: {
    ativo: { label: "Ativo", tone: "positive" },
    inativo: { label: "Inativo", tone: "neutral" },
    afastado: { label: "Afastado", tone: "warning" },
  },
  proposta: {
    rascunho: { label: "Rascunho", tone: "neutral" },
    enviada: { label: "Enviada", tone: "info" },
    aceita: { label: "Aceita", tone: "positive" },
    recusada: { label: "Recusada", tone: "danger" },
    expirada: { label: "Expirada", tone: "warning" },
  },
  lead: {
    Novo: { label: "Novo", tone: "info" },
    "Em contato": { label: "Em Contato", tone: "highlight" },
    Proposta: { label: "Proposta Enviada", tone: "warning" },
    Negociação: { label: "Em Negociação", tone: "brand" },
    Ganho: { label: "Ganho", tone: "positive" },
    Perdido: { label: "Perdido", tone: "danger" },
  },
  financeiro: {
    Pendente: { label: "Pendente", tone: "warning" },
    Pago: { label: "Pago", tone: "positive" },
    Recebido: { label: "Recebido", tone: "positive" },
    Atrasado: { label: "Atrasado", tone: "danger" },
    // O cliente informou o pagamento pelo portal e o escritório ainda não conferiu.
    "Em conferência": { label: "Em conferência", tone: "info" },
    Parcial: { label: "Parcial", tone: "warning" },
    Vencido: { label: "Vencido", tone: "danger" },
    Cancelado: { label: "Cancelado", tone: "neutral" },
  },
  // "Receita"/"Despesa" não são status, mas seguem os mesmos tons.
  tipo: {
    Receita: { label: "Receita", tone: "positive" },
    Despesa: { label: "Despesa", tone: "danger" },
  },
  projeto_arquivo: {
    na_fila: { label: "Na fila", tone: "neutral" },
    lendo: { label: "Lendo", tone: "info" },
    pronto: { label: "Pronto", tone: "positive" },
    revisar: { label: "Revisar", tone: "warning" },
    falhou: { label: "Falhou", tone: "danger" },
  },
  obra: {
    planejada: { label: "Planejada", tone: "warning" },
    em_andamento: { label: "Em andamento", tone: "info" },
    paralisada: { label: "Paralisada", tone: "attention" },
    concluida: { label: "Concluída", tone: "done" },
  },
  estimativa_obra: {
    rascunho: { label: "Rascunho", tone: "neutral" },
    enviada: { label: "Enviada ao cliente", tone: "info" },
    virou_obra: { label: "Virou obra", tone: "positive" },
  },
  cotacao: {
    aberta: { label: "Aberta", tone: "info" },
    decidida: { label: "Decidida", tone: "positive" },
    cancelada: { label: "Cancelada", tone: "neutral" },
  },
  cotacao_convite: {
    enviado: { label: "Enviado", tone: "neutral" },
    aberto: { label: "Aberto", tone: "info" },
    respondido: { label: "Respondido", tone: "positive" },
    expirado: { label: "Expirado", tone: "warning" },
    revogado: { label: "Revogado", tone: "danger" },
  },
  escopo: {
    rascunho: { label: "Rascunho", tone: "neutral" },
    pendente_aprovacao: { label: "Pendente de aprovação", tone: "warning" },
    aprovado: { label: "Aprovado", tone: "positive" },
    rejeitado: { label: "Rejeitado", tone: "danger" },
  },
  status_componente: {
    operacional: { label: "Operacional", tone: "positive" },
    degradado: { label: "Degradado", tone: "warning" },
    parcial: { label: "Parcial", tone: "attention" },
    outage: { label: "Fora do ar", tone: "danger" },
  },
  status_incidente: {
    investigando: { label: "Investigando", tone: "warning" },
    identificado: { label: "Identificado", tone: "attention" },
    monitorando: { label: "Monitorando", tone: "info" },
    resolvido: { label: "Resolvido", tone: "positive" },
  },
  // SPEC 117: situação única da empresa no portal ultra admin (status de
  // acesso + cobrança num selo só, ver situacaoEmpresa em pages/ultra-admin/lib).
  empresa_situacao: {
    pagante: { label: "Pagante", tone: "positive" },
    em_teste: { label: "Em teste", tone: "info" },
    convidada: { label: "Convidada", tone: "highlight" },
    teste_vencido: { label: "Teste vencido", tone: "warning" },
    em_atraso: { label: "Em atraso", tone: "danger" },
    assinatura_cancelada: { label: "Assinatura cancelada", tone: "danger" },
    sem_assinatura: { label: "Sem assinatura", tone: "neutral" },
    suspensa: { label: "Suspensa", tone: "attention" },
    arquivada: { label: "Arquivada", tone: "neutral" },
  },
  // Agente de operação no Ultra › Time (SPEC 126). "so_numeros" é a fase 0: indicador
  // do banco sem briefing do modelo; "planejado" ainda não roda.
  ops_agente: {
    ok: { label: "Em dia", tone: "positive" },
    atencao: { label: "Pede atenção", tone: "warning" },
    falhou: { label: "Falhou", tone: "danger" },
    pausado: { label: "Pausado", tone: "neutral" },
    so_numeros: { label: "Só números", tone: "info" },
    planejado: { label: "Planejado", tone: "neutral" },
    externo: { label: "Na plataforma de marketing", tone: "highlight" },
  },
  // Faixa da nota de saúde do escritório cliente (ops_saude_empresas).
  saude_cliente: {
    saudavel: { label: "Saudável", tone: "positive" },
    atencao: { label: "Atenção", tone: "warning" },
    risco: { label: "Em risco", tone: "danger" },
  },
  // Status visual de uma disciplina no grafo do fluxo (SPEC 162).
  disciplina_fluxo: {
    concluido: { label: "Concluída", tone: "done" },
    em_andamento: { label: "Em andamento", tone: "info" },
    atrasado: { label: "Atrasada", tone: "danger" },
    nao_iniciado: { label: "Aguardando", tone: "neutral" },
    pausado: { label: "Pausada", tone: "warning" },
    pendente: { label: "Pendente", tone: "warning" },
  },
  // Triagem de feedback do app (SPEC 112/116).
  feedback: {
    novo: { label: "Novo", tone: "brand" },
    em_analise: { label: "Em análise", tone: "info" },
    planejado: { label: "Planejado", tone: "highlight" },
    resolvido: { label: "Resolvido", tone: "positive" },
    descartado: { label: "Descartado", tone: "neutral" },
  },
  // Atendimento do chamado, separado do desenvolvimento (domínio `feedback`).
  atendimento: {
    novo: { label: "Novo", tone: "brand" },
    em_atendimento: { label: "Em atendimento", tone: "info" },
    aguardando_cliente: { label: "Aguardando cliente", tone: "neutral" },
    aguardando_pilar: { label: "Aguardando Pilar", tone: "attention" },
    resolvido: { label: "Resolvido", tone: "positive" },
    encerrado: { label: "Encerrado", tone: "neutral" },
  },
  // O mesmo atendimento, dito para quem abriu o chamado.
  atendimentoCliente: {
    novo: { label: "Recebido", tone: "brand" },
    em_atendimento: { label: "Em atendimento", tone: "info" },
    aguardando_cliente: { label: "Aguardando você", tone: "attention" },
    aguardando_pilar: { label: "Aguardando a Pilar", tone: "neutral" },
    resolvido: { label: "Resolvido", tone: "positive" },
    encerrado: { label: "Encerrado", tone: "neutral" },
  },
  // Situação de cada e-mail transacional (email_envios), atualizada pelo webhook do Resend.
  emailEnvio: {
    enviando: { label: "Enviando", tone: "neutral" },
    enviado: { label: "Enviado", tone: "info" },
    entregue: { label: "Entregue", tone: "positive" },
    atrasado: { label: "Atrasado", tone: "warning" },
    bounce: { label: "Devolvido", tone: "danger" },
    reclamacao: { label: "Marcado como spam", tone: "danger" },
    falhou: { label: "Falhou", tone: "danger" },
    suprimido: { label: "Bloqueado", tone: "neutral" },
    dry_run: { label: "Teste, não enviado", tone: "neutral" },
  },
  // Novidades do produto (SPEC 152): situação da release no Ultra admin e impacto do item.
  release: {
    rascunho: { label: "Rascunho", tone: "warning" },
    publicada: { label: "Publicada", tone: "positive" },
  },
  novidade: {
    fluxo: { label: "Mudou o caminho", tone: "attention" },
    melhoria: { label: "Novo", tone: "brand" },
    correcao: { label: "Correção", tone: "info" },
  },
  pedido_lgpd: {
    pending: { label: "Aguardando", tone: "warning" },
    in_progress: { label: "Executando", tone: "info" },
    failed: { label: "Falhou", tone: "danger" },
    completed: { label: "Atendido", tone: "positive" },
    rejected: { label: "Recusado", tone: "neutral" },
  },
};

const FALLBACK: StatusDef = { label: "", tone: "neutral" };

export function statusDef(domain: StatusDomain, status: string): StatusDef {
  return STATUS_REGISTRY[domain][status] ?? { ...FALLBACK, label: status };
}

export function statusLabel(domain: StatusDomain, status: string): string {
  return statusDef(domain, status).label || status;
}

export function statusBadgeClasses(domain: StatusDomain, status: string): string {
  return TONE_BADGE[statusDef(domain, status).tone];
}

export function statusColumnClasses(domain: StatusDomain, status: string): string {
  return TONE_COLUMN[statusDef(domain, status).tone];
}
