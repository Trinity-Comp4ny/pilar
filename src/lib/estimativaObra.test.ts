import { parametrosDaMigration } from "@/test/estimativaFixtures";
import { describe, expect, it } from "vitest";
import {
  avisosCoerencia,
  calcularEstimativa,
  descreverAdicional,
  distribuir,
  fichaInicial,
  lerAjustes,
  lerCub,
  lerParametros,
  lerPremissas,
  padroesDisponiveis,
  rotuloMesBase,
  rotuloPadrao,
  type EntradaCalculo,
} from "./estimativaObra";
import {
  ADICIONAIS_IDS,
  fichaSchema,
  parametrosSchema,
  resultadoSchema,
  type CubLinha,
  type Ficha,
  type PrecoSinapi,
  type ResultadoEstimativa,
} from "@/schemas/estimativaObra";

const parametros = parametrosDaMigration();

const cub = (
  uf: CubLinha["uf"],
  subtipo: string,
  padrao: CubLinha["padrao"],
  valor: number,
  mes = "2026-09-01",
  regime: CubLinha["regime"] = "onerado"
): CubLinha => ({
  uf,
  subtipo,
  padrao,
  mes_base: mes,
  valor_m2: valor,
  regime,
});

const CUB: CubLinha[] = [
  cub("SP", "R1", "baixo", 2150),
  cub("SP", "R1", "normal", 2700),
  cub("SP", "R1", "alto", 3350),
  cub("SP", "R8", "normal", 2450),
  cub("SP", "CSL-8", "normal", 2600),
  cub("SP", "CSL-8", "alto", 3150),
  cub("SP", "GI", "unico", 1500),
  // RJ ficou para trás: a tabela mais recente é de agosto.
  cub("RJ", "R1", "alto", 3300, "2026-08-01"),
  cub("RJ", "R1", "normal", 2650, "2026-08-01"),
  cub("MG", "R1", "alto", 3000),
  // Com desoneração só há SP R1 alto e normal, um pouco abaixo da série sem desoneração.
  cub("SP", "R1", "alto", 3230, "2026-09-01", "desonerado"),
  cub("SP", "R1", "normal", 2600, "2026-09-01", "desonerado"),
];

const SEM_ADICIONAIS: Partial<Ficha> = {
  piscina: 0,
  gourmet: false,
  elevador: false,
  subsolo: false,
  paisagismo: false,
  marcenaria: "nenhuma",
};

// Itens de toda obra que o CUB não cobre (pesquisa 01/12/2026): saem das listas de adicionais que o teste confere.
const FIXOS = ["urbanizacao", "ligacoes", "legalizacao"];
const idsSemFixos = (r: ResultadoEstimativa) => r.adicionais.map((a) => a.id).filter((id) => !FIXOS.includes(id));

const sobrado: Ficha = {
  ...fichaInicial("2027-03"),
  subtipo: "sobrado",
  padrao: "alto",
  area: 320,
  pavimentos: 2,
  terreno: 600,
  quartos: 4,
  suites: 4,
  banheiros: 5,
  lavabo: 1,
  vagas: 4,
  ...SEM_ADICIONAIS,
};

const completo: Ficha = {
  ...sobrado,
  piscina: 32,
  gourmet: true,
  marcenaria: "completa",
  paisagismo: true,
};

function calcular(parcial: Partial<EntradaCalculo> & { ficha: Ficha }): ResultadoEstimativa {
  const saida = calcularEstimativa({ cub: CUB, parametros, parametrosValidados: true, ...parcial });
  if (!saida.ok) throw new Error(`Esperava cálculo, veio erro: ${saida.mensagem}`);
  return saida.resultado;
}

/** Preços da empresa para os itens que a Pilar não tem fonte (ficam "a definir" até alguém informar). */
const AJUSTES_EMPRESA = {
  adicionais: { fundacao: { valor_unitario: 400 }, piscina: { valor_unitario: 2500 } },
};

/**
 * Parâmetros com preço de referência provisório (sem fonte) em alguns itens. O seed não tem mais nenhum:
 * este clone monta o caso para cobrir a origem "referência da Pilar" e a faixa extra que ela abre.
 */
function parametrosComReferencia() {
  const p = structuredClone(parametros);
  p.adicionais.fundacao = {
    rotulo: "Fundação",
    tipo: "por_m2",
    valor: 400,
    unidade: "m²",
    fase: "fund",
    servicos: [],
  } as never;
  p.adicionais.piscina = { ...p.adicionais.piscina, tipo: "por_m2", valor: 2500, unidade: "m²" } as never;
  p.adicionais.gourmet = { ...p.adicionais.gourmet, tipo: "valor_fixo", valor: 45000 } as never;
  p.adicionais.marcenaria = { ...p.adicionais.marcenaria, tipo: "valor_fixo", valor: 150000 } as never;
  p.adicionais.paisagismo = { ...p.adicionais.paisagismo, tipo: "por_m2_area_livre", valor: 110 } as never;
  return p;
}

const soma = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

describe("seed dos parâmetros", () => {
  it("a migration semeia parâmetros válidos para o schema", () => {
    expect(parametros.etapas.length).toBeGreaterThan(5);
  });

  it("lerParametros recusa o que não é parâmetro, com mensagem", () => {
    const ruim = lerParametros({ versao: 1 });
    expect(ruim.ok).toBe(false);
    expect(lerParametros(parametros).ok).toBe(true);
  });

  it("percentuais que não fecham 100 são recusados", () => {
    const torto = structuredClone(parametros);
    torto.etapas[0].percentual += 5;
    expect(parametrosSchema.safeParse(torto).success).toBe(false);
  });

  it("adicional apontando para fase inexistente é recusado", () => {
    const torto = structuredClone(parametros);
    torto.adicionais.piscina.fase = "nao_existe";
    expect(parametrosSchema.safeParse(torto).success).toBe(false);
  });
});

describe("descreverAdicional", () => {
  it("diz como cada adicional do seed é cobrado", () => {
    const a = parametros.adicionais;
    if (!a.ac12) throw new Error("Seed sem ac12");
    expect(descreverAdicional(a.fundacao)).toBe("a definir");
    expect(descreverAdicional(a.piscina)).toBe("a definir");
    expect(descreverAdicional(a.marcenaria)).toBe("a definir");
    expect(descreverAdicional(a.paisagismo)).toBe("a definir, ou preço do SINAPI (insumo 98504)");
    expect(descreverAdicional(a.ac12)).toBe("a definir, ou preço do SINAPI (insumo 103247)");
    expect(descreverAdicional(a.subsolo)).toBe("a definir");
  });

  it("composição por insumos: o acréscimo some quando é zero", () => {
    const base = {
      tipo: "por_composicao" as const,
      escopo: "adicional" as const,
      unidade: "m²",
      fase: "fund",
      insumos: [{ codigo: 1, coeficiente: 1, rotulo: "x" }],
    };
    const com = { ...parametros.adicionais.fundacao, ...base, acrescimo_pct: 90 };
    const sem = { ...com, acrescimo_pct: 0 };
    expect(descreverAdicional(com as never)).toBe(
      "composição de 1 insumos do SINAPI, mais 90% de mão de obra e perdas"
    );
    expect(descreverAdicional(sem as never)).toBe("composição de 1 insumos do SINAPI");
  });
});

