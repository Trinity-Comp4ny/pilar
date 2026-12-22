import { describe, expect, it } from "vitest";
import { calcularCargas, maisApertada, ondeTrabalha, textoSemana } from "./cargaDaEquipe";

const TERCA = new Date(2026, 11, 22, 9);
const t = (pessoaId: string, prazo: string | null, projetoId: string | null = null, obraId: string | null = null) => ({
  pessoaId,
  prazo,
  projetoId,
  obraId,
});

describe("carga da equipe", () => {
  it("conta projetos e obras sem repetir, e separa atrasada de entrega da semana", () => {
    const cargas = calcularCargas(
      [
        t("ju", "2026-12-21", "p1"),
        t("ju", "2026-12-22", "p1"),
        t("ju", "2026-12-27", "p2"),
        t("ju", "2026-12-28", null, "o1"),
        t("ra", null, "p1"),
      ],
      TERCA
    );
    expect(cargas.get("ju")).toEqual({ projetos: 2, obras: 1, semana: 2, atrasadas: 1 });
    expect(ondeTrabalha(cargas.get("ju"))).toBe("2 projetos · 1 obra");
    expect(cargas.get("ra")).toEqual({ projetos: 1, obras: 0, semana: 0, atrasadas: 0 });
    expect(ondeTrabalha(undefined)).toBeNull();
    expect(textoSemana(1)).toBe("1 entrega");
  });

  it("aponta só quem tem atraso e entrega na semana", () => {
    expect(maisApertada(calcularCargas([t("ra", "2026-12-20")], TERCA))).toBeNull();
    const cargas = calcularCargas(
      [
        t("ra", "2026-12-20"),
        t("ra", "2026-12-23"),
        t("ju", "2026-12-20"),
        t("ju", "2026-12-23"),
        t("ju", "2026-12-24"),
      ],
      TERCA
    );
    expect(maisApertada(cargas)?.pessoaId).toBe("ju");
  });
});
