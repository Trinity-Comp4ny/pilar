import { describe, expect, it } from "vitest";
import {
  erroDosMarcos,
  marcosParaRpc,
  novoMarco,
  situacaoDoMarco,
  somaPercentuais,
  valorDoMarco,
  type MarcoRascunho,
} from "./marcosCobranca";

const m = (nome: string, percentual: string, extra: Partial<MarcoRascunho> = {}): MarcoRascunho => ({
  ...novoMarco(nome, percentual),
  ...extra,
});

describe("marcosCobranca", () => {
  it("soma os percentuais com vírgula ou ponto", () => {
    expect(somaPercentuais([m("a", "33,33"), m("b", "33.33"), m("c", "33.34")])).toBe(100);
  });

  it("a última etapa leva o resto do arredondamento", () => {
    const p = [33.33, 33.33, 33.34];
    const v = p.map((_, i) => valorDoMarco(1000, p, i));
    expect(v).toEqual([333.3, 333.3, 333.4]);
    expect(v.reduce((s, x) => s + x, 0)).toBeCloseTo(1000, 2);
    expect(valorDoMarco(100, [33.33, 33.33, 33.34], 2)).toBe(33.34);
  });

  it("explica por que não dá para salvar", () => {
    expect(erroDosMarcos([])).toMatch(/ao menos uma/);
    expect(erroDosMarcos([m("", "100")])).toMatch(/nome/);
    expect(erroDosMarcos([m("a", "0")])).toMatch(/maior que zero/);
    expect(erroDosMarcos([m("a", "30"), m("b", "60")])).toMatch(/90%/);
    expect(erroDosMarcos([m("a", "40"), m("b", "60")])).toBeNull();
  });

  it("monta o payload do banco com o padrão de 5 dias", () => {
    const rpc = marcosParaRpc([
      m(" Entrada ", "40"),
      m("Entrega", "60", { prazo_limite: "2027-01-10", dias_para_pagar: "10" }),
    ]);
    expect(rpc).toEqual([
      { nome: "Entrada", percentual: 40, prazo_limite: null, dias_para_pagar: 5 },
      { nome: "Entrega", percentual: 60, prazo_limite: "2027-01-10", dias_para_pagar: 10 },
    ]);
  });

  it("situação: concluída, prevista no prazo limite ou a receber sem data", () => {
    expect(situacaoDoMarco({ data_conclusao: "2026-12-01", prazo_limite: null })).toBe("concluida");
    expect(situacaoDoMarco({ data_conclusao: null, prazo_limite: "2027-01-10" })).toBe("prevista");
    expect(situacaoDoMarco({ data_conclusao: null, prazo_limite: null })).toBe("sem_data");
  });
});
