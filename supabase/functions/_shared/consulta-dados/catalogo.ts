/**
 * Catálogo dos dados da Pilar que os agentes podem consultar (SPEC 213). É a única lista do que
 * existe: o chat e o conector MCP leem daqui, e o motor (motor.ts) só aceita fonte e campo que
 * estejam aqui. Dado novo no produto vira pergunta respondível acrescentando a fonte ou o campo.
 *
 * Regras:
 *  - nada de documento pessoal, conta bancária, chave Pix, token ou caminho de arquivo;
 *  - dinheiro leva `restrito` (ou a fonte leva `permissao`), para "sem acesso" nunca virar "zero";
 *  - o que muda o resultado quando falta leva `zeroEhFalta` ou `esperadoQuando`, para o motor avisar.
 */

export type TipoCampo = "texto" | "opcao" | "numero" | "dinheiro" | "data" | "sim_nao";
export type Permissao = "financeiro" | "folha";
export type Area = "projetos" | "financeiro" | "comercial" | "obras" | "equipe";
export type Linha = Record<string, unknown>;

export interface Campo {
  tipo: TipoCampo;
  /** Coluna no banco (padrão: o próprio nome do campo). */
  coluna?: string;
  /** Explicação curta para o modelo; só quando o nome não basta. */
  descricao?: string;
  opcoes?: readonly string[];
  restrito?: Permissao;
  /** Pode ser preenchido pela conversa quando faltar. Espelha src/pages/chat/completar.ts. */
  completavel?: true;
  /** Zero guardado aqui quer dizer "não preenchido" (ex.: área do projeto). */
  zeroEhFalta?: boolean;
  /** Vazio só é falta de preenchimento nesta condição (ex.: conclusão, em projeto concluído). */
  esperadoQuando?: (registro: Linha) => boolean;
  /** Troca o id guardado em `coluna` pelo nome do registro relacionado. */
  nomeDe?: Relacao;
  /** Campo derivado dos outros campos do registro. */
  calcular?: (registro: Linha, hoje: string, cru: Linha) => unknown;
}

export type Relacao =
  "projetos" | "clientes" | "fornecedores" | "obras" | "pessoas" | "etapas" | "disciplinas" | "materiais" | "cotacoes";

export const RELACOES: Record<Relacao, { tabela: string; colunas: string; nome: (r: Linha) => string | null }> = {
  projetos: { tabela: "projetos_safe", colunas: "id, nome", nome: (r) => texto(r.nome) },
  clientes: { tabela: "clientes", colunas: "id, nome, sobrenome", nome: (r) => juntar(r.nome, r.sobrenome) },
  fornecedores: { tabela: "fornecedores", colunas: "id, nome", nome: (r) => texto(r.nome) },
  obras: { tabela: "obras", colunas: "id, nome", nome: (r) => texto(r.nome) },
  pessoas: { tabela: "pessoas_safe", colunas: "id, nome", nome: (r) => texto(r.nome) },
  etapas: { tabela: "obra_frente", colunas: "id, nome", nome: (r) => texto(r.nome) },
  disciplinas: { tabela: "projeto_disciplinas", colunas: "id, nome", nome: (r) => texto(r.nome) },
  materiais: { tabela: "obra_material", colunas: "id, nome, unidade", nome: (r) => juntar(r.nome) },
  cotacoes: { tabela: "obra_cotacao", colunas: "id, descricao", nome: (r) => texto(r.descricao) },
};

/** Tabelas sem `empresa_id`: a RLS e o vínculo com o projeto visível fazem o recorte. */
export const SEM_EMPRESA = new Set(["projeto_disciplinas"]);
/** Tabelas com exclusão lógica. */
export const COM_EXCLUSAO = new Set([
  "projetos_safe",
  "clientes",
  "fornecedores",
  "obras",
  "pessoas_safe",
  "obra_material",
  "obra_cotacao",
  "obra_cotacao_proposta",
  "obra_material_mov",
  "obra_conta_lancamento",
  "escopos_safe",
  "marcos_faturamento",
  "propostas",
  "leads_safe",
  "lancamentos",
  "contas",
]);

