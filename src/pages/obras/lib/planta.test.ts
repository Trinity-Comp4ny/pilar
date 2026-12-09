import { describe, expect, it } from "vitest";
import {
  areaDoAmbiente,
  camadasDoPavimento,
  caixaDoPavimento,
  disciplinaDaRota,
  pavimentoComPlanta,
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
    expect(camadasDoPavimento(p)).toEqual({ arquitetura: true, estrutura: false, elétrica: false, hidráulica: true });
    expect(pavimentoComPlanta(vazio)).toBe(false);
  });

  it("enquadra ignorando o traço solto", () => {
    const base = Array.from({ length: 5000 }, (_, i) => [i % 10, 0, (i % 10) + 1, 5]);
    base.push([5000, 5000, 5001, 5001]);
    const c = caixaDoPavimento({ ...vazio, base });
    expect(c.w).toBeLessThan(40);
    expect(caixaDoPavimento(vazio).w).toBe(10);
  });
});
