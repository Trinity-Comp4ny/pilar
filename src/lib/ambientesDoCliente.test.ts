import { expect, it } from "vitest";
import { lerAmbientes, somarAreas } from "./ambientesDoCliente";

it("lê o gravado e ignora o que está fora do formato", () => {
  expect(lerAmbientes([{ nome: "Sala", area: 20 }, { nome: 3 }, null])).toEqual([
    { nome: "Sala", area: 20, arquivo: null, folha: null },
  ]);
  expect(lerAmbientes(null)).toEqual([]);
});

it("soma sem sobra de ponto flutuante", () => {
  expect(somarAreas([{ area: 0.1 }, { area: 0.2 }])).toBe(0.3);
});
