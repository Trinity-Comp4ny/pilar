import { readFileSync } from "node:fs";

// Dado seed do ambiente mock (npm run dev:mock). Tudo fictício: repo público.
// A versão vigente dos termos vem do próprio app, para a janela de aceite não aparecer.
const TERMS_VERSION =
  /TERMS_VERSION\s*=\s*"([^"]+)"/.exec(
    readFileSync(new URL("../../src/lib/legalVersions.ts", import.meta.url), "utf8")
  )?.[1] ?? "";
export const UID = "00000000-0000-0000-0000-000000000001";
const atras = (dias, hora = 9) => {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  d.setHours(hora, 12, 0, 0);
  return d.toISOString();
};
const PROJ = "00000000-0000-0000-0000-000000000401";
export const EMPRESA = "00000000-0000-0000-0000-0000000000e1";

const ETAPAS = [
  ["Novo", "Novo"],
  ["Em contato", "Em contato"],
  ["Proposta", "Proposta"],
  ["Negociação", "Negociação"],
  ["Ganho", "Ganho"],
  ["Perdido", "Perdido"],
];
const ORIGENS = ["Indicação", "Site", "Instagram", "Evento"];
const NOMES = ["Ana", "Bruno", "Carla", "Diego", "Elisa"];

export const etapas = ETAPAS.map(([nome, bucket], i) => ({ id: `et${i}`, nome, ordem: i, cor: null, bucket }));

/** Gera `n` leads determinísticos (mesmo n, mesma tela). */
export function gerarLeads(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `l${i}`,
    nome: NOMES[i % NOMES.length],
    sobrenome: `Silva ${i}`,
    email: `lead${i}@seed.test`,
    contato: `(11) 98888-00${String(i % 100).padStart(2, "0")}`,
    status: etapas[i % etapas.length].bucket,
    etapa_id: etapas[i % etapas.length].id,
    origem: ORIGENS[i % ORIGENS.length],
    empresa_lead: `Escritório Seed ${i}`,
    valor_estimado: 10000 + i * 500,
    responsavel_id: UID,
    previsao_fechamento: "2026-12-15",
    proximo_passo: ["Primeiro contato", "Ligar", null, "Visita técnica", null, "Enviar proposta"][i % 6],
    proximo_passo_em: ["2026-12-14", "2026-12-15", null, "2026-12-10", null, "2026-12-21"][i % 6],
    created_at: new Date(Date.UTC(2026, 10, 1) - i * 864e5).toISOString(),
    empresa_id: EMPRESA,
  }));
}

export const profile = {
  id: UID,
  empresa_id: EMPRESA,
  first_name: "Dev",
  last_name: "Seed",
  email: "dev@local.test",
  role: "admin",
  is_active: true,
  onboarding_completed: true,
  empresas: {
    id: EMPRESA,
    nome: "Escritório Seed",
    onboarding_completed: true,
    features: { obras: true, estimativa_obra: true, projeto_arquivos: true, obras_projeto: true },
  },
};

// Estimativa por escopo (SPEC 176): serviços e custos ilustrativos.
export const composicoesSinapi = [
  {
    codigo: 90001,
    descricao: "CONCRETO FCK 25 MPA PARA MURO DE ARRIMO, LANÇAMENTO E ADENSAMENTO (EXEMPLO)",
    unidade: "M3",
    grupo: "Estrutura",
    mes_base: "2026-10-01",
    valor: 712.4,
  },
  {
    codigo: 90002,
    descricao: "FÔRMA DE MADEIRA PARA MURO DE ARRIMO, MONTAGEM E DESMONTAGEM (EXEMPLO)",
    unidade: "M2",
    grupo: "Estrutura",
    mes_base: "2026-10-01",
    valor: 118.9,
  },
];

const linha = (id, etapa, codigo, descricao, unidade, quantidade, origem, precoSinapi, extra = {}) => ({
  id,
  etapa,
  codigo,
  descricao,
  unidade,
  quantidade,
  origem,
  precoSinapi,
  mesBase: codigo ? "2026-10-01" : undefined,
  ...extra,
});

const estimativaDeEscopo = {
  id: "esc1",
  nome: "Muro de arrimo (exemplo)",
  cliente_nome: "Cliente Seed",
  status: "rascunho",
  versao_atual: 0,
  resultado: null,
  premissas: {},
  obra_id: null,
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
  ficha: {
    modo: "escopo",
    uf: "SP",
    regime: "onerado",
    bdiPct: 25,
    descricao: "Muro de arrimo de 40 m de comprimento por 3 m de altura, com drenagem.",
    linhas: [
      linha("l1", "Estrutura", 90001, composicoesSinapi[0].descricao, "M3", 62, "calculada", 712.4, {
        base: "40 m x seção informada",
      }),
      linha("l2", "Estrutura", 90002, composicoesSinapi[1].descricao, "M2", 240, "calculada", 118.9, {
        base: "duas faces: 40 m x 3 m",
      }),
      linha("l3", "Estrutura", 90003, "ARMAÇÃO COM AÇO CA-50 (EXEMPLO)", "KG", 5580, "premissa", 14.2, {
        base: "padrão do escritório: 90 kg/m³",
      }),
      linha("l4", "Drenagem", 90004, "DRENO COM TUBO PERFURADO E BRITA (EXEMPLO)", "M", 40, "informada", 121.3),
      linha("l5", "Terraplenagem", undefined, "Bota-fora do solo escavado", "M3", null, "a_definir", null),
    ],
  },
};

export const session = {
  access_token: "mock.access.token",
  refresh_token: "mock-refresh",
  expires_at: 4102444800,
  expires_in: 86400,
  token_type: "bearer",
  user: {
    id: UID,
    aud: "authenticated",
    role: "authenticated",
    email: "dev@local.test",
    app_metadata: {},
    user_metadata: {},
    // Sem fator de MFA: o app não consulta o Auth com o token fictício e segue até ligar a medição.
    factors: [],
  },
};

// Aditivos do projeto seed: um aguardando o cliente e um já aceito no portal.
const aditivo = (i, extra) => ({
  id: `00000000-0000-0000-0000-000000000a1${i}`,
  projeto_id: "00000000-0000-0000-0000-000000000401",
  empresa_id: EMPRESA,
  projeto_nome: "Edifício Seed",
  tipo: "aditivo",
  status: "pendente_aprovacao",
  created_by: UID,
  created_at: "2026-12-12T12:00:00Z",
  deleted_at: null,
  adiado_ate: null,
  pode_ver_valor: true,
  escopo_itens: [],
  enviado_cliente_em: "2026-12-14T12:00:00Z",
  responder_ate: "2026-12-21",
  resposta_cliente: null,
  resposta_cliente_em: null,
  resposta_cliente_nome: null,
  resposta_cliente_comentario: null,
  ...extra,
});

export const aditivos = [
  aditivo(1, {
    descricao: "Projeto de prevenção e combate a incêndio para o mezanino",
    justificativa: "O cliente pediu um mezanino depois do projeto executivo aprovado.",
    descricao_cliente: "Projeto de prevenção e combate a incêndio para o mezanino",
    motivo_cliente: "O mezanino entrou depois do projeto executivo aprovado.",
    valor_aditivo: 18500,
    impacto_prazo_dias: 15,
  }),
  aditivo(2, {
    descricao: "Revisão do projeto elétrico para a nova subestação",
    justificativa: "A concessionária passou a exigir subestação própria.",
    descricao_cliente: "Revisão do projeto elétrico para a nova subestação",
    motivo_cliente: "A concessionária passou a exigir subestação própria.",
    valor_aditivo: 9200,
    impacto_prazo_dias: 0,
    resposta_cliente: "aceito",
    resposta_cliente_em: "2026-12-15T17:30:00Z",
    resposta_cliente_nome: "Marcelo Andrade",
    resposta_cliente_comentario: "De acordo, podem seguir.",
  }),
];

/** Respostas das RPCs do portal, usadas pelo mock e pela regressão visual. */
const apontamento = (numero, titulo, prioridade, situacao, discs, responsavel_id, prazo, extra = {}) => ({
  id: `ap${numero}`,
  projeto_id: PROJ,
  numero,
  titulo,
  descricao: null,
  categoria: "interferencia",
  prioridade,
  situacao,
  local: null,
  evidencia: null,
  responsavel_id,
  prazo,
  documento_versao_id: null,
  apontamento_disciplinas: discs.map(([disciplina_id, respondida_em = null]) => ({ disciplina_id, respondida_em })),
  ...extra,
});
const documento = (n, codigo, titulo, disciplina_id, para_cliente, versoes) => ({
  id: `doc${n}`,
  projeto_id: PROJ,
  codigo,
  titulo,
  disciplina_id,
  para_cliente,
  documento_versoes: versoes.map(([revisao, situacao, dia, descricao = null, motivo = null]) => ({
    id: `dv${n}${revisao}`,
    revisao,
    situacao,
    url: `https://drive.google.com/file/d/${codigo}-${revisao}`,
    descricao,
    motivo,
    enviada_por_nome: "Rafael Mendes",
    criada_em: `2026-12-${dia}T13:00:00Z`,
    decidida_por_nome: situacao === "rascunho" || situacao === "em_revisao" ? null : "Juliana Prado",
    decidida_em: situacao === "rascunho" || situacao === "em_revisao" ? null : `2026-12-${dia}T18:00:00Z`,
  })),
});
const documentos = [
  documento(1, "ARQ-01", "Implantação e térreo", "d3", true, [
    ["R02", "liberada", "14"],
    ["R01", "substituida", "04"],
  ]),
  documento(2, "EST-05", "Pilares do térreo", "d1", true, [
    ["R04", "em_revisao", "20", "Pilar P7 com detalhe de ancoragem. Viga V12 rebaixada 10 cm."],
    ["R03", "liberada", "11", "Ajuste de armadura nos pilares P3 e P4."],
    ["R02", "substituida", "03"],
  ]),
  documento(3, "HID-02", "Prumadas de esgoto", "d2", false, [
    ["R01", "reprovada", "18", null, "O tubo de queda cruza a viga V12. Rever o traçado."],
    ["R00", "liberada", "08"],
  ]),
  documento(4, "MEM-01", "Memorial descritivo", null, false, [["R00", "rascunho", "21"]]),
];
const apontamentos = [
  apontamento(6, "Cliente pediu novo vão na sala comercial", "media", "em_analise", [["d1"]], "pe1", "2027-01-20", {
    categoria: "pedido_cliente",
    local: "Térreo, Sala 01",
    evidencia: "E-mail do cliente de 18/11",
  }),
  apontamento(
    5,
    "Shaft hidráulico cruza a viga V12",
    "alta",
    "em_correcao",
    [["d2", "2026-12-20T14:00:00Z"], ["d1"]],
    "pe4",
    "2026-12-18",
    {
      local: "2º pavimento, Banheiro 2",
      evidencia: "Corte BB",
      documento_versao_id: "dv2R03",
      descricao: "O tubo de queda de 100 mm atravessa a viga fora da faixa permitida.",
    }
  ),
  apontamento(
    4,
    "Quadro QD-1 abre contra a porta do depósito",
    "critica",
    "aberto",
    [["d3"], ["d1"]],
    "pe2",
    "2026-12-21",
    {
      local: "Térreo, Depósito",
    }
  ),
  apontamento(
    3,
    "Falta detalhe de ancoragem do pilar P7",
    "alta",
    "aguardando_validacao",
    [["d1", "2026-12-21T17:00:00Z"]],
    "pe2",
    "2027-01-08",
    {
      categoria: "falta_informacao",
      local: "Térreo, P7",
    }
  ),
  apontamento(2, "Definir impermeabilização da cobertura", "media", "aberto", [["d3"], ["d2"]], null, null, {
    categoria: "definicao",
    local: "Cobertura",
  }),
  apontamento(
    1,
    "Shaft sem abertura prevista no forro",
    "baixa",
    "resolvido",
    [["d2", "2026-12-01T12:00:00Z"]],
    "pe4",
    "2026-12-04",
    {
      categoria: "divergencia",
      local: "1º pavimento, Banheiro 1",
    }
  ),
];
const apontamentoEventos = [
  ["responder", "Hidráulico", "Tubo desviado para o eixo C", "Beatriz Rocha", "2026-12-20T14:00:00Z"],
  ["iniciar", null, null, "Beatriz Rocha", "2026-12-16T12:30:00Z"],
  ["criou", null, null, "Dev Seed", "2026-12-15T18:10:00Z"],
].map(([acao, detalhe, comentario, autor_nome, criado_em], i) => ({
  id: `ev${i}`,
  apontamento_id: "ap5",
  acao,
  detalhe,
  comentario,
  autor_nome,
  criado_em,
}));

