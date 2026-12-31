// Formatos da conversa com os agentes: mensagem, rascunho, ação e campos de cada entidade.
import type { Completar } from "./completar";

export type AgenteMeta = {
  agente: string;
  agente_label: string;
  motivo?: string;
  /** De onde saíram os números ("projetos", "recebimentos"). */
  fontes?: string[];
};

/** O que o agente está fazendo agora, contado pelo servidor. */
export type Etapa = { texto: string; agente?: string };

/** Contexto do envio: projeto em foco e quem do time a pessoa escolheu. */
export type OpcoesDeEnvio = { projetoId?: string; agente?: string };

/** Campos editáveis de um rascunho de lead extraído pelo Agente Comercial. */
export type LeadCampos = {
  nome?: string;
  sobrenome?: string;
  email?: string;
  contato?: string;
  origem?: string;
  valor_estimado?: number;
  empresa_lead?: string;
  cnpj?: string;
  notas?: string;
  responsavel_id?: string;
  previsao_fechamento?: string;
};

/** Campos editáveis de um rascunho de projeto extraído pelo Agente de Projetos. */
export type ProjetoCampos = {
  nome?: string;
  codigo_projeto?: string;
  cliente_nome?: string;
  cliente_id?: string;
  localizacao?: string;
  valor_contrato?: number;
  prioridade?: string;
  area_m2?: number;
  data_inicio?: string;
  data_previsao?: string;
  data_final?: string;
  parcelas?: string;
  observacao?: string;
};

/** Campos de lançamento financeiro (receita/despesa). *_nome são dicas; o card resolve para *_id. */
export type ReceitaCampos = {
  descricao?: string;
  valor?: number;
  status?: string;
  data_vencimento?: string;
  data_recebimento?: string;
  forma_pagamento?: string;
  observacao?: string;
  categoria_nome?: string;
  categoria_id?: string;
  projeto_nome?: string;
  projeto_id?: string;
  cliente_nome?: string;
  cliente_id?: string;
  conta_id?: string;
  parcelas?: number;
};

export type DespesaCampos = {
  descricao?: string;
  valor?: number;
  status?: string;
  data_vencimento?: string;
  data_pagamento?: string;
  forma_pagamento?: string;
  observacao?: string;
  categoria_nome?: string;
  categoria_id?: string;
  projeto_nome?: string;
  projeto_id?: string;
  fornecedor_nome?: string;
  fornecedor_id?: string;
  conta_id?: string;
  cartao_nome?: string;
  cartao_id?: string;
  data_competencia?: string;
  parcelas?: number;
};

export type CartaoCampos = {
  nome?: string;
  limite?: number;
  dia_fechamento?: number;
  dia_vencimento?: number;
  tipo?: string;
  conta_pagamento_id?: string;
};

/** Uma linha de folha (por pessoa) enviada ao RPC de fechamento. */
export type FolhaLinhaPayload = {
  pessoa_id: string;
  salario_fixo: number;
  total_area_projetada: number;
  valor_m2: number;
  adicional_variavel: number;
  total_receber: number;
};

export type AditivoItem = { descricao?: string; disciplina?: string; horas?: number; custo?: number };

export type Entidade =
  | "lead"
  | "projeto"
  | "receita"
  | "despesa"
  | "cartao"
  | "folha"
  | "cliente"
  | "fornecedor"
  | "categoria"
  | "conta"
  | "centro_custo"
  | "pessoa"
  | "proposta"
  | "marco"
  | "disciplina"
  | "aditivo";

/** Ação sobre entidade existente (converter, marcar, quitar, pagar, convidar portal). */
export type Acao = {
  operacao: string;
  runId: string;
  custoCreditos: number;
  status: "pendente" | "feito" | "cancelado";
};
// `parcelas` colide entre projeto (string, coluna text) e financeiro (number) — normaliza para o union.
export type DraftCampos = Omit<
  LeadCampos & ProjetoCampos & ReceitaCampos & DespesaCampos & CartaoCampos,
  "parcelas"
> & {
  parcelas?: string | number;
  mes?: number;
  ano?: number;
  linhas?: FolhaLinhaPayload[];
  justificativa?: string;
  itens?: AditivoItem[];
};

export const RPC_BY_ENTIDADE: Record<Entidade, string> = {
  lead: "criar_lead_agente",
  projeto: "criar_projeto_agente",
  receita: "criar_receita_agente",
  despesa: "criar_despesa_agente",
  cartao: "criar_cartao_agente",
  folha: "fechar_folha_agente",
  cliente: "criar_cliente_agente",
  fornecedor: "criar_fornecedor_agente",
  categoria: "criar_categoria_agente",
  conta: "criar_conta_agente",
  centro_custo: "criar_centro_custo_agente",
  pessoa: "criar_pessoa_agente",
  proposta: "criar_proposta_agente",
  marco: "criar_marco_agente",
  disciplina: "criar_disciplina_agente",
  aditivo: "criar_aditivo_agente",
};

export const TABELA_BY_ENTIDADE: Record<Entidade, string> = {
  lead: "leads",
  projeto: "projetos",
  receita: "receitas",
  despesa: "despesas",
  cartao: "cartoes",
  folha: "folha_pagamento",
  cliente: "clientes",
  fornecedor: "fornecedores",
  categoria: "categorias_financeiras",
  conta: "contas",
  centro_custo: "centros_custo",
  pessoa: "pessoas",
  proposta: "propostas",
  marco: "marcos_faturamento",
  disciplina: "projeto_disciplinas",
  aditivo: "escopos",
};

export type Draft = {
  runId: string;
  entidade: Entidade;
  campos: DraftCampos;
  custoCreditos: number;
  status: "pendente" | "criado" | "cancelado";
  entityId?: string;
  /** Cancelado depois de criado (Desfazer), e não descartado ainda como rascunho. */
  desfeito?: boolean;
};

export type ChatMessage = {
  /** Chave estável (React keys + reidratação); não muda com a posição na lista. */
  id: string;
  role: "user" | "assistant";
  content: string;
  agentes?: AgenteMeta[];
  erro?: boolean;
  draft?: Draft;
  acao?: Acao;
  /** Cadastro aguardando o sim: o card lê o estado do próprio pedido. */
  cadastroRunId?: string;
  /** Pedido que o agente não faz: a tela oferece mandar como sugestão. */
  sugerir?: string;
  /** Dados que faltaram na conta e podem ser preenchidos na conversa (SPEC 214). */
  completar?: Completar[];
  /** Algo já foi preenchido por aqui: a resposta ficou desatualizada. */
  preencheu?: boolean;
  avaliacao?: "sim" | "nao";
  /** Id da linha gravada: o voto fica guardado nela. */
  mensagemId?: string;
};

/** Saldo de tokens de IA da empresa (dois baldes, spec 075). Vem no payload da edge. */
export type Saldo = { tokens_plano: number; tokens_comprado: number; tokens_restantes: number };
