// Lista única do que o chat da Pilar e o conector MCP registram ou alteram (DECISOES 2026-12-29).
// `chat` são os nomes de ENTIDADES_CRIAVEIS e OPERACOES; `conector`, as ações e ferramentas do MCP.
// Lado vazio é diferença conhecida e exige `falta`. O teste src/lib/catalogoAcoes.test.ts confere.
export type AcaoDaPilar = { rotulo: string; chat: string[]; conector: string[]; falta?: string };

const DADOS_PESSOAIS = "dado pessoal ou de folha: no conector depende de decisão do dono";
const DINHEIRO = "mexe em dinheiro: no conector precisa de aprovação na Pilar, ainda não construída para este caso";
const NO_CONECTOR = "o conector ainda não faz";

export const CATALOGO: AcaoDaPilar[] = [
  { rotulo: "Lead", chat: ["lead"], conector: ["preparar_novo_lead", "preparar_etapa_lead"] },
  { rotulo: "Cliente", chat: ["cliente"], conector: ["cliente_criar", "cliente_editar"] },
  { rotulo: "Proposta", chat: ["proposta"], conector: ["proposta_criar", "proposta_editar"] },
  { rotulo: "Projeto", chat: ["projeto"], conector: ["projeto_criar", "preparar_status_projeto"] },
  { rotulo: "Disciplina", chat: ["disciplina"], conector: ["disciplina_criar", "disciplina_editar"] },
  { rotulo: "Fornecedor", chat: ["fornecedor"], conector: ["fornecedor_criar"] },
  { rotulo: "Categoria financeira", chat: ["categoria"], conector: ["categoria_criar"] },
  { rotulo: "Centro de custo", chat: ["centro_custo"], conector: ["centro_custo_criar"] },
  { rotulo: "Receita e despesa", chat: ["receita", "despesa"], conector: ["preparar_lancamento_financeiro"] },
  {
    rotulo: "Alterar registro",
    chat: ["atualizar", "pessoa_editar", "obra_editar"],
    conector: ["pessoa_editar", "obra_editar"],
  },

  {
    rotulo: "Tarefa",
    // No chat, o status da tarefa muda por "atualizar".
    chat: ["tarefa_criar", "tarefa_editar"],
    conector: ["preparar_nova_tarefa", "preparar_edicao_tarefa", "preparar_status_tarefa"],
  },
  { rotulo: "Retorno de proposta", chat: ["proposta_retorno"], conector: ["proposta_retorno"] },
  {
    rotulo: "Obra e compras",
    chat: [
      "cotacao_criar",
      "cotacao_editar",
      "material_criar",
      "material_movimento",
      "diario_criar",
      "diario_editar",
      "impedimento_criar",
    ],
    conector: [
      "cotacao_criar",
      "cotacao_editar",
      "material_criar",
      "material_movimento",
      "diario_criar",
      "diario_editar",
      "impedimento_criar",
    ],
  },
  {
    rotulo: "Documento",
    chat: ["documento_criar", "documento_editar"],
    conector: ["documento_criar", "documento_editar"],
  },

  { rotulo: "Cadastrar pessoa", chat: ["pessoa"], conector: [], falta: DADOS_PESSOAIS },
  { rotulo: "Folha", chat: ["folha"], conector: [], falta: DADOS_PESSOAIS },
  { rotulo: "Conta e cartão", chat: ["conta", "cartao"], conector: [], falta: DINHEIRO },
  { rotulo: "Marco e aditivo", chat: ["marco", "aditivo"], conector: [], falta: DINHEIRO },
  {
    rotulo: "Baixa e pagamento",
    chat: ["marcar_recebido", "marcar_pago", "quitar_parcela", "pagar_fatura"],
    conector: [],
    falta: DINHEIRO,
  },
  {
    rotulo: "Converter lead ou proposta",
    chat: ["converter_lead", "converter_proposta"],
    conector: [],
    falta: NO_CONECTOR,
  },
  {
    rotulo: "Convidar para o portal",
    chat: ["convidar_portal"],
    conector: [],
    falta: "envia mensagem ao cliente: no conector precisa de aprovação na Pilar",
  },
];