const fechamentoNovembro = {
  mes: "2026-11-01",
  ate: "2026-11-30",
  em_andamento: false,
  contas: [
    { nome: "Banco Seed", situacao: "parcial", falta_de: "2026-11-24", falta_ate: "2026-11-30", a_conferir: 2 },
    { nome: "Conta reserva", situacao: "ausente", falta_de: "2026-11-01", falta_ate: "2026-11-30", a_conferir: 0 },
  ],
  receitas: 212400,
  despesas: 129910,
  receitas_anterior: 186000,
  despesas_anterior: 122900,
  entrou: 186400,
  saiu: 141700,
  sem_categoria: 0,
  sem_conta: 1,
  receber_vencido: { qtd: 1, valor: 26000 },
  pagar_vencido: { qtd: 0, valor: 0 },
};
/** Parcelas no portal: uma paga, uma em conferência, uma em atraso e uma por vir. */
const parcelasPortal = [
  ["lc11", "Entrada", 20000, atras(40), "Recebido", null],
  ["lc7", "Parcela 2 de 4", 80000, atras(5), "Atrasado", "em_analise"],
  ["lc12", "Revisões extras", 16000, atras(3), "Atrasado", null],
  ["lc4", "Parcela 3 de 4", 32000, atras(-25), "Pendente", null],
].map(([id, descricao, valor, vencimento, status, informe]) => ({
  id,
  projeto_id: "00000000-0000-0000-0000-000000000401",
  projeto_nome: "Edifício Seed",
  descricao,
  valor,
  data_vencimento: vencimento.slice(0, 10),
  data_recebimento: status === "Recebido" ? vencimento.slice(0, 10) : null,
  status,
  informe: informe && {
    status: informe,
    data_pagamento: atras(2).slice(0, 10),
    enviado_em: atras(1),
    motivo_recusa: null,
  },
}));
const rentabilidadeSeed = [
  [PROJ, "Edifício Seed", "PRJ-001", 120000, 120000, 36000, 18500, 41200, 480, 412],
  ["p2", "Residencial Alfa", "PRJ-002", 96000, 96000, 96000, 12400, 41800, 260, 291],
].map(
  ([projeto_id, projeto_nome, codigo_projeto, valor_contrato, total, recebidas, diretas, equipe, orcadas, horas]) => ({
    projeto_id,
    projeto_nome,
    codigo_projeto,
    status: "Em andamento",
    valor_contrato,
    receitas_total: total,
    receitas_recebidas: recebidas,
    despesas_diretas: diretas,
    custo_mao_de_obra: equipe,
    horas_orcadas: orcadas,
    horas_consumidas: horas,
  })
);

export const portalRpcs = {
  portal_iniciar_previa: "previa",
  portal_financeiro: {
    pix_chave: "financeiro@escritorioseed.com.br",
    pix_instrucoes: "Em nome de Escritório Seed Engenharia.",
    propostas: [],
    parcelas: parcelasPortal,
  },
  portal_listar_solicitacoes: [],
  portal_verify_session: {
    id: "pa1",
    cliente_id: "c1",
    empresa_id: EMPRESA,
    nome: "Marcelo Andrade",
    email: "marcelo@horizonte.com.br",
    must_change_password: false,
  },
  get_cliente_projeto_detail: {
    projeto_id: "00000000-0000-0000-0000-000000000401",
    cliente_id: "c1",
    empresa_id: EMPRESA,
    projeto_nome: "Edifício Seed",
    projeto_status: "Em andamento",
    data_inicio: "2026-10-01",
    data_previsao: "2027-02-28",
    disciplinas: [],
    receitas: parcelasPortal,
    cliente_nome: "Marcelo Andrade",
    empresa_nome: "Escritório Seed",
    portal_entregas_pendentes: 0,
  },
  get_cliente_projetos: [
    {
      projeto_id: "00000000-0000-0000-0000-000000000401",
      projeto_nome: "Edifício Seed",
      projeto_codigo: "PRJ-001",
      projeto_status: "Em andamento",
      data_inicio: "2026-10-01",
      data_previsao: "2027-02-28",
      valor_contrato: null,
      disciplinas: [{ status: "Concluído" }, { status: "Em Andamento" }, { status: "A Fazer" }],
      empresa_nome: "Escritório Seed",
    },
  ],
  get_cliente_obras: [
    {
      id: "ob1",
      nome: "Reforma Parque das Águas",
      status: "em_andamento",
      data_inicio_prevista: "2026-10-01",
      data_fim_prevista: "2027-03-18",
      avanco_pct: 62,
    },
  ],
  get_cliente_obra_detail: {
    obra_id: "ob1",
    nome: "Reforma Parque das Águas",
    status: "em_andamento",
    data_inicio_prevista: "2026-10-01",
    data_fim_prevista: "2027-03-18",
    taxa_administracao_pct: 12,
    frentes: [
      {
        id: "f1",
        nome: "Demolição",
        ordem: 1,
        data_inicio: "2026-10-01",
        data_fim: "2026-10-20",
        tarefas: [{ status: "concluida", data_inicio: "2026-10-01", prazo: "2026-10-20" }],
      },
      {
        id: "f2",
        nome: "Impermeabilização",
        ordem: 2,
        data_inicio: "2026-12-10",
        data_fim: "2027-01-15",
        tarefas: [{ status: "pendente", data_inicio: "2026-12-10", prazo: "2027-01-15" }],
      },
    ],
    conta: {
      total_aportado: 320000,
      total_gasto: 284000,
      saldo: 36000,
      taxa_administracao_valor: 34080,
      aportes: [],
      despesas: [],
    },
    diario: [],
    registros: [
      {
        id: "rg1",
        data: new Date().toISOString().slice(0, 10),
        texto: "Banho 2 impermeabilizado; bancada da cozinha chega quinta.",
        num_fotos: 0,
      },
    ],
  },
  fechamento_previa: fechamentoNovembro,
  rpc_projeto_rentabilidade: rentabilidadeSeed[0],
  rpc_dashboard_rentabilidade: rentabilidadeSeed,
  // Prometido x chegou, por fornecedor (SPEC 216): um pontual, um que atrasa, um devendo entrega.
  rpc_fornecedor_entregas: [
    ["f1", "ob2", "Vergalhão CA-50 10 mm", 4, 0],
    ["f1", "ob1", "Cimento CP-II 50 kg", 25, 2],
    ["f1", "ob2", "Tela soldada Q138", 40, 1],
    ["f1", "ob1", "Rejunte cinza platina", -5, null],
    ["f2", "ob2", "Concreto fck 30, laje do 3º", 12, 0],
    ["f2", "ob2", "Concreto fck 30, laje do 2º", 34, -1],
    ["f3", "ob4", "Quadro de distribuição", 30, 5],
    ["f3", "ob4", "Cabos 6 mm²", 6, null],
  ].map(([fornecedor_id, obra_id, descricao, dias, atraso], i) => ({
    pedido_id: `ent${i}`,
    fornecedor_id,
    obra_id,
    obra_nome: { ob1: "Reforma Parque das Águas", ob2: "Obra Edifício Horizonte", ob4: "Clínica Bem Estar" }[obra_id],
    descricao,
    prometida_em: new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10),
    entregue_em: atraso === null ? null : new Date(Date.now() - (dias - atraso) * 864e5).toISOString().slice(0, 10),
  })),
  rpc_obra_solicitacao_compra: {
    pode_decidir: true,
    pedidos: [
      {
        id: "ped1",
        descricao: "Rejunte cinza platina",
        quantidade: 12,
        unidade: "kg",
        necessidade_em: "2027-01-08",
        status: "aguardando",
        motivo: null,
      },
    ],
  },
  portal_listar_documentos: documentos
    .filter((d) => d.para_cliente)
    .map((d) => {
      const v = d.documento_versoes.find((x) => x.situacao === "liberada");
      const disciplina = d.disciplina_id === "d1" ? "Estrutural" : "Compatibilização";
      return {
        id: d.id,
        codigo: d.codigo,
        titulo: d.titulo,
        disciplina,
        revisao: v.revisao,
        url: v.url,
        liberada_em: v.decidida_em,
      };
    }),
  portal_listar_relatorios_obra: [
    {
      id: "ra1",
      texto:
        "Semana de 08/12 a 14/12\n\nO que foi feito\n10/12: contrapiso do Banho 2.\n12/12: tubulação da cozinha testada.\n\nAndamento: 45% das tarefas concluídas.",
      publicada_em: "2026-12-14T19:00:00Z",
    },
  ],
  portal_listar_atualizacoes: [
    {
      id: "at1",
      texto:
        "Estrutural: em revisão, previsão 05/02/2027.\nHidráulico: a iniciar em 25/01/2027.\nCompatibilização: a iniciar em 15/02/2027.",
      publicada_em: "2026-12-18T19:00:00Z",
    },
    { id: "at0", texto: "Estrutural: em andamento.", publicada_em: "2026-12-11T19:00:00Z" },
  ],
  portal_listar_aditivos: aditivos.map((a) => ({
    id: a.id,
    projeto_nome: a.projeto_nome,
    descricao: a.descricao_cliente,
    motivo: a.motivo_cliente,
    valor: a.valor_aditivo,
    impacto_prazo_dias: a.impacto_prazo_dias,
    responder_ate: a.responder_ate,
    status: a.status,
    enviado_em: a.enviado_cliente_em,
    resposta: a.resposta_cliente,
    respondido_em: a.resposta_cliente_em,
    respondido_por: a.resposta_cliente_nome,
    comentario: a.resposta_cliente_comentario,
  })),
};

/** Tabelas com dado; qualquer outra responde vazio (200, []). */
// id, nome, indicador (null = manual), unidade, alvo, atual, demais colunas. "pe1".."pe4" são as pessoas do seed.
const METAS = [
  [
    "mt1",
    "Propostas enviadas no mês",
    null,
    "quantity",
    10,
    8,
    { categoria: "comercial", recorrencia: "nenhuma", prazo: "2026-12-31" },
  ],
  ["mt2", "Faturamento do mês", "receita_recebida", "currency", 250000, 180000, {}],
  ["mt3", "Margem média do trimestre", "margem_media", "percentage", 35, 31, { recorrencia: "trimestral" }],
  ["mt4", "Projetos concluídos no ano", "projetos_concluidos", "quantity", 24, 24, { recorrencia: "anual" }],
  [
    "mt5",
    "Revisar o padrão de pranchas do escritório",
    null,
    "percentage",
    100,
    60,
    { categoria: "operacoes", recorrencia: "nenhuma", prazo: "2026-11-30" },
  ],
  ["mt6", "Rafael: 12 tarefas concluídas por mês", "tarefas_concluidas", "quantity", 12, 5, { pessoa_id: "pe2" }],
];

const JANELAS = {
  mensal: ["2026-12-01", "2026-12-31"],
  trimestral: ["2026-10-01", "2026-12-31"],
  anual: ["2026-01-01", "2026-12-31"],
};

export const metasRpcs = {
  rpc_metas_progresso: METAS.map(([meta_id, , , , , atual, { recorrencia = "mensal" }]) => {
    const [janela_inicio, janela_fim] = JANELAS[recorrencia] ?? [null, null];
    return { meta_id, atual, janela_inicio, janela_fim, restrito: false };
  }),
  rpc_meta_historico: [
    ["2026-12-01", "2026-12-31", 180000],
    ["2026-11-01", "2026-11-30", 262000],
    ["2026-10-01", "2026-10-31", 214000],
  ].map(([janela_inicio, janela_fim, atual]) => ({ janela_inicio, janela_fim, atual, restrito: false })),
};