export interface Fonte {
  /** Nome no plural, como aparece na resposta. */
  titulo: string;
  singular: string;
  /** Agente de domínio dono da fonte: ele recebe os campos dela por extenso no prompt. */
  area: Area;
  descricao: string;
  tabela: string;
  /** Módulo exigido, o mesmo de user_has_feature. */
  modulo?: string;
  permissao?: Permissao;
  campos: Record<string, Campo>;
  /** Campo que nomeia o registro. */
  rotulo: string;
  link: (cru: Linha) => string;
  /** Colunas que o link usa e que não são campo nem pai. */
  colunasDoLink?: string[];
  /** O campo `tipo` separa entradas de saídas: somar os dois é erro, e a conta útil é entrada menos saída. */
  entradaESaida?: readonly [entrada: string, saida: string];
  /** Descarta o registro quando o pai existe mas não está visível (excluído ou sem acesso). */
  pais?: { coluna: string; relacao: Relacao }[];
  /** Condição fixa, aplicada sempre, com a frase que a explica. */
  sempre?: { filtro: (cru: Linha) => boolean; colunas: string[]; explicacao: string };
  /** Campo de unidade: quantidades de unidades diferentes não se somam. */
  unidade?: { campo: string; medidas: string[] };
  /** Como traduzir perguntas comuns para esta fonte. */
  orientacao?: string;
}

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const juntar = (...partes: unknown[]): string | null =>
  partes
    .map(texto)
    .filter((p): p is string => p !== null)
    .join(" ") || null;

const diasEntre = (de: unknown, ate: unknown): number | null => {
  const a = texto(de);
  const b = texto(ate);
  if (!a || !b) return null;
  return Math.round(
    (Date.parse(`${b.slice(0, 10)}T12:00:00Z`) - Date.parse(`${a.slice(0, 10)}T12:00:00Z`)) / 86_400_000
  );
};
const antesDe = (data: unknown, hoje: string): boolean => {
  const d = texto(data);
  return d !== null && d.slice(0, 10) < hoje;
};

const t = (coluna?: string, extra: Partial<Campo> = {}): Campo => ({ tipo: "texto", coluna, ...extra });
const data = (coluna?: string, extra: Partial<Campo> = {}): Campo => ({ tipo: "data", coluna, ...extra });
const num = (coluna?: string, extra: Partial<Campo> = {}): Campo => ({ tipo: "numero", coluna, ...extra });
const reais = (coluna?: string, extra: Partial<Campo> = {}): Campo => ({
  tipo: "dinheiro",
  coluna,
  restrito: "financeiro",
  ...extra,
});
const opcao = (opcoes: readonly string[], coluna?: string, extra: Partial<Campo> = {}): Campo => ({
  tipo: "opcao",
  coluna,
  opcoes,
  ...extra,
});
const nome = (nomeDe: Relacao, coluna: string, extra: Partial<Campo> = {}): Campo => ({
  tipo: "texto",
  coluna,
  nomeDe,
  ...extra,
});
const simNao = (coluna?: string, extra: Partial<Campo> = {}): Campo => ({ tipo: "sim_nao", coluna, ...extra });

const doProjeto = (cru: Linha) => (cru.projeto_id ? `/projetos/${cru.projeto_id}` : "/projetos");
const daObra = (cru: Linha) => (cru.obra_id ? `/obras/${cru.obra_id}` : "/obras");
const FINANCEIRO = () => "/gestao/financeiro";
const encerrado = (r: Linha) => r.status === "Concluído" || r.status === "Cancelado";

