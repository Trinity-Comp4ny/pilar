// SPEC 136 / ADR 0063: contratos da estimativa de obra. Tudo que entra no motor (ficha digitada ou
// lida por IA, premissas, linhas do CUB, parâmetros do banco, ajustes da empresa) passa por aqui
// antes do cálculo, e o resultado é validado ao ser relido de uma versão gravada.
import { z } from "zod";

export const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;
export type Uf = (typeof UFS)[number];

const TIPOS_OBRA = ["residencial", "comercial", "industrial"] as const;
export type TipoObra = (typeof TIPOS_OBRA)[number];

/** Padrões que têm tabela de CUB. */
export const PADROES_CUB = ["baixo", "normal", "alto"] as const;
/** Padrões da obra. O luxo não tem CUB próprio: parte do CUB alto vezes um fator dos parâmetros. */
export const PADROES = [...PADROES_CUB, "luxo"] as const;
const TOPOGRAFIAS = ["plano", "inclinado"] as const;
export type Padrao = (typeof PADROES)[number];

/** Versão do CUB: sem desoneração da folha (série clássica) ou com desoneração. */
export const REGIMES = ["onerado", "desonerado"] as const;
export type Regime = (typeof REGIMES)[number];

const NIVEIS_MARCENARIA = ["nenhuma", "basica", "completa"] as const;

/** Subtipo de obra e o código do CUB (NBR 12721) que o precifica. */
export const SUBTIPOS: Record<
  TipoObra,
  Record<string, { nome: string; cub: string; pavimentos: number; exemplo: string }>
> = {
  residencial: {
    casa: { nome: "Casa térrea", cub: "R1", pavimentos: 1, exemplo: "Residência unifamiliar de um pavimento" },
    sobrado: { nome: "Sobrado", cub: "R1", pavimentos: 2, exemplo: "Residência unifamiliar de dois pavimentos" },
    edificio: { nome: "Edifício residencial", cub: "R8", pavimentos: 8, exemplo: "Prédio de apartamentos" },
  },
  comercial: {
    salas: { nome: "Salas e lojas", cub: "CSL-8", pavimentos: 4, exemplo: "Edifício de salas comerciais e lojas" },
    andares: { nome: "Andares corridos", cub: "CAL-8", pavimentos: 6, exemplo: "Edifício de andares livres" },
  },
  industrial: {
    galpao: { nome: "Galpão", cub: "GI", pavimentos: 1, exemplo: "Galpão industrial ou logístico" },
  },
};

const NUMERO = { error: "Informe um número" };
const inteiro = (max: number) =>
  z.number(NUMERO).int("Use um número inteiro").min(0, "Não pode ser negativo").max(max, "Confira esse valor");

export const fichaSchema = z
  .object({
    tipo: z.enum(TIPOS_OBRA),
    subtipo: z.string().min(1, "Escolha o subtipo da obra"),
    padrao: z.enum(PADROES),
    uf: z.enum(UFS),
    /** Onde é a obra. Opcionais: o CEP preenche endereço, cidade e UF; o cálculo só lê a UF. */
    cep: z.string().max(9, "Confira o CEP").optional(),
    endereco: z.string().max(300, "O endereço passa de 300 caracteres").optional(),
    cidade: z.string().max(120, "Confira a cidade").optional(),
    area: z.number(NUMERO).positive("Informe a área construída").max(1_000_000, "Confira a área construída"),
    pavimentos: z
      .number(NUMERO)
      .int("Use um número inteiro")
      .min(1, "Informe ao menos 1 pavimento")
      .max(120, "Confira os pavimentos"),
    terreno: z.number(NUMERO).min(0, "Não pode ser negativo").max(10_000_000, "Confira a área do terreno"),
    /** Terreno em declive pede contenção e terraplenagem. Ausente (estimativa antiga) = plano. */
    topografia: z.enum(TOPOGRAFIAS).default("plano"),
    /** m² de parede de muro de arrimo (comprimento × altura média). 0 = ainda não medido. */
    arrimo: z.number(NUMERO).min(0, "Não pode ser negativo").max(100_000, "Confira a área do muro").default(0),
    /**
     * Início da obra, `AAAA-MM-DD`. Pode ser no passado (obra já começada). Ficha antiga tem só `AAAA-MM`, lida
     * como dia 1.
     */
    inicio: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/, "Escolha a data de início da obra"),
    quartos: inteiro(99),
    suites: inteiro(99),
    banheiros: inteiro(99),
    lavabo: inteiro(99),
    vagas: inteiro(999),
    /** m² de piscina; 0 = sem piscina. */
    piscina: z.number(NUMERO).min(0, "Não pode ser negativo").max(100_000, "Confira a área da piscina"),
    gourmet: z.boolean(),
    elevador: z.boolean(),
    subsolo: z.boolean(),
    paisagismo: z.boolean(),
    marcenaria: z.enum(NIVEIS_MARCENARIA),
    /** Quantidade por item do catálogo (ex.: `ac12: 6` aparelhos de 12.000 BTU). Ausente = nenhum. */
    itens: z
      .record(z.string(), z.number(NUMERO).min(0, "Não pode ser negativo").max(100_000, "Confira a quantidade"))
      .default({}),
    /** Texto que a pessoa escreveu para a IA ler (SPEC 138). Só registro: o cálculo nunca lê. */
    descricao: z.string().max(2000, "A descrição passa de 2.000 caracteres").optional(),
  })
  .superRefine((f, ctx) => {
    if (!SUBTIPOS[f.tipo][f.subtipo]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["subtipo"],
        message: "Subtipo não existe para esse tipo de obra",
      });
    }
  });
