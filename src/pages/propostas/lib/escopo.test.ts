import { describe, expect, it } from "vitest";
import type { DisciplinaLinha } from "./disciplinasCalc";
import {
  linhaGravada,
  linhasDoFluxo,
  paraGravar,
  parcelaDa,
  prazoTotal,
  resumoParcelas,
  revisoesTotais,
} from "./escopo";

const l = (extra: Partial<DisciplinaLinha>): DisciplinaLinha => ({
  id: "1",
  disciplina: "Estrutural",
  horas_estimadas: 0,
  custo_hora: 0,
  valor_venda: 0,
  ...extra,
});

describe("escopo da proposta", () => {
  it("traz do fluxo os entregáveis, o prazo do checklist e a ordem", () => {
    const linhas = linhasDoFluxo([
      { ordem: 2, nome: "Elétrico", duracao_dias_uteis: 8 },
      {
        ordem: 1,
        nome: "Arquitetônico",
        duracao_dias_uteis: 99,
        checklist_padrao: [
          { texto: "Anteprojeto", duracao_dias_uteis: 10 },
          { texto: "Executivo", duracao_dias_uteis: 15 },
        ],
      },
    ]);
    expect(linhas.map((x) => [x.disciplina, x.prazo_dias, x.etapa])).toEqual([
      ["Arquitetônico", 25, 1],
      ["Elétrico", 8, 2],
    ]);
    expect(linhas[0].entregaveis).toBe("Anteprojeto, Executivo");
  });

  it("soma etapas e usa a mais longa do que corre em paralelo", () => {
    const linhas = [
      l({ id: "a", prazo_dias: 10, etapa: 1 }),
      l({ id: "b", prazo_dias: 25, etapa: 2 }),
      l({ id: "c", prazo_dias: 20, etapa: 2 }),
      l({ id: "d", prazo_dias: 5 }),
    ];
    expect(prazoTotal(linhas)).toBe(40);
    expect(revisoesTotais([l({ revisoes: 2 }), l({ revisoes: 1 }), l({})])).toBe(3);
  });

  it("parcela digitada vence o peso do valor", () => {
    expect(parcelaDa(l({ valor_venda: 25 }), 100)).toBe(25);
    expect(parcelaDa(l({ valor_venda: 25, parcela_pct: 40 }), 100)).toBe(40);
    expect(parcelaDa(l({}), 0)).toBe(0);
    expect(resumoParcelas([l({ valor_venda: 10 }), l({ disciplina: "", valor_venda: 10 }), l({})], 20)).toBe(1);
  });

  it("vai e volta do banco sem perder campo", () => {
    const linha = linhaGravada({ id: "1", disciplina: "PPCI", valor_venda: "10", revisoes_incluidas: 2, etapa: 3 });
    expect(paraGravar(linha)).toMatchObject({ valor_venda: 10, revisoes_incluidas: 2, etapa: 3, parcela_pct: null });
  });
});
