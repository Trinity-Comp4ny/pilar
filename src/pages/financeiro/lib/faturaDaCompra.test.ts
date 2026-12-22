import { format } from "date-fns";
import { describe, expect, it } from "vitest";
import { faturaDaCompra } from "./faturaDaCompra";

describe("faturaDaCompra", () => {
  it.each([
    ["2027-01-30", 10, 20, "2027-02-20"],
    ["2027-01-24", 25, 5, "2027-02-05"],
    ["2027-01-25", 25, 5, "2027-03-05"],
    ["2028-04-29", 31, 10, "2028-05-10"],
    ["2028-04-30", 31, 10, "2028-06-10"],
  ])("compra em %s, fecha %i, vence %i: fatura de %s", (compra, dia_fechamento, dia_vencimento, vence) => {
    const f = faturaDaCompra(new Date(`${compra}T12:00:00`), { dia_fechamento, dia_vencimento });
    expect(format(f!.vencimento, "yyyy-MM-dd")).toBe(vence);
  });
});