export type Ficha = z.infer<typeof fichaSchema>;

/** Premissas editáveis na tela de resultado. Ausente = usa o padrão dos parâmetros. */
export const premissasSchema = z.object({
  adm: z.number().min(0).max(40).optional(),
  faixa: z.number().min(1).max(50).optional(),
  equipe: z.number().int().min(1).max(200).optional(),
  /** Mão de obra em R$ por m² construído. Ausente = a fatia de mão de obra do CUB do padrão. */
  mao_de_obra_m2: z.number().positive().max(100_000).optional(),
  /** Versão do CUB. Ausente = onerado (sem desoneração), a mais conservadora. */
  regime: z.enum(REGIMES).optional(),
  /** Valor unitário informado pelo usuário por item do catálogo (vale só nesta estimativa). */
  valores: z
    .record(
      z.string(),
      z.object({ valor_unitario: z.number().positive().max(1_000_000_000), nota: z.string().max(200).optional() })
    )
    .optional(),
});
export type Premissas = z.infer<typeof premissasSchema>;

/** Uma linha de `cub_valores`. */
export const cubLinhaSchema = z.object({
  uf: z.enum(UFS),
  subtipo: z.string().min(1),
  padrao: z.enum([...PADROES_CUB, "unico"]),
  mes_base: z.string().regex(/^\d{4}-\d{2}-01$/),
  valor_m2: z.number().positive(),
  regime: z.enum(REGIMES).default("onerado"),
});
export type CubLinha = z.infer<typeof cubLinhaSchema>;

// ── Parâmetros (estimativa_parametros.parametros) ────────────────────────────

const percentual = z.number().min(0).max(100);

const adicionalBase = {
  rotulo: z.string().min(1),
  nota: z.string().optional(),
  /** Fase do cronograma em que o custo entra (id de `fases`). */
  fase: z.string().min(1),
  servicos: z.array(z.string().min(1)),
  /** Catálogo (SPEC 137): grupo na tela, unidade da quantidade e insumo do SINAPI que dá o preço. */
  categoria: z.string().optional(),
  unidade: z.string().optional(),
  sinapi: z.object({ codigo: z.number().int().positive() }).optional(),
  /** `dentro_do_cub` não soma: o CUB já cobre. Ausente = fora do CUB. */
  escopo: z.enum(["fora_do_cub", "dentro_do_cub"]).optional(),
};

