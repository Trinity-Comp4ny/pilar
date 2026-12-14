import { describe, expect, it } from "vitest";
import { opcoesDeEtapa, vizinhasNoFluxo } from "./etapaDisciplina";

const lista = [
  { id: "a", nome: "Metálica", ordem_etapa: 1 },
  { id: "b", nome: "Hidráulica", ordem_etapa: 2 },
  { id: "c", nome: "Elétrica", ordem_etapa: 2 },
  { id: "d", nome: "Revisão", ordem_etapa: 4 },
  { id: "e", nome: "PPCI", ordem_etapa: null },
];

describe("etapa da disciplina", () => {
  it("oferece as etapas em uso e uma nova no fim", () => {
    expect(opcoesDeEtapa(lista, "c").map((o) => o.rotulo)).toEqual([
      "Etapa 1 · junto com Metálica",
      "Etapa 2 · junto com Hidráulica",
      "Etapa 4 · junto com Revisão",
      "Nova etapa no fim (5)",
    ]);
  });

  it("sozinha na última etapa não oferece outra nova", () => {
    expect(opcoesDeEtapa(lista, "d").map((o) => o.ordem)).toEqual([1, 2, 4]);
  });

  it("depende e libera pulam buracos na numeração; sem etapa não tem vizinhas", () => {
    expect(vizinhasNoFluxo(lista, "d")).toEqual({ dependeDe: ["Hidráulica", "Elétrica"], libera: [] });
    expect(vizinhasNoFluxo(lista, "a")).toEqual({ dependeDe: [], libera: ["Hidráulica", "Elétrica"] });
    expect(vizinhasNoFluxo(lista, "e")).toEqual({ dependeDe: [], libera: [] });
  });
});