export function tabelas(nLeads) {
  const leads = gerarLeads(nLeads);
  const projeto = {
    id: PROJ,
    empresa_id: EMPRESA,
    cliente_id: "c1",
    codigo_projeto: "PRJ-001",
    nome: "Edifício Seed",
    status: "Em andamento",
    prioridade: "Média",
    data_inicio: "2026-10-01",
    data_previsao: "2027-02-28",
    valor_contrato: 120000,
    observacao: "",
    localizacao: "Av. das Esmeraldas, 420 · Marília",
    latitude: -22.2171,
    longitude: -49.9501,
    placa_status: "instalada",
  };
  // Endereços fictícios da carteira, para o mapa ter pontos em mais de uma cidade.
  const lugares = [
    ["Rua das Palmeiras, 80 · Marília", -22.2305, -49.9312],
    ["Rua Sete de Setembro, 1200 · Garça", -22.2125, -49.6546],
    ["Av. Brasil, 310 · Marília", -22.2042, -49.9688],
    ["Rua Araújo Leite, 55 · Bauru", -22.3246, -49.0871],
  ];
  const disc = (i, nome, status) => ({
    id: `d${i}`,
    projeto_id: PROJ,
    empresa_id: EMPRESA,
    nome,
    status,
    ordem: i,
    data_inicio: "2026-10-01",
    data_fim: "2027-01-31",
    peso: 1,
    deleted_at: null,
  });
  // Carteira de projetos: um de cada situação, para ver lista, quadro e disciplinas com dado.
  const pessoas = ["Juliana Costa", "Rafael Mendes", "Thiago Alves", "Beatriz Rocha"].map((nome, i) => ({
    id: `pe${i + 1}`,
    empresa_id: EMPRESA,
    nome,
    deleted_at: null,
  }));
  const dia = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const projeto_etapas = [
    ["Planejamento", "#94a3b8"],
    ["Em andamento", "#3b82f6"],
    ["Aguardando cliente", "#f59e0b"],
    ["Revisão", "#8b5cf6"],
    ["Paralisado", "#64748b"],
    ["Concluído", "#22c55e"],
  ].map(([nome, cor], i) => ({ id: `pe-${i + 1}`, empresa_id: EMPRESA, nome, cor, ordem: i + 1, bucket: nome }));
  projeto.etapa_id = "pe-2";
  const carteira = [
    ["Residencial Vale Verde", "Planejamento", 1, "Alta", 210000, 60, "c2", [["Levantamento", "Não Iniciado", 20, 0]]],
    [
      "Escola Municipal Norte",
      "Em andamento",
      2,
      "Média",
      98000,
      -3,
      "c3",
      [
        ["Arquitetônico", "Concluído", -30, 1],
        ["Elétrico", "Em Andamento", -4, 1],
      ],
    ],
    [
      "Clínica Bem Estar",
      "Aguardando cliente",
      3,
      "Baixa",
      64000,
      5,
      "c1",
      [
        ["Arquitetônico", "Em Andamento", 5, 0],
        ["Hidrossanitário", "Concluído", -12, 2],
      ],
    ],
    ["Retrofit Edifício Aurora", "Paralisado", 5, "Baixa", 40000, 30, "c2", [["Climatização", "Pausada", 30, 3]]],
  ].map(([nome, status, etapa, prioridade, valor_contrato, prazo, cliente_id, discs], i) => ({
    linha: {
      ...projeto,
      id: `00000000-0000-0000-0000-00000000050${i}`,
      codigo_projeto: `PRJ-00${i + 2}`,
      nome,
      status,
      etapa_id: `pe-${etapa}`,
      prioridade,
      valor_contrato,
      data_previsao: dia(prazo),
      cliente_id,
      localizacao: lugares[i][0],
      latitude: lugares[i][1],
      longitude: lugares[i][2],
    },
    discs: discs.map(([d, st, fim, pessoa], j) => ({
      ...disc(j + 1, d, st),
      id: `d${i}-${j}`,
      projeto_id: `00000000-0000-0000-0000-00000000050${i}`,
      data_inicio: dia(-40),
      data_fim: dia(fim),
      data_fim_real: st === "Concluído" ? dia(fim) : null,
      projeto_disciplina_responsaveis: [{ pessoa_id: pessoas[pessoa].id, pessoas: pessoas[pessoa] }],
    })),
  }));
  // Reuniões da semana corrente (segunda = 0), para ver a agenda com dado.
  const seg = new Date();
  seg.setHours(0, 0, 0, 0);
  seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));
  const reuniao = (i, dia, h1, m1, h2, m2, titulo, extra = {}) => {
    const ini = new Date(seg);
    ini.setDate(ini.getDate() + dia);
    ini.setHours(h1, m1);
    const fim = new Date(seg);
    fim.setDate(fim.getDate() + dia);
    fim.setHours(h2, m2);
    return {
      id: `ag${i}`,
      calendario_id: "cal1",
      titulo,
      inicio: ini.toISOString(),
      fim: fim.toISOString(),
      dia_inteiro: false,
      local: null,
      descricao: null,
      convidados: [],
      link_reuniao: null,
      link_google: null,
      pode_editar: true,
      lembrete_minutos: null,
      ...extra,
    };
  };
  const agenda = [
    reuniao(1, 0, 9, 0, 10, 0, "Alinhamento da equipe"),
    reuniao(2, 0, 9, 30, 11, 0, "Reunião com cliente Vila Nova"),
    reuniao(3, 1, 14, 0, 15, 30, "Revisão de projeto estrutural"),
    reuniao(4, 2, 10, 0, 10, 45, "Visita técnica"),
    reuniao(5, 2, 10, 0, 12, 0, "Kickoff Residencial Alfa"),
    reuniao(6, 3, 16, 0, 17, 0, "Fechamento semanal"),
    reuniao(7, 4, 8, 0, 8, 0, "Feriado da empresa", { dia_inteiro: true }),
  ];
  const colega = (i, uid, dia, h1, h2, titulo) => {
    const ini = new Date(seg);
    ini.setDate(ini.getDate() + dia);
    ini.setHours(h1, 0);
    const fim = new Date(seg);
    fim.setDate(fim.getDate() + dia);
    fim.setHours(h2, 0);
    return {
      id: `col${i}`,
      usuario_id: uid,
      titulo,
      inicio: ini.toISOString(),
      fim: fim.toISOString(),
      dia_inteiro: false,
    };
  };
  const agenda_colegas = [
    colega(1, "col-ana", 0, 14, 15, "Reunião Vila Nova"),
    colega(2, "col-ana", 2, 15, 16, "Revisão de orçamento"),
    colega(3, "col-bruno", 1, 10, 12, "Ocupado"),
    colega(4, "col-bruno", 3, 9, 10, "Ocupado"),
  ];
  // Cobrança por etapa: uma concluída (já é receita), duas previstas e uma sem data. O embed vem aninhado.
  const pj = { nome: projeto.nome, valor_contrato: projeto.valor_contrato };
  const mes = (n, dia) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  };
  const marco = (i, nome, percentual, prazo_limite, data_conclusao) => ({
    id: `mc${i}`,
    ordem: i,
    nome,
    percentual,
    prazo_limite,
    data_conclusao,
    projeto_id: PROJ,
    dias_para_pagar: 5,
    receita_id: null,
    projetos_safe: pj,
  });
  const projeto_marcos_cobranca = [
    marco(1, "Estudo preliminar", 20, mes(-1, 10), mes(-1, 8)),
    marco(2, "Projeto executivo", 40, mes(0, 28), null),
    marco(3, "Compatibilização", 30, mes(1, 15), null),
    marco(4, "Acompanhamento de obra", 10, null, null),
  ];
  // Clientes com projeto, obra, proposta, portal e recebíveis (lista e página do cliente).
  const cli = (i, nome, tipo, origem, extra = {}) => ({
    id: `c${i}`,
    empresa_id: EMPRESA,
    nome,
    sobrenome: "",
    tipo_pessoa: tipo,
    cpf_cnpj: tipo === "PJ" ? "12345678000190" : "52998224725",
    endereco: "",
    contato: "11988881111",
    email: `contato${i}@exemplo.com.br`,
    origem,
    tipo_nf: "servico",
    contas_bancarias: [],
    contatos: [],
    created_at: "2026-10-01T00:00:00Z",
    deleted_at: null,
    ...extra,
  });
  const clientes = [
    cli(1, "Construtora Horizonte", "PJ", "indicação", {
      endereco: "Av. Paulista, 1000, São Paulo",
      contas_bancarias: [
        { banco: "Banco Seed", agencia: "0001", conta: "12345-6", tipo: "corrente", is_primary: true },
      ],
      contatos: [
        {
          id: "ct1",
          nome: "Marcelo Andrade",
          cargo: "Diretor de obras",
          telefone: "(11) 98888-1111",
          email: "marcelo@horizonte.com.br",
        },
      ],
    }),
    cli(2, "Incorporadora Vale Verde", "PJ", "site"),
    cli(3, "Condomínio Parque das Águas", "PJ", "indicação"),
    cli(4, "Marcelo Andrade", "PF", "Instagram"),
    cli(5, "Helena Duarte", "PF", "indicação"),
  ];
  const CH = "00000000-0000-0000-0000-0000000000c1";
  const chamado = (id, protocolo, categoria, titulo, status) => ({
    id,
    protocolo,
    categoria,
    tipo: categoria === "bug" ? "bug" : "sugestao",
    titulo,
    descricao: "Ao exportar o relatório do mês, o arquivo sai sem a coluna de saldo.",
    status_atendimento: status,
    print_path: null,
    created_by: UID,
    created_at: "2026-12-05T12:00:00Z",
    ultima_interacao_em: "2026-12-12T12:00:00Z",
    resolvido_em: null,
  });
  return {
    contas: [
      { id: "cb1", empresa_id: EMPRESA, nome: "Bradesco", banco: "Bradesco", saldo_inicial: 0, deleted_at: null },
      { id: "cb2", empresa_id: EMPRESA, nome: "Reserva", banco: "Itaú", saldo_inicial: 0, deleted_at: null },
    ],
    agente_pendencias: [
      [
        "ap1",
        "financeiro",
        "high",
        "Cobrança de Construtora Horizonte pronta",
        "Parcela 3 de 6 venceu há 7 dias",
        "cobranca_pronta",
        "enviar_cobranca",
        53333,
      ],
      [
        "ap2",
        "obra",
        "critical",
        "Medição pedida acima do executado",
        "Reforma Parque das Águas, diferença de R$ 3.600",
        "medicao_divergente",
        null,
        null,
      ],
      [
        "ap3",
        "comercial",
        "high",
        "Proposta de Clínica Vitta sem resposta há 9 dias",
        "O cliente abriu a proposta e não respondeu",
        "proposta_parada",
        null,
        56000,
      ],
      [
        "ap4",
        "obra",
        "high",
        "Chuva provável: Revestimento da fachada",
        "Domingo, 03/01 · Obra Edifício Horizonte. Decida se mantém a etapa ou muda a data.",
        "clima_chuva_provavel",
        null,
        null,
        { modelos_chuva: 3, modelos_total: 4, chuva_mm: 18 },
      ],
    ].map(([id, area, severidade, titulo, detalhe, tipo, acao_sugerida, valor, dados]) => ({
      id,
      empresa_id: EMPRESA,
      area,
      severidade,
      titulo,
      detalhe,
      tipo,
      acao_sugerida,
      dados: dados ?? (valor ? { valor } : {}),
      link: area === "obra" ? "/obras" : "/propostas",
      status: "aberta",
      primeira_deteccao: "2026-12-18T09:00:00Z",
    })),
    feature_suggestions: [
      chamado(CH, "CH-2026-000003", "bug", "Relatório sem a coluna de saldo", "aguardando_pilar"),
      chamado("00000000-0000-0000-0000-0000000000c2", "CH-2026-000002", "duvida", "Como convidar o cliente", "novo"),
    ],
    feature_suggestion_mensagens: [
      {
        id: "m1",
        chamado_id: CH,
        autor_id: null,
        tipo_autor: "pilar",
        conteudo: "Corrigimos o relatório. Pode conferir?",
        visibilidade: "publica",
        anexos: [],
        created_at: "2026-12-08T15:00:00Z",
      },
      {
        id: "m2",
        chamado_id: CH,
        autor_id: UID,
        tipo_autor: "cliente",
        conteudo: "Ainda acontece em dezembro, segue o print.",
        visibilidade: "publica",
        anexos: [],
        created_at: "2026-12-12T12:00:00Z",
      },
    ],
    feature_suggestion_eventos: [
      {
        id: "e1",
        chamado_id: CH,
        tipo: "status",
        de: "aguardando_cliente",
        para: "resolvido",
        reabertura: false,
        tipo_autor: "pilar",
        created_at: "2026-12-08T15:01:00Z",
      },
      {
        id: "e2",
        chamado_id: CH,
        tipo: "status",
        de: "resolvido",
        para: "aguardando_pilar",
        reabertura: true,
        tipo_autor: "cliente",
        created_at: "2026-12-12T12:00:01Z",
      },
    ],
    terms_acceptances: [{ user_id: UID, terms_version: TERMS_VERSION, accepted_at: "2026-12-01T12:00:00Z" }],
    clientes,
    clientes_lista: clientes.map((c) => ({ ...c, total_count: clientes.length })),
    escopos_safe: aditivos,
    cliente_portal_accounts: [
      {
        id: "pa1",
        cliente_id: "c1",
        email: "marcelo@horizonte.com.br",
        ativo: true,
        senha_hash: "x",
        ultimo_acesso: "2026-12-09T14:00:00Z",
      },
      {
        id: "pa2",
        cliente_id: "c2",
        email: "contato2@exemplo.com.br",
        ativo: true,
        senha_hash: "x",
        ultimo_acesso: null,
      },
      {
        id: "pa3",
        cliente_id: "c3",
        email: "contato3@exemplo.com.br",
        ativo: true,
        senha_hash: null,
        ultimo_acesso: null,
      },
    ],
    obras: [
      [
        "ob1",
        "Reforma Parque das Águas",
        "em_andamento",
        "Marília",
        "Acabamento",
        ["criado_em", 0.1, 6],
        -22.2388,
        -49.9665,
      ],
      [
        "ob2",
        "Obra Edifício Horizonte",
        "em_andamento",
        "Marília",
        "Estrutura",
        ["created_at", 1.2],
        -22.1961,
        -49.9427,
      ],
      ["ob3", "Casa Jardins", "planejada", "Bauru", null, null, -22.3511, -49.0584],
      ["ob4", "Clínica Bem Estar", "paralisada", "Garça", "Instalações", ["created_at", 9], -22.2204, -49.6489],
    ].map(([id, nome, status, cidade, fase, registro, latitude, longitude]) => ({
      id,
      latitude,
      longitude,
      localizacao: cidade,
      nome,
      status,
      cidade,
      empresa_id: EMPRESA,
      cliente_id: "c1",
      projeto_id: projeto.id,
      projeto: { id: projeto.id, nome: projeto.nome },
      responsavel: { id: "ps1", nome: "Thiago Alves" },
      modelo_cobranca: "administracao",
      visivel_portal: true,
      data_inicio_prevista: "2026-09-01",
      data_fim_prevista: "2027-03-18",
      deleted_at: null,
      obra_frente: fase
        ? [{ nome: fase, nivel: "fase", ordem: 1, data_inicio: "2026-11-01", data_fim: "2027-01-30" }]
        : [],
      obra_rdo:
        registro?.[0] === "created_at"
          ? [{ created_at: new Date(Date.now() - registro[1] * 864e5).toISOString() }]
          : [],
      obra_registro:
        registro?.[0] === "criado_em"
          ? [
              {
                criado_em: new Date(Date.now() - registro[1] * 864e5).toISOString(),
                tipo: "foto",
                fotos: Array(registro[2]).fill("x"),
              },
            ]
          : [],
    })),
    portal_mensagens: [
      { id: "pm1", autor_nome: "Marcelo Andrade", texto: "Dá para mudar a pia da copa para a parede do fundo?" },
      { id: "pm2", autor_nome: "Dev Seed", texto: "Vamos conferir com o hidráulico e voltamos com a resposta." },
    ].map((m, i) => ({
      ...m,
      projeto_id: projeto.id,
      obra_id: null,
      entrega_id: null,
      autor_tipo: i ? "escritorio" : "cliente",
      autor_profile_id: i ? UID : null,
      interna: false,
      created_at: `2026-12-18T1${4 + i}:20:00Z`,
      lida_pela_equipe_em: "2026-12-18T15:00:00Z",
    })),
    obra_rdo: [
      [5, "Contrapiso do Banho 2 regularizado."],
      [3, "Impermeabilização do Banho 2, primeira demão."],
      [1, "Teste de estanqueidade e bancada da cozinha medida."],
    ].map(([dias, atividades], i) => ({
      id: `rdo${i}`,
      empresa_id: EMPRESA,
      obra_id: "ob1",
      data: new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10),
      clima: "sol",
      condicao_trabalho: "praticavel",
      efetivo: 4,
      atividades,
      ocorrencias: null,
      pendencias: null,
      created_by: UID,
      created_at: "2026-12-18T19:00:00Z",
    })),
    obra_rdo_medicao: [
      [5, "Contrapiso", 38, "m²"],
      [5, "Reboco interno", 40, "m²"],
      [3, "Reboco interno", 22, "m²"],
      [1, "Assentamento de porcelanato", 24, "m²"],
    ].map(([dias, item, quantidade, unidade], i) => ({
      id: `rm${i}`,
      empresa_id: EMPRESA,
      obra_id: "ob1",
      rdo_id: "rdo0",
      item,
      quantidade,
      unidade,
      obra_rdo: { data: new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10) },
    })),
    obra_medicao_empreiteiro: [
      ["f5", "Reboco interno", "m²", 80, 32, null, null],
      ["f5", "Assentamento de porcelanato", "m²", 24, 65, null, null],
      ["f3", "Pontos elétricos", "un", 18, 90, null, null],
      ["f5", "Contrapiso", "m²", 42, 28, 38, 38],
    ].map(([fornecedor_id, servico, unidade, cobrada, valor_unitario, aprovada, diario], i) => ({
      id: `me${i}`,
      empresa_id: EMPRESA,
      obra_id: "ob1",
      fornecedor_id,
      obra_frente_id: null,
      servico,
      unidade,
      medido_ate: new Date(Date.now() - (aprovada ? 5 : 1) * 864e5).toISOString().slice(0, 10),
      quantidade_cobrada: cobrada,
      valor_unitario,
      quantidade_aprovada: aprovada,
      quantidade_diario: diario,
      lancamento_id: aprovada ? "ocl0" : null,
    })),
    obra_registro: [
      {
        id: "or1",
        empresa_id: EMPRESA,
        obra_id: "ob1",
        rdo_id: null,
        autor_nome: "Carlos Mota",
        data_registro: "2026-12-18",
        tipo: "texto",
        texto_bruto: null,
        texto_organizado: "O tubo de esgoto do banho 2 cruza a viga. Paramos o furo até o projeto responder.",
        extraido: {},
        audio_path: null,
        audio_duracao_s: null,
        fotos: [],
        status: "pronto",
        erro: null,
        visivel_cliente: false,
        criado_em: "2026-12-18T13:10:00Z",
      },
      {
        id: "or2",
        empresa_id: EMPRESA,
        obra_id: "ob1",
        rdo_id: null,
        autor_nome: "Carlos Mota",
        data_registro: "2026-11-26",
        tipo: "foto",
        texto_bruto: null,
        texto_organizado: "Tubulação da pia passada, pronta para fechar.",
        extraido: {},
        audio_path: null,
        audio_duracao_s: null,
        fotos: ["tubulacao.jpg", "ponto-eletrico.jpg", "bancada.jpg"],
        status: "pronto",
        erro: null,
        visivel_cliente: false,
        criado_em: "2026-11-26T13:10:00Z",
        antes_fechar: { o_que: "Parede da pia" },
      },
    ],
    ...passaporteDaObra(),
    obra_projeto_arquivo: [
      {
        id: "opa1",
        obra_id: "ob1",
        empresa_id: EMPRESA,
        nome: "arquitetonico-r02.dwg",
        caminho: "arquitetonico-r02.dwg",
        disciplina: "arquitetura",
        formato: "dwg",
        tamanho_bytes: 4_300_000,
        status: "pronto",
        detalhe: null,
        created_at: "2026-12-05T12:00:00Z",
      },
    ],
    obra_planta_ambiente: AMBIENTES_DA_PLANTA.flatMap(([nome, x0, y0, x1, y1, etapas], i) =>
      etapas
        ? [
            {
              id: `opam${i}`,
              obra_id: "ob1",
              empresa_id: EMPRESA,
              pavimento: "Térreo",
              nome_lido: nome,
              nome,
              x: (x0 + x1) / 2,
              y: (y0 + y1) / 2,
              // uma letra por etapa: p pronta, e em execução, f a fazer, n não se aplica
              obra_ambiente_etapa: ["alvenaria", "instalacoes", "contrapiso", "revestimento", "pintura"].map(
                (etapa, n) => ({
                  etapa,
                  situacao: { p: "pronta", e: "em_execucao", f: "a_fazer", n: "nao_se_aplica" }[etapas[n]],
                })
              ),
            },
          ]
        : []
    ),
    obra_antes_fechar: [
      ["af1", "Parede da pia", "Cozinha", 1, 1],
      ["af2", "Forro", "Banho social", 4, 0],
      ["af3", "Cabeceira", "Suíte", 6, 4],
    ].map(([id, o_que, onde, dias, fotos]) => ({
      id,
      empresa_id: EMPRESA,
      obra_id: "ob1",
      o_que,
      onde,
      mostrar: "tubulação de água, ponto elétrico, visão geral",
      fecha_em: new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10),
      fotos_minimas: 3,
      fechado_em: null,
      criado_em: "2026-12-18T12:00:00Z",
      obra_registro: [{ fotos: Array(fotos).fill("x") }],
    })),
    obra_frente: [
      ...["ob1", "ob2", "ob4"].map((obra_id) => [`fr-${obra_id}`, obra_id, null, "fase", "Execução", null]),
      ["fr-fundacao", "ob1", "fr-ob1", "etapa", "Fundação", -30],
      ["fr-alvenaria", "ob1", "fr-ob1", "etapa", "Alvenaria", 6],
      ["fr-eletrica", "ob1", "fr-ob1", "etapa", "Elétrica", 20],
      ["fr-banho", "ob1", "fr-ob1", "etapa", "Banho 2", null],
      ["fr-louca", "ob1", "fr-banho", "servico", "Louças e metais", 9],
      ["fr-box", "ob1", "fr-banho", "servico", "Box de vidro", -2],
      ["fr-pintura", "ob1", "fr-ob1", "etapa", "Pintura", 24],
    ].map(([id, obra_id, parent_id, nivel, nome, fim], i) => ({
      id,
      obra_id,
      parent_id,
      nivel,
      nome,
      ordem: i + 1,
      data_inicio: fim === null ? null : new Date(Date.now() + (fim - 5) * 864e5).toISOString().slice(0, 10),
      data_fim: fim === null ? null : new Date(Date.now() + fim * 864e5).toISOString().slice(0, 10),
      created_at: "2026-09-01T12:00:00Z",
    })),
    pessoas_safe: pessoas.map((p, i) => ({
      ...p,
      cargo: ["Engenheira estrutural", "Engenheiro MEP", "Coordenador de obras", "Estagiária"][i],
      tipo_contrato: ["clt", "pj", "clt", "estagiario"][i],
      telefone: `(14) 99800-10${i}0`,
      status: "ativo",
    })),
    projeto_disciplina_responsaveis: [
      [0, "pj1", -3],
      [0, "pj2", 0],
      [0, "pj3", 0],
      [1, "pj1", 0],
      [1, "pj4", 9],
      [3, "pj2", 12],
    ].map(([p, projeto_id, dias]) => ({
      pessoa_id: pessoas[p].id,
      disciplina: {
        projeto_id,
        status: "Em Andamento",
        data_fim: new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10),
      },
    })),
    tarefa_responsaveis: [
      [2, "ob1", 0],
      [2, "ob2", 6],
    ].map(([p, obra_id, dias]) => ({
      pessoa_id: pessoas[p].id,
      tarefa: { obra_id, projeto_id: null, prazo: new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10) },
    })),
    categorias_financeiras: [
      ["ct1", "Honorários de projeto", "Receita"],
      ["ct2", "Consultoria", "Receita"],
      ["ct3", "Folha e pró-labore", "Despesa"],
      ["ct4", "Software e licenças", "Despesa"],
      ["ct5", "Softwares e licença", "Despesa"],
      ["ct6", "Serviços terceirizados", "Despesa"],
      ["ct7", "Despesas de escritório", "Despesa"],
    ].map(([id, nome, tipo]) => ({ id, nome, tipo, deleted_at: null })),
    centros_custo: [
      ["cc1", "Projetos", "01", true],
      ["cc2", "Obras", "02", true],
      ["cc3", "Filial antiga", null, false],
    ].map(([id, nome, codigo, ativo]) => ({ id, nome, codigo, ativo, deleted_at: null })),
    fornecedores: [
      ["f1", "Ferro e Cia Materiais", "Material básico|Aço|Ferragens", "Rui Prado", "11222333000181"],
      ["f2", "Concreteira Alfa", "Concreto usinado", "Vendas", "11444777000161"],
      ["f3", "Elétrica Norte", "Mão de obra elétrica", "Sérgio Lima", null],
      ["f4", "Topografia Precisa", "", null, null],
      ["f5", "Empreiteira Silva", "Mão de obra civil", "João Silva", null],
    ].map(([id, nome, categoria, contato, cnpj], i) => ({
      id,
      nome,
      cnpj,
      contato,
      telefone: `1499800200${i}`,
      email: null,
      categorias: categoria.split("|").filter(Boolean),
      deleted_at: null,
    })),
    fornecedor_avaliacao: [
      ["f1", 4.2],
      ["f2", 4.8],
      ["f3", 4.6],
    ].map(([fornecedor_id, nota_geral]) => ({ id: `av-${fornecedor_id}`, fornecedor_id, nota_geral })),
    obra_orcamento_etapa: [
      ["ob1", 40000, "fr-fundacao"],
      ["ob1", 50000, "fr-alvenaria"],
      ["ob1", 50000, "fr-eletrica"],
      ["ob1", 40000, "fr-pintura"],
      ["ob2", 420000, "fr-ob2"],
      ["ob4", 96000, "fr-ob4"],
    ].map(([obra_id, valor_previsto, obra_frente_id]) => ({ obra_id, obra_frente_id, valor_previsto })),
    obra_material: [
      [
        "mt1",
        "Cimento CP-II 50 kg",
        "sc",
        [
          ["entrada", 80, "2026-12-03", 38.9],
          ["baixa", 46, "2026-12-15", null],
        ],
      ],
      [
        "mt2",
        "Vergalhão CA-50 10 mm",
        "br",
        [
          ["entrada", 120, "2026-12-08", 52.4],
          ["baixa", 90, "2026-12-17", null],
        ],
      ],
      [
        "mt3",
        "Porcelanato 60x60",
        "m²",
        [
          ["entrada", 86, "2026-12-04", 85],
          ["baixa", 52, "2026-12-16", null, "fr-banho"],
        ],
        "ob1",
      ],
      [
        "mt4",
        "Tinta acrílica 18 L",
        "lt",
        [
          ["entrada", 6, "2026-12-11", 389],
          ["baixa", 2, "2026-12-18", null, "fr-pintura"],
        ],
        "ob1",
      ],
    ].map(([id, nome, unidade, movs, obra_id = "ob2"]) => ({
      id,
      obra_id,
      nome,
      unidade,
      categoria: null,
      deleted_at: null,
      movimentos: movs.map(([tipo, quantidade, data, valor_unitario, obra_frente_id = null], i) => ({
        id: `${id}-mv${i}`,
        obra_material_id: id,
        tipo,
        quantidade,
        data,
        valor_unitario,
        obra_frente_id,
        observacoes: null,
        deleted_at: null,
      })),
    })),
    fluxos_obra: [
      [
        "fo1",
        "Residencial de alto padrão",
        [
          [
            "Estrutura",
            "Fundação",
            [
              ["Sapatas", 12],
              ["Vigas baldrame", 8],
            ],
          ],
          [
            "Fechamento",
            "Alvenaria",
            [
              ["Paredes do térreo", 15],
              ["Paredes do superior", 15],
            ],
          ],
          ["Acabamento", "Revestimento", [["Piso e azulejo", 20]]],
        ],
      ],
      [
        "fo2",
        "Reforma comercial",
        [
          ["Demolição", "Retirada", [["Forro e divisórias", 4]]],
          [
            "Instalações",
            "Elétrica",
            [
              ["Infraestrutura", 7],
              ["Cabeamento", 6],
            ],
          ],
        ],
      ],
    ].map(([id, nome, fases]) => ({
      id,
      nome,
      descricao: null,
      deleted_at: null,
      created_at: "2026-11-10T12:00:00Z",
      estrutura: fases.map(([fase, etapa, servicos]) => ({
        nome: fase,
        etapas: [
          {
            nome: etapa,
            servicos: servicos.map(([servico, dias]) => ({
              nome: servico,
              duracao_dias: dias,
              fornecedor_id: null,
              paralelo: false,
              tarefas: [],
            })),
          },
        ],
      })),
    })),
    obra_cotacao: [
      cotacao("cot1", "Material elétrico", 100, "m", [
        ["Elétrica Norte", 1180, 100, "m", 3, "28 dias", 100],
        ["Ferro e Cia Materiais", 640, 50, "m", 2, "À vista", 50],
        ["Casa do Eletricista", 1240, 100, "m", 5, "30/60 dias", 100],
      ]),
      cotacao("cot2", "Cimento CP-II 50 kg", 40, "sc", [
        ["Ferro e Cia Materiais", 1680, 40, "sc", 2, "À vista", 40],
        ["Depósito Central", 1740, 40, "sc", 1, "14 dias", 40],
      ]),
    ],
    drive_pastas: [
      { id: "dp1", projeto_id: PROJ, empresa_id: EMPRESA, nome: "Horizonte · Projetos" },
      { id: "dp2", projeto_id: PROJ, empresa_id: EMPRESA, nome: "Horizonte · Recebidos" },
    ],
    // Propostas por fornecedor (painel do fornecedor) e duas com o nome solto (fila de reconciliação).
    obra_cotacao_proposta: [
      ["f1", null, "Cimento CP-II 50 kg", 1680, "aberta"],
      ["f1", null, "Vergalhão CA-50 10 mm", 6290, "ganhou"],
      ["f2", null, "Concreto fck 30, laje do 3º", 18400, "ganhou"],
      ["f3", null, "Material elétrico", 1180, "aberta"],
      [null, "Casa do Eletricista", "Material elétrico", 1240, "aberta"],
      [null, "Depósito Central", "Cimento CP-II 50 kg", 1740, "aberta"],
    ].map(([fornecedor_id, fornecedor_nome, descricao, valor, situacao], i) => ({
      id: `prop${i}`,
      fornecedor_id,
      fornecedor_nome,
      valor,
      deleted_at: null,
      itens: [],
      cotacao: {
        id: `pcot${i}`,
        descricao,
        status: situacao === "aberta" ? "aberta" : "fechada",
        proposta_vencedora_id: situacao === "ganhou" ? `prop${i}` : null,
        obra_id: "ob1",
        deleted_at: null,
        obra: { nome: "Reforma Parque das Águas" },
      },
    })),
    obra_conta_lancamento: [
      ["ob1", 39200, "despesa", "fr-fundacao", "Concreto e armação da fundação"],
      ["ob2", 252000, "despesa"],
      ["ob4", 9600, "despesa"],
      ["ob1", 129360, "aporte"],
      ["ob2", 310000, "aporte"],
      ["ob1", 40500, "despesa", "fr-alvenaria", "Mão de obra da alvenaria"],
      ["ob1", 5000, "despesa", "fr-eletrica", "Eletrodutos e fios"],
    ].map(([obra_id, valor, tipo, frente, descricao], i) => ({
      id: `ocl${i}`,
      obra_id,
      obra: {
        nome: { ob1: "Reforma Parque das Águas", ob2: "Obra Edifício Horizonte", ob4: "Clínica Bem Estar" }[obra_id],
      },
      tipo,
      valor,
      obra_frente_id: tipo === "despesa" ? (frente ?? `fr-${obra_id}`) : null,
      fornecedor_id: tipo === "despesa" ? `f${[1, 2, 3, 0, 0, 5, 3][i]}` : null,
      data: "2026-12-10",
      descricao: descricao ?? (tipo === "despesa" ? "Material e mão de obra" : "Aporte do cliente"),
      empresa_id: EMPRESA,
      deleted_at: null,
    })),
    // Tarefas soltas e de obra, em situações diferentes de prazo (telas Tarefas e Obra).
    tarefas: [
      ["t1", "Revisar prancha estrutural", "em_andamento", "alta", 2, null],
      ["t2", "Enviar memorial ao cliente", "pendente", "media", -3, null],
      ["t3", "Medir o terreno", "pendente", "baixa", 9, null],
      ["t4", "Conferir impermeabilização", "concluida", "alta", -8, "ob1"],
      ["t5", "Assentar piso da sala", "em_andamento", "media", 4, "ob1"],
      ["t6", "Concretar laje do 2º pavimento", "concluida", "alta", -5, "ob2"],
      ["t9", "Revestimento da fachada", "pendente", "alta", 6, "ob2", "pintura_externa"],
      ["t10", "Telhado do bloco B", "pendente", "media", 9, "ob4", "telhado"],
      ["t7", "Montar formas do 3º pavimento", "em_andamento", "alta", 0, "ob2"],
      ["t8", "Conferir armação", "pendente", "media", 6, "ob2"],
      ...[
        ["fr-fundacao", 2, 2],
        ["fr-alvenaria", 7, 10],
        ["fr-eletrica", 1, 10],
        ["fr-pintura", 0, 3],
      ].flatMap(([frente, prontas, total]) =>
        Array.from({ length: total }, (_, n) => [
          `${frente}-${n}`,
          `Etapa ${n + 1}`,
          n < prontas ? "concluida" : "pendente",
          "media",
          n < prontas ? -4 : 12 + n,
          "ob1",
          null,
          frente,
        ])
      ),
    ].map(([id, titulo, status, prioridade, dias, obra_id, sensivel_clima = null, obra_frente_id = null], i) => ({
      id,
      numero: i + 1,
      titulo,
      status,
      prioridade,
      obra_id,
      obra_frente_id,
      empresa_id: EMPRESA,
      prazo: new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10),
      sensivel_clima,
      // Algumas com horário, para a grade da semana; as demais seguem de dia inteiro.
      ...({
        t1: { hora_inicio: "09:00:00", hora_fim: "11:00:00" },
        t3: { hora_inicio: "14:00:00", hora_fim: "15:30:00" },
      }[id] ?? {}),
      data_inicio: sensivel_clima && new Date(Date.now() + (dias - 3) * 864e5).toISOString().slice(0, 10),
      created_at: "2026-12-01T12:00:00Z",
      updated_at: "2026-12-10T12:00:00Z",
      concluida_em: status === "concluida" ? "2026-12-10T12:00:00Z" : null,
      etapa_id: `et-${status}`,
      comentarios: [],
      labels: [],
      links: [],
      responsaveis: [],
      obra: obra_id && {
        id: obra_id,
        nome: obra_id === "ob1" ? "Reforma Parque das Águas" : "Obra Edifício Horizonte",
      },
    })),
    tarefa_etapas: [
      { id: "et-pendente", nome: "A fazer", ordem: 1, cor: null, bucket: "a_fazer" },
      { id: "et-em_andamento", nome: "Em andamento", ordem: 2, cor: null, bucket: "fazendo" },
      { id: "et-concluida", nome: "Concluída", ordem: 3, cor: null, bucket: "concluida" },
    ],
    propostas: [
      ["pr2", "PRP-09", "Edifício Comercial Horizonte", "aceita", 320000, null, "Incorporadora Vale Verde"],
      [
        "pr1",
        "PRP-12",
        "Retrofit do 3º andar",
        "enviada",
        48000,
        "2026-12-30",
        "Construtora Seed",
        { proximo_passo: "Retomar", proximo_passo_em: "2026-12-11" },
      ],
      ["pr3", "PRP-13", "Reforma de cobertura", "enviada", 33000, "2027-01-18", "Cond. Primavera"],
      ["pr4", "PRP-14", "Sistema fotovoltaico", "enviada", 71200, "2026-12-08", "Cond. Alvorada"],
      ["pr5", "PRP-15", "Retrofit galpão logístico", "rascunho", null, null, "Log Sul"],
      ["pr6", "PRP-11", "Gases medicinais", "recusada", 56000, "2026-11-30", "Clínica Vitta"],
    ].map(([id, codigo, titulo, status, valor_proposto, validade, cliente, lead]) => ({
      id,
      codigo,
      titulo,
      status,
      valor_proposto,
      validade,
      cliente_id: "c1",
      clientes: { nome: cliente },
      leads: lead ? { nome: cliente, ...lead } : null,
      projeto_id: id === "pr2" ? PROJ : null,
      fluxo_id: id === "pr1" ? "fl1" : null,
      revisao_extra_hora: id === "pr1" ? 150 : null,
      revisao_extra_prancha: id === "pr1" ? 2400 : null,
      created_at: "2026-11-19T10:00:00Z",
      updated_at: "2026-11-19T10:00:00Z",
      deleted_at: null,
    })),
    propostas_retorno: [
      { proposta_id: "pr1", enviada_em: atras(9), contatos: 1, respondida_em: null, retorno_em: atras(0).slice(0, 10) },
      { proposta_id: "pr3", enviada_em: atras(4), contatos: 0, respondida_em: null, retorno_em: atras(1).slice(0, 10) },
    ],
    proposta_retornos: [
      {
        id: "rt1",
        proposta_id: "pr1",
        tipo: "contato",
        canal: "whatsapp",
        texto: "Olá. Enviei a proposta do retrofit. Ficou alguma dúvida sobre o escopo ou o prazo?",
        created_at: atras(4),
      },
    ],
    fluxos_disciplinas: [
      {
        id: "fl1",
        nome: "Residencial unifamiliar",
        ativo: true,
        deleted_at: null,
        etapas: [
          {
            ordem: 1,
            nome: "Levantamento e estudo preliminar",
            checklist_padrao: [{ texto: "Planta de levantamento", duracao_dias_uteis: 10 }],
          },
          {
            ordem: 2,
            nome: "Arquitetônico",
            checklist_padrao: [{ texto: "Anteprojeto, executivo, 12 pranchas", duracao_dias_uteis: 25 }],
          },
          { ordem: 3, nome: "Estrutural", duracao_dias_uteis: 20 },
          { ordem: 4, nome: "Elétrico", duracao_dias_uteis: 10 },
        ],
      },
      {
        id: "fl2",
        nome: "Arquitetura: projeto residencial",
        ativo: true,
        deleted_at: null,
        etapas: [
          { ordem: 1, nome: "Briefing e levantamento", duracao_dias_uteis: 8, responsaveis_nomes: ["Camila Duarte"] },
          { ordem: 2, nome: "Estudo preliminar", duracao_dias_uteis: 16, responsaveis_nomes: ["Camila Duarte"] },
          { ordem: 3, nome: "Anteprojeto", duracao_dias_uteis: 16, responsaveis_nomes: ["Camila Duarte"] },
          {
            ordem: 4,
            nome: "Projeto legal (prefeitura)",
            duracao_dias_uteis: 21,
            responsaveis_nomes: ["Camila Duarte"],
          },
          { ordem: 4, nome: "Interiores", duracao_dias_uteis: 32, responsaveis_nomes: ["Camila Duarte"] },
          { ordem: 5, nome: "Projeto executivo", duracao_dias_uteis: 36, responsaveis_nomes: ["Camila Duarte"] },
          { ordem: 6, nome: "Acompanhamento de obra", duracao_dias_uteis: 28, responsaveis_nomes: ["Camila Duarte"] },
        ],
      },
      { id: "fl3", nome: "Reforma", ativo: true, deleted_at: null, etapas: [] },
    ],
    proposta_disciplinas: [
      ["Levantamento e estudo preliminar", "Planta de levantamento, estudo de massa", 10, 1, 4800],
      ["Arquitetônico", "Anteprojeto, executivo, 12 pranchas", 25, 2, 16800],
      ["Estrutural", "Formas, armação, memorial", 20, 2, 12000],
      ["Elétrico", "Pontos, quadros, diagrama unifilar", 10, 2, 7200],
      ["Hidrossanitário", "Água fria, quente, esgoto, pluvial", 10, 2, 7200],
    ].map(([disciplina, entregaveis, prazo_dias, revisoes_incluidas, valor_venda], i) => ({
      id: `pd${i}`,
      proposta_id: "pr1",
      disciplina,
      entregaveis,
      prazo_dias,
      revisoes_incluidas,
      valor_venda,
      horas_estimadas: 0,
      custo_hora: 0,
      etapa: i + 1,
    })),
    proposta_versoes: [
      {
        id: "v1",
        proposta_id: "pr1",
        numero: 1,
        created_at: "2026-12-01T10:00:00Z",
        nome_arquivo: "proposta.pdf",
        valor_proposto: 48000,
        link_token: "t1",
        enviado_em: null,
        ultima_abertura_em: "2026-12-12T13:00:00Z",
      },
      { id: "v3", proposta_id: "pr3", link_token: "t3", enviado_em: null, ultima_abertura_em: null },
    ],
    estimativas_obra: [estimativaDeEscopo],
    projeto_marcos_cobranca,
    extrato_movimentos: [
      { id: "em1", empresa_id: EMPRESA, situacao: "aberta" },
      { id: "em2", empresa_id: EMPRESA, situacao: "aberta" },
    ],
    pagamentos_informados: [
      {
        id: "pi1",
        receita_id: "lc7",
        status: "em_analise",
        informado_por_nome: "Marcelo Andrade",
        data_pagamento: atras(2).slice(0, 10),
        observacao: "Paguei pela conta da construtora.",
        comprovante_path: "seed/lc7/comprovante.pdf",
        comprovante_nome: "comprovante.pdf",
        created_at: atras(1),
        receitas: { descricao: "Parcela 2 de 4", valor: 80000, projetos: { nome: "Edifício Seed" } },
      },
    ],
    lancamentos: [
      ...[
        ["lc7", "receita", "Parcela 2 de 4", "Construtora Horizonte", "Edifício Seed", 80000, atras(5), "Atrasado"],
        ["lc8", "despesa", "Medição nº 4", "João Silva", "Reforma Parque das Águas", 6200, atras(0), "Pendente"],
        ["lc10", "despesa", "Ferro e Cia · NF 4471", "Ferro e Cia", "Reforma Parque das Águas", 780, atras(8), "Pago"],
        ["lc11", "receita", "Aditivo 1", "Construtora Horizonte", "Edifício Seed", 20000, atras(9), "Recebido"],
        ["lc13", "receita", "Consultoria de layout", "Clínica Seed", null, 1000, atras(-2), "Pendente"],
        ["lc14", "despesa", "Taxa do cartão: Consultoria de layout", null, null, 35, atras(-2), "Pendente"],
        ["lc12", "despesa", "Licença de software", "Software Seed", null, 1290, atras(2), "Pendente"],
        ["lc9", "despesa", "Aluguel do escritório", "Imobiliária Centro", null, 4800, atras(-3), "Pendente"],
      ].map(([id, tipo, descricao, contraparte_nome, projeto_nome, valor, quando, status]) => ({
        id,
        tipo,
        descricao,
        contraparte_nome,
        projeto_nome,
        projeto_id: null,
        valor,
        data_vencimento: quando.slice(0, 10),
        data_efetivacao: status === "Pago" || status === "Recebido" ? quando.slice(0, 10) : null,
        categoria_nome: tipo === "receita" ? "Honorários" : "Material e serviço",
        status,
        ...(id === "lc13" && {
          conta_id: "cb1",
          conta_nome: "Bradesco",
          forma_pagamento: "Cartão de Crédito",
          maquininha_id: "mq1",
          maquininha_nome: "Maquininha do escritório",
          maquininha_parcelas: 1,
          maquininha_taxa_pct: 3.5,
          taxa_maquininha: 35,
        }),
        ...(id === "lc14" && { taxa_de_receita_id: "lc13", categoria_nome: "Taxas de cartão" }),
        // Compra no cartão: fica em aberto até a fatura ser paga.
        ...(id === "lc12" && { cartao_id: "ct1", fatura_id: "ft1", forma_pagamento: "Cartão de Crédito" }),
      })),
      {
        id: "lc4",
        parcela_numero: 3,
        parcela_total: 4,
        tipo: "receita",
        projeto_id: PROJ,
        descricao: "Projeto executivo · Edifício Seed",
        valor: 32000,
        data_vencimento: mes(0, 29),
        data_efetivacao: null,
        status: "Pendente",
      },
      {
        id: "lc5",
        parcela_numero: 1,
        parcela_total: 1,
        tipo: "receita",
        projeto_id: PROJ,
        descricao: "Aditivo 1 · revisões extras",
        valor: 16000,
        data_vencimento: mes(1, 10),
        data_efetivacao: null,
        status: "Pendente",
      },
      {
        id: "lc6",
        parcela_numero: 2,
        parcela_total: 4,
        tipo: "receita",
        projeto_id: PROJ,
        descricao: "Estudo preliminar · Edifício Seed",
        valor: 32000,
        data_vencimento: mes(-1, 15),
        data_efetivacao: mes(-1, 15),
        status: "Recebido",
      },
      {
        id: "lc1",
        tipo: "receita",
        descricao: "Medição de dezembro",
        valor: 26000,
        data_vencimento: mes(0, 20),
        status: "Pendente",
      },
      {
        id: "lc2",
        tipo: "despesa",
        descricao: "Projetista terceirizado",
        valor: 9000,
        data_vencimento: mes(0, 18),
        status: "Pendente",
      },
      {
        id: "lc3",
        tipo: "despesa",
        descricao: "Projetista terceirizado",
        valor: 9000,
        data_vencimento: mes(1, 18),
        status: "Pendente",
      },
    ],
    view_financas_resumo: [
      ["cb1", "Bradesco", "Bradesco", 18450],
      ["cb2", "Reserva", "Itaú", 42000],
    ].map(([conta_id, conta_nome, banco, saldo_atual]) => ({
      conta_id,
      conta_nome,
      banco,
      saldo_atual,
      saldo_inicial: 12000,
      total_entradas: saldo_atual - 2000,
      total_saidas: 10000,
      cor: null,
    })),
    view_cartao_resumo: [
      {
        id: "ct1",
        nome: "Cartão da empresa",
        tipo: "credito",
        dia_fechamento: 10,
        dia_vencimento: 5,
        limite: 15000,
        usado: 1290,
        disponivel: 13710,
        conta_pagamento_id: "cb1",
      },
    ],
    view_fatura_resumo: [
      {
        id: "ft1",
        cartao_id: "ct1",
        cartao_nome: "Cartão da empresa",
        cartao_cor: null,
        mes_referencia: Number(mes(0, 10).slice(5, 7)),
        ano_referencia: Number(mes(0, 10).slice(0, 4)),
        data_inicio: mes(-1, 11),
        data_fim: mes(0, 10),
        data_vencimento: mes(1, 5),
        status: "Fechada",
        data_pagamento: null,
        conta_pagamento_id: null,
        conta_pagamento_nome: null,
        valor_total: 1290,
        valor_pago: 0,
        qtd_despesas: 1,
      },
    ],
    maquininhas: [
      {
        id: "mq1",
        empresa_id: EMPRESA,
        nome: "Maquininha do escritório",
        conta_id: "cb1",
        taxa_debito: 1.5,
        dias_debito: 1,
        taxas_credito: { 1: 3.5, 2: 4.9, 7: 6.2 },
        dias_credito: 30,
        recebimento: "mes_a_mes",
        deleted_at: null,
      },
    ],
    cartoes: [
      {
        id: "ct1",
        empresa_id: EMPRESA,
        nome: "Cartão da empresa",
        tipo: "credito",
        dia_fechamento: 10,
        dia_vencimento: 5,
      },
    ],
    lancamento_anexos: [
      ["an1", "nota_fiscal", "nota-fiscal-4471.pdf", 182000],
      ["an2", "comprovante", "comprovante-pix.pdf", 64000],
    ].map(([id, tipo, nome, tamanho_bytes]) => ({
      id,
      tipo,
      nome,
      tamanho_bytes,
      lancamento_id: "lc10",
      caminho: `${EMPRESA}/lc10/${id}.pdf`,
      mime: "application/pdf",
      grupo_parcela: null,
      created_at: atras(8),
    })),
    agenda_colegas,
    agenda_eventos_google: agenda,
    google_agenda_calendarios: [
      {
        id: "c1",
        calendario_id: "cal1",
        nome: "Principal",
        cor: null,
        principal: true,
        pode_editar: true,
        visivel: true,
      },
    ],
    projetos_safe: [projeto, ...carteira.map((c) => c.linha)],
    projetos: [projeto, ...carteira.map((c) => c.linha)],
    projeto_etapas,
    pessoas,
    projeto_marcos_cobranca: [
      {
        id: "mc1",
        projeto_id: PROJ,
        empresa_id: EMPRESA,
        ordem: 1,
        nome: "Entrada",
        percentual: 30,
        prazo_limite: "2026-12-15",
        dias_para_pagar: 5,
        data_conclusao: null,
        receita_id: null,
      },
      {
        id: "mc2",
        projeto_id: PROJ,
        empresa_id: EMPRESA,
        ordem: 2,
        nome: "Estudo preliminar",
        percentual: 40,
        prazo_limite: "2027-01-20",
        dias_para_pagar: 5,
        data_conclusao: null,
        receita_id: null,
      },
      {
        id: "mc3",
        projeto_id: PROJ,
        empresa_id: EMPRESA,
        ordem: 3,
        nome: "Entrega final",
        percentual: 30,
        prazo_limite: null,
        dias_para_pagar: 10,
        data_conclusao: null,
        receita_id: null,
      },
    ],
    disciplina_confirmacoes: [
      {
        id: "pc1",
        empresa_id: EMPRESA,
        disciplina_id: "d1",
        projeto_id: PROJ,
        pedido_a: UID,
        motivo: "arquivo_novo",
        evidencia: { fonte: "drive", pasta: "Executivo", novos: 2, alterados: 1 },
        pedido_em: atras(0),
        projeto_disciplinas: { nome: "Estrutural" },
        projetos: { nome: "Edifício Seed", deleted_at: null },
      },
    ],
    projeto_disciplinas: [
      {
        ...disc(1, "Estrutural", "Em Andamento"),
        data_fim: "2027-01-22",
        data_fim_base: "2027-01-15",
        revisoes_incluidas: 1,
        ordem_etapa: 1,
        projeto_disciplina_responsaveis: [{ pessoa_id: pessoas[1].id, pessoas: pessoas[1] }],
      },
      {
        ...disc(2, "Hidráulico", "Não Iniciado"),
        data_inicio: "2027-01-25",
        data_fim: "2027-02-12",
        data_fim_base: "2027-02-12",
        revisoes_incluidas: 2,
        ordem_etapa: 2,
        projeto_disciplina_responsaveis: [{ pessoa_id: pessoas[3].id, pessoas: pessoas[3] }],
      },
      {
        ...disc(3, "Compatibilização", "Não Iniciado"),
        data_inicio: "2027-02-15",
        data_fim: "2027-02-19",
        data_fim_base: "2027-02-19",
        ordem_etapa: 3,
        projeto_disciplina_responsaveis: [{ pessoa_id: pessoas[0].id, pessoas: pessoas[0] }],
      },
      ...carteira.flatMap((c) => c.discs),
    ],
    apontamentos,
    documentos,
    projeto_atas: [
      {
        id: "ata8",
        projeto_id: PROJ,
        titulo: "Compatibilização, semana 50",
        data: "2026-12-15",
        texto:
          "Presentes: Juliana, Rafael e Beatriz.\n\n1. O tubo de queda do Banheiro 2 cruza a viga V12. Beatriz vai rever o traçado.\n2. A porta do depósito bate no quadro QD-1, trava a liberação do térreo. Rafael define até 21/12.\n3. O cliente pediu uma bancada maior na copa.\n4. Ficou aprovado o forro de gesso no 1º pavimento.\n5. Quem confirma a carga do reservatório superior?",
        analisada_em: "2026-12-15T18:20:00Z",
        projeto_ata_itens: [
          {
            tipo: "pendencia",
            titulo: "Rever traçado do tubo de queda que cruza a viga V12",
            trecho: "O tubo de queda do Banheiro 2 cruza a viga V12. Beatriz vai rever o traçado.",
            categoria: "interferencia",
            prioridade: "media",
            disciplinas: ["d2", "d1"],
            responsavel_id: "pe4",
            parecido_id: "ap5",
          },
          {
            tipo: "pendencia",
            titulo: "Porta do depósito bate no quadro QD-1",
            trecho: "A porta do depósito bate no quadro QD-1, trava a liberação do térreo. Rafael define até 21/12.",
            categoria: "interferencia",
            prioridade: "critica",
            disciplinas: ["d3", "d1"],
            responsavel_id: "pe2",
            prazo: "2026-12-21",
            situacao: "criada",
            apontamento_id: "ap4",
          },
          {
            tipo: "pendencia",
            titulo: "Bancada maior na copa",
            trecho: "O cliente pediu uma bancada maior na copa.",
            categoria: "pedido_cliente",
            prioridade: "media",
            disciplinas: [],
          },
          {
            tipo: "decisao",
            titulo: "Forro de gesso aprovado no 1º pavimento",
            trecho: "Ficou aprovado o forro de gesso no 1º pavimento.",
          },
          {
            tipo: "pergunta",
            titulo: "Quem confirma a carga do reservatório superior",
            trecho: "Quem confirma a carga do reservatório superior?",
          },
        ].map((i, n) => ({
          id: `ai${n}`,
          ordem: n + 1,
          disciplinas: [],
          responsavel_id: null,
          prazo: null,
          parecido_id: null,
          situacao: "pendente",
          apontamento_id: null,
          ...i,
        })),
      },
    ],
    apontamento_eventos: apontamentoEventos,
    fechamentos: [
      {
        id: "f1",
        mes: "2026-11-01",
        versao: 1,
        dados: fechamentoNovembro,
        comentario: "Resultado acima de outubro. Acompanhar a parcela vencida.",
        gerado_em: "2026-12-01T12:05:00Z",
        gerado_por_nome: "Dev Seed",
      },
    ],
    projeto_atualizacoes: [
      ...[
        ["ra1", "08/12 a 14/12", "2026-12-14T19:00:00Z", "2026-12-15T11:20:00Z"],
        ["ra0", "01/12 a 07/12", "2026-12-07T19:00:00Z", null],
      ].map(([id, semana, publicada_em, vista_em]) => ({
        id,
        obra_id: "ob1",
        texto: `Semana de ${semana}\n\nO que foi feito\n10/12: contrapiso do Banho 2.`,
        criada_em: publicada_em,
        publicada_em,
        publicada_por_nome: "Dev Seed",
        retirada_em: null,
        vista_em,
      })),
      {
        id: "at1",
        projeto_id: PROJ,
        texto:
          "Estrutural: em revisão, previsão 05/02/2027.\nHidráulico: a iniciar em 25/01/2027.\nCompatibilização: a iniciar em 15/02/2027.",
        criada_em: "2026-12-18T19:00:00Z",
        publicada_em: "2026-12-18T19:00:00Z",
        publicada_por_nome: "Dev Seed",
        retirada_em: null,
      },
    ],
    projeto_disciplina_revisoes: [
      ["r1", "Cota do pilar P12 divergente da arquitetura", "interno", "2026-11-05", "2026-11-07"],
      ["r2", "Cliente pediu abrir um vão novo na sala", "cliente", "2026-12-01", null],
    ].map(([id, motivo, causa, solicitada_em, concluida_em]) => ({
      id,
      projeto_disciplina_id: "d1",
      motivo,
      causa,
      solicitada_em,
      concluida_em,
      projeto_disciplinas: { projeto_id: PROJ },
    })),
    v_projeto_historico: [
      ["visita", "Visita à obra para conferir a cota do pilar P12", "Marina Costa", "2026-12-16T14:20:00Z", "d1"],
      ["revisao_registrada", "Cliente pediu abrir um vão novo na sala", "Dev Local", "2026-12-01T17:05:00Z", "d1"],
      ["portal_entrega_aprovada", "Anteprojeto estrutural", "Helena Prado", "2026-11-26T12:40:00Z", null],
      ["aditivo_enviado", "Vão novo na sala", "Dev Local", "2026-11-20T18:10:00Z", null],
      ["disciplina_iniciada", null, "Dev Local", "2026-11-03T11:00:00Z", "d1"],
    ].map(([tipo, detalhe, autor_nome, ocorrido_em, disciplina_id], i) => ({
      chave: `h${i}`,
      origem_id: `h${i}`,
      projeto_id: PROJ,
      disciplina_id,
      disciplina_nome: disciplina_id && "Estrutural",
      tipo,
      detalhe,
      autor_nome,
      ocorrido_em,
      dados: null,
    })),
    receitas: [
      ["Parcela 1 de 4", 80000, "2026-10-15", "2026-10-14", "Edifício Seed", "Construtora Alfa", "Projetos"],
      ["Parcela 2 de 4", 80000, "2026-11-20", "2026-11-20", "Edifício Seed", "Construtora Alfa", "Projetos"],
      ["Consultoria estrutural", 12600, "2026-12-10", null, null, "Clínica Bem Estar", "Consultoria"],
    ].map(([descricao, valor, data_vencimento, data_recebimento, projeto, cliente, categoria], i) => ({
      id: `rc${i}`,
      descricao,
      valor,
      data_vencimento,
      data_recebimento,
      status: data_recebimento ? "Recebido" : "Pendente",
      deleted_at: null,
      projetos: projeto && { nome: projeto },
      clientes: { nome: cliente },
      categorias_financeiras: { nome: categoria },
      contas: { nome: "Itaú" },
    })),
    despesas: [
      ["Sondagem do terreno", 18500, "2026-10-22", "2026-10-22", "Edifício Seed", "Solo Firme", "Terceiros"],
      ["Licenças de software", 4200, "2026-11-05", "2026-11-05", null, "CAD Brasil", "Software"],
      ["Aluguel do escritório", 6800, "2026-12-05", "2026-12-05", null, "Imobiliária Centro", "Aluguel"],
    ].map(([descricao, valor, data_vencimento, data_pagamento, projeto, fornecedor, categoria], i) => ({
      id: `dp${i}`,
      descricao,
      valor,
      data_vencimento,
      data_pagamento,
      status: "Pago",
      is_fatura_payment: false,
      deleted_at: null,
      projetos: projeto && { nome: projeto },
      fornecedores: { nome: fornecedor },
      categorias_financeiras: { nome: categoria },
      contas: { nome: "Itaú" },
    })),
    metas: METAS.map(([id, nome, indicador, unidade, alvo, atual, resto]) => ({
      id,
      empresa_id: EMPRESA,
      nome,
      indicador,
      unidade,
      alvo,
      atual,
      prazo: null,
      categoria: null,
      pessoa_id: null,
      descricao: null,
      unidade_rotulo: null,
      periodo_inicio: null,
      recorrencia: "mensal",
      deleted_at: null,
      created_at: "2026-12-01T12:00:00Z",
      ...resto,
    })),
    leads_safe: leads,
    lead_atividades: [
      ["Ligação: pediu visita antes do orçamento. O quadro geral tem 30 anos.", "2026-11-21T17:10:00Z"],
      ["Enviou as plantas do 2º andar por e-mail.", "2026-11-28T13:05:00Z"],
      ["Concluído: Reunião de briefing", "2026-12-03T18:30:00Z"],
    ].map(([texto, quando], i) => ({
      id: `la${i}`,
      lead_id: "l3",
      empresa_id: EMPRESA,
      autor_id: UID,
      autor_nome: "Dev Local",
      texto,
      mencionados: [],
      ocorrido_em: quando,
      created_at: quando,
    })),
    leads,
    lead_etapas: etapas,
    profiles: [profile],
    ai_token_saldo: [{ empresa_id: EMPRESA, saldo_plano: 1_650_000, saldo_comprado: 500_000 }],
    pilar_subscriptions: [{ empresa_id: EMPRESA, status: "active", plano: "pro" }],
  };
}