export const adicionalSchema = z.discriminatedUnion("tipo", [
  z.object({
    ...adicionalBase,
    tipo: z.literal("percentual_base"),
    valor: percentual,
    valor_industrial: percentual.optional(),
  }),
  z.object({ ...adicionalBase, tipo: z.literal("por_m2"), valor: z.number().min(0) }),
  z.object({
    ...adicionalBase,
    tipo: z.literal("por_padrao"),
    valores: z.object({
      baixo: z.number().min(0),
      normal: z.number().min(0),
      alto: z.number().min(0),
      luxo: z.number().min(0).optional(),
    }),
  }),
  // Valor por m² construído em dois níveis (marcenaria). `valores` é o preço no padrão alto; `fator_padrao` escala
  // para os outros padrões e é só da Pilar. Ausente = 1.
  z.object({
    ...adicionalBase,
    tipo: z.literal("por_m2_obra_por_nivel"),
    valores: z.object({ basica: z.number().min(0), completa: z.number().min(0) }),
    fator_padrao: z
      .object({
        baixo: z.number().positive(),
        normal: z.number().positive(),
        alto: z.number().positive(),
        luxo: z.number().positive(),
      })
      .optional(),
  }),
  z.object({
    ...adicionalBase,
    tipo: z.literal("percentual_base_por_nivel"),
    valores: z.object({ basica: percentual, completa: percentual }),
  }),
  z.object({ ...adicionalBase, tipo: z.literal("por_m2_area_livre"), valor: z.number().min(0) }),
  z.object({ ...adicionalBase, tipo: z.literal("valor_fixo"), valor: z.number().min(0) }),
  z.object({ ...adicionalBase, tipo: z.literal("por_m2_arrimo"), valor: z.number().min(0) }),
  z.object({ ...adicionalBase, tipo: z.literal("a_definir") }),
  // Composição por escopo (fundação, piscina, paisagismo, gourmet): quantidades de insumos da Pilar vezes o preço do
  // SINAPI na UF e no regime da obra, mais o acréscimo de mão de obra e perdas. Falta preço de um insumo: vale
  // `referencia_por_base` e a origem diz isso.
  z.object({
    ...adicionalBase,
    tipo: z.literal("por_composicao"),
    /** Unidade em que as quantidades dos insumos estão: m² da projeção da obra, a quantidade do item ou um conjunto. */
    base: z.enum(["projecao_m2", "quantidade", "unico", "ambientes_m2"]),
    /**
     * Só em `ambientes_m2` (marcenaria): m² de móvel por unidade de cada ambiente da ficha e por nível. A base da
     * composição passa a ser a soma desses m².
     */
    ambientes: z
      .array(
        z.object({
          rotulo: z.string().min(1),
          campo: z.enum(["cozinha", "suites", "quartos_comuns", "banheiros", "lavabo", "sala", "servico"]),
          m2: z.object({ basica: z.number().min(0), completa: z.number().min(0) }),
        })
      )
      .optional(),
    /** Fator sobre o total da composição por padrão (marcenaria: o luxo usa ferragem e acabamento melhores). */
    fator_padrao: z
      .object({
        baixo: z.number().positive(),
        normal: z.number().positive(),
        alto: z.number().positive(),
        luxo: z.number().positive(),
      })
      .optional(),
    insumos: z
      .array(
        z.object({
          codigo: z.number().int().positive(),
          rotulo: z.string().min(1),
          unidade: z.string().min(1),
          /** Quantidade do insumo por unidade da base. */
          qtd: z.number().min(0),
        })
      )
      .min(1),
    /** Mão de obra, equipamento e perda que os insumos não trazem, em % do custo dos insumos. */
    acrescimo_pct: z.number().min(0).max(300),
    /** R$ de equipamento e acabamento sem preço público (churrasqueira, bomba, filtro), por padrão. */
    fixo_por_padrao: z
      .object({
        baixo: z.number().min(0),
        normal: z.number().min(0),
        alto: z.number().min(0),
        luxo: z.number().min(0),
      })
      .optional(),
    /** m² equivalentes de construção por padrão, vezes o m² do CUB da obra (área gourmet). */
    m2_cub_por_padrao: z
      .object({
        baixo: z.number().min(0),
        normal: z.number().min(0),
        alto: z.number().min(0),
        luxo: z.number().min(0),
      })
      .optional(),
    /** R$ por unidade da base quando falta preço do SINAPI. */
    referencia_por_base: z.number().min(0),
  }),
]);
export type Adicional = z.infer<typeof adicionalSchema>;

