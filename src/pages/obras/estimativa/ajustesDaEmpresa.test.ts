import { describe, expect, it } from "vitest";
import { parametrosDaMigration } from "@/test/estimativaFixtures";
import {
  camposDoItem,
  erroDoAjuste,
  itensDaTabela,
  montarAjuste,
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