describe("leitores de fronteira", () => {
  it("lerCub aceita linhas boas e recusa a leitura inteira se uma for ruim", () => {
    const boa = { uf: "SP", subtipo: "R1", padrao: "alto", mes_base: "2026-09-01", valor_m2: 3350 };
    expect(lerCub([boa, boa]).ok).toBe(true);
    const lidas = lerCub([boa, { ...boa, regime: "desonerado" }]);
    expect(lidas.ok && lidas.valor.map((l) => l.regime)).toEqual(["onerado", "desonerado"]);
    expect(lerCub([{ ...boa, regime: "misto" }]).ok).toBe(false);
    const ruim = lerCub([boa, { ...boa, valor_m2: 0 }]);
    expect(ruim.ok).toBe(false);
    if (!ruim.ok) expect(ruim.mensagem).toMatch(/Linhas do CUB inválidos/);
    expect(lerCub([{ ...boa, uf: "XX" }]).ok).toBe(false);
    expect(lerCub([{ ...boa, mes_base: "2026-09-15" }]).ok).toBe(false);
  });

  it("lerAjustes aceita ajuste vazio e recusa lixo", () => {
    expect(lerAjustes({}).ok).toBe(true);
    expect(lerAjustes({ adicionais: { piscina: { valor: 3000 } } }).ok).toBe(true);
    expect(lerAjustes({ adicionais: "tudo" }).ok).toBe(false);
  });

  it("lerPremissas aceita premissa parcial e recusa fora dos limites", () => {
    expect(lerPremissas({}).ok).toBe(true);
    expect(lerPremissas({ adm: 12, faixa: 15, equipe: 8 }).ok).toBe(true);
    expect(lerPremissas({ regime: "desonerado" }).ok).toBe(true);
    expect(lerPremissas({ regime: "misto" }).ok).toBe(false);
    expect(lerPremissas({ adm: 90 }).ok).toBe(false);
    expect(lerPremissas({ equipe: 0 }).ok).toBe(false);
  });
});

describe("distribuir (maior resto)", () => {
  it("nunca perde nem cria centavo", () => {
    for (const total of [0, 1, 7, 100, 12345, 99999999]) {
      for (const pesos of [[1], [1, 1, 1], [3, 18, 8, 6, 14, 9, 16, 8, 6, 5, 7], [0, 0, 5]]) {
        expect(distribuir(total, pesos).reduce((a, b) => a + b, 0)).toBe(total);
      }
    }
  });

  it("sem pesos devolve lista vazia", () => {
    expect(distribuir(100, [])).toEqual([]);
  });

  it("pesos todos zero divide igualmente", () => {
    expect(distribuir(10, [0, 0])).toEqual([5, 5]);
  });
});

