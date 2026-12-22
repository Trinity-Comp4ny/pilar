import { describe, expect, it } from "vitest";
import { montarPrazos, prazosEmCsv, textoDoAtraso, textoDoDesvio, type DisciplinaDoRelatorio } from "./prazos";

const disc = (d: Partial<DisciplinaDoRelatorio>): DisciplinaDoRelatorio => ({
  id: "x",
  nome: "Estrutural",
  projetoId: "p1",
  projeto: "Casa",
  responsaveis: ["Ana"],
  inicio: "2026-03-01",
  combinado: "2026-03-10",
  concluida: "2026-03-10",
  incluidas: null,
  revisoes: [],
  ...d,
});

describe("montarPrazos", () => {
  it("separa no prazo de atrasada e mede o desvio do início à conclusão", () => {
    const { total } = montarPrazos([disc({}), disc({ concluida: "2026-03-15" })], "disciplina", {});
    expect(total).toMatchObject({ concluidas: 2, noPrazo: 1, atrasoMedio: 5 });
    // 10 + 10 dias combinados, 10 + 15 reais.
    expect(total.desvio).toBeCloseTo(0.25);
  });

  it("entregar antes conta como no prazo e desvio negativo", () => {
    const { total } = montarPrazos([disc({ concluida: "2026-03-05" })], "disciplina", {});
    expect(total).toMatchObject({ noPrazo: 1, atrasoMedio: null, desvio: -0.5 });
  });

  it("sem início ou com início depois do combinado, não mede duração", () => {
    const { total } = montarPrazos([disc({ inicio: null }), disc({ inicio: "2026-04-01" })], "disciplina", {});
    expect(total).toMatchObject({ concluidas: 2, desvio: null });
  });

  it("aberta ou sem data combinada não entra na conta de prazo", () => {
    const r = montarPrazos([disc({ concluida: null }), disc({ combinado: null })], "disciplina", {});
    expect(r.linhas).toEqual([]);
    expect(r.total.concluidas).toBe(0);
  });

  it("recorta pelo dia da conclusão e pelo dia da revisão", () => {
    const d = disc({
      incluidas: 1,
      revisoes: [
        { em: "2026-02-01", causa: "cliente" },
        { em: "2026-03-05", causa: "cliente" },
        { em: "2026-03-08", causa: "interno" },
        { em: "2026-05-01", causa: null },
      ],
    });
    // A de fevereiro usa a revisão incluída mesmo estando fora do período.
    expect(montarPrazos([d], "disciplina", { de: "2026-03-01", ate: "2026-03-31" }).total).toMatchObject({
      concluidas: 1,
      revisoes: 2,
      alem: 2,
      alemDoCliente: 1,
    });
    expect(montarPrazos([d], "disciplina", { ate: "2026-03-09" }).total.concluidas).toBe(0);
  });

  it("sem limite informado, a revisão conta mas não passa do contrato", () => {
    const r = montarPrazos([disc({ revisoes: [{ em: "2026-03-05", causa: "cliente" }] })], "disciplina", {});
    expect(r.total).toMatchObject({ revisoes: 1, alem: 0 });
    expect(r.semLimite).toBe(1);
  });

  it("agrupa por nome sem diferenciar maiúscula, por projeto e por responsável", () => {
    const lista = [
      disc({}),
      disc({ nome: "estrutural ", projetoId: "p2", projeto: "Loja", responsaveis: ["Ana", "Bia"] }),
      disc({ nome: "Arquitetura", responsaveis: [] }),
    ];
    const ver = (por: "disciplina" | "projeto" | "responsavel") =>
      montarPrazos(lista, por, {}).linhas.map((l) => [l.rotulo, l.concluidas]);
    expect(ver("disciplina")).toEqual([
      ["Arquitetura", 1],
      ["Estrutural", 2],
    ]);
    expect(ver("projeto")).toEqual([
      ["Casa", 2],
      ["Loja", 1],
    ]);
    expect(ver("responsavel")).toEqual([
      ["Ana", 2],
      ["Bia", 1],
      ["Sem responsável", 1],
    ]);
    expect(montarPrazos(lista, "responsavel", {}).total.concluidas).toBe(3);
  });
});

it("escreve desvio e atraso", () => {
  expect([0.166, -0.25, 0.001, null].map(textoDoDesvio)).toEqual(["+17%", "−25%", "Igual", "–"]);
  expect([13.4, 1, 0.3, null].map(textoDoAtraso)).toEqual(["13 dias", "1 dia", "1 dia", "–"]);
});

it("a planilha protege fórmula e separador", () => {
  const { linhas } = montarPrazos([disc({ nome: '=1+1;"x"', concluida: "2026-03-05" })], "disciplina", {});
  const [cabeca, linha] = prazosEmCsv("Disciplina", linhas).split("\n");
  expect(cabeca.split(";")).toHaveLength(8);
  expect(linha).toBe('"\'=1+1;""x""";1;1;;-50,0;0;0;0');
});
