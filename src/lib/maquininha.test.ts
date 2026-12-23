import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import { meiosDaMaquininha, recebimentoDaVenda, valorDaTaxa, type Maquininha } from "./maquininha";

const maq: Maquininha = {
  id: "m1",
  nome: "Do escritório",
  conta_id: "c1",
  taxa_debito: 1.5,
  dias_debito: 1,
  taxas_credito: { "1": 3.5, "2": 4.9, "7": 6 },
  dias_credito: 30,
  recebimento: "mes_a_mes",
};
const venda = { forma: "Cartão de Crédito", valor: 1000, parcelas: 1, data: new Date(2026, 11, 23, 12) };
const datas = (r: ReturnType<typeof recebimentoDaVenda>) => r.partes.map((p) => format(p.data, "dd/MM/yyyy"));

describe("recebimentoDaVenda", () => {
  it("à vista: um depósito, no prazo, sem a taxa", () => {
    const r = recebimentoDaVenda(maq, venda);
    expect(r).toMatchObject({ taxaPct: 3.5, parcelas: 1, taxa: 35, liquido: 965 });
    expect(datas(r)).toEqual(["22/01/2027"]);
  });

  it("parcelada mês a mês: um depósito por parcela, com a taxa do número de parcelas, e a soma fecha", () => {
    const r = recebimentoDaVenda(maq, { ...venda, parcelas: 3 });
    expect(datas(r)).toEqual(["22/01/2027", "21/02/2027", "23/03/2027"]);
    expect(r.partes.map((p) => [p.valor, p.taxa])).toEqual([
      [333.33, 16.33],
      [333.33, 16.33],
      [333.34, 16.33],
    ]);
    expect(r).toMatchObject({ taxaPct: 4.9, taxa: 48.99, liquido: 951.01 });
  });

  it("parcelada de uma vez: um depósito só, com a mesma taxa das parcelas", () => {
    const r = recebimentoDaVenda({ ...maq, recebimento: "de_uma_vez" }, { ...venda, parcelas: 10 });
    expect(r).toMatchObject({ taxaPct: 6, parcelas: 10, taxa: 60, liquido: 940 });
    expect(r.partes).toHaveLength(1);
  });

  it("débito é sempre uma vez, com taxa e prazo próprios", () => {
    const r = recebimentoDaVenda(maq, { ...venda, forma: "Cartão de Débito", parcelas: 5 });
    expect(r).toMatchObject({ taxaPct: 1.5, parcelas: 1, taxa: 15 });
    expect(datas(r)).toEqual(["24/12/2026"]);
  });
});

it("valorDaTaxa arredonda o meio centavo para cima, como o banco de dados", () => {
  expect(valorDaTaxa(1.5, 1)).toBe(0.02);
  expect(valorDaTaxa(28.7, 3.5)).toBe(1); // 1,0045
  expect(valorDaTaxa(100.1, 5)).toBe(5.01); // 5,005
});

it("a calculadora de propostas ganha uma opção por forma", () => {
  expect(meiosDaMaquininha(maq)).toEqual([
    { id: "m1-credito", nome: "Do escritório, crédito", taxa_pct: 0, faixas: maq.taxas_credito },
    { id: "m1-debito", nome: "Do escritório, débito", taxa_pct: 1.5 },
  ]);
});