export const ADICIONAIS_IDS = [
  "fundacao",
  "piscina",
  "gourmet",
  "marcenaria",
  "paisagismo",
  "elevador",
  "subsolo",
  "arrimo",
  "terraplenagem",
  // Itens do catálogo com quantidade (SPEC 137): preço do SINAPI, do usuário ou da empresa.
  "ac9",
  "ac12",
  "ac18",
  "ac24",
  "ac36",
  "acinst",
  "aqsolar",
  "fv",
  "automacao",
  // Itens que toda obra tem e o CUB não cobre (pesquisa 01/12/2026): urbanização externa, ligações e legalização.
  "urbanizacao",
  "ligacoes",
  "legalizacao",
  // Mapeamento completo da obra: serviços sem preço de fonte, sempre "a definir".
  "demolicao",
  "sondagem",
  "spda",
  "cftv",
  "gerador",
  "gas",
  "cisterna",
  "pci",
  "churrasqueira",
  "quadra",
  "lareira",
  "playground",
  "deck",
] as const;
export type AdicionalId = (typeof ADICIONAIS_IDS)[number];

const soma = (valores: number[]) => valores.reduce((a, b) => a + b, 0);

export const parametrosSchema = z
  .object({
    versao: z.literal(1),
    adm_padrao: z.number().min(0).max(40),
    faixa_padrao: z.number().min(1).max(50),
    /** Reserva para imprevistos, % do subtotal. Ausente = 0 (parâmetros antigos). */
    contingencia_pct: z.number().min(0).max(30).optional(),
    equipe_padrao: z.number().int().min(1).max(200),
    horas_mes_por_pessoa: z.number().positive().max(744),
    faixa_extra_mes_antigo: z.number().min(0).max(30),
    faixa_extra_uf_vizinha: z.number().min(0).max(30),
    produtividade_h_m2: z.object({
      baixo: z.number().positive(),
      normal: z.number().positive(),
      alto: z.number().positive(),
      luxo: z.number().positive().optional(),
      industrial: z.number().positive(),
    }),
    /** Quanto o luxo custa a mais que o CUB alto, em vezes. Ausente = padrão do motor. */
    fator_sobre_alto: z.object({ luxo: z.number().min(1).max(5) }).optional(),
    natureza_base: z.object({
      material: percentual,
      mao_de_obra: percentual,
      equipamentos: percentual,
      despesas: percentual,
    }),
    natureza_adicionais: z.object({ material: percentual, mao_de_obra: percentual }),
    etapas: z
      .array(
        z.object({
          id: z.string().min(1),
          nome: z.string().min(1),
          fase: z.string().min(1),
          percentual: percentual,
        })
      )
      .min(1),
    fases: z
      .array(
        z.object({
          id: z.string().min(1),
          nome: z.string().min(1),
          inicio: z.number().min(0).max(1),
          fim: z.number().min(0).max(1),
          etapas: z.array(z.object({ nome: z.string().min(1), servicos: z.array(z.string().min(1)) })),
        })
      )
      .min(1),
    adicionais: z.object({
      fundacao: adicionalSchema,
      piscina: adicionalSchema,
      gourmet: adicionalSchema.optional(),
      marcenaria: adicionalSchema,
      paisagismo: adicionalSchema,
      elevador: adicionalSchema.optional(),
      subsolo: adicionalSchema,
      // Terreno inclinado (BEZ-68). Opcionais: parâmetros gravados antes disso continuam válidos.
      arrimo: adicionalSchema.optional(),
      terraplenagem: adicionalSchema.optional(),
      // Catálogo de itens fora do CUB (SPEC 137): opcionais pelo mesmo motivo.
      ac9: adicionalSchema.optional(),
      ac12: adicionalSchema.optional(),
      ac18: adicionalSchema.optional(),
      ac24: adicionalSchema.optional(),
      ac36: adicionalSchema.optional(),
      acinst: adicionalSchema.optional(),
      aqsolar: adicionalSchema.optional(),
      fv: adicionalSchema.optional(),
      automacao: adicionalSchema.optional(),
      // Itens de toda obra que o CUB não cobre (pesquisa 01/12/2026).
      urbanizacao: adicionalSchema.optional(),
      ligacoes: adicionalSchema.optional(),
      legalizacao: adicionalSchema.optional(),
      demolicao: adicionalSchema.optional(),
      sondagem: adicionalSchema.optional(),
      spda: adicionalSchema.optional(),
      cftv: adicionalSchema.optional(),
      gerador: adicionalSchema.optional(),
      gas: adicionalSchema.optional(),
      cisterna: adicionalSchema.optional(),
      pci: adicionalSchema.optional(),
      churrasqueira: adicionalSchema.optional(),
      quadra: adicionalSchema.optional(),
      lareira: adicionalSchema.optional(),
      playground: adicionalSchema.optional(),
      deck: adicionalSchema.optional(),
    }),
    /** Faixa mais larga quando muito do total é referência provisória (SPEC 137). Ausente = padrão do motor. */
    faixa_extra_provisoria: z
      .object({
        acima_de_pct: z.number().min(0).max(100),
        a_cada_pct: z.number().positive().max(100),
        pontos: z.number().min(0).max(20),
        max_pontos: z.number().min(0).max(30),
      })
      .optional(),
  })
  .superRefine((p, ctx) => {
    const fora = (caminho: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: caminho, message });

    if (Math.abs(soma(p.etapas.map((e) => e.percentual)) - 100) > 0.0001) {
      fora(["etapas"], "Os percentuais das etapas precisam somar 100");
    }
    if (Math.abs(soma(Object.values(p.natureza_base)) - 100) > 0.0001) {
      fora(["natureza_base"], "Os percentuais da natureza do custo precisam somar 100");
    }
    if (Math.abs(soma(Object.values(p.natureza_adicionais)) - 100) > 0.0001) {
      fora(["natureza_adicionais"], "Os percentuais da natureza dos adicionais precisam somar 100");
    }

    const ids = p.fases.map((f) => f.id);
    if (new Set(ids).size !== ids.length) fora(["fases"], "Id de fase repetido");
    p.fases.forEach((f, i) => {
      if (f.fim <= f.inicio) fora(["fases", i], "A fase precisa terminar depois de começar");
    });
    p.etapas.forEach((e, i) => {
      if (!ids.includes(e.fase)) fora(["etapas", i, "fase"], `A fase "${e.fase}" não existe`);
    });
    Object.entries(p.adicionais).forEach(([chave, a]) => {
      if (!ids.includes(a.fase)) fora(["adicionais", chave, "fase"], `A fase "${a.fase}" não existe`);
    });
  });