/** Resumo da semana do Início (`get_resumo_semanal`). */
export const resumoSemanal = {
  escopo: "empresa",
  semana_inicio: new Date().toISOString().slice(0, 10),
  resumo: {
    gerado_em: new Date().toISOString(),
    conteudo: {
      manchete: "Dois projetos passaram do prazo e três aprovações esperam por você.",
      destaques: [
        { tom: "atencao", texto: "Residencial Vila Rica: elétrica venceu há 3 dias" },
        { tom: "positivo", texto: "7 propostas ganhas em 90 dias" },
        { tom: "neutro", texto: "4 entregas nos próximos 15 dias" },
      ],
    },
  },
};

/** RPCs dos agentes (SPEC 177): serviços, histórico e evidência das disciplinas. */
const servico = (nome, ativo, preparados, extra = {}) => ({
  servico: nome,
  ativo,
  alterado_em: null,
  alterado_por: null,
  ultima_execucao: ativo ? atras(0, 8) : null,
  com_falha: false,
  preparados,
  fontes: nome === "monitorar_arquivos" ? 3 : 0,
  ...extra,
});
const cotacao = (id, descricao, quantidade, unidade, propostas) => ({
  empresa_id: EMPRESA,
  deleted_at: null,
  id,
  obra_id: "ob1",
  descricao,
  quantidade,
  unidade,
  tipo: "material",
  status: "aberta",
  obra_frente_id: null,
  prazo_necessidade: null,
  observacoes: null,
  proposta_vencedora_id: null,
  propostas: propostas.map(([nome, valor, qtd, un, prazo, pagamento, itemQtd], i) => ({
    empresa_id: EMPRESA,
    deleted_at: null,
    id: `${id}-p${i}`,
    cotacao_id: id,
    fornecedor: null,
    fornecedor_id: null,
    fornecedor_nome: nome,
    valor,
    quantidade: qtd,
    unidade: un,
    prazo_entrega_dias: prazo,
    condicao_pagamento: pagamento,
    itens: [
      {
        id: `${id}-i${i}`,
        ordem: 0,
        descricao,
        quantidade: itemQtd,
        unidade: un,
        preco_unitario: valor / itemQtd,
        valor_total: valor,
      },
    ],
  })),
});
const evidencia = (id, extra) => ({
  disciplina_id: id,
  projeto_id: PROJ,
  fonte: "drive",
  pasta: "Executivo",
  leitura_em: atras(0, 8),
  leitura_ok: true,
  arquivo_em: null,
  arquivos_novos: 0,
  arquivos_alterados: 0,
  arquivo_sem_resposta: false,
  confirmado_em: null,
  confirmado_por: null,
  resposta: null,
  observacao: null,
  confirmacao_id: null,
  previsao: null,
  previsao_aplicada: false,
  pedido_id: null,
  pedido_em: null,
  pedido_a: null,
  sem_confirmacao: false,
  ...extra,
});
const registro = (id, dias, nome, evento, titulo, extra = {}) => ({
  id,
  quando: atras(dias, 10),
  servico: nome,
  evento,
  titulo,
  evidencia: {},
  autor: null,
  falha: false,
  link: null,
  ...extra,
});
const noExtrato = (id, data, descricao, valor, extra = {}) => ({
  id,
  data: `2026-11-${data}`,
  descricao,
  valor,
  situacao: "aberta",
  motivo: null,
  criou_alvo: false,
  decidido_em: null,
  decidido_por: null,
  alvo: null,
  candidatos: [],
  ...extra,
});
const candidato = (id, tipo, descricao, data, distancia, extra = {}) => ({
  id,
  tipo,
  descricao,
  data,
  distancia,
  em_aberto: true,
  projeto: null,
  contraparte: null,
  ...extra,
});
const conciliada = (tipo, descricao, projeto = null) => ({
  situacao: "conciliada",
  decidido_em: "2026-11-19T14:00:00Z",
  decidido_por: "Dev Local",
  alvo: { tipo, id: "x", descricao, projeto, excluido: false },
});
const semanasDeCaixa = () => {
  let saldo = 60450;
  return [
    [0, 11000],
    [32000, 9400],
    [0, 45800],
    [16000, 4800],
    [53000, 12000],
    [0, 9800],
    [53000, 44200],
    [21000, 5200],
  ].map(([entra, sai], i) => {
    saldo += entra - sai;
    return { inicio: atras(-7 * i).slice(0, 10), fim: atras(-7 * i - 6).slice(0, 10), entra, sai, saldo };
  });
};
export const agentesRpcs = {
  caixa_previsto: {
    saldo_hoje: 60450,
    contas: 2,
    semanas: semanasDeCaixa(),
    menor: { dia: atras(-19).slice(0, 10), saldo: 26250 },
    receber_vencido: { qtd: 1, valor: 80000 },
    pagar_vencido: { qtd: 0, valor: 0 },
  },
  extrato_fila: [
    noExtrato("e1", "25", "PIX CONSTRUTORA HORIZONTE", 53333, {
      candidatos: [
        candidato("r3", "receita", "Parcela 3 de 6", "2026-11-05", 20, {
          projeto: "Edifício Horizonte",
          contraparte: "Construtora Horizonte",
        }),
        candidato("r4", "receita", "Parcela 4 de 6", "2026-12-05", 10, {
          projeto: "Edifício Horizonte",
          contraparte: "Construtora Horizonte",
        }),
      ],
    }),
    noExtrato("e2", "22", "FERRO E CIA MATERIAIS", -780, {
      candidatos: [
        candidato("d1", "despesa", "Cimento e areia", "2026-11-22", 0, {
          em_aberto: false,
          projeto: "Parque das Águas",
          contraparte: "Ferro e Cia",
        }),
      ],
    }),
    noExtrato("e3", "21", "ALUGUEL ESCRITORIO", -5200, {
      candidatos: [candidato("d2", "despesa", "Aluguel de novembro", "2026-11-20", 1)],
    }),
    noExtrato("e4", "20", "TRANSF ENTRE CONTAS", -2000, {
      candidatos: [
        candidato("t1", "transferencia", "Transferência entre contas", "2026-11-20", 0, {
          em_aberto: false,
          contraparte: "Bradesco para Reserva",
        }),
      ],
    }),
    noExtrato("e5", "18", "TARIFA BANCARIA CESTA", -89),
    noExtrato("e6", "17", "PIX LUMINA PROJETOS", 8400, conciliada("receita", "Parcela 1 de 3", "Clínica Lumina")),
    noExtrato("e7", "14", "POSTO AVENIDA", -260, conciliada("despesa", "Combustível")),
  ],
  agentes_servicos: [
    servico("acompanhamento", true, 4),
    servico("cobranca", true, 2),
    servico("guardiao_margem", true, 1),
    servico("lembrete_vencimento", false, 1),
    servico("monitorar_arquivos", true, 3),
    servico("confirmacao_tecnica", false, 0),
  ],
  agentes_historico: [
    registro("h1", 0, "monitorar_arquivos", "arquivos", "Reforma Escritório Lima", {
      evidencia: { fonte: "drive", novos: 2, alterados: 1 },
      link: `/projetos/${PROJ}#arquivos`,
    }),
    registro("h2", 1, "confirmacao_tecnica", "resposta", "Estrutural", {
      evidencia: { resposta: "em_revisao" },
      autor: "Ana Ribeiro",
      link: `/projetos/${PROJ}#disciplinas`,
    }),
    registro("h3", 2, "confirmacao_tecnica", "pedido", "Hidráulico", {
      evidencia: { motivo: "sem_noticia" },
      link: `/projetos/${PROJ}#disciplinas`,
    }),
  ],
  disciplinas_evidencias: [
    evidencia("d1", {
      arquivo_em: atras(1),
      arquivos_novos: 2,
      arquivos_alterados: 1,
      confirmado_em: atras(1, 11),
      confirmado_por: "Ana Ribeiro",
      resposta: "em_revisao",
      confirmacao_id: "c1",
      previsao: "2027-02-05",
    }),
    evidencia("d1-1", {
      projeto_id: "00000000-0000-0000-0000-000000000501",
      arquivo_em: atras(4),
      arquivos_alterados: 1,
      arquivo_sem_resposta: true,
      confirmado_em: atras(6),
      confirmado_por: "Rafael Mendes",
      resposta: "em_andamento",
    }),
    evidencia("d2-0", {
      projeto_id: "00000000-0000-0000-0000-000000000502",
      sem_confirmacao: true,
      confirmado_em: atras(18),
      confirmado_por: "Juliana Costa",
      resposta: "em_revisao",
    }),
    evidencia("d2", { fonte: null, pasta: null }),
    evidencia("d0-0", { projeto_id: "00000000-0000-0000-0000-000000000500", fonte: null, pasta: null }),
  ],
};