describe("calcularEstimativa: custo", () => {
  it("base do CUB, fundação, administração e faixa (critério de aceite da SPEC 136)", () => {
    const r = calcular({ ficha: sobrado });
    const base = 320 * 3350;
    // Sem fonte de preço, a fundação fica "a definir"; com o valor da empresa: 160 m² (320 m² em 2 pavimentos) × R$ 400.
    expect(r.adicionais[0].valor).toBeNull();
    expect(r.adicionais[0].aDefinir).toBe(true);
    expect(r.subtotal).toBe(base);
    const comValor = calcular({ ficha: sobrado, ajustes: AJUSTES_EMPRESA });
    const fundacao = 160 * 400;
    expect(comValor.base).toBe(base);
    expect(idsSemFixos(comValor)).toEqual(["fundacao"]);
    expect(comValor.adicionais[0].valor).toBe(fundacao);
    const adicionais = comValor.adicionais.reduce((t, x) => t + (x.valor ?? 0), 0);
    expect(comValor.subtotal).toBeCloseTo(base + adicionais, 2);
    expect(adicionais).toBeGreaterThanOrEqual(fundacao);
    // Sem reserva para imprevistos: só a administração (12%) sobre o subtotal.
    expect(r.contingencia ?? 0).toBe(0);
    expect(r.taxaAdministracao).toBeCloseTo(r.subtotal * 0.12, 1);
    expect(r.provavel).toBeCloseTo(r.subtotal * 1.12, 1);
    expect(r.faixaPct).toBeGreaterThanOrEqual(parametros.faixa_padrao);
    expect(r.minimo).toBeCloseTo(r.provavel * (1 - r.faixaPct / 100), 1);
    expect(r.maximo).toBeCloseTo(r.provavel * (1 + r.faixaPct / 100), 1);
    expect(r.porM2).toBeCloseTo(r.provavel / 320, 1);
  });

  it("cita a fonte com UF, código do CUB, padrão e mês", () => {
    const r = calcular({ ficha: sobrado });
    expect(r.fonte.texto).toBe("CUB R1-A · SP · set/2026 · sem desoneração");
    expect(r.fonte.origem).toBe("uf");
    expect(r.fonte.mesAntigo).toBe(false);
  });

  it("é determinístico: o mesmo input dá exatamente o mesmo resultado", () => {
    const a = calcular({ ficha: completo });
    const b = calcular({ ficha: structuredClone(completo) });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("o resultado é serializável e passa no schema (snapshot de versão)", () => {
    const r = calcular({ ficha: completo });
    expect(resultadoSchema.safeParse(JSON.parse(JSON.stringify(r))).success).toBe(true);
  });

  it("premissas mudam administração, faixa e equipe", () => {
    const r = calcular({ ficha: sobrado, premissas: { adm: 0, faixa: 20, equipe: 12 } });
    expect(r.taxaAdministracao).toBe(0);
    expect(r.admPct).toBe(0);
    expect(r.faixaPct).toBe(20);
    expect(r.equipe).toBe(12);
  });
});

describe("calcularEstimativa: as somas fecham ao centavo", () => {
  const fichas: [string, Ficha][] = [
    ["sobrado sem adicionais", sobrado],
    ["sobrado completo", completo],
    ["casa baixo padrão", { ...fichaInicial("2027-01"), padrao: "baixo", area: 87.35, ...SEM_ADICIONAIS }],
    [
      "edifício com elevador e subsolo",
      {
        ...fichaInicial("2027-06"),
        subtipo: "edificio",
        padrao: "normal",
        area: 4120,
        pavimentos: 8,
        elevador: true,
        subsolo: true,
        terreno: 1500,
        banheiros: 40,
        suites: 0,
      },
    ],
    [
      "salas comerciais",
      {
        ...fichaInicial("2026-12"),
        tipo: "comercial",
        subtipo: "salas",
        padrao: "alto",
        area: 1999.99,
        pavimentos: 4,
        terreno: 900,
        marcenaria: "basica",
        banheiros: 8,
      },
    ],
    [
      "galpão industrial",
      {
        ...fichaInicial("2027-02"),
        tipo: "industrial",
        subtipo: "galpao",
        padrao: "normal",
        area: 2400,
        pavimentos: 1,
        terreno: 5000,
        banheiros: 6,
      },
    ],
  ];

  for (const [nome, ficha] of fichas) {
    it(nome, () => {
      const r = calcular({ ficha });
      const adicionais = soma(r.adicionais.map((a) => a.valor ?? 0));
      expect(soma(r.etapas.map((e) => e.valor))).toBe(r.base);
      expect(soma([r.base, adicionais])).toBe(r.subtotal);
      expect(soma([r.subtotal, r.contingencia ?? 0, r.taxaAdministracao])).toBe(r.provavel);
      expect(soma(r.natureza.map((n) => n.valor))).toBe(r.provavel);
      expect(soma(r.fases.map((f) => f.valor))).toBe(r.provavel);
      expect(soma(r.desembolso.map((d) => d.valor))).toBe(r.provavel);
      expect(r.desembolso).toHaveLength(r.meses);
    });
  }
});

describe("calcularEstimativa: adicionais", () => {
  it("piscina, gourmet, marcenaria e paisagismo entram só quando marcados", () => {
    const r = calcular({ ficha: completo });
    const ids = idsSemFixos(r);
    expect(ids).toEqual(["fundacao", "piscina", "gourmet", "marcenaria", "paisagismo"]);
    const por = (id: string) => r.adicionais.find((a) => a.id === id)!;
    // Sem fonte de preço, todos entram na lista e no cronograma como "a definir", sem somar valor.
    for (const id of ids) expect(por(id).aDefinir).toBe(true);
    expect(por("piscina").rotulo).toBe("Piscina (32 m²)");
    expect(por("marcenaria").rotulo).toBe("Marcenaria");
    // Com o valor da empresa, a piscina vale m² × preço; o paisagismo, a área livre (terreno - projeção 320 / 2) × SINAPI 98504.
    const precos = [
      {
        codigo: 98504,
        uf: "SP",
        regime: "onerado",
        mes_base: "2026-09-01",
        valor: 18.2,
        origem: "CR",
        descricao: "Grama",
        unidade: "M2",
      },
    ] as PrecoSinapi[];
    const priced = calcular({ ficha: completo, ajustes: AJUSTES_EMPRESA, precosSinapi: precos });
    const pp = (id: string) => priced.adicionais.find((a) => a.id === id)!;
    expect(pp("piscina").valor).toBe(32 * 2500);
    expect(pp("paisagismo").valor).toBeCloseTo((600 - 160) * 18.2, 2);
  });

  it("piscina e gourmet só valem para obra residencial", () => {
    const r = calcular({
      ficha: {
        ...fichaInicial("2027-03"),
        tipo: "comercial",
        subtipo: "salas",
        padrao: "normal",
        area: 800,
        pavimentos: 4,
        terreno: 600,
        piscina: 50,
        gourmet: true,
      },
    });
    expect(idsSemFixos(r)).toEqual(["fundacao"]);
  });

  it("subsolo fica 'a definir', fora do total, com aviso", () => {
    const r = calcular({ ficha: { ...sobrado, subsolo: true } });
    const subsolo = r.adicionais.find((a) => a.id === "subsolo")!;
    expect(subsolo.valor).toBeNull();
    expect(subsolo.aDefinir).toBe(true);
    const semSubsolo = calcular({ ficha: sobrado });
    expect(r.provavel).toBe(semSubsolo.provavel);
    expect(r.avisos.some((a) => a.codigo === "adicional_a_definir")).toBe(true);
  });

  it("fundação da obra industrial usa a projeção inteira", () => {
    const r = calcular({
      ficha: {
        ...fichaInicial("2027-02"),
        tipo: "industrial",
        subtipo: "galpao",
        area: 1000,
        pavimentos: 1,
        terreno: 3000,
      },
    });
    expect(r.adicionais[0].valor).toBeNull();
    const comValor = calcular({
      ficha: {
        ...fichaInicial("2027-02"),
        tipo: "industrial",
        subtipo: "galpao",
        area: 1000,
        pavimentos: 1,
        terreno: 3000,
      },
      ajustes: AJUSTES_EMPRESA,
    });
    expect(comValor.adicionais[0].valor).toBe(1000 * 400);
  });

  it("ajuste da empresa troca o valor de referência", () => {
    const base = calcular({ ficha: completo, ajustes: AJUSTES_EMPRESA });
    const ajustado = calcular({
      ficha: completo,
      ajustes: { adicionais: { ...AJUSTES_EMPRESA.adicionais, piscina: { valor_unitario: 3000 } } },
    });
    expect(ajustado.adicionais.find((a) => a.id === "piscina")!.valor).toBe(32 * 3000);
    expect(ajustado.provavel).toBeGreaterThan(base.provavel);
  });

  it("ajuste inválido é ignorado e avisa; vale a referência", () => {
    const base = calcular({ ficha: completo });
    const r = calcular({ ficha: completo, ajustes: { adicionais: { piscina: { valor_unitario: "muito" } } } });
    expect(r.provavel).toBe(base.provavel);
    expect(r.avisos.some((a) => a.codigo === "ajuste_ignorado")).toBe(true);
  });

  it("ajuste não consegue mudar o tipo nem a fase do adicional", () => {
    const r = calcular({
      ficha: completo,
      ajustes: { adicionais: { piscina: { tipo: "valor_fixo", fase: "prel", valor_unitario: 10 } } },
    });
    const piscina = r.adicionais.find((a) => a.id === "piscina")!;
    expect(piscina.fase).toBe("adic");
    expect(piscina.valor).toBe(32 * 10);
  });
});

describe("calcularEstimativa: escolha do CUB", () => {
  it("UF com tabela atrasada usa o mês dela, avisa e alarga a faixa", () => {
    const r = calcular({ ficha: { ...sobrado, uf: "RJ" } });
    expect(r.fonte.uf).toBe("RJ");
    expect(r.fonte.mesBase).toBe("2026-08-01");
    expect(r.fonte.mesAntigo).toBe(true);
    expect(r.faixaPct).toBe(parametros.faixa_padrao + parametros.faixa_extra_mes_antigo);
    expect(r.avisos.map((a) => a.codigo)).toContain("mes_antigo");
  });

  it("UF sem nenhum dado usa a vizinha mais próxima, avisa e alarga a faixa", () => {
    // ES não tem linha: a vizinha mais próxima com dado é RJ (SP vem depois), e o mês de RJ é antigo.
    const r = calcular({ ficha: { ...sobrado, uf: "ES" } });
    expect(r.fonte.uf).toBe("RJ");
    expect(r.fonte.origem).toBe("uf_vizinha");
    expect(r.faixaPct).toBe(
      parametros.faixa_padrao + parametros.faixa_extra_mes_antigo + parametros.faixa_extra_uf_vizinha
    );
    const codigos = r.avisos.map((a) => a.codigo);
    expect(codigos).toContain("uf_vizinha");
    expect(codigos).toContain("mes_antigo");
  });

  it("sem CUB do subtipo, não calcula e explica", () => {
    const saida = calcularEstimativa({
      cub: CUB.filter((l) => l.subtipo !== "R1"),
      parametros,
      parametrosValidados: true,
      ficha: sobrado,
    });
    expect(saida.ok).toBe(false);
    if (!saida.ok) {
      expect(saida.motivo).toBe("sem_cub");
      expect(saida.mensagem).toMatch(/Fale com o time/);
    }
  });

  it("padrão sem tabela para o subtipo é recusado com orientação", () => {
    const saida = calcularEstimativa({
      cub: CUB,
      parametros,
      parametrosValidados: true,
      ficha: {
        ...fichaInicial("2027-03"),
        tipo: "comercial",
        subtipo: "salas",
        padrao: "baixo",
        area: 500,
        pavimentos: 4,
        terreno: 600,
      },
    });
    expect(saida.ok).toBe(false);
    if (!saida.ok) expect(saida.motivo).toBe("padrao_indisponivel");
  });

  it("CUB sem divisão por padrão ('unico') serve para qualquer padrão", () => {
    for (const padrao of ["baixo", "normal", "alto"] as const) {
      const r = calcular({
        ficha: {
          ...fichaInicial("2027-02"),
          tipo: "industrial",
          subtipo: "galpao",
          padrao,
          area: 1000,
          pavimentos: 1,
          terreno: 3000,
        },
      });
      expect(r.fonte.padrao).toBe("unico");
      expect(r.fonte.texto).toBe("CUB GI · SP · set/2026 · sem desoneração");
    }
  });

  it("padroesDisponiveis diz quais padrões o assistente pode oferecer", () => {
    expect(padroesDisponiveis(CUB, "R1")).toEqual(["baixo", "normal", "alto"]);
    expect(padroesDisponiveis(CUB, "CSL-8")).toEqual(["normal", "alto"]);
    expect(padroesDisponiveis(CUB, "GI")).toEqual(["baixo", "normal", "alto"]);
    expect(padroesDisponiveis(CUB, "CAL-8")).toEqual([]);
  });
});

describe("calcularEstimativa: prazo, cronograma e desembolso", () => {
  it("mais gente na obra encurta o prazo, com piso de 4 meses", () => {
    const equipe6 = calcular({ ficha: sobrado, premissas: { equipe: 6 } });
    const equipe20 = calcular({ ficha: sobrado, premissas: { equipe: 20 } });
    expect(equipe20.meses).toBeLessThan(equipe6.meses);
    const minima = calcular({ ficha: { ...sobrado, area: 40, pavimentos: 1 }, premissas: { equipe: 200 } });
    expect(minima.meses).toBe(4);
  });

  it("comparar cenário em outro padrão muda custo e prazo, sem mexer na ficha", () => {
    const alto = calcular({ ficha: sobrado });
    const normal = calcular({ ficha: sobrado, padraoCenario: "normal" });
    expect(normal.padrao).toBe("normal");
    expect(normal.provavel).toBeLessThan(alto.provavel);
    expect(normal.meses).toBeLessThanOrEqual(alto.meses);
    expect(sobrado.padrao).toBe("alto");
  });

  it("as fases ficam dentro do prazo e na ordem do cronograma", () => {
    const r = calcular({ ficha: completo });
    for (const f of r.fases) {
      expect(f.inicioMes).toBeGreaterThanOrEqual(0);
      expect(f.fimMes).toBeLessThanOrEqual(r.meses);
      expect(f.fimMes).toBeGreaterThan(f.inicioMes);
      expect(f.inicio <= f.fim).toBe(true);
    }
    expect(r.fases[0].inicio).toBe("2027-03-01");
    expect(r.fases[r.fases.length - 1].fimMes).toBe(r.meses);
  });

  it("etapas e serviços ficam dentro da janela da fase, com datas válidas", () => {
    const r = calcular({ ficha: completo });
    for (const f of r.fases) {
      for (const e of f.etapas) {
        expect(e.inicio >= f.inicio && e.fim <= f.fim).toBe(true);
        expect(e.inicio <= e.fim).toBe(true);
        for (const s of e.servicos) {
          expect(s.inicio >= e.inicio && s.fim <= e.fim).toBe(true);
          expect(s.inicio <= s.fim).toBe(true);
        }
      }
    }
  });

  it("a fase de adicionais só aparece quando há adicional com serviço", () => {
    expect(calcular({ ficha: sobrado }).fases.map((f) => f.id)).not.toContain("adic");
    const comPiscina = calcular({ ficha: { ...sobrado, piscina: 20 }, ajustes: AJUSTES_EMPRESA });
    const adic = comPiscina.fases.find((f) => f.id === "adic")!;
    expect(adic.etapas.map((e) => e.nome)).toEqual(["Piscina"]);
    expect(adic.valor).toBeGreaterThan(0);
  });

  it("o desembolso começa no mês de início e é contínuo", () => {
    const r = calcular({ ficha: sobrado });
    expect(r.desembolso[0].mes).toBe("2027-03");
    expect(r.desembolso.every((d) => d.valor > 0)).toBe(true);
    expect(r.desembolso[1].mes).toBe("2027-04");
  });

  it("início em dezembro vira o ano nas datas e no desembolso", () => {
    const r = calcular({ ficha: { ...sobrado, inicio: "2026-12" } });
    expect(r.desembolso[1].mes).toBe("2027-01");
    expect(r.fases[0].inicio).toBe("2026-12-01");
  });
});

describe("avisos", () => {
  it("parâmetros não validados sempre avisam", () => {
    const r = calcular({ ficha: sobrado, parametrosValidados: false });
    expect(r.parametrosValidados).toBe(false);
    expect(r.avisos.map((a) => a.codigo)).toContain("parametros_nao_validados");
    const validado = calcular({ ficha: sobrado, parametrosValidados: true });
    expect(validado.avisos.map((a) => a.codigo)).not.toContain("parametros_nao_validados");
  });

  it("coerência: suítes demais para a área", () => {
    const avisos = avisosCoerencia({ ...sobrado, area: 90, suites: 5, banheiros: 5 });
    expect(avisos.join(" ")).toMatch(/5 suítes em 90 m²/);
  });

  it("coerência: mais suítes do que quartos", () => {
    const avisos = avisosCoerencia({ ...sobrado, quartos: 3, suites: 4, banheiros: 5 });
    expect(avisos.join(" ")).toMatch(/mais suítes do que quartos/);
    expect(avisosCoerencia({ ...sobrado, quartos: 4, suites: 4 })).toEqual([]);
  });

  it("coerência: mais suítes do que banheiros, área por pavimento e piscina grande", () => {
    expect(avisosCoerencia({ ...sobrado, suites: 4, banheiros: 2 }).join(" ")).toMatch(/mais suítes do que banheiros/);
    expect(avisosCoerencia({ ...sobrado, area: 50, pavimentos: 3, suites: 0 }).join(" ")).toMatch(
      /menos de 30 m² por pavimento/
    );
    expect(avisosCoerencia({ ...sobrado, terreno: 100, piscina: 60, area: 200, suites: 0 }).join(" ")).toMatch(
      /40% do terreno/
    );
  });

  it("a ficha do protótipo não gera aviso de coerência", () => {
    expect(avisosCoerencia(sobrado)).toEqual([]);
  });

  it("os avisos de coerência vão junto do resultado", () => {
    const r = calcular({ ficha: { ...sobrado, suites: 6, banheiros: 6, area: 100, pavimentos: 1 } });
    expect(r.avisos.some((a) => a.codigo === "coerencia")).toBe(true);
  });
});

describe("ficha", () => {
  it("ficha inicial é válida", () => {
    expect(fichaSchema.safeParse(fichaInicial("2027-03")).success).toBe(true);
  });

  it("subtipo de outro tipo de obra é recusado", () => {
    const saida = calcularEstimativa({
      cub: CUB,
      parametros,
      parametrosValidados: true,
      ficha: { ...fichaInicial("2027-03"), tipo: "industrial", subtipo: "sobrado" },
    });
    expect(saida.ok).toBe(false);
    if (!saida.ok) expect(saida.motivo).toBe("ficha_invalida");
  });

  it("área zero e início fora do formato são recusados", () => {
    expect(fichaSchema.safeParse({ ...fichaInicial("2027-03"), area: 0 }).success).toBe(false);
    expect(fichaSchema.safeParse({ ...fichaInicial("2027-03"), inicio: "03/2027" }).success).toBe(false);
  });

  it("rótulo do mês-base", () => {
    expect(rotuloMesBase("2026-09-01")).toBe("set/2026");
    expect(rotuloMesBase("2027-01-01")).toBe("jan/2027");
  });

  it("os adicionais do schema são exatamente os que o motor conhece", () => {
    expect(Object.keys(parametros.adicionais).sort()).toEqual([...ADICIONAIS_IDS].sort());
  });
});

describe("calcularEstimativa: regime do CUB (BEZ-51)", () => {
  it("sem regime nas premissas usa o CUB sem desoneração", () => {
    const r = calcular({ ficha: sobrado });
    expect(r.fonte.regime).toBe("onerado");
    expect(r.fonte.valorM2).toBe(3350);
  });

  it("com desoneração usa o valor do regime e diz isso na fonte", () => {
    const com = calcular({ ficha: sobrado, premissas: { regime: "desonerado" } });
    const sem = calcular({ ficha: sobrado, premissas: { regime: "onerado" } });
    expect(com.fonte.regime).toBe("desonerado");
    expect(com.fonte.valorM2).toBe(3230);
    expect(com.fonte.texto).toBe("CUB R1-A · SP · set/2026 · com desoneração");
    expect(com.base).toBe(320 * 3230);
    expect(com.provavel).toBeLessThan(sem.provavel);
  });

  it("regime sem nenhuma linha para o tipo de obra devolve erro claro, sem cair no outro regime", () => {
    const saida = calcularEstimativa({
      ficha: { ...sobrado, tipo: "comercial", subtipo: "salas", padrao: "normal" },
      premissas: { regime: "desonerado" },
      cub: CUB,
      parametros,
      parametrosValidados: true,
    });
    expect(saida.ok).toBe(false);
    if (!saida.ok) {
      expect(saida.motivo).toBe("regime_indisponivel");
      expect(saida.mensagem).toMatch(/CUB com desoneração/);
    }
  });

  it("padroesDisponiveis olha só o regime pedido", () => {
    expect(padroesDisponiveis(CUB, "R1", "desonerado")).toEqual(["normal", "alto"]);
    expect(padroesDisponiveis(CUB, "R1")).toEqual(["baixo", "normal", "alto"]);
  });

  it("o mês de referência de cada regime é independente", () => {
    const so_onerado = CUB.filter((l) => l.regime === "onerado");
    const novo = [...so_onerado, cub("SP", "R1", "alto", 3300, "2026-10-01", "desonerado")];
    const r = calcular({ cub: novo, ficha: sobrado, premissas: { regime: "desonerado" } });
    expect(r.fonte.mesBase).toBe("2026-10-01");
    expect(r.fonte.mesAntigo).toBe(false);
  });

  it("resultado salvo antes do regime existir continua legível como sem desoneração", () => {
    const r = calcular({ ficha: sobrado });
    const fonteAntiga: Record<string, unknown> = { ...r.fonte };
    delete fonteAntiga.regime;
    const lido = resultadoSchema.safeParse({ ...r, fonte: fonteAntiga });
    expect(lido.success && lido.data.fonte.regime).toBe("onerado");
  });
});

describe("calcularEstimativa: terreno inclinado (BEZ-68)", () => {
  const plano = () => calcular({ ficha: sobrado });
  const ids = idsSemFixos;

  it("terreno plano não traz muro de arrimo nem terraplenagem", () => {
    expect(ids(plano())).toEqual(["fundacao"]);
  });

  it("terreno inclinado lista arrimo e terraplenagem a definir, sem somar valor", () => {
    const r = calcular({ ficha: { ...sobrado, topografia: "inclinado", arrimo: 80 } });
    expect(ids(r)).toEqual(["fundacao", "arrimo", "terraplenagem"]);
    expect(r.adicionais.filter((a) => a.aDefinir && ids(r).includes(a.id)).map((a) => a.id)).toEqual([
      "fundacao",
      "arrimo",
      "terraplenagem",
    ]);
    expect(r.provavel).toBe(plano().provavel);
  });

  it("parâmetros gravados antes do terreno inclinado seguem calculando, sem esses itens", () => {
    const antigo = structuredClone(parametros);
    delete antigo.adicionais.arrimo;
    delete antigo.adicionais.terraplenagem;
    const r = calcular({ parametros: antigo, ficha: { ...sobrado, topografia: "inclinado", arrimo: 80 } });
    expect(ids(r)).toEqual(["fundacao"]);
  });

  it("ficha salva antes do terreno inclinado lê como terreno plano", () => {
    const { topografia: _t, arrimo: _a, ...antiga } = sobrado;
    const lida = fichaSchema.safeParse(antiga);
    expect(lida.success && [lida.data.topografia, lida.data.arrimo]).toEqual(["plano", 0]);
  });

  it("recusa área de muro negativa", () => {
    expect(fichaSchema.safeParse({ ...sobrado, topografia: "inclinado", arrimo: -5 }).success).toBe(false);
  });
});

describe("rotuloPadrao", () => {
  it("o padrão normal do CUB é o médio", () => {
    expect(["baixo", "normal", "alto"].map((p) => rotuloPadrao(p as "baixo"))).toEqual(["baixo", "médio", "alto"]);
  });
});

describe("natureza do custo contra a composição oficial do CUB (BEZ-68)", () => {
  // Sinduscon-PR, Relatório 5, set/2026: composição do CUB/m² das residências unifamiliares (R$/m²).
  // Fonte: sindusconpr.com.br/wp-content/uploads/2026/10/2026-9-Relatorio-5-composicao-cub-m2-valores-em-reais.pdf
  const COMPOSICAO_R1 = [
    { padrao: "baixo", material: 1093.23, maoDeObra: 1422.46, despesas: 161.5, equipamentos: 4.4 },
    { padrao: "normal", material: 1243.66, maoDeObra: 1969.6, despesas: 151.64, equipamentos: 0.31 },
    { padrao: "alto", material: 1828.58, maoDeObra: 2137.19, despesas: 143.36, equipamentos: 0.38 },
  ];
  const pct = (parte: number, total: number) => (parte / total) * 100;

  it("cada padrão da composição oficial fica a menos de 8 pontos do seed, e a média a menos de 2", () => {
    const nb = parametros.natureza_base;
    const medias = { material: 0, mao_de_obra: 0, despesas: 0 };
    for (const c of COMPOSICAO_R1) {
      const total = c.material + c.maoDeObra + c.despesas + c.equipamentos;
      const m = pct(c.material, total);
      const mo = pct(c.maoDeObra, total);
      expect(Math.abs(nb.material - m)).toBeLessThan(8);
      expect(Math.abs(nb.mao_de_obra - mo)).toBeLessThan(8);
      medias.material += m / COMPOSICAO_R1.length;
      medias.mao_de_obra += mo / COMPOSICAO_R1.length;
      medias.despesas += pct(c.despesas, total) / COMPOSICAO_R1.length;
    }
    expect(Math.abs(nb.material - medias.material)).toBeLessThan(2);
    expect(Math.abs(nb.mao_de_obra - medias.mao_de_obra)).toBeLessThan(2);
    expect(Math.abs(nb.despesas - medias.despesas)).toBeLessThan(2);
  });
});

describe("calcularEstimativa: itens do catálogo e origem do preço (SPEC 137)", () => {
  const sinapi = (codigo: number, valor: number, extra: Partial<PrecoSinapi> = {}): PrecoSinapi => ({
    codigo,
    uf: "SP",
    regime: "onerado",
    mes_base: "2026-09-01",
    valor,
    origem: "CR",
    descricao: "Insumo de teste",
    unidade: "UN",
    ...extra,
  });
  const comItens = (itens: Record<string, number>): Ficha => ({ ...sobrado, itens });
  const linha = (r: ResultadoEstimativa, id: string) => r.adicionais.find((a) => a.id === id);

  it("toda linha de custo traz a origem do preço", () => {
    const r = calcular({
      ficha: { ...completo, itens: { ac9: 2, fv: 8 }, topografia: "inclinado", arrimo: 40 },
      precosSinapi: [sinapi(103244, 1942.58)],
    });
    expect(r.adicionais.length).toBeGreaterThan(5);
    for (const l of r.adicionais)
      expect(l.origem.tipo).toMatch(/^(sinapi|composicao|empresa|usuario|referencia_pilar|a_definir)$/);
    expect(r.adicionais.filter((l) => l.aDefinir).every((l) => l.origem.tipo === "a_definir")).toBe(true);
  });

  it("item com preço do SINAPI na UF e no regime da obra multiplica quantidade por preço e cita a fonte", () => {
    const r = calcular({ ficha: comItens({ ac9: 3 }), precosSinapi: [sinapi(103244, 1942.58)] });
    const ac = linha(r, "ac9");
    expect(ac?.valor).toBe(5827.74);
    expect(ac?.quantidade).toBe(3);
    expect(ac?.valorUnitario).toBe(1942.58);
    expect(ac?.rotulo).toBe("Ar-condicionado split 9.000 BTU (3 un)");
    expect(ac?.origem).toMatchObject({
      tipo: "sinapi",
      codigo: 103244,
      uf: "SP",
      mesBase: "2026-09-01",
      regime: "onerado",
      nivel: "derivado",
      valorUnitario: 1942.58,
    });
  });

  it("no regime desonerado vale o preço desonerado, e o mês mais recente vence", () => {
    const r = calcular({
      ficha: comItens({ ac9: 1 }),
      premissas: { regime: "desonerado" },
      precosSinapi: [
        sinapi(103244, 1900, { regime: "desonerado", mes_base: "2026-08-01" }),
        sinapi(103244, 1950, { regime: "desonerado", mes_base: "2026-09-01", origem: "C" }),
        sinapi(103244, 2500),
      ],
    });
    const origem = linha(r, "ac9")?.origem;
    expect(linha(r, "ac9")?.valor).toBe(1950);
    expect(origem).toMatchObject({ tipo: "sinapi", regime: "desonerado", mesBase: "2026-09-01", nivel: "coletado" });
  });

  it("sem preço do SINAPI na UF da obra o item fica a definir, sem emprestar de outra UF", () => {
    const r = calcular({
      ficha: { ...comItens({ ac9: 2 }), uf: "MG" },
      precosSinapi: [sinapi(103244, 1942.58)],
    });
    const ac = linha(r, "ac9");
    expect(ac?.valor).toBeNull();
    expect(ac?.aDefinir).toBe(true);
    expect(ac?.origem).toEqual({ tipo: "a_definir" });
  });

  it("valor do usuário vale mais que o da empresa, que vale mais que o SINAPI", () => {
    const base = { ficha: comItens({ ac9: 2 }), precosSinapi: [sinapi(103244, 1942.58)] };
    const empresa = calcular({ ...base, ajustes: { adicionais: { ac9: { valor_unitario: 2100 } } } });
    expect(linha(empresa, "ac9")?.valor).toBe(4200);
    expect(linha(empresa, "ac9")?.origem.tipo).toBe("empresa");

    const usuario = calcular({
      ...base,
      ajustes: { adicionais: { ac9: { valor_unitario: 2100 } } },
      premissas: { valores: { ac9: { valor_unitario: 2300, nota: "orçamento do fornecedor" } } },
    });
    expect(linha(usuario, "ac9")?.valor).toBe(4600);
    expect(linha(usuario, "ac9")?.origem).toEqual({ tipo: "usuario", nota: "orçamento do fornecedor" });
  });

  it("valor unitário inválido da empresa é ignorado com aviso", () => {
    const r = calcular({
      ficha: comItens({ ac9: 1 }),
      precosSinapi: [sinapi(103244, 1942.58)],
      ajustes: { adicionais: { ac9: { valor_unitario: -5 } } },
    });
    expect(linha(r, "ac9")?.origem.tipo).toBe("sinapi");
    expect(r.avisos.some((a) => a.codigo === "ajuste_ignorado")).toBe(true);
  });

  it("item sem preço em nenhuma fonte fica a definir e não entra no total", () => {
    const sem = calcular({ ficha: sobrado });
    const r = calcular({ ficha: comItens({ ac9: 1 }) });
    const fv = linha(r, "acinst");
    expect(fv?.aDefinir).toBe(true);
    expect(r.provavel).toBe(sem.provavel);
    expect(r.avisos.some((a) => a.codigo === "adicional_a_definir")).toBe(true);
  });

  it("a instalação do ar-condicionado usa a soma dos aparelhos como quantidade", () => {
    const r = calcular({
      ficha: comItens({ ac9: 2, ac12: 3, ac24: 1 }),
      ajustes: { adicionais: { acinst: { valor_unitario: 800 } } },
    });
    const inst = linha(r, "acinst");
    expect(inst?.quantidade).toBe(6);
    expect(inst?.valor).toBe(4800);
    expect(inst?.origem.tipo).toBe("empresa");
  });

  it("quantidade zero tira o item da estimativa", () => {
    const r = calcular({ ficha: comItens({ ac9: 0 }), precosSinapi: [sinapi(103244, 1942.58)] });
    expect(linha(r, "ac9")).toBeUndefined();
    expect(linha(r, "acinst")).toBeUndefined();
  });

  it("a soma por origem fecha com o subtotal e o resumo diz quanto é verificável", () => {
    const r = calcular({
      ficha: { ...comItens({ ac9: 2, aqsolar: 1 }), piscina: 30 },
      precosSinapi: [sinapi(103244, 1942.58), sinapi(103523, 10530.81)],
      premissas: { valores: { aqsolar: { valor_unitario: 12_000 } } },
    });
    const o = r.origens;
    expect(o).toBeDefined();
    if (!o) return;
    expect(soma([o.cub, o.sinapi, o.empresa, o.usuario, o.referenciaPilar])).toBeCloseTo(r.subtotal, 2);
    expect(o.sinapi).toBe(3885.16);
    expect(o.usuario).toBe(12_000);
    expect(o.verificavelPct + o.provisoriaPct).toBeCloseTo(100, 1);
  });

  it("muita referência provisória abre a faixa e avisa; pouca não mexe", () => {
    const referencia = parametrosComReferencia();
    const pouca = calcular({ parametros: referencia, ficha: sobrado });
    expect(pouca.origens?.faixaExtraPontos).toBe(0);
    expect(pouca.avisos.some((a) => a.codigo === "faixa_provisoria")).toBe(false);

    const muita = calcular({ parametros: referencia, ficha: { ...completo, topografia: "inclinado", arrimo: 120 } });
    const extra = muita.origens?.faixaExtraPontos ?? 0;
    expect(extra).toBeGreaterThan(0);
    expect(muita.faixaPct).toBe(pouca.faixaPct + extra);
    expect(muita.avisos.some((a) => a.codigo === "faixa_provisoria")).toBe(true);
  });

  it("a faixa extra respeita o teto dos parâmetros", () => {
    const apertado = parametrosComReferencia();
    apertado.faixa_extra_provisoria = { acima_de_pct: 0, a_cada_pct: 1, pontos: 1, max_pontos: 2 };
    const r = calcular({ parametros: apertado, ficha: { ...completo, topografia: "inclinado", arrimo: 120 } });
    expect(r.origens?.faixaExtraPontos).toBe(2);
  });

  it("a empresa ajustando um adicional de referência muda a origem para empresa", () => {
    const r = calcular({
      parametros: parametrosComReferencia(),
      ficha: { ...sobrado, piscina: 20 },
      ajustes: { adicionais: { piscina: { valor: 2000 } } },
    });
    expect(linha(r, "piscina")?.origem.tipo).toBe("empresa");
    expect(linha(r, "fundacao")?.origem.tipo).toBe("referencia_pilar");
  });

  it("item que o CUB já cobre não soma", () => {
    const dentro = structuredClone(parametros);
    dentro.adicionais.gourmet = { ...dentro.adicionais.gourmet!, escopo: "dentro_do_cub" };
    const r = calcular({ parametros: dentro, ficha: { ...sobrado, gourmet: true } });
    expect(linha(r, "gourmet")).toBeUndefined();
    expect(r.provavel).toBe(calcular({ ficha: sobrado }).provavel);
  });

  it("resultado salvo antes da origem lê com origem de referência e sem resumo", () => {
    const r = calcular({ ficha: completo });
    const antigo = structuredClone(r) as unknown as { adicionais: Record<string, unknown>[]; origens?: unknown };
    for (const l of antigo.adicionais) {
      delete l.origem;
      delete l.quantidade;
      delete l.unidade;
      delete l.valorUnitario;
    }
    delete antigo.origens;
    const lido = resultadoSchema.parse(antigo);
    expect(lido.origens).toBeUndefined();
    expect(lido.adicionais.every((l) => l.origem.tipo === "referencia_pilar" && l.quantidade === 1)).toBe(true);
  });

  it("campos de registro do ajuste (quem mudou, quando, por quê) não contam como valor da empresa", () => {
    const r = calcular({
      parametros: parametrosComReferencia(),
      ficha: { ...sobrado, piscina: 20 },
      ajustes: {
        adicionais: {
          piscina: { observacao: "só uma nota", atualizado_em: "2026-10-21T10:00:00Z", atualizado_por: "u" },
        },
      },
    });
    expect(linha(r, "piscina")?.origem.tipo).toBe("referencia_pilar");
  });

  it("ajuste com valor e registro vale como valor da empresa", () => {
    const r = calcular({
      parametros: parametrosComReferencia(),
      ficha: { ...sobrado, piscina: 20 },
      ajustes: {
        adicionais: { piscina: { valor: 3000, observacao: "tabela 2026", atualizado_em: "2026-10-21T10:00:00Z" } },
      },
    });
    expect(linha(r, "piscina")?.origem.tipo).toBe("empresa");
    expect(linha(r, "piscina")?.valor).toBe(60_000);
  });

  it("é determinístico com os mesmos insumos", () => {
    const entrada = { ficha: comItens({ ac9: 2, fv: 5 }), precosSinapi: [sinapi(103244, 1942.58)] };
    expect(calcular(entrada)).toEqual(calcular(entrada));
  });

  it("ficha salva antes do catálogo lê sem itens", () => {
    const { itens: _i, ...antiga } = sobrado;
    const lida = fichaSchema.safeParse(antiga);
    expect(lida.success && lida.data.itens).toEqual({});
  });
});

describe("feedback de 12/11: início com dia, natureza por etapa e ar de 36.000 BTU", () => {
  it("início com dia desloca o cronograma para aquele dia; só o mês continua começando no dia 1", () => {
    const soMes = calcular({ ficha: { ...sobrado, inicio: "2025-08" } });
    const comDia = calcular({ ficha: { ...sobrado, inicio: "2025-08-15" } });
    expect(soMes.fases[0].inicio).toBe("2025-08-01");
    expect(comDia.fases[0].inicio).toBe("2025-08-15");
    expect(comDia.fases.at(-1)?.fim).toBe(
      new Date(Date.parse(`${soMes.fases.at(-1)?.fim}T00:00:00Z`) + 14 * 86_400_000).toISOString().slice(0, 10)
    );
    expect(comDia.desembolso[0].mes).toBe("2025-08");
    expect(comDia.provavel).toBe(soMes.provavel);
  });

  it("cada etapa traz a divisão por natureza, que soma o valor da etapa", () => {
    const r = calcular({ ficha: sobrado });
    for (const e of r.etapas) {
      const n = e.natureza!;
      expect(Math.round((n.material + n.maoDeObra + n.equipamentos + n.despesas) * 100)).toBe(
        Math.round(e.valor * 100)
      );
    }
  });

  it("split piso-teto de 36.000 BTU sem preço do SINAPI fica a definir e conta como ponto de instalação", () => {
    const r = calcular({ ficha: { ...sobrado, itens: { ac36: 2 } } });
    const ac = r.adicionais.find((a) => a.id === "ac36");
    expect(ac?.origem.tipo).toBe("a_definir");
    expect(ac?.quantidade).toBe(2);
    expect(r.adicionais.find((a) => a.id === "acinst")?.quantidade).toBe(2);
  });
});

describe("coerência: energia solar", () => {
  it("avisa quando a potência fica abaixo de 1 kWp a cada 100 m²", () => {
    const pouco = avisosCoerencia({ ...sobrado, area: 459, itens: { fv: 1 } });
    expect(pouco.some((a) => a.includes("1 kWp de energia solar para 459 m²"))).toBe(true);
    const ok = avisosCoerencia({ ...sobrado, area: 459, itens: { fv: 8 } });
    expect(ok.some((a) => a.includes("kWp"))).toBe(false);
    expect(avisosCoerencia({ ...sobrado, itens: {} }).some((a) => a.includes("kWp"))).toBe(false);
  });
});

describe("padrão luxo, marcenaria e mão de obra própria", () => {
  const alto = { ...sobrado, ...SEM_ADICIONAIS, padrao: "alto" as const, area: 400 };

  it("o luxo parte do CUB alto vezes o fator, avisa e alarga a faixa", () => {
    const a = calcular({ ficha: alto });
    const l = calcular({ ficha: { ...alto, padrao: "luxo" } });
    expect(l.fonte.valorM2).toBeCloseTo(a.fonte.valorM2 * 1.9, 2);
    expect(l.fonte.padrao).toBe("alto");
    expect(l.fonte.texto).toMatch(/× 1,9 \(luxo\)/);
    expect(l.avisos.some((x) => x.codigo === "padrao_luxo")).toBe(true);
    expect(l.faixaPct).toBe(a.faixaPct + 4);
    expect(l.provavel).toBeGreaterThan(a.provavel);
    expect(l.porM2).toBeGreaterThan(a.porM2 * 1.5);
  });

  it("a marcenaria completa fica a definir até a empresa informar o valor; o padrão luxo não multiplica nada", () => {
    const sem = calcular({ ficha: alto });
    const com = calcular({ ficha: { ...alto, marcenaria: "completa" } });
    const marc = (r: ResultadoEstimativa) => r.adicionais.find((x) => x.id === "marcenaria")!;
    expect(marc(sem)).toBeUndefined();
    expect(marc(com).aDefinir).toBe(true);
    expect(marc(com).valor).toBeNull();
    expect(com.provavel).toBe(sem.provavel);
    const comValor = calcular({
      ficha: { ...alto, marcenaria: "completa" },
      ajustes: { adicionais: { marcenaria: { valor_unitario: 180_000 } } },
    });
    expect(marc(comValor).valor).toBe(180_000);
    expect(marc(comValor).origem.tipo).toBe("empresa");
    expect(comValor.provavel).toBeGreaterThan(sem.provavel + 180_000);
  });

  it("mão de obra informada troca a fatia do CUB e a natureza fecha com o total", () => {
    const ref = calcular({ ficha: alto });
    expect(ref.maoDeObraM2?.propria).toBe(false);
    const r = calcular({ ficha: alto, premissas: { mao_de_obra_m2: 2500 } });
    expect(r.maoDeObraM2).toMatchObject({ valor: 2500, propria: true });
    expect(r.maoDeObraM2?.referencia).toBe(ref.maoDeObraM2?.valor);
    expect(r.base).toBe(400 * (ref.fonte.valorM2 - (ref.maoDeObraM2?.valor ?? 0) + 2500));
    const mao = r.natureza.find((n) => n.id === "mao_de_obra")!.valor;
    // a base entra com exatamente os R$ 2.500 por m²; o resto da mão de obra vem dos adicionais (fundação)
    expect(mao).toBeGreaterThanOrEqual(400 * 2500);
    expect(r.etapas.reduce((t, e) => t + (e.natureza?.maoDeObra ?? 0), 0)).toBeCloseTo(400 * 2500, 0);
    expect(soma(r.natureza.map((n) => n.valor))).toBe(r.provavel);
    expect(r.avisos.some((x) => x.codigo === "mao_de_obra_propria")).toBe(true);
  });

  it("as etapas cobrem o que o engenheiro cobrou e somam 100%", () => {
    const nomes = parametros.etapas.map((e) => e.nome);
    for (const n of ["Impermeabilização", "Forro e gesso", "Vidros e espelhos", "Bancadas e pedras"]) {
      expect(nomes).toContain(n);
    }
    expect(soma(parametros.etapas.map((e) => e.percentual))).toBe(100);
  });
});

describe("calcularEstimativa: itens a definir com preço do SINAPI quando há fonte", () => {
  const preco = (codigo: number, valor: number): PrecoSinapi => ({
    codigo,
    uf: "SP",
    regime: "onerado",
    mes_base: "2026-10-01",
    valor,
    origem: "C",
    descricao: "Insumo de teste",
    unidade: "M2",
  });
  const TODOS = [preco(98504, 18.2)];
  const valorDe = (r: ResultadoEstimativa, id: string) => r.adicionais.find((a) => a.id === id)!;

  it("fundação, piscina e marcenaria não têm fonte: ficam a definir, com o serviço no cronograma", () => {
    const r = calcular({ ficha: completo, precosSinapi: TODOS });
    for (const id of ["fundacao", "piscina", "marcenaria"]) {
      expect(valorDe(r, id).valor).toBeNull();
      expect(valorDe(r, id).origem.tipo).toBe("a_definir");
    }
    expect(r.fases.some((f) => f.id === "adic" && f.etapas.some((e) => e.nome === "Piscina"))).toBe(true);
  });

  it("paisagismo usa a área livre como base, com o preço do SINAPI", () => {
    const r = calcular({ ficha: completo, precosSinapi: TODOS });
    const p = valorDe(r, "paisagismo");
    expect(p.valor).toBeCloseTo((600 - 160) * 18.2, 2);
    expect(p.origem.tipo).toBe("sinapi");
  });

  it("falta o preço do SINAPI na UF: paisagismo fica a definir, sem inventar valor", () => {
    const r = calcular({ ficha: completo, precosSinapi: [] });
    expect(valorDe(r, "paisagismo").valor).toBeNull();
    expect(valorDe(r, "paisagismo").aDefinir).toBe(true);
  });

  it("fundação com valor da empresa usa a projeção como quantidade", () => {
    const r = calcular({ ficha: sobrado, ajustes: AJUSTES_EMPRESA });
    expect(valorDe(r, "fundacao").valor).toBe(160 * 400);
    expect(valorDe(r, "fundacao").origem.tipo).toBe("empresa");
  });

  it("o valor da empresa vale antes da composição", () => {
    const r = calcular({
      ficha: completo,
      precosSinapi: TODOS,
      ajustes: { adicionais: { piscina: { valor_unitario: 3000, atualizado_em: "2026-10-21T10:00:00Z" } } },
    });
    expect(valorDe(r, "piscina").valor).toBe(32 * 3000);
    expect(valorDe(r, "piscina").origem.tipo).toBe("empresa");
  });

  it("os totais continuam fechando com as composições", () => {
    const r = calcular({ ficha: completo, precosSinapi: TODOS });
    const adicionais = soma(r.adicionais.map((a) => a.valor ?? 0));
    expect(soma([r.base, adicionais])).toBe(r.subtotal);
  });
});
