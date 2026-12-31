// Formatos da conversa com os agentes: mensagem, rascunho, ação e campos de cada entidade.
import type { ComprovanteLido } from "@/components/cadastro/LeitoresDoApp";
import type { TipoDeImportacao } from "@/components/cadastro/ImportadoresDoApp";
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
type LeadCampos = {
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
type ProjetoCampos = {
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
type ReceitaCampos = {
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

type DespesaCampos = {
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
  nota_fiscal?: string;
};

type CartaoCampos = {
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

type AditivoItem = { descricao?: string; disciplina?: string; horas?: number; custo?: number };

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
  /** Salvo pelo formulário do app: o que o agente preencheu pode ter mudado, então não é mais mostrado. */
  pelo_formulario?: boolean;
  /** Lançamento em parcelas: Desfazer apaga o grupo todo. */
  em_grupo?: boolean;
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

/** Rascunho que nasceu na tela (arquivo lido), sem pedido do agente no banco. */
export const ehLocal = (runId: string) => runId.startsWith("local:");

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

export type TipoDeArquivo = "planilha" | "pdf" | "imagem";

/** Arquivo mandado na conversa. O conteúdo fica só na memória da aba, nesta `chave` (ver arquivos.ts). */
export type ArquivoDaMensagem = { nome: string; tipo: TipoDeArquivo; detalhe: string; chave?: string };

/** O que vai para o agente junto da pergunta. Lido no navegador, vale para o turno e não é gravado. */
export type ConteudoDoArquivo =
  | {
      formato: "tabela";
      nome: string;
      /** Só quando a planilha tem mais de uma aba com dados. */
      aba?: string;
      colunas: string[];
      linhas: (string | number | null)[][];
      /** Do arquivo todo: maior que `linhas` quando ele passa do limite. */
      total_linhas: number;
    }
  | { formato: "texto"; nome: string; texto: string; cortado?: boolean }
  /** Mandado antes, mas a página foi recarregada: só o nome sobrou. */
  | { formato: "ausente"; nome: string; motivo?: string };

/** O que dá para fazer com o arquivo lido. */
export type OpcaoDeArquivo =
  | { acao: "lancar"; rotulo: string }
  | { acao: "anexar"; rotulo: string }
  | { acao: "importar"; rotulo: string; tipo: TipoDeImportacao };

export type Leitura = {
  /** Chave do arquivo na memória da aba. Recarregou a página: as opções somem. */
  chave: string;
  opcoes: OpcaoDeArquivo[];
  comprovante?: ComprovanteLido;
  /** Já cadastrados, que não entram na importação. */
  repetidos?: string[];
  /** Já resolvido: o que foi feito e onde ver. */
  feito?: { texto: string; rota: string; onde: string };
};

export type PedidoLocal = Pick<ChatMessage, "content" | "arquivo">;
export type RespostaLocal = Pick<ChatMessage, "content" | "agentes" | "leitura" | "lidoDe" | "draft" | "erro">;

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
  arquivo?: ArquivoDaMensagem;
  leitura?: Leitura;
  /** "do PDF", "da planilha": de onde saiu a resposta. */
  lidoDe?: string;
};

/** Saldo de tokens de IA da empresa (dois baldes, spec 075). Vem no payload da edge. */
export type Saldo = { tokens_plano: number; tokens_comprado: number; tokens_restantes: number };