/** Lançamentos por categoria e centro de custo (Configurações > Cadastros). */
export const usoDosCadastros = Object.entries({
  ct1: 14,
  ct2: 3,
  ct3: 12,
  ct4: 8,
  ct5: 1,
  ct6: 12,
  ct7: 9,
  cc1: 21,
  cc2: 17,
}).map(([cadastro_id, usos]) => ({ cadastro_id, usos }));

/** Planta de exemplo: nome, retângulo em metros e as cinco etapas (vazio = ninguém marcou). */
/** O que o cliente vê e a situação do envio (SPEC 222): uma cópia de 18/12, com a obra mexida depois. */
export function passaporteNoPortal(comPlanta) {
  const p = passaporteDaObra();
  return {
    conteudo: {
      obra: {
        nome: "Reforma Parque das Águas",
        localizacao: "Rua das Acácias, 120",
        cidade: "São Paulo",
        data_fim_real: null,
        data_fim_prevista: "2027-03-20",
        responsavel: { nome: "Marina Duarte" },
      },
      ambientes: p.obra_passaporte_ambiente,
      itens: p.obra_passaporte_item,
      fotos: p.obra_passaporte_foto,
    },
    planta: comPlanta ? plantaDaObra : null,
    planta_lida_em: null,
    enviado_em: "2026-12-18T19:00:00Z",
    escritorio: { nome: "Escritório Exemplo", logo_url: null },
  };
}

