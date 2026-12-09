import { describe, expect, it } from "vitest";
import {
  areaDoAmbiente,
  camadasDoPavimento,
  classeDoAmbiente,
  deitar,
  caixaDoPavimento,
  disciplinaDaRota,
  pavimentoComPlanta,
  situacaoDaArea,
  type PlantaPavimento,
} from "./planta";

const vazio: PlantaPavimento = {
  nome: "térreo",
  base: [],
  comodos: [],
  rotas: [],
  equip: [],
  pilares: [],
  vigas: [],
  fontes: [],
};

describe("planta", () => {
  it("separa rota elétrica de hidráulica pelo sistema", () => {
    expect(disciplinaDaRota("eletroduto piso")).toBe("elétrica");
    expect(disciplinaDaRota("água fria")).toBe("hidráulica");
    expect(disciplinaDaRota("esgoto")).toBe("hidráulica");
  });

  it("área escrita vale; sem ela é medida", () => {
    expect(areaDoAmbiente({ n: "Sala", a: 14.6, am: 13, x: 0, y: 0 })).toEqual({ valor: 14.6, medida: false });
    expect(areaDoAmbiente({ n: "Hall", am: 1.2, x: 0, y: 0 })).toEqual({ valor: 1.2, medida: true });
    expect(areaDoAmbiente({ n: "?", x: 0, y: 0 })).toBeNull();
  });

  it("só o que foi enviado liga a camada", () => {
    const p = { ...vazio, base: [[0, 0, 1, 0]], rotas: [{ s: "esgoto", p: [[0, 0]] as [number, number][] }] };
    expect(camadasDoPavimento(p)).toEqual({
      arquitetura: true,
      detalhes: false,
      estrutura: false,
      elétrica: false,
      hidráulica: true,
    });
    expect(pavimentoComPlanta(vazio)).toBe(false);
  });

  it("enquadra ignorando o traço solto", () => {
    const base = Array.from({ length: 5000 }, (_, i) => [i % 10, 0, (i % 10) + 1, 5]);
    base.push([5000, 5000, 5001, 5001]);
    const c = caixaDoPavimento({ ...vazio, base });
    expect(c.w).toBeLessThan(40);
    expect(caixaDoPavimento(vazio).w).toBe(10);
  });

  it("deita a planta alta e leva junto ambientes e camadas", () => {
    const alta = {
      ...vazio,
      base: Array.from({ length: 20 }, (_, i) => [0, i, 2, i + 1]),
      comodos: [{ n: "Sala", x: 1, y: 5, poly: [[[0, 0]] as [number, number][]] }],
      rotas: [{ s: "esgoto", p: [[1, 2]] as [number, number][] }],
      equip: [{ t: "ralo", x: 1, y: 2 }],
      pilares: [{ poly: [[1, 2]] as [number, number][] }],
      vigas: [{ p: [[1, 2]] as [number, number][] }],
    };
    const d = deitar(alta);
    expect(d.comodos[0]).toMatchObject({ x: 5, y: -1 });
    expect(d.rotas[0].p[0]).toEqual([2, -1]);
    expect(d.equip[0]).toMatchObject({ x: 2, y: -1 });
    expect(d.pilares[0].poly[0]).toEqual([2, -1]);
    expect(d.vigas[0].p[0]).toEqual([2, -1]);
    expect(deitar(vazio)).toBe(vazio);
  });

  it("pinta o ambiente pelo uso; espaço gourmet não é spa", () => {
    expect(classeDoAmbiente("SPA")).toBe("text-info-mid");
    expect(classeDoAmbiente("ESPAÇO GOURMET")).toBe("text-warning-mid");
    expect(classeDoAmbiente("Dormitório 01")).toBe("text-highlight-mid");
    expect(classeDoAmbiente("Adega")).toBe("text-brand");
  });

  it("compara a área do projeto com a medida: 3% confere, 8% revisar", () => {
    const c = (a: number, am: number | null) => ({ n: "x", a, am, x: 0, y: 0 });
    expect(situacaoDaArea(c(10, 10.2))).toBe("confere");
    expect(situacaoDaArea(c(10, 10.6))).toBe("revisar");
    expect(situacaoDaArea(c(10, 12))).toBe("nao_fecha");
    expect(situacaoDaArea(c(10, null))).toBe("sem_medida");
  });
});
