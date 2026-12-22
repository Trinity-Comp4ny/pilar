import { describe, expect, it } from "vitest";
import { faseAtual, fraseDoCusto, ultimoRegistro } from "./situacaoCampo";

const fase = (nome: string, data_inicio: string | null, data_fim: string | null, ordem = 1) => ({
  nome,
  data_inicio,
  data_fim,
  ordem,
});

describe("situação do canteiro", () => {
  const fases = [
    fase("Acabamento", "2026-12-01", "2027-01-30", 2),
    fase("Estrutura", "2026-09-01", "2026-11-20"),
    fase("Sem data", null, null, 3),
  ];
  it("a fase é a de hoje; no intervalo, a próxima; no fim, a última", () => {
    expect(faseAtual(fases, new Date(2026, 9, 1))).toBe("Estrutura");
    expect(faseAtual(fases, new Date(2026, 10, 25))).toBe("Acabamento");
    expect(faseAtual(fases, new Date(2027, 5, 1))).toBe("Acabamento");
    expect(faseAtual([fase("Sem data", null, null)])).toBeNull();
  });

  it("o último registro é o mais novo entre diário e captura", () => {
    const rdo = { created_at: "2026-12-20T10:00:00Z" };
    expect(ultimoRegistro(rdo, undefined)).toEqual({ em: rdo.created_at, rotulo: "diário" });
    expect(ultimoRegistro(rdo, { criado_em: "2026-12-21T10:00:00Z", tipo: "foto", fotos: ["a", "b"] })?.rotulo).toBe(
      "2 fotos"
    );
    expect(ultimoRegistro(rdo, { criado_em: "2026-12-19T10:00:00Z", tipo: "audio", fotos: null })?.rotulo).toBe(
      "diário"
    );
    expect(ultimoRegistro(undefined, undefined)).toBeNull();
  });

  it("só fala em desvio quando há orçado", () => {
    expect(fraseDoCusto(null)).toBe("Sem orçado");
    expect(fraseDoCusto({ semaforo: "verde", desvioPontos: -3 })).toBe("No ritmo");
    expect(fraseDoCusto({ semaforo: "vermelho", desvioPontos: 27 })).toBe("27 pontos acima do avanço");
    expect(fraseDoCusto({ semaforo: "vermelho", desvioPontos: 0 })).toBe("Acima do orçado");
  });
});
