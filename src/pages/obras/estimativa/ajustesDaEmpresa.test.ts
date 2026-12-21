import { describe, expect, it } from "vitest";
import { parametrosDaMigration } from "@/test/estimativaFixtures";
import {
  camposDoItem,
  erroDoAjuste,
  itensDaTabela,
  montarAjuste,
  referenciaDoItem,
  unidadeDoPreco,
  valorDaEmpresa,
  valorDaReferencia,
} from "./ajustesDaEmpresa";

const parametros = parametrosDaMigration();
const item = (id: keyof typeof parametros.adicionais) => {
  const a = parametros.adicionais[id];
  if (!a) throw new Error(`Sem ${id}`);
  return a;
};
const REGISTRO = { atualizadoEm: "2026-10-21T10:00:00.000Z", atualizadoPor: "u-1" };

describe("camposDoItem", () => {
  it("cada tipo de item pede os campos dele", () => {
    // Fundação, piscina e marcenaria não têm fonte de preço: a empresa informa o valor por unidade.
    expect(camposDoItem(item("fundacao")).map((c) => [c.caminho, c.tipo])).toEqual([["valor_unitario", "reais"]]);
    expect(camposDoItem(item("piscina")).map((c) => c.caminho)).toEqual(["valor_unitario"]);
    expect(camposDoItem(item("marcenaria")).map((c) => c.caminho)).toEqual(["valor_unitario"]);
    expect(camposDoItem(item("ac12")).map((c) => [c.caminho, c.rotulo])).toEqual([
      ["valor_unitario", "Valor por unidade"],
    ]);
  });

  it("unidade do preço de cada tipo", () => {
    expect(unidadeDoPreco(item("fundacao"))).toBe("m²");
    expect(unidadeDoPreco(item("piscina"))).toBe("m²");
    expect(unidadeDoPreco(item("fv"))).toBe("kWp");
    expect(unidadeDoPreco(item("subsolo"))).toBe("item");
  });
});

describe("montarAjuste", () => {
  it("campo simples vira o valor mais o registro", () => {
    const campo = camposDoItem(item("fundacao"))[0];
    const ajuste = montarAjuste(item("fundacao"), { valor_unitario: 500 }, { ...REGISTRO, observacao: "tabela 2026" });
    expect(ajuste).toEqual({
      valor_unitario: 500,
      observacao: "tabela 2026",
      atualizado_em: REGISTRO.atualizadoEm,
      atualizado_por: "u-1",
    });
    expect(valorDaEmpresa(ajuste, campo)).toBe(500);
    expect(valorDaReferencia(item("fundacao"), campo)).toBeUndefined();
  });

  it("item a definir guarda o valor por unidade", () => {
    const ajuste = montarAjuste(item("acinst"), { valor_unitario: 5200 }, REGISTRO);
    expect(ajuste.valor_unitario).toBe(5200);
    expect(ajuste.observacao).toBeUndefined();
  });
});

describe("erroDoAjuste", () => {
  it("aceita ajuste válido", () => {
    expect(erroDoAjuste(item("piscina"), montarAjuste(item("piscina"), { valor_unitario: 3000 }, REGISTRO))).toBeNull();
  });

  it("recusa valor por unidade zero ou negativo", () => {
    expect(erroDoAjuste(item("acinst"), { valor_unitario: 0 })).toBe("Informe um valor maior que zero");
    expect(erroDoAjuste(item("acinst"), { valor_unitario: -1 })).toBe("Informe um valor maior que zero");
    expect(erroDoAjuste(item("fundacao"), { valor_unitario: -5 })).toBe("Informe um valor maior que zero");
  });

  it("ajuste só com registro não vale", () => {
    expect(erroDoAjuste(item("piscina"), { observacao: "x", atualizado_em: "y" })).toBe("Informe pelo menos um valor");
  });
});

describe("itensDaTabela", () => {
  it("lista os itens na ordem do catálogo, sem o que o CUB já cobre", () => {
    const dentro = structuredClone(parametros);
    dentro.adicionais.piscina = { ...dentro.adicionais.piscina, escopo: "dentro_do_cub" };
    const ids = itensDaTabela(dentro).map((i) => i.id);
    expect(ids[0]).toBe("fundacao");
    expect(ids).not.toContain("piscina");
    expect(ids).toContain("acinst");
  });

  it("parâmetro que o banco ainda não tem fica de fora", () => {
    const antigo = structuredClone(parametros);
    delete antigo.adicionais.fv;
    expect(itensDaTabela(antigo).map((i) => i.id)).not.toContain("fv");
  });
});

