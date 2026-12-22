import { expect, it } from "vitest";
import { diferencaDoSaldo, montarParcelas } from "./parcelasProjeto";

const plano = { total: 1000, entrada: 0, dataEntrada: "2027-01-05", quantidade: 3, primeira: "2027-01-31" };

it("divide em parcelas mensais que fecham no centavo, sem estourar o mês curto", () => {
  expect(montarParcelas(plano)).toEqual([
    { data: "2027-01-31", valor: 333.33 },
    { data: "2027-02-28", valor: 333.33 },
    { data: "2027-03-31", valor: 333.34 },
  ]);
});

it("a entrada sai do total e vem primeiro", () => {
  const p = montarParcelas({ ...plano, entrada: 400, quantidade: 2 });
  expect(p.map((x) => x.valor)).toEqual([400, 300, 300]);
  expect(p[0].data).toBe("2027-01-05");
  expect(diferencaDoSaldo(p, 1000)).toBe(0);
});

it("entrada que cobre tudo vira uma parcela só; passar do saldo fica negativo", () => {
  expect(montarParcelas({ ...plano, entrada: 1000 })).toHaveLength(1);
  expect(diferencaDoSaldo([{ data: "2027-01-01", valor: 1000.01 }], 1000)).toBe(-0.01);
});
