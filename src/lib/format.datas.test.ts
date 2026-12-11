import { describe, expect, it } from "vitest";
import {
  formatDataPorExtenso,
  formatDateShort,
  formatDateTimeCurto,
  formatDiaMesAnoCurto,
  formatDiaMesCurto,
  formatDiaMesLongo,
  formatNumber,
} from "./format";

// Meio-dia local: o dia não muda com o fuso de quem roda o teste.
const dia = new Date(2026, 2, 5, 12, 0);

describe("datas por extenso", () => {
  it("mantém a saída que cada tela já mostrava", () => {
    expect(formatDiaMesLongo(dia)).toBe(dia.toLocaleDateString("pt-BR", { day: "numeric", month: "long" }));
    expect(formatDiaMesLongo(dia)).toBe("5 de março");
    expect(formatDiaMesCurto(dia)).toBe("05 de mar.");
    expect(formatDiaMesAnoCurto(dia)).toBe("5 de mar. de 2026");
    expect(formatDataPorExtenso(dia)).toBe("05 de março de 2026");
  });

  it("formatDateShort aceita data pura e Date", () => {
    expect(formatDateShort("2026-03-05")).toBe("05/03");
    expect(formatDateShort(dia)).toBe("05/03");
    expect(formatDateShort(null)).toBe("-");
  });
});

describe("formatDateTimeCurto", () => {
  const iso = new Date(2026, 2, 5, 9, 7).toISOString();

  it("de hoje mostra só a hora", () => {
    expect(formatDateTimeCurto(iso, new Date(2026, 2, 5, 18, 0))).toBe("09:07");
  });

  it("de outro dia mostra dia e mês antes da hora", () => {
    expect(formatDateTimeCurto(iso, new Date(2026, 2, 6, 8, 0))).toBe("05/03 09:07");
  });
});

describe("formatNumber com limite de casas", () => {
  it("sem limite segue o padrão pt-BR", () => {
    expect(formatNumber(1234.5678)).toBe("1.234,568");
  });

  it("limita sem completar com zero", () => {
    expect(formatNumber(12.34, 1)).toBe("12,3");
    expect(formatNumber(12, 1)).toBe("12");
  });
});