/** Passaporte da ob1 pela metade: Cozinha cheia, Banho 1 começado, Varanda sem nada (SPEC 221). */
function passaporteDaObra() {
  const comum = { empresa_id: EMPRESA, obra_id: "ob1", created_at: "2026-12-18T12:00:00Z" };
  const registro = { data_registro: "2026-11-26" };
  return {
    obra_passaporte_ambiente: [
      ["pa1", "Cozinha", 18, "Três caixas de porcelanato guardadas no depósito."],
      ["pa2", "Banho 1", 7.5, null],
      ["pa3", "Varanda", 17.5, null],
    ].map(([id, nome, area_m2, observacoes], ordem) => ({
      ...comum,
      id,
      nome,
      area_m2,
      observacoes,
      pavimento: "Térreo",
      ordem,
    })),
    obra_passaporte_item: [
      { tipo: "equipe", titulo: "Hidráulica", responsavel: "Hidro Souza", contato: "(11) 90000-0000" },
      { tipo: "equipe", titulo: "Marmoraria", responsavel: "Marmoraria Silva", contato: "(11) 90000-0001" },
      {
        ambiente_id: "pa1",
        tipo: "material",
        titulo: "Porcelanato 60x60 acetinado",
        onde: "Piso",
        referencia: "Portobello, lote 2611",
      },
      {
        ambiente_id: "pa1",
        tipo: "material",
        titulo: "Tinta acrílica fosca",
        onde: "Parede",
        referencia: "Suvinil, Branco Neve",
      },
      {
        ambiente_id: "pa1",
        tipo: "garantia",
        titulo: "Bancada em granito",
        responsavel: "Marmoraria Silva",
        vale_ate: "2027-12-10",
      },
      {
        ambiente_id: "pa2",
        tipo: "garantia",
        titulo: "Impermeabilização do box",
        responsavel: "Veda Bem",
        vale_ate: "2031-12-10",
      },
      { ambiente_id: "pa2", tipo: "manutencao", titulo: "Revisar o rejunte do box", frequencia: "uma vez por ano" },
      { tipo: "manutencao", titulo: "Limpar a caixa de gordura", frequencia: "a cada 6 meses" },
    ].map((i, ordem) => ({
      ...comum,
      id: `pi${ordem}`,
      ambiente_id: null,
      onde: null,
      referencia: null,
      responsavel: null,
      contato: null,
      frequencia: null,
      vale_ate: null,
      ordem,
      ...i,
    })),
    obra_passaporte_foto: [
      [null, "bancada.jpg", null],
      ["pa1", "tubulacao.jpg", "Parede da pia, antes do reboco"],
      ["pa1", "ponto-eletrico.jpg", "Parede da pia, antes do reboco"],
      ["pa2", "tubulacao.jpg", "Parede do chuveiro"],
    ].map(([ambiente_id, path, legenda], ordem) => ({
      ...comum,
      id: `pf${ordem}`,
      ambiente_id,
      registro_id: "or2",
      path,
      legenda,
      ordem,
      registro,
    })),
  };
}