export type Parametros = z.infer<typeof parametrosSchema>;

/**
 * Ajuste da empresa sobre os adicionais de referência: só os campos que ela muda, por chave de adicional.
 * O motor mescla com a referência e revalida o resultado; ajuste inválido é ignorado com aviso.
 */
export const ajustesEmpresaSchema = z.object({
  adicionais: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
});
export type AjustesEmpresa = z.infer<typeof ajustesEmpresaSchema>;

/**
 * Campos do ajuste que só registram quem mudou, quando e por quê. Não entram no cálculo: um ajuste só com
 * eles não conta como "valor da empresa".
 */
export const REGISTRO_DO_AJUSTE = ["observacao", "atualizado_em", "atualizado_por"] as const;

// ── Resultado ────────────────────────────────────────────────────────────────

const CODIGOS_AVISO = [
  "mes_antigo",
  "uf_vizinha",
  "adicional_a_definir",
  "ajuste_ignorado",
  "parametros_nao_validados",
  "coerencia",
  "faixa_provisoria",
  "padrao_luxo",
  "mao_de_obra_propria",
] as const;

/** Origem do preço de uma linha de custo (ADR 0064). Toda linha tem uma. */
const origemLinhaSchema = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("sinapi"),
    codigo: z.number().int(),
    uf: z.enum(UFS),
    mesBase: z.string(),
    regime: z.enum(REGIMES),
    nivel: z.enum(["coletado", "derivado", "composicao"]),
    descricao: z.string(),
    unidade: z.string(),
    valorUnitario: z.number(),
  }),
  z.object({
    tipo: z.literal("composicao"),
    uf: z.enum(UFS),
    mesBase: z.string(),
    regime: z.enum(REGIMES),
    /** Insumos do SINAPI usados, com a quantidade e o preço unitário. */
    insumos: z.array(
      z.object({
        codigo: z.number().int(),
        rotulo: z.string(),
        unidade: z.string(),
        quantidade: z.number(),
        valorUnitario: z.number(),
      })
    ),
  }),
  z.object({ tipo: z.literal("empresa") }),
  z.object({ tipo: z.literal("usuario"), nota: z.string().optional() }),
  z.object({ tipo: z.literal("referencia_pilar") }),
  z.object({ tipo: z.literal("a_definir") }),
]);
export type OrigemLinha = z.infer<typeof origemLinhaSchema>;

