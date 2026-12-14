import { describe, expect, it } from "vitest";
import { comPrevistas, etapasAReceber, totalSemData, type LinhaMarco } from "./etapasAReceber";

const base = { projeto_id: "p1", projeto_nome: "Residencial Alfa", valor_contrato: 10000 };
const linha = (o: Partial<LinhaMarco>): LinhaMarco => ({
  id: "m",
  ordem: 1,
  nome: "Etapa",
  percentual: 50,
  prazo_limite: null,
  data_conclusao: null,
  ...base,
  ...o,
});

describe("etapasAReceber", () => {
  it("ignora etapa concluída (já virou receita)", () => {
    const r = etapasAReceber([
      linha({ id: "a", ordem: 1, data_conclusao: "2026-11-01" }),
      linha({ id: "b", ordem: 2, prazo_limite: "2026-12-20" }),
    ]);
    expect(r.map((e) => e.id)).toEqual(["b"]);
  });

  it("valor = contrato × percentual e classifica prevista x sem data", () => {
    const r = etapasAReceber([
      linha({ id: "a", ordem: 1, percentual: 30, prazo_limite: "2026-12-10" }),
      linha({ id: "b", ordem: 2, percentual: 70 }),
    ]);
    expect(r[0]).toMatchObject({ id: "a", situacao: "prevista", valor: 3000, data: "2026-12-10" });
    expect(r[1]).toMatchObject({ id: "b", situacao: "sem_data", valor: 7000, data: null });
  });

  it("a última etapa leva o resto do arredondamento", () => {
    const r = etapasAReceber([
      linha({ id: "a", ordem: 1, percentual: 33.33, valor_contrato: 100 }),
      linha({ id: "b", ordem: 2, percentual: 33.33, valor_contrato: 100 }),
      linha({ id: "c", ordem: 3, percentual: 33.34, valor_contrato: 100 }),
    ]);
    expect(r.reduce((s, e) => s + e.valor, 0)).toBeCloseTo(100, 2);
  });

  it("ordena por data e deixa 'sem data' por último", () => {
    const r = etapasAReceber([
      linha({ id: "a", ordem: 1, percentual: 20 }),
      linha({ id: "b", ordem: 2, percentual: 40, prazo_limite: "2027-01-05" }),
      linha({ id: "c", ordem: 3, percentual: 40, prazo_limite: "2026-12-05" }),
    ]);
    expect(r.map((e) => e.id)).toEqual(["c", "b", "a"]);
  });

  it("pula projeto sem valor de contrato", () => {
    expect(etapasAReceber([linha({ valor_contrato: 0 })])).toEqual([]);
  });
});

describe("totalSemData e comPrevistas", () => {
  const etapas = etapasAReceber([
    linha({ id: "a", ordem: 1, percentual: 20 }),
    linha({ id: "b", ordem: 2, percentual: 40, prazo_limite: "2026-12-05" }),
    linha({ id: "c", ordem: 3, percentual: 40, prazo_limite: "2026-12-28" }),
  ]);

  it("soma só as etapas sem data", () => {
    expect(totalSemData(etapas)).toBe(2000);
  });

  it("soma o previsto no mês do prazo limite, sem data fica de fora", () => {
    const r = comPrevistas(
      [
        { chave: "2026-11", mes: "Nov/26", aReceber: 0, aPagar: 0 },
        { chave: "2026-12", mes: "Dez/26", aReceber: 500, aPagar: 0 },
      ],
      etapas
    );
    expect(r[0].previstas).toBe(0);
    expect(r[1].previstas).toBe(8000);
    expect(r[1].aReceber).toBe(500);
  });
});
