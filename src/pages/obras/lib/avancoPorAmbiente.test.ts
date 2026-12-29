import { describe, expect, it } from "vitest";
import {
  avancoDoAmbiente,
  avancosDoPavimento,
  faixaDoAvanco,
  marcacoesSemAmbiente,
  situacaoDaEtapa,
  textoDoAvanco,
  type AmbienteSalvo,
} from "./avancoPorAmbiente";
import type { Planta } from "@/lib/planta";

const marca = (o: Record<string, string>) => Object.entries(o).map(([etapa, situacao]) => ({ etapa, situacao }));
const salvo = (nome_lido: string, x: number, etapas: Record<string, string>): AmbienteSalvo => ({
  pavimento: "térreo",
  nome_lido,
  x,
  y: 0,
  nome: nome_lido,
  obra_ambiente_etapa: marca(etapas),
});

describe("avancoDoAmbiente", () => {
  it.each([
    [undefined, null],
    [{}, null],
    [{ alvenaria: "a_fazer" }, 0],
    [{ alvenaria: "pronta", instalacoes: "pronta", contrapiso: "pronta" }, 60],
    [{ alvenaria: "pronta", instalacoes: "em_execucao" }, 30],
    // a varanda sem revestimento nem pintura fica pronta com as três que valem
    [
      {
        alvenaria: "pronta",
        instalacoes: "pronta",
        contrapiso: "pronta",
        revestimento: "nao_se_aplica",
        pintura: "nao_se_aplica",
      },
      100,
    ],
    [
      {
        alvenaria: "nao_se_aplica",
        instalacoes: "nao_se_aplica",
        contrapiso: "nao_se_aplica",
        revestimento: "nao_se_aplica",
        pintura: "nao_se_aplica",
      },
      null,
    ],
  ])("%j → %s", (etapas, esperado) => {
    expect(avancoDoAmbiente(etapas && marca(etapas))).toBe(esperado);
  });

  it("situação que o app não conhece vale como a fazer", () => {
    expect(situacaoDaEtapa(marca({ pintura: "outra" }), "pintura")).toBe("a_fazer");
  });
});

describe("texto e faixa", () => {
  it.each([
    [null, "Sem marcação"],
    [0, "0%"],
    [60, "60%"],
    [100, "Pronto"],
  ])("%s → %s", (pct, texto) => expect(textoDoAvanco(pct)).toBe(texto));

  it.each([
    [0, "A iniciar"],
    [10, "Até 39%"],
    [40, "40 a 69%"],
    [70, "70 a 99%"],
    [100, "Pronto"],
  ])("%s%% fica em %s", (pct, nome) => expect(faixaDoAvanco(pct).nome).toBe(nome));
});

describe("ambientes da planta", () => {
  const banhos = [
    { n: "Banho", x: 0, y: 0 },
    { n: "Banho", x: 8, y: 0 },
    { n: "Sala", x: 20, y: 0 },
  ];
  const salvos = [salvo("Banho", 8.3, { alvenaria: "pronta" }), salvo("Depósito", 3, { pintura: "pronta" })];

  it("separa dois ambientes de mesmo nome pela posição", () => {
    expect(avancosDoPavimento("térreo", banhos, salvos)).toEqual([null, 20, null]);
    expect(avancosDoPavimento("1º pavimento", banhos, salvos)).toEqual([null, null, null]);
  });

  it("lista a marcação que ficou sem lugar na planta nova; só o nome salvo não conta", () => {
    const planta = { obra: "o1", pavs: [{ nome: "térreo", comodos: banhos }] } as unknown as Planta;
    const soNome = { ...salvo("Copa", 5, {}), obra_ambiente_etapa: [] };
    expect(marcacoesSemAmbiente(planta, [...salvos, soNome]).map((s) => s.nome)).toEqual(["Depósito"]);
  });
});
