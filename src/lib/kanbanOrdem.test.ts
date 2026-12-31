import { describe, expect, it } from "vitest";
import { ordenarColunaKanban, reordenarColunas, reposicionar } from "./kanbanOrdem";
import type { KanbanSort } from "./kanbanSort";

const manual: KanbanSort = { key: "manual", dir: "asc" };
const porNome: KanbanSort = { key: "name", dir: "asc" };
const acessores = { name: (s: string) => s };
const id = (s: string) => s;

describe("ordenarColunaKanban", () => {
  it("respeita a posição gravada; card sem posição vai para o fim na ordem padrão", () => {
    const posicoes = new Map([
      ["c", 1],
      ["a", 2],
    ]);
    expect(ordenarColunaKanban(["d", "a", "b", "c"], id, posicoes, manual, porNome, acessores)).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });

  it("outra ordenação ignora as posições", () => {
    const posicoes = new Map([["b", 1]]);
    expect(ordenarColunaKanban(["b", "a"], id, posicoes, porNome, porNome, acessores)).toEqual(["a", "b"]);
  });
});

describe("reposicionar", () => {
  const aplicar = (
    coluna: string[],
    idMovido: string,
    antesDe: string | null,
    posicoes = new Map<string, number>()
  ) => {
    const nova = new Map(posicoes);
    for (const n of reposicionar(coluna, idMovido, antesDe, posicoes)) nova.set(n.id, n.posicao);
    const todos = coluna.includes(idMovido) ? coluna : [...coluna, idMovido];
    return { nova, ordem: ordenarColunaKanban(todos, id, nova, manual, manual, {}) };
  };

  it("em coluna nunca arrastada, numera tudo e põe na segunda posição", () => {
    expect(aplicar(["a", "b", "c"], "x", "b").ordem).toEqual(["a", "x", "b", "c"]);
  });

  it("com as posições prontas, grava só o card solto", () => {
    const posicoes = new Map([
      ["a", 1000],
      ["b", 2000],
    ]);
    expect(reposicionar(["a", "b"], "x", "b", posicoes)).toEqual([{ id: "x", posicao: 1500 }]);
    expect(reposicionar(["a", "b"], "x", "a", posicoes)).toEqual([{ id: "x", posicao: 0 }]);
    expect(reposicionar(["a", "b"], "x", null, posicoes)).toEqual([{ id: "x", posicao: 3000 }]);
  });

  it("sem espaço entre os vizinhos, renumera a coluna", () => {
    const posicoes = new Map([
      ["a", 1],
      ["b", 1],
    ]);
    expect(aplicar(["a", "b"], "x", "b", posicoes).ordem).toEqual(["a", "x", "b"]);
  });
});

describe("reordenarColunas", () => {
  const colunas = [
    { id: "a", ordem: 1 },
    { id: "b", ordem: 5 },
    { id: "c", ordem: 9 },
  ];

  it("reaproveita as ordens existentes e devolve só o que mudou", () => {
    expect(reordenarColunas(colunas, 1, 2)).toEqual([
      { id: "c", ordem: 5 },
      { id: "b", ordem: 9 },
    ]);
  });

  it("posição igual ou fora do quadro não muda nada", () => {
    expect(reordenarColunas(colunas, 1, 1)).toEqual([]);
    expect(reordenarColunas(colunas, 0, 3)).toEqual([]);
  });
});