const AMBIENTES_DA_PLANTA = [
  ["Sala de TV", 0, 5, 5, 9.5, "pppef"],
  ["Cozinha", 5, 5, 9, 9.5, "pppff"],
  ["Serviço", 9, 5, 12, 9.5, "pefff"],
  ["Circulação", 0, 3.6, 9, 5, "pppfe"],
  ["Banho 1", 9, 2.5, 12, 5, "ppeff"],
  ["Quarto 1", 0, 0, 4, 3.6, "ppppe"],
  ["Quarto 2", 4, 0, 9, 3.6, "fffff"],
  ["Banho 2", 9, 0, 12, 2.5, "ppppp"],
  ["Varanda", 12, 2.5, 14.5, 9.5, ""],
];

/** Mesmo formato que o servidor de leitura grava. */
export const plantaDaObra = {
  obra: "ob1",
  pavs: [
    {
      nome: "Térreo",
      base: AMBIENTES_DA_PLANTA.flatMap(([, x0, y0, x1, y1]) => [
        [x0, y0, x1, y0],
        [x1, y0, x1, y1],
        [x1, y1, x0, y1],
        [x0, y1, x0, y0],
      ]),
      comodos: AMBIENTES_DA_PLANTA.map(([n, x0, y0, x1, y1]) => ({
        n,
        a: (x1 - x0) * (y1 - y0),
        x: (x0 + x1) / 2,
        y: (y0 + y1) / 2,
        poly: [
          [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ],
        ],
      })),
      rotas: [],
      equip: [],
      pilares: [],
      vigas: [],
      fontes: [],
    },
  ],
};

