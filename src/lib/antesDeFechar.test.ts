import { describe, expect, it } from "vitest";
import { quandoFecha, situacaoDoPedido } from "./antesDeFechar";

const HOJE = "2026-12-22";

describe("quandoFecha", () => {
  it.each([
    [null, null],
    ["2026-12-22", "fecha hoje"],
    ["2026-12-23", "fecha amanhã"],
    ["2026-12-21", "fechava ontem"],
    ["2027-01-02", "fecha em 11 dias"],
    ["2026-12-19", "fechava há 3 dias"],
  ])("%s", (data, texto) => expect(quandoFecha(data, HOJE)).toBe(texto));
});

describe("situacaoDoPedido", () => {
  it("com as fotos pedidas, pode fechar", () => {
    expect(situacaoDoPedido({ fotos: 4, fotos_minimas: 3, fecha_em: "2026-12-22" }, HOJE)).toEqual({
      completo: true,
      tom: "positive",
      rotulo: "4 fotos",
    });
  });
  it("faltando foto na véspera é urgente; com folga ou sem data, é aviso", () => {
    expect(situacaoDoPedido({ fotos: 0, fotos_minimas: 1, fecha_em: "2026-12-23" }, HOJE)).toMatchObject({
      tom: "danger",
      rotulo: "0 de 1 foto",
    });
    expect(situacaoDoPedido({ fotos: 0, fotos_minimas: 3, fecha_em: "2026-12-26" }, HOJE).tom).toBe("warning");
    expect(situacaoDoPedido({ fotos: 0, fotos_minimas: 3, fecha_em: null }, HOJE).tom).toBe("warning");
  });
});