export const FONTES: Record<string, Fonte> = {
  // ── Projetos ──────────────────────────────────────────────────────────────
  projetos: {
    titulo: "projetos",
    singular: "projeto",
    area: "projetos",
    descricao: "Cada projeto do escritório: status, cliente, área, contrato e prazos.",
    tabela: "projetos_safe",
    modulo: "projetos",
    rotulo: "nome",
    link: (cru) => `/projetos/${cru.id}`,
    orientacao:
      'Projetos "feitos", "entregues" ou "projetados" num período: status Concluído e data_conclusao no período. "Iniciados": data_inicio no período. Se a pergunta não disser qual, consulte os dois e responda com o primeiro, citando o segundo. m² projetados = somar area_m2.',
    campos: {
      codigo: t("codigo_projeto"),
      nome: t(),
      cliente: nome("clientes", "cliente_id"),
      status: opcao(["Planejamento", "Em andamento", "Execução", "Revisão", "Paralisado", "Concluído", "Cancelado"]),
      prioridade: t(),
      localizacao: t(),
      area_m2: num(undefined, { descricao: "área projetada em m²", zeroEhFalta: true, completavel: true }),
      valor_contrato: reais(undefined, { zeroEhFalta: true, completavel: true }),
      data_inicio: data(undefined, { completavel: true }),
      previsao_entrega: data("data_previsao", { completavel: true, esperadoQuando: (r) => !encerrado(r) }),
      data_conclusao: data("data_final", { completavel: true, esperadoQuando: (r) => r.status === "Concluído" }),
      cadastrado_em: data("created_at"),
      atrasado: simNao("id", {
        descricao: "previsão vencida e ainda não concluído",
        calcular: (r, hoje) => !encerrado(r) && !texto(r.data_conclusao) && antesDe(r.previsao_entrega, hoje),
      }),
      duracao_dias: num("id", {
        descricao: "do início à conclusão",
        esperadoQuando: (r) => r.status === "Concluído",
        calcular: (r) => diasEntre(r.data_inicio, r.data_conclusao),
      }),
      dias_alem_da_previsao: num("id", {
        descricao: "conclusão menos previsão; negativo = entregou antes",
        esperadoQuando: (r) => r.status === "Concluído",
        calcular: (r) => diasEntre(r.previsao_entrega, r.data_conclusao),
      }),
    },
  },
  disciplinas: {
    titulo: "disciplinas",
    singular: "disciplina",
    area: "projetos",
    descricao: "Disciplinas de cada projeto (estrutural, elétrica...), com prazo, horas e quem executa.",
    tabela: "projeto_disciplinas",
    modulo: "projetos",
    rotulo: "nome",
    link: doProjeto,
    pais: [{ coluna: "projeto_id", relacao: "projetos" }],
    campos: {
      nome: t(),
      projeto: nome("projetos", "projeto_id"),
      status: t(undefined, { descricao: "texto livre; ex.: Não Iniciado, Em Andamento, Concluído, Pausada" }),
      prioridade: t(),
      execucao: opcao(["interna", "terceirizada"], "tipo_execucao"),
      prestador: t("prestador_nome"),
      data_inicio: data(),
      prazo: data("data_fim"),
      concluida_em: data("data_fim_real", { esperadoQuando: (r) => /^conclu/i.test(String(r.status ?? "")) }),
      horas_estimadas: num(undefined, { zeroEhFalta: true, completavel: true }),
      horas_realizadas: num(undefined, { zeroEhFalta: true }),
      custo_hora: reais(undefined, { zeroEhFalta: true }),
    },
  },
  confirmacoes_de_disciplina: {
    titulo: "confirmações de disciplina",
    singular: "confirmação de disciplina",
    area: "projetos",
    descricao:
      "Pedidos de confirmação da situação das disciplinas e as respostas: quem está sem responder, o que foi respondido e a previsão informada.",
    tabela: "disciplina_confirmacoes",
    modulo: "projetos",
    rotulo: "disciplina",
    link: doProjeto,
    colunasDoLink: ["origem", "pedido_a", "encerrado_em"],
    pais: [{ coluna: "projeto_id", relacao: "projetos" }],
    orientacao:
      "Só consulta: responder é feito na Pilar (Pendências para o administrador, Tarefas para o responsável). Situação aguardando = pedido feito e ainda sem resposta.",
    campos: {
      disciplina: nome("disciplinas", "disciplina_id"),
      projeto: nome("projetos", "projeto_id"),
      situacao: opcao(["aguardando", "respondida", "encerrada"], "id", {
        calcular: (_, __, cru) => (cru.respondido_em ? "respondida" : cru.encerrado_em ? "encerrada" : "aguardando"),
      }),
      com_quem: opcao(["administrador", "responsavel"], "id", {
        descricao: "administrador = o responsável não tem acesso à Pilar",
        calcular: (_, __, cru) =>
          cru.origem !== "pilar" ? "responsavel" : cru.pedido_a ? "responsavel" : "administrador",
      }),
      pedido_em: data(),
      respondido_em: data(),
      resposta: opcao(["a_fazer", "em_andamento", "em_revisao", "concluida", "bloqueada", "nao_sei"]),
      previsao_informada: data("previsao"),
    },
  },
  tarefas: {
    titulo: "tarefas",
    singular: "tarefa",
    area: "projetos",
    descricao: "Tarefas de projetos e de obras: responsável, prazo, status e horas.",
    tabela: "tarefas",
    rotulo: "titulo",
    link: (cru) => (cru.obra_id ? daObra(cru) : doProjeto(cru)),
    pais: [
      { coluna: "projeto_id", relacao: "projetos" },
      { coluna: "obra_id", relacao: "obras" },
    ],
    orientacao: "Não existe data de conclusão da tarefa; dá para saber as concluídas, não quando foram concluídas.",
    campos: {
      titulo: t(),
      projeto: nome("projetos", "projeto_id"),
      obra: nome("obras", "obra_id"),
      etapa_da_obra: nome("etapas", "obra_frente_id"),
      disciplina: nome("disciplinas", "projeto_disciplina_id"),
      responsavel: nome("pessoas", "responsavel_id"),
      status: opcao(["a_fazer", "fazendo", "concluida"]),
      prioridade: opcao(["alta", "media", "baixa"]),
      data_inicio: data(),
      prazo: data(undefined, { esperadoQuando: (r) => r.status !== "concluida" }),
      criada_em: data("created_at"),
      horas_estimadas: num(undefined, { zeroEhFalta: true }),
      horas_reais: num(undefined, { zeroEhFalta: true, esperadoQuando: (r) => r.status === "concluida" }),
      retrabalho: simNao(),
      atrasada: simNao("id", { calcular: (r, hoje) => r.status !== "concluida" && antesDe(r.prazo, hoje) }),
    },
  },
  escopos_e_aditivos: {
    titulo: "escopos e aditivos",
    singular: "escopo ou aditivo",
    area: "projetos",
    descricao: "Escopo original e aditivos dos projetos: valor, horas, impacto no prazo e aprovação.",
    tabela: "escopos_safe",
    modulo: "projetos",
    rotulo: "descricao",
    link: doProjeto,
    pais: [{ coluna: "projeto_id", relacao: "projetos" }],
    orientacao: 'Aditivos: tipo igual a "aditivo".',
    campos: {
      descricao: t(),
      projeto: nome("projetos", "projeto_id"),
      tipo: opcao(["original", "aditivo"]),
      status: opcao(["rascunho", "pendente_aprovacao", "aprovado", "rejeitado"]),
      valor_aditivo: reais(undefined, { zeroEhFalta: true }),
      custo_estimado: reais(undefined, { zeroEhFalta: true }),
      horas_estimadas: num(undefined, { zeroEhFalta: true }),
      impacto_prazo_dias: num(),
      aprovado_em: data(undefined, { esperadoQuando: (r) => r.status === "aprovado" }),
      criado_em: data("created_at"),
    },
  },
  apontamentos: {
    titulo: "apontamentos",
    singular: "apontamento",
    area: "projetos",
    descricao: "Apontamentos de coordenação técnica dos projetos (interferência, divergência, falta de informação).",
    tabela: "apontamentos",
    modulo: "projetos",
    rotulo: "titulo",
    link: doProjeto,
    pais: [{ coluna: "projeto_id", relacao: "projetos" }],
    campos: {
      numero: num(),
      titulo: t(),
      projeto: nome("projetos", "projeto_id"),
      categoria: opcao([
        "interferencia",
        "divergencia",
        "falta_informacao",
        "graficacao",
        "definicao",
        "pedido_cliente",
      ]),
      prioridade: opcao(["critica", "alta", "media", "baixa"]),
      situacao: opcao([
        "aberto",
        "em_analise",
        "em_correcao",
        "aguardando_validacao",
        "resolvido",
        "reaberto",
        "cancelado",
      ]),
      responsavel: nome("pessoas", "responsavel_id"),
      prazo: data(undefined, { esperadoQuando: (r) => r.situacao !== "resolvido" && r.situacao !== "cancelado" }),
      criado_em: data(),
      resolvido_em: data(undefined, { esperadoQuando: (r) => r.situacao === "resolvido" }),
    },
  },
  horas_trabalhadas: {
    titulo: "apontamentos de horas",
    singular: "apontamento de horas",
    area: "projetos",
    descricao: "Horas lançadas por projeto e dia no timesheet.",
    tabela: "timesheet_lancamentos",
    modulo: "timesheet",
    rotulo: "descricao",
    link: doProjeto,
    pais: [{ coluna: "projeto_id", relacao: "projetos" }],
    campos: {
      descricao: t(),
      projeto: nome("projetos", "projeto_id"),
      horas: num(),
      data: data(),
      status: opcao(["pendente", "aprovado", "rejeitado"]),
    },
  },

  // ── Financeiro ────────────────────────────────────────────────────────────
  lancamentos: {
    titulo: "lançamentos financeiros",
    singular: "lançamento financeiro",
    area: "financeiro",
    descricao: "Receitas e despesas do escritório, uma por linha (cada parcela é uma linha).",
    tabela: "lancamentos",
    permissao: "financeiro",
    rotulo: "descricao",
    link: (cru) => (cru.projeto_id ? doProjeto(cru) : FINANCEIRO()),
    colunasDoLink: ["projeto_id"],
    entradaESaida: ["receita", "despesa"],
    sempre: {
      colunas: ["tipo", "is_fatura_payment", "status"],
      filtro: (cru) => cru.tipo !== "transferencia" && cru.is_fatura_payment !== true && cru.status !== "Cancelado",
      explicacao:
        "sem transferências entre contas, pagamentos de fatura de cartão (já contados nas compras) e cancelados",
    },
    orientacao:
      'Sempre filtre ou agrupe por tipo: receita e despesa não se somam. "Recebi", "faturei no caixa" ou "gastei": quitado = true e data do pagamento (efetivado_em) no período. "A receber" ou "a pagar": quitado = false. Lucro ou sobra no caixa: some valor das quitadas no período agrupando só por tipo; o resultado já traz a diferença.',
    campos: {
      tipo: opcao(["receita", "despesa"]),
      descricao: t(),
      valor: reais(),
      status: opcao(["Pendente", "Pago", "Recebido", "Atrasado"]),
      quitado: simNao("id", {
        descricao: "receita recebida ou despesa paga",
        calcular: (r) => r.status === "Pago" || r.status === "Recebido",
      }),
      atrasado: simNao("id", {
        descricao: "vencido e não quitado",
        calcular: (r, hoje) => r.status !== "Pago" && r.status !== "Recebido" && antesDe(r.vencimento, hoje),
      }),
      vencimento: data("data_vencimento"),
      efetivado_em: data("data_efetivacao", {
        descricao: "data em que foi recebido ou pago",
        esperadoQuando: (r) => r.status === "Pago" || r.status === "Recebido",
      }),
      competencia: data("data_competencia"),
      categoria: t("categoria_nome"),
      projeto: t("projeto_nome"),
      cliente_ou_fornecedor: t("contraparte_nome"),
      conta: t("conta_nome"),
      forma_pagamento: t(),
    },
  },
  contas: {
    titulo: "contas",
    singular: "conta",
    area: "financeiro",
    descricao: "Contas bancárias e caixas do escritório, com o saldo de agora.",
    tabela: "contas",
    permissao: "financeiro",
    rotulo: "nome",
    link: FINANCEIRO,
    orientacao:
      'Saldo ou "quanto tenho em caixa": somar saldo_atual. É o saldo que a Pilar calcula pelos lançamentos, não o extrato do banco. Não há saldo de datas passadas.',
    campos: { nome: t(), banco: t(), saldo_atual: reais() },
  },
  marcos_faturamento: {
    titulo: "marcos de faturamento",
    singular: "marco de faturamento",
    area: "financeiro",
    descricao: "Marcos que liberam faturamento em cada projeto.",
    tabela: "marcos_faturamento",
    permissao: "financeiro",
    rotulo: "nome",
    link: doProjeto,
    pais: [{ coluna: "projeto_id", relacao: "projetos" }],
    campos: {
      nome: t(),
      projeto: nome("projetos", "projeto_id"),
      disciplina: t(),
      valor: reais(undefined, { zeroEhFalta: true }),
      percentual: num(),
      status: opcao(["pendente", "faturado", "recebido", "cancelado"]),
      data_prevista: data(),
      data_faturada: data(undefined, { esperadoQuando: (r) => r.status === "faturado" || r.status === "recebido" }),
    },
  },
  folha_pagamento: {
    titulo: "folhas de pagamento",
    singular: "folha de pagamento",
    area: "financeiro",
    descricao: "Folha fechada: uma linha por pessoa e mês.",
    tabela: "folha_pagamento",
    permissao: "folha",
    rotulo: "pessoa",
    link: FINANCEIRO,
    orientacao: "Só existe para os meses fechados; diga quais meses entraram na conta.",
    campos: {
      pessoa: nome("pessoas", "pessoa_id"),
      mes: num(),
      ano: num(),
      salario_fixo: reais(undefined, { restrito: "folha" }),
      area_projetada_m2: num("total_area_projetada"),
      adicional_variavel: reais(undefined, { restrito: "folha" }),
      total_a_receber: reais("total_receber", { restrito: "folha" }),
      status: opcao(["pendente", "pago", "cancelado"]),
    },
  },
  fornecedores: {
    titulo: "fornecedores",
    singular: "fornecedor",
    area: "financeiro",
    descricao: "Cadastro de fornecedores.",
    tabela: "fornecedores",
    permissao: "financeiro",
    rotulo: "nome",
    link: (cru) => `/gestao/fornecedores/${cru.id}`,
    campos: { nome: t(), categorias: t(), email: t(), telefone: t(), cadastrado_em: data("created_at") },
  },

  // ── Comercial ─────────────────────────────────────────────────────────────
  propostas: {
    titulo: "propostas",
    singular: "proposta",
    area: "comercial",
    descricao: "Propostas comerciais: valor, área, prazo, status e contrato.",
    tabela: "propostas",
    modulo: "propostas",
    rotulo: "titulo",
    link: (cru) => `/gestao/propostas/${cru.id}`,
    orientacao:
      "Não há data de aceite nem de recusa. Taxa de conversão: aceitas dividido por aceitas mais recusadas, com calcular, dizendo que o período é o de criação ou o de envio.",
    campos: {
      codigo: t(),
      titulo: t(),
      cliente: nome("clientes", "cliente_id"),
      tipo: opcao(["projeto", "obra"]),
      status: opcao(["rascunho", "enviada", "aceita", "recusada", "expirada"]),
      valor_proposto: reais(undefined, { restrito: undefined, zeroEhFalta: true }),
      custo_estimado: reais(undefined, { zeroEhFalta: true }),
      margem_estimada_pct: num(undefined, { restrito: "financeiro" }),
      area_m2: num(undefined, { zeroEhFalta: true, completavel: true }),
      prazo_estimado_dias: num(undefined, { zeroEhFalta: true }),
      localizacao: t(),
      validade: data(),
      criada_em: data("created_at"),
      enviada_em: data(undefined, { esperadoQuando: (r) => r.status !== "rascunho" }),
      contrato_assinado: simNao(),
      virou_projeto: simNao("projeto_id", { calcular: (_r, _hoje, cru) => Boolean(cru.projeto_id) }),
      projeto_vinculado: nome("projetos", "projeto_id"),
    },
  },
  leads: {
    titulo: "leads",
    singular: "lead",
    area: "comercial",
    descricao: "Oportunidades comerciais do funil.",
    tabela: "leads_safe",
    modulo: "leads",
    rotulo: "nome",
    link: (cru) => `/gestao/leads/${cru.id}`,
    campos: {
      nome: t(),
      empresa: t("empresa_lead"),
      status: opcao(["Novo", "Em contato", "Proposta", "Negociação", "Ganho", "Perdido"]),
      origem: t(),
      valor_estimado: reais(undefined, { zeroEhFalta: true }),
      responsavel: nome("pessoas", "responsavel_id"),
      previsao_fechamento: data(undefined, { esperadoQuando: (r) => r.status !== "Ganho" && r.status !== "Perdido" }),
      proximo_passo: t(),
      proximo_passo_em: data(undefined, { esperadoQuando: (r) => Boolean(r.proximo_passo) }),
      motivo_perda: t(undefined, { esperadoQuando: (r) => r.status === "Perdido" }),
      criado_em: data("created_at"),
      convertido_em: data(undefined, { esperadoQuando: (r) => r.status === "Ganho" }),
    },
  },
  clientes: {
    titulo: "clientes",
    singular: "cliente",
    area: "comercial",
    descricao: "Cadastro de clientes.",
    tabela: "clientes",
    modulo: "clientes",
    rotulo: "nome",
    link: (cru) => `/gestao/clientes/${cru.id}`,
    campos: {
      nome: t(),
      sobrenome: t(),
      tipo_pessoa: t(),
      origem: t(),
      email: t(),
      contato: t(),
      cadastrado_em: data("created_at"),
    },
  },

  // ── Obras e orçamento ─────────────────────────────────────────────────────
  obras: {
    titulo: "obras",
    singular: "obra",
    area: "obras",
    descricao: "Obras em execução: status, responsável, cidade e datas previstas e reais.",
    tabela: "obras",
    modulo: "obras",
    rotulo: "nome",
    link: (cru) => `/obras/${cru.id}`,
    campos: {
      nome: t(),
      projeto: nome("projetos", "projeto_id"),
      cliente: nome("clientes", "cliente_id"),
      responsavel: nome("pessoas", "responsavel_id"),
      status: opcao(["planejada", "em_andamento", "paralisada", "concluida"]),
      cidade: t(),
      modelo_cobranca: opcao(["administracao", "preco_fechado"]),
      taxa_administracao_pct: num(undefined, { restrito: "financeiro" }),
      inicio_previsto: data("data_inicio_prevista"),
      fim_previsto: data("data_fim_prevista"),
      inicio_real: data("data_inicio_real", { esperadoQuando: (r) => r.status !== "planejada" }),
      fim_real: data("data_fim_real", { esperadoQuando: (r) => r.status === "concluida" }),
      atrasada: simNao("id", {
        calcular: (r, hoje) => r.status !== "concluida" && !texto(r.fim_real) && antesDe(r.fim_previsto, hoje),
      }),
    },
  },
  diario_de_obra: {
    titulo: "diários de obra",
    singular: "diário de obra",
    area: "obras",
    descricao: "RDO: clima, efetivo, atividades, ocorrências e pendências de cada dia.",
    tabela: "obra_rdo",
    modulo: "obras",
    rotulo: "obra",
    link: daObra,
    pais: [{ coluna: "obra_id", relacao: "obras" }],
    campos: {
      obra: nome("obras", "obra_id"),
      data: data(),
      clima: opcao(["ensolarado", "nublado", "chuvoso", "chuva_forte"]),
      condicao_trabalho: opcao(["normal", "parcial", "paralisada"]),
      efetivo: num(undefined, { descricao: "pessoas no canteiro no dia" }),
      atividades: t(),
      ocorrencias: t(),
      pendencias: t(),
    },
  },
  orcamento_da_obra: {
    titulo: "itens do orçamento das obras",
    singular: "item do orçamento das obras",
    area: "obras",
    descricao: "Valor previsto por etapa de cada obra.",
    tabela: "obra_orcamento_etapa",
    modulo: "obras",
    permissao: "financeiro",
    rotulo: "etapa",
    link: daObra,
    pais: [{ coluna: "obra_id", relacao: "obras" }],
    orientacao:
      "Previsto contra gasto: some valor_previsto aqui e valor em custos_da_obra (tipo despesa), por obra ou etapa.",
    campos: {
      obra: nome("obras", "obra_id"),
      etapa: nome("etapas", "obra_frente_id"),
      valor_previsto: reais(undefined, { zeroEhFalta: true }),
    },
  },
  custos_da_obra: {
    titulo: "lançamentos da conta das obras",
    singular: "lançamento da conta das obras",
    area: "obras",
    descricao: "Conta da obra: aportes do cliente e despesas, por etapa e fornecedor.",
    tabela: "obra_conta_lancamento",
    modulo: "obras",
    permissao: "financeiro",
    rotulo: "descricao",
    link: daObra,
    pais: [{ coluna: "obra_id", relacao: "obras" }],
    entradaESaida: ["aporte", "despesa"],
    orientacao:
      "Sempre filtre ou agrupe por tipo: aporte e despesa não se somam. É separado do financeiro do escritório.",
    campos: {
      descricao: t(),
      obra: nome("obras", "obra_id"),
      etapa: nome("etapas", "obra_frente_id"),
      tipo: opcao(["aporte", "despesa"]),
      valor: reais(),
      data: data(),
      fornecedor: nome("fornecedores", "fornecedor_id"),
      pago_por: opcao(["cliente", "escritorio_reembolsavel"]),
    },
  },
  cotacoes: {
    titulo: "cotações",
    singular: "cotação",
    area: "obras",
    descricao: "Pedidos de cotação das obras.",
    tabela: "obra_cotacao",
    modulo: "obras",
    rotulo: "descricao",
    link: daObra,
    pais: [{ coluna: "obra_id", relacao: "obras" }],
    unidade: { campo: "unidade", medidas: ["quantidade"] },
    campos: {
      descricao: t(),
      obra: nome("obras", "obra_id"),
      etapa: nome("etapas", "obra_frente_id"),
      status: opcao(["aberta", "decidida", "cancelada"]),
      quantidade: num(),
      unidade: t(),
      necessario_em: data("prazo_necessidade"),
      criada_em: data("created_at"),
    },
  },
  respostas_de_cotacao: {
    titulo: "respostas de cotação",
    singular: "resposta de cotação",
    area: "obras",
    descricao: "Preço e prazo que cada fornecedor respondeu numa cotação.",
    tabela: "obra_cotacao_proposta",
    modulo: "obras",
    permissao: "financeiro",
    rotulo: "fornecedor",
    link: () => "/obras",
    pais: [{ coluna: "cotacao_id", relacao: "cotacoes" }],
    campos: {
      cotacao: nome("cotacoes", "cotacao_id"),
      fornecedor: t("fornecedor_nome"),
      valor: reais(undefined, { zeroEhFalta: true }),
      prazo_entrega_dias: num(),
      condicao_pagamento: t(),
      criada_em: data("created_at"),
    },
  },
  movimentos_de_material: {
    titulo: "movimentações de material",
    singular: "movimentação de material",
    area: "obras",
    descricao: "Entradas e saídas de material no estoque das obras.",
    tabela: "obra_material_mov",
    modulo: "obras",
    rotulo: "material",
    link: daObra,
    pais: [{ coluna: "obra_id", relacao: "obras" }],
    entradaESaida: ["entrada", "saida"],
    orientacao: "Agrupe por tipo (entrada e saída não se somam) e por material antes de somar quantidade.",
    unidade: { campo: "material", medidas: ["quantidade"] },
    campos: {
      material: nome("materiais", "obra_material_id"),
      obra: nome("obras", "obra_id"),
      etapa: nome("etapas", "obra_frente_id"),
      tipo: t(),
      quantidade: num(),
      valor_unitario: reais(),
      data: data(),
    },
  },
  estimativas_de_obra: {
    titulo: "estimativas de obra",
    singular: "estimativa de obra",
    area: "obras",
    descricao:
      "Estimativas de custo de obra criadas (nome, cliente e situação; os valores ficam na tela da estimativa).",
    tabela: "estimativas_obra",
    modulo: "estimativa_obra",
    rotulo: "nome",
    link: (cru) => `/obras/estimativas/${cru.id}`,
    campos: {
      nome: t(),
      cliente: t("cliente_nome"),
      status: opcao(["rascunho", "enviada", "virou_obra"]),
      criada_em: data("created_at"),
    },
  },

  // ── Equipe ────────────────────────────────────────────────────────────────
  equipe: {
    titulo: "pessoas da equipe",
    singular: "pessoa da equipe",
    area: "equipe",
    descricao: "Pessoas do escritório: cargo, contrato, situação e jornada.",
    tabela: "pessoas_safe",
    modulo: "pessoas",
    rotulo: "nome",
    link: () => "/gestao/equipe",
    orientacao:
      "Custo da hora do escritório: despesas pagas do mês (lancamentos) dividido por horas do mês, que são as horas_semanais das pessoas ativas vezes 52 dividido por 12. Use calcular e apresente como estimativa, dizendo a conta.",
    campos: {
      nome: t(),
      cargo: t(),
      contrato: opcao(["clt", "pj", "estagiario", "socio", "terceirizado"], "tipo_contrato"),
      status: opcao(["ativo", "inativo", "afastado"]),
      admissao: data("data_admissao"),
      desligamento: data("data_demissao", { esperadoQuando: (r) => r.status === "inativo" }),
      horas_semanais: num(undefined, { zeroEhFalta: true }),
      salario_fixo: reais(undefined, { restrito: "folha", zeroEhFalta: true }),
      valor_por_m2: reais("valor_m2", { restrito: "folha", zeroEhFalta: true }),
    },
  },
};