/** Painel financeiro: seis meses quando o período é longo, só o mês atual quando é curto. */
export function visaoFinanceira(rpc, { p_data_inicio: ini, p_data_fim: fim, p_tipo: tipo } = {}) {
  const NOMES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const curto = ini && fim && Date.parse(fim) - Date.parse(ini) < 46 * 86400e3;
  const valores = [
    [98000, 71000],
    [112000, 79000],
    [87000, 82000],
    [124000, 84000],
    [131000, 90000],
    [118000, 86000],
  ];
  const agora = new Date();
  const meses = valores
    .map(([receitas, despesas], i) => {
      const d = new Date(agora.getFullYear(), agora.getMonth() - 5 + i, 1);
      const sort_key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return { mes: `${NOMES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`, receitas, despesas, sort_key };
    })
    .slice(curto ? -1 : 0);
  const soma = (k) => meses.reduce((s, m) => s + m[k], 0);
  const receitas = soma("receitas");
  const despesas = soma("despesas");
  const f = receitas / 670000;

  if (rpc === "get_finance_chart_mensal") return meses;
  if (rpc === "get_finance_chart_periodo") {
    if (!curto) return meses.map(({ mes, ...m }) => ({ bucket_label: mes, ...m }));
    const total = Math.round((Date.parse(fim) - Date.parse(ini)) / 86400e3) + 1;
    const entra = { 4: 42000, 9: 24000, 14: 22000, 19: 18000, 25: 12000 };
    const sai = { 4: 46000, 7: 9800, 11: 12200, 17: 9000, 21: 5200, 27: 3800 };
    return Array.from({ length: total }, (_, i) => {
      const dia = new Date(Date.parse(ini) + i * 86400e3).toISOString().slice(0, 10);
      return {
        bucket_label: `${dia.slice(8)}/${dia.slice(5, 7)}`,
        receitas: entra[i] ?? 0,
        despesas: sai[i] ?? 0,
        sort_key: dia,
      };
    });
  }
  if (rpc === "get_finance_categorias") {
    const [total, partes] =
      tipo === "receitas"
        ? [
            receitas,
            [
              ["Projeto estrutural", 36],
              ["Hidrossanitário", 22],
              ["Elétrica", 17],
              ["Compatibilização", 12],
              ["Consultoria", 8],
              ["Laudos", 3],
              ["Vistorias", 1.5],
              ["Reembolsos", 0.5],
            ],
          ]
        : [
            despesas,
            [
              ["Folha e pró-labore", 52],
              ["Terceirizados", 16],
              ["Impostos", 12],
              ["Software", 9],
              ["Escritório", 7],
              ["Viagens", 2],
              ["Cursos", 1.6],
              ["Tarifas bancárias", 0.4],
            ],
          ];
    return partes.map(([categoria_nome, pct], i) => ({
      categoria_nome,
      valor: (total * pct) / 100,
      count: 12 - i,
    }));
  }
  if (rpc === "get_finance_stats")
    return {
      receitas_total: receitas,
      despesas_total: despesas,
      receitas_total_geral: receitas,
      despesas_total_geral: despesas,
      receitas_prev_total: receitas / 1.084,
      despesas_prev_total: despesas / 1.031,
      a_receber_total: 142600,
      a_receber_count: 9,
      a_pagar_total: 89300,
      a_pagar_count: 11,
      top_receitas: [],
      top_despesas: [],
    };
  // financeiro_visao
  return {
    vencido: { receber: 18400, pagar: 2100 },
    vencimentos: [
      ["vencido", 18400, 2100],
      ["ate_7", 22000, 14200],
      ["ate_30", 46200, 41000],
      ["ate_60", 36000, 22000],
      ["depois", 20000, 10000],
    ].map(([faixa, receber, pagar]) => ({ faixa, receber, pagar })),
    projetos: [
      ["Edifício Aurora", 118000, 71000],
      ["Galpão Norte", 92000, 60000],
      ["Clínica Vida", 64000, 45000],
      ["Residencial Ipê", 58000, 49000],
      ["Escola Horizonte", 41000, 47000],
    ].map(([nome, r, d], i) => ({ id: `pv${i}`, nome, receitas: r * f, despesas: d * f })),
    projetos_total: 12,
    clientes: [
      ["Construtora Aurora", 187600],
      ["Norte Logística", 127300],
      ["Clínica Vida", 80400],
      ["Prefeitura Municipal", 60300],
      ...Array.from({ length: 14 }, (_, i) => [`Cliente ${i + 1}`, 214400 / 14]),
    ].map(([nome, valor], i) => ({ id: `cv${i}`, nome, valor: valor * f })),
    contas: [
      { id: "cb2", nome: "Reserva", saldo: 42000 },
      { id: "cb1", nome: "Bradesco", saldo: 18450 },
    ],
  };
}
