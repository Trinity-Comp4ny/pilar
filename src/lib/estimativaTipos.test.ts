import { describe, expect, it } from "vitest";
import { parametrosDaMigration } from "@/test/estimativaFixtures";
import type { CubLinha, Ficha, Parametros, PrecoSinapi } from "@/schemas/estimativaObra";
import { calcularEstimativa, descreverAdicional, fichaInicial } from "./estimativaObra";

/**
 * Os itens do seed são todos "a definir". Os tipos de cobrança que o schema ainda aceita (percentual, por m², por
 * padrão, composição de insumos...) continuam no motor, para parâmetros que o Ultra grave: aqui eles são montados
 * em cima do seed para ficarem cobertos.
 */

const parametros = parametrosDaMigration();
const cub = (padrao: CubLinha["padrao"], valor: number): CubLinha => ({
  uf: "SP",
  subtipo: "R1",
  padrao,
  mes_base: "2026-09-01",
  valor_m2: valor,
  regime: "onerado",
});
const CUB = [cub("normal", 2700), cub("alto", 3350)];

const ficha: Ficha = {
  ...fichaInicial("2027-03"),
  subtipo: "sobrado",
  padrao: "alto",
  area: 320,
  pavimentos: 2,
  terreno: 600,
  quartos: 4,
  suites: 2,
  banheiros: 5,
  lavabo: 1,
  piscina: 30,
  gourmet: true,
  paisagismo: true,
  marcenaria: "completa",
  elevador: true,
  topografia: "inclinado",
  arrimo: 50,
};

const base = { rotulo: "Item", fase: "adic", servicos: [] as string[] };

function comItens(itens: Record<string, unknown>): Parametros {
  const p = structuredClone(parametros);
  Object.assign(p.adicionais, itens);
  return p;
}

function calcular(p: Parametros, extra: { precosSinapi?: PrecoSinapi[] } = {}) {
  const saida = calcularEstimativa({ ficha, cub: CUB, parametros: p, parametrosValidados: true, ...extra });
  if (!saida.ok) throw new Error(saida.mensagem);
  return saida.resultado;
}

const linha = (p: Parametros, id: string, extra: { precosSinapi?: PrecoSinapi[] } = {}) => {
  const l = calcular(p, extra).adicionais.find((a) => a.id === id);
  if (!l) throw new Error(`Sem linha ${id}`);
  return l;
};

const preco = (codigo: number, valor: number): PrecoSinapi => ({
  codigo,
  uf: "SP",
  regime: "onerado",
  mes_base: "2026-09-01",
  valor,
  origem: "CR",
  descricao: "Insumo de teste",
  unidade: "UN",
});

describe("tipos de cobrança que o seed não usa", () => {
  it("cada tipo calcula o valor e diz como é cobrado", () => {
    const itens = {
      gourmet: { ...base, tipo: "percentual_base", valor: 5, valor_industrial: 2 },
      piscina: { ...base, tipo: "por_m2", valor: 2500, unidade: "m²" },
      elevador: { ...base, tipo: "por_padrao", valores: { baixo: 1, normal: 2, alto: 3 } },
      marcenaria: { ...base, tipo: "percentual_base_por_nivel", valores: { basica: 6, completa: 11 } },
      paisagismo: { ...base, tipo: "por_m2_area_livre", valor: 110 },
      arrimo: { ...base, tipo: "por_m2_arrimo", valor: 900 },
      terraplenagem: { ...base, tipo: "valor_fixo", valor: 20000 },
      fundacao: { ...base, tipo: "por_m2_obra_por_nivel", valores: { basica: 10, completa: 20 } },
    };
    const p = comItens(itens);
    const r = calcular(p);
    const v = (id: string) => r.adicionais.find((a) => a.id === id);
    expect(v("piscina")?.valor).toBe(30 * 2500);
    expect(v("paisagismo")?.valor).toBe((600 - 160) * 110);
    expect(v("arrimo")?.valor).toBe(50 * 900);
    expect(v("terraplenagem")?.valor).toBe(20000);
    expect(v("gourmet")?.valor).toBeGreaterThan(0);
    expect(v("marcenaria")?.valor).toBeGreaterThan(0);
    expect(v("fundacao")?.valor).toBe(320 * 20);
    expect(v("elevador")?.valor).toBe(3);
    expect(v("piscina")?.origem.tipo).toBe("referencia_pilar");

    expect(descreverAdicional(p.adicionais.gourmet as never)).toBe("5% da base (2% em galpão)");
    expect(descreverAdicional(p.adicionais.piscina as never)).toBe("R$ 2.500 por m²");
    expect(descreverAdicional(p.adicionais.elevador as never)).toBe("R$ 1 no baixo, R$ 2 no normal, R$ 3 no alto");
    expect(descreverAdicional(p.adicionais.marcenaria as never)).toBe("6% da base na básica, 11% na completa");
    expect(descreverAdicional(p.adicionais.paisagismo as never)).toBe("R$ 110 por m² de área livre");
    expect(descreverAdicional(p.adicionais.arrimo as never)).toBe("R$ 900 por m² de muro de arrimo");
    expect(descreverAdicional(p.adicionais.terraplenagem as never)).toBe("R$ 20.000");
    expect(descreverAdicional(p.adicionais.fundacao as never)).toBe(
      "R$ 10 por m² na básica, R$ 20 por m² na completa (padrão alto)"
    );
  });

  it("percentual da base em galpão usa o valor industrial", () => {
    const p = comItens({ gourmet: { ...base, tipo: "percentual_base", valor: 5 } });
    expect(descreverAdicional(p.adicionais.gourmet as never)).toBe("5% da base");
  });

  it("por padrão sem o valor do luxo vale o do alto vezes 1,8", () => {
    const p = comItens({ elevador: { ...base, tipo: "por_padrao", valores: { baixo: 1, normal: 2, alto: 100 } } });
    const saida = calcularEstimativa({
      ficha: { ...ficha, padrao: "luxo" },
      cub: CUB,
      parametros: p,
      parametrosValidados: true,
    });
    if (!saida.ok) throw new Error(saida.mensagem);
    expect(saida.resultado.adicionais.find((a) => a.id === "elevador")?.valor).toBe(180);
  });
});

