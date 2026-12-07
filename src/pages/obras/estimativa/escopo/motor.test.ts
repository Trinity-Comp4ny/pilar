import { describe, expect, it } from "vitest";
import { calcularEscopo, type LinhaDeEscopo } from "./motor";

const linha = (extra: Partial<LinhaDeEscopo>): LinhaDeEscopo => ({
  id: "l",
  etapa: "Estrutura",
  descricao: "Serviço",
  unidade: "m3",
  quantidade: 1,
  origem: "informada",
  precoSinapi: 100,
  ...extra,
});

const MURO = [
  linha({
    id: "concreto",
    quantidade: 62,
    origem: "premissa",
    base: "padrão do escritório",
    confirmada: true,
    precoSinapi: 700,
  }),
  linha({
    id: "aco",
    quantidade: 5580,
    origem: "premissa",
    base: "90 kg/m³",
    confirmada: true,
    precoSinapi: 14,
  }),
  linha({ id: "forma", quantidade: 240, origem: "calculada", precoSinapi: 110 }),
  linha({ id: "dreno", etapa: "Drenagem", quantidade: 40, precoSinapi: 120 }),
  linha({ id: "terra", etapa: "Drenagem", quantidade: null, origem: "a_definir" }),
];

describe("calcularEscopo", () => {
  it("soma custo direto, BDI e etapas que fecham com o total", () => {
    const r = calcularEscopo(MURO, 25);
    expect(r.custoDireto).toBe(152720);
    expect(r.valorBdi).toBe(38180);
    expect(r.total).toBe(190900);
    expect(r.etapas.map((e) => [e.etapa, e.total])).toEqual([
      ["Estrutura", 184900],
      ["Drenagem", 6000],
    ]);
    expect(r.fracaoPremissa).toBeCloseTo(0.7957, 3);
    expect(r.foraDaSoma.map((l) => l.id)).toEqual(["terra"]);
    expect(r.bloqueios).toEqual([]);
  });

  it("fecha os centavos mesmo com BDI quebrado", () => {
    const r = calcularEscopo(
      ["a", "b", "c"].map((e) => linha({ etapa: e, precoSinapi: 0.03 })),
      33.33
    );
    expect(r.etapas.reduce((t, e) => t + e.total, 0)).toBeCloseTo(r.total, 10);
  });

  it("nunca soma como zero o que não tem preço ou quantidade", () => {
    const r = calcularEscopo([linha({ precoSinapi: null }), linha({ quantidade: 0 })], 10);
    expect(r.foraDaSoma.map((l) => l.motivo)).toEqual(["sem_preco", "sem_quantidade"]);
    expect(r.bloqueios).toContain("sem_linhas");
  });

  it("preço informado vale no lugar do SINAPI e resolve UF sem custo", () => {
    expect(calcularEscopo([linha({ precoInformado: 80 })], 0).total).toBe(80);
    expect(calcularEscopo([linha({ precoSinapi: null, precoInformado: 50 })], 0).total).toBe(50);
  });

  it("recusa premissa sem base e segura o documento com premissa pendente", () => {
    expect(calcularEscopo([linha({ origem: "premissa", base: " " })], 0).foraDaSoma[0].motivo).toBe(
      "premissa_sem_base"
    );
    expect(calcularEscopo([linha({ origem: "premissa", base: "norma" })], 0).bloqueios).toEqual(["premissa_pendente"]);
  });

  it("sem BDI válido não há documento", () => {
    for (const bdi of [null, -1, 201, Number.NaN]) {
      const r = calcularEscopo([linha({})], bdi);
      expect(r.bloqueios).toEqual(["sem_bdi"]);
      expect(r.total).toBe(100);
    }
  });
});