export const NOMES_DAS_FONTES = Object.keys(FONTES);

const POR_EXTENSO: Record<string, string> = {
  area_m2: "área",
  valor_contrato: "valor de contrato",
  data_conclusao: "data de conclusão",
  data_inicio: "data de início",
  previsao_entrega: "previsão de entrega",
  duracao_dias: "início ou conclusão",
  dias_alem_da_previsao: "previsão ou conclusão",
  efetivado_em: "data de pagamento",
  inicio_previsto: "início previsto",
  inicio_real: "início real",
  previsao_fechamento: "previsão de fechamento",
  salario_fixo: "salário",
  valor_por_m2: "valor por m²",
  media: "média",
  minimo: "mínimo",
  maximo: "máximo",
};
/** Nome de campo como uma pessoa escreveria. */
export const legivel = (campo: string) => POR_EXTENSO[campo] ?? campo.replace(/_/g, " ");

/** O catálogo em texto, com tudo: campos, tipos, valores aceitos e como usar. */
export function descreverCatalogo(nomes: string[] = NOMES_DAS_FONTES): string {
  return nomes
    .map((n) => {
      const f = FONTES[n];
      const campos = Object.entries(f.campos).map(([campo, c]) => {
        const detalhe = [c.tipo === "opcao" ? c.opcoes?.join("|") : c.tipo, c.descricao].filter(Boolean).join("; ");
        return `${campo} (${detalhe})`;
      });
      return `- ${n}: ${f.descricao} Campos: ${campos.join(", ")}.${f.orientacao ? ` Como usar: ${f.orientacao}` : ""}`;
    })
    .join("\n");
}

/** Só os nomes de fonte e campo: basta para saber se um dado existe, e custa bem menos tokens. */
export function resumirCatalogo(nomes: string[] = NOMES_DAS_FONTES, comValores = false): string {
  return nomes
    .map((n) => {
      const campos = Object.entries(FONTES[n].campos).map(([campo, c]) =>
        comValores && c.opcoes ? `${campo} (${c.opcoes.join("|")})` : campo
      );
      return `- ${n}: ${campos.join(", ")}`;
    })
    .join("\n");
}

/** Catálogo para o planejador: a área da pergunta por extenso e o resto só com nomes. */
export function catalogoPara(area: string): string {
  const daArea = NOMES_DAS_FONTES.filter((n) => FONTES[n].area === area);
  if (daArea.length === 0) return descreverCatalogo();
  const outras = NOMES_DAS_FONTES.filter((n) => !daArea.includes(n));
  return `${descreverCatalogo(daArea)}
Outras fontes, só com os nomes dos campos e os valores aceitos:
${resumirCatalogo(outras, true)}`;
}

/** "1 projeto", "15 projetos". */
export const contar = (n: number, f: Fonte) => `${n} ${n === 1 ? f.singular : f.titulo}`;