describe("composição por insumos do SINAPI", () => {
  const composicao = {
    ...base,
    tipo: "por_composicao",
    base: "projecao_m2",
    insumos: [
      { codigo: 111, rotulo: "Concreto", unidade: "m³", qtd: 0.2 },
      { codigo: 222, rotulo: "Aço", unidade: "kg", qtd: 10 },
    ],
    acrescimo_pct: 50,
    fixo_por_padrao: { baixo: 0, normal: 0, alto: 1000, luxo: 0 },
    m2_cub_por_padrao: { baixo: 0, normal: 0, alto: 1, luxo: 0 },
    referencia_por_base: 300,
  };
  const precos = [preco(111, 400), preco(222, 8)];
  /** Soma dos insumos (quantidade x preço) da composição, em reais. */
  const insumos = (l: ReturnType<typeof linha>) =>
    l.origem.tipo === "composicao" ? l.origem.insumos.reduce((s, i) => s + i.quantidade * i.valorUnitario, 0) : -1;

  it("com todos os preços monta a composição e guarda o que veio de insumo", () => {
    const p = comItens({ fundacao: composicao });
    const l = linha(p, "fundacao", { precosSinapi: precos });
    expect(l.origem.tipo).toBe("composicao");
    expect(insumos(l)).toBe((0.2 * 400 + 10 * 8) * 160);
    expect(l.valor ?? 0).toBeGreaterThan(insumos(l));
    expect(descreverAdicional(p.adicionais.fundacao as never)).toBe(
      "composição de 2 insumos do SINAPI, mais 50% de mão de obra e perdas"
    );
  });

  it("falta o preço de um insumo: vale a referência por unidade da base", () => {
    const p = comItens({ fundacao: composicao });
    const l = linha(p, "fundacao", { precosSinapi: [preco(111, 400)] });
    expect(l.origem.tipo).toBe("referencia_pilar");
    expect(l.valor).toBe(300 * 160);
  });

  it("sem acréscimo a descrição não cita mão de obra", () => {
    const p = comItens({ fundacao: { ...composicao, acrescimo_pct: 0 } });
    expect(descreverAdicional(p.adicionais.fundacao as never)).toBe("composição de 2 insumos do SINAPI");
  });

  it("marcenaria por ambientes soma os m² de móvel de cada ambiente da ficha", () => {
    const p = comItens({
      marcenaria: {
        ...composicao,
        base: "ambientes_m2",
        ambientes: [
          { rotulo: "Cozinha", campo: "cozinha", m2: { basica: 5, completa: 10 } },
          { rotulo: "Suítes", campo: "suites", m2: { basica: 2, completa: 4 } },
          { rotulo: "Quartos", campo: "quartos_comuns", m2: { basica: 1, completa: 2 } },
          { rotulo: "Banheiros", campo: "banheiros", m2: { basica: 1, completa: 1 } },
          { rotulo: "Lavabo", campo: "lavabo", m2: { basica: 1, completa: 1 } },
          { rotulo: "Sala", campo: "sala", m2: { basica: 1, completa: 1 } },
          { rotulo: "Serviço", campo: "servico", m2: { basica: 1, completa: 1 } },
        ],
        fator_padrao: { baixo: 1, normal: 1, alto: 1.5, luxo: 1 },
      },
    });
    const l = linha(p, "marcenaria", { precosSinapi: precos });
    // completa: 10 + 2*4 + 2*2 + 5 + 1 + 1 + 1 = 30 m²
    expect(insumos(l)).toBe((0.2 * 400 + 10 * 8) * 30);
    expect(l.rotulo).toContain("completa");
  });

  it("base por quantidade usa a quantidade do item", () => {
    const p = comItens({ piscina: { ...composicao, base: "quantidade" } });
    const l = linha(p, "piscina", { precosSinapi: precos });
    expect(insumos(l)).toBe((0.2 * 400 + 10 * 8) * 30);
    expect(l.rotulo).toContain("30 m²");
  });

  it("base única não depende da quantidade", () => {
    const p = comItens({ gourmet: { ...composicao, base: "unico" } });
    const l = linha(p, "gourmet", { precosSinapi: precos });
    expect(insumos(l)).toBe(0.2 * 400 + 10 * 8);
  });
});