/** Uma linha de `sinapi_precos_insumo`: preço de um insumo do SINAPI na UF, regime e mês-base. */
export const precoSinapiSchema = z.object({
  codigo: z.number().int().positive(),
  uf: z.enum(UFS),
  regime: z.enum(REGIMES),
  mes_base: z.string().regex(/^\d{4}-\d{2}-01$/),
  valor: z.number().positive(),
  /** C = coletado em pesquisa de preço; CR = derivado de um coletado. */
  // C/CR: insumo; CC: custo de composição do SINAPI (serviço pronto, com mão de obra e encargos).
  origem: z.enum(["C", "CR", "CC"]),
  descricao: z.string(),
  unidade: z.string(),
});
export type PrecoSinapi = z.infer<typeof precoSinapiSchema>;

export const resultadoSchema = z.object({
  versaoMotor: z.literal(1),
  provavel: z.number(),
  minimo: z.number(),
  maximo: z.number(),
  faixaPct: z.number(),
  porM2: z.number(),
  /** Mão de obra por m² construído: a usada, a do CUB do padrão e se foi a pessoa que informou. Ausente em resultado antigo. */
  maoDeObraM2: z.object({ valor: z.number(), referencia: z.number(), propria: z.boolean() }).optional(),
  base: z.number(),
  subtotal: z.number(),
  /** Reserva para imprevistos. Ausente em resultado salvo antes dela. */
  contingencia: z.number().optional(),
  taxaAdministracao: z.number(),
  admPct: z.number(),
  area: z.number(),
  padrao: z.enum(PADROES),
  subtipoNome: z.string(),
  fonte: z.object({
    texto: z.string(),
    uf: z.enum(UFS),
    cubCodigo: z.string(),
    padrao: z.enum([...PADROES_CUB, "unico"]),
    mesBase: z.string(),
    valorM2: z.number(),
    origem: z.enum(["uf", "uf_vizinha"]),
    mesAntigo: z.boolean(),
    // Estimativas salvas antes do regime existir usam a série clássica.
    regime: z.enum(REGIMES).default("onerado"),
  }),
  etapas: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      fase: z.string(),
      valor: z.number(),
      /** Divisão da etapa por natureza. Ausente em resultado salvo antes disso. */
      natureza: z
        .object({ material: z.number(), maoDeObra: z.number(), equipamentos: z.number(), despesas: z.number() })
        .optional(),
    })
  ),
  adicionais: z.array(
    z.object({
      id: z.enum(ADICIONAIS_IDS),
      rotulo: z.string(),
      nota: z.string().nullable(),
      fase: z.string(),
      valor: z.number().nullable(),
      aDefinir: z.boolean(),
      // Resultados salvos antes da origem existir leem como referência provisória da Pilar.
      quantidade: z.number().default(1),
      unidade: z.string().nullable().default(null),
      valorUnitario: z.number().nullable().default(null),
      origem: origemLinhaSchema.default({ tipo: "referencia_pilar" }),
    })
  ),
  origens: z
    .object({
      cub: z.number(),
      sinapi: z.number(),
      empresa: z.number(),
      usuario: z.number(),
      referenciaPilar: z.number(),
      aDefinir: z.number().int(),
      verificavelPct: z.number(),
      provisoriaPct: z.number(),
      faixaExtraPontos: z.number(),
    })
    .optional(),
  natureza: z.array(z.object({ id: z.string(), rotulo: z.string(), valor: z.number() })),
  fases: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      valor: z.number(),
      inicioMes: z.number().int(),
      fimMes: z.number().int(),
      inicio: z.string(),
      fim: z.string(),
      etapas: z.array(
        z.object({
          nome: z.string(),
          inicio: z.string(),
          fim: z.string(),
          servicos: z.array(z.object({ nome: z.string(), inicio: z.string(), fim: z.string() })),
        })
      ),
    })
  ),
  desembolso: z.array(z.object({ mes: z.string().regex(/^\d{4}-\d{2}$/), valor: z.number() })),
  meses: z.number().int().positive(),
  horas: z.number(),
  equipe: z.number().int(),
  avisos: z.array(z.object({ codigo: z.enum(CODIGOS_AVISO), mensagem: z.string() })),
  parametrosValidados: z.boolean(),
});
export type ResultadoEstimativa = z.infer<typeof resultadoSchema>;