describe("tipos de cobrança que o seed não usa", () => {
  const base = { rotulo: "Item", fase: "adic", servicos: [] as string[] };
  const tipos = {
    percentual_base: { ...base, tipo: "percentual_base", valor: 5 },
    por_m2: { ...base, tipo: "por_m2", valor: 100, unidade: "m²" },
    por_m2_area_livre: { ...base, tipo: "por_m2_area_livre", valor: 110 },
    por_m2_arrimo: { ...base, tipo: "por_m2_arrimo", valor: 900 },
    valor_fixo: { ...base, tipo: "valor_fixo", valor: 5000 },
    por_padrao: { ...base, tipo: "por_padrao", valores: { baixo: 1, normal: 2, alto: 3 } },
    percentual_base_por_nivel: { ...base, tipo: "percentual_base_por_nivel", valores: { basica: 6, completa: 11 } },
    por_m2_obra_por_nivel: { ...base, tipo: "por_m2_obra_por_nivel", valores: { basica: 10, completa: 20 } },
    por_composicao: {
      ...base,
      tipo: "por_composicao",
      base: "projecao_m2",
      insumos: [{ codigo: 1, rotulo: "Insumo", unidade: "un", qtd: 1 }],
      acrescimo_pct: 50,
      referencia_por_base: 300,
    },
  } as const;
  const adicional = (nome: keyof typeof tipos) => tipos[nome] as never as Parameters<typeof camposDoItem>[0];

  it("cada tipo pede os campos e a unidade dele", () => {
    const caminhos = (n: keyof typeof tipos) => camposDoItem(adicional(n)).map((c) => c.caminho);
    expect(caminhos("percentual_base")).toEqual(["valor"]);
    expect(caminhos("por_m2")).toEqual(["valor"]);
    expect(caminhos("por_m2_area_livre")).toEqual(["valor"]);
    expect(caminhos("por_m2_arrimo")).toEqual(["valor"]);
    expect(caminhos("valor_fixo")).toEqual(["valor"]);
    expect(caminhos("por_padrao")).toEqual(["valores.baixo", "valores.normal", "valores.alto", "valores.luxo"]);
    expect(caminhos("percentual_base_por_nivel")).toEqual(["valores.basica", "valores.completa"]);
    expect(caminhos("por_m2_obra_por_nivel")).toEqual(["valores.basica", "valores.completa"]);
    expect(caminhos("por_composicao")).toEqual(["acrescimo_pct", "referencia_por_base"]);
    expect(unidadeDoPreco(adicional("percentual_base"))).toBe("% da base");
    expect(unidadeDoPreco(adicional("percentual_base_por_nivel"))).toBe("% da base");
    expect(unidadeDoPreco(adicional("por_m2_obra_por_nivel"))).toBe("m² construído");
    expect(unidadeDoPreco(adicional("por_m2"))).toBe("m²");
    expect(unidadeDoPreco(adicional("por_m2_area_livre"))).toBe("m² de área livre");
    expect(unidadeDoPreco(adicional("por_m2_arrimo"))).toBe("m² de parede");
    expect(unidadeDoPreco(adicional("por_padrao"))).toBe("unidade");
    expect(unidadeDoPreco(adicional("valor_fixo"))).toBe("unidade");
    expect(unidadeDoPreco(adicional("por_composicao"))).toBe("m² de projeção");
  });

  it("unidade da composição depende da base", () => {
    const com = (b: string) => ({ ...tipos.por_composicao, base: b }) as never as Parameters<typeof camposDoItem>[0];
    expect(unidadeDoPreco(com("quantidade"))).toBe("m²");
    expect(unidadeDoPreco(com("ambientes_m2"))).toBe("m²");
    expect(unidadeDoPreco(com("unico"))).toBe("conjunto");
  });

  it("grupo de valores sai completo, partindo da referência", () => {
    const a = adicional("por_padrao");
    const ajuste = montarAjuste(a, { "valores.alto": 9 }, REGISTRO);
    expect(ajuste.valores).toEqual({ baixo: 1, normal: 2, alto: 9 });
    const campo = camposDoItem(a)[2];
    expect(valorDaEmpresa(ajuste, campo)).toBe(9);
    expect(valorDaReferencia(a, campo)).toBe(3);
  });

  it("ajuste com percentual acima do limite é recusado e o válido passa", () => {
    expect(erroDoAjuste(adicional("por_composicao"), { acrescimo_pct: 400 })).toMatch(/Confira os valores/);
    expect(erroDoAjuste(adicional("por_composicao"), { acrescimo_pct: 40 })).toBeNull();
  });

  it("a referência diz de onde vem o valor", () => {
    expect(referenciaDoItem(adicional("por_m2"))).toEqual({ tipo: "referencia_pilar", texto: "R$ 100 por m²" });
    expect(referenciaDoItem({ ...base, tipo: "a_definir" } as never)).toEqual({
      tipo: "a_definir",
      texto: "sem referência",
    });
    expect(referenciaDoItem({ ...base, tipo: "a_definir", sinapi: { codigo: 98504 } } as never).tipo).toBe("sinapi");
  });
});
