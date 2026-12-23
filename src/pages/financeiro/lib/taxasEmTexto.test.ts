import { expect, it } from "vitest";
import { taxasEmTexto } from "./taxasEmTexto";

it("descreve cada faixa pelo intervalo que ela cobre", () => {
  expect(taxasEmTexto({ "7": 6, "1": 3.5, "2": 4.99 })).toEqual([
    { faixa: "à vista", taxa: "3,5%" },
    { faixa: "de 2x a 6x", taxa: "4,99%" },
    { faixa: "7x ou mais", taxa: "6%" },
  ]);
  expect(taxasEmTexto({ "1": 3 })).toEqual([{ faixa: "em qualquer número de parcelas", taxa: "3%" }]);
  expect(taxasEmTexto({ "1": 3, "2": 4, "3": 5 })[1].faixa).toBe("2x");
});
