import { describe, expect, it } from "vitest";
import type { DisciplinaResponsavel } from "@/types/projetos";
import { calcularImpacto, entregaEstimada, folgaDoContrato } from "./impactoPrevisao";

const HOJE = "2027-01-11";
const disc = (id: string, etapa: number | undefined, inicio: string, fim: string, extra = {}) =>
  ({
    id,
    disciplina: id,
    etapa,
    responsavel_id: "",
    responsavel_nome: "",
    data_inicio: inicio,
    data_previsao: fim,
    status: "Não Iniciado",
    ...extra,
  }) as DisciplinaResponsavel;

const FLUXO = [
  disc("eletrico", 1, "2027-01-04", "2027-01-15", { status: "Em Andamento" }),
  disc("compat", 2, "2027-01-18", "2027-01-22"),
  disc("entrega", 3, "2027-01-25", "2027-01-29"),
];

describe("calcularImpacto", () => {
  it("empurra em cascata só quem depende e mantém a duração", () => {
    const r = calcularImpacto(FLUXO, "eletrico", "2027-01-22", HOJE);
    expect(r.sucessoras.map((s) => [s.nome, s.inicio, s.fim])).toEqual([
      ["compat", "2027-01-25", "2027-01-29"],
      ["entrega", "2027-02-01", "2027-02-05"],
    ]);
    expect([r.entregaAntes, r.entregaDepois]).toEqual(["2027-01-29", "2027-02-05"]);
  });

  it("previsão que cabe na folga não muda ninguém", () => {
    const comFolga = [FLUXO[0], disc("compat", 2, "2027-02-01", "2027-02-05")];
    const r = calcularImpacto(comFolga, "eletrico", "2027-01-22", HOJE);
    expect(r.sucessoras).toEqual([]);
    expect(r.entregaDepois).toBe("2027-02-05");
  });

  it("quem já começou não é empurrado", () => {
    const andando = [FLUXO[0], { ...FLUXO[1], status: "Em Andamento" }];
    expect(calcularImpacto(andando, "eletrico", "2027-01-22", HOJE).sucessoras).toEqual([]);
  });

  it("disciplina avulsa muda só a entrega", () => {
    const avulsas = [
      disc("a", undefined, "2027-01-04", "2027-01-15"),
      disc("b", undefined, "2027-01-04", "2027-01-20"),
    ];
    const r = calcularImpacto(avulsas, "a", "2027-01-29", HOJE);
    expect(r).toEqual({ sucessoras: [], entregaAntes: "2027-01-20", entregaDepois: "2027-01-29" });
  });
});

describe("entregaEstimada e folga", () => {
  it("atrasada nunca termina no passado; concluída vale a data real; pausada fica congelada; sem data fica fora", () => {
    expect(entregaEstimada([disc("a", undefined, "2026-12-01", "2026-12-10")], HOJE)).toBe(HOJE);
    expect(entregaEstimada([disc("a", undefined, "2026-12-01", "2026-12-10", { status: "Pausada" })], HOJE)).toBe(
      "2026-12-10"
    );
    expect(
      entregaEstimada([disc("a", undefined, "2026-12-01", "2026-12-10", { data_final: "2026-12-08" })], HOJE)
    ).toBe("2026-12-08");
    expect(entregaEstimada([disc("a", undefined, "", "")], HOJE)).toBeUndefined();
  });

  it("conta dias úteis para um lado ou para o outro", () => {
    expect(folgaDoContrato("2027-01-15", "2027-01-20")).toEqual({ folga: 3, atraso: 0 });
    expect(folgaDoContrato("2027-01-20", "2027-01-15")).toEqual({ folga: 0, atraso: 3 });
  });
});
