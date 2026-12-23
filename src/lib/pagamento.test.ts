import { describe, expect, it } from "vitest";
import {
  calcularPagamento,
  distribuir,
  frasesDoAjuste,
  valoresIniciais,
  type LancamentoDaMovimentacao,
} from "./pagamento";

const v = (valor: string, resto = {}) => ({ valor, juros: "", multa: "", desconto: "", ...resto });

describe("calcularPagamento", () => {
  it("por padrão paga tudo o que falta", () => {
    expect(calcularPagamento(1000.1, valoresIniciais(1000.1))).toMatchObject({
      principal: 1000.1,
      movido: 1000.1,
      resta: 0,
      erro: null,
    });
  });
  it("parte do valor deixa o resto em aberto, sem erro de centavo", () => {
    expect(calcularPagamento(0.3, v("R$ 0,10"))).toMatchObject({ principal: 0.1, resta: 0.2, erro: null });
  });
  it("juros e multa somam, desconto abate, e a dívida paga não muda", () => {
    const c = calcularPagamento(1000, v("R$ 1.000,00", { juros: "R$ 20,00", multa: "R$ 5,00", desconto: "R$ 10,00" }));
    expect(c).toMatchObject({ principal: 1000, movido: 1015, resta: 0, erro: null });
  });
  it("recusa vazio, acima do que falta e desconto que cobre tudo", () => {
    expect(calcularPagamento(100, v("")).erro).toMatch(/Informe/);
    expect(calcularPagamento(100, v("R$ 100,01")).erro).toMatch(/maior/);
    expect(calcularPagamento(100, v("R$ 50,00", { desconto: "R$ 50,00" })).erro).toMatch(/desconto/);
  });
});

const lanc = (id: string, valor: number, data: string, em_aberto = true): LancamentoDaMovimentacao => ({
  id,
  valor,
  data,
  em_aberto,
  descricao: id,
  projeto: null,
  contraparte: null,
});
const a = lanc("a", 500, "2026-01-10");
const b = lanc("b", 500, "2026-02-10");

describe("distribuir", () => {
  it("soma igual ao banco: cada um pelo seu valor", () => {
    expect(distribuir(-1000, [a, b], "aberto").itens).toEqual([
      { alvo: "a", principal: 500, juros: 0, desconto: 0 },
      { alvo: "b", principal: 500, juros: 0, desconto: 0 },
    ]);
  });
  it("venda no cartão vale o que o banco mostra, sem a taxa, e não absorve diferença", () => {
    const venda = { ...a, id: "v", valor: 1000, taxa: 35, data: "2099-01-01" };
    expect(distribuir(965, [venda], "aberto").itens).toEqual([{ alvo: "v", principal: 1000, juros: 0, desconto: 0 }]);
    expect(distribuir(900, [venda], "aberto")).toMatchObject({ soma: 965, itens: null });
    expect(distribuir(1365, [venda, a], "aberto").itens?.[1]).toMatchObject({ alvo: "a", principal: 400 });
  });
  it("faltou dinheiro: o que vence por último fica em parte aberto, ou teve desconto", () => {
    expect(distribuir(900, [b, a], "aberto").itens?.[0]).toEqual({ alvo: "b", principal: 400, juros: 0, desconto: 0 });
    expect(distribuir(900, [b, a], "desconto").itens?.[0]).toEqual({
      alvo: "b",
      principal: 500,
      juros: 0,
      desconto: 100,
    });
  });
  it("veio um pouco a mais: a diferença é juros", () => {
    expect(distribuir(1020, [a, b], "aberto").itens?.[1]).toEqual({
      alvo: "b",
      principal: 500,
      juros: 20,
      desconto: 0,
    });
  });
  it("diferença grande demais não é juros: falta escolher lançamento", () => {
    expect(distribuir(2000, [a, b], "aberto")).toMatchObject({ itens: null, diferenca: -1000 });
  });
  it("sobra maior que o último lançamento: tem lançamento a mais", () => {
    expect(distribuir(400, [a, b], "aberto").itens).toBeNull();
  });
  it("lançamento já baixado não absorve diferença", () => {
    expect(distribuir(490, [lanc("p", 500, "2026-01-10", false)], "desconto").itens).toBeNull();
    expect(distribuir(100, [], "aberto").itens).toBeNull();
  });
  it("todo item somado dá exatamente o valor do banco", () => {
    for (const banco of [999.99, 1000, 1000.01, 700.33]) {
      const itens = distribuir(banco, [a, b], "aberto").itens!;
      const soma = itens.reduce((s, i) => s + Math.round((i.principal + i.juros - i.desconto) * 100), 0);
      expect(soma).toBe(Math.round(banco * 100));
    }
  });
});

it("frase do ajuste junta o que houve", () => {
  const f = (n: number) => `R$ ${n}`;
  expect(frasesDoAjuste({ juros: 20, multa: 5, desconto: 0 }, f)).toBe("Com R$ 20 de juros e R$ 5 de multa.");
  expect(frasesDoAjuste({ juros: 0, multa: 0, desconto: 0 }, f)).toBeNull();
});
