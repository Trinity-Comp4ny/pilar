import { describe, expect, it } from "vitest";
import { COR_OUTRAS, juntarMenores, participacao } from "./participacao";

const partes = (...valores: number[]) => valores.map((value, i) => ({ name: `P${i}`, value, color: "c" }));

describe("participacao", () => {
  it("arredonda, e o que existe nunca vira 0%", () => {
    expect(participacao(355, 1000)).toBe("36%");
    expect(participacao(1, 1000)).toBe("<1%");
    expect(participacao(0, 1000)).toBe("0%");
    expect(participacao(5, 0)).toBe("0%");
  });
});

describe("juntarMenores", () => {
  it("ordena e soma o resto", () => {
    const r = juntarMenores(partes(1, 5, 2, 4), 2);
    expect(r.map((p) => p.value)).toEqual([5, 4, 3]);
    expect(r[2]).toMatchObject({ name: "Outras (2)", color: COR_OUTRAS });
  });
  it("uma só que sobra fica com o próprio nome", () => {
    expect(juntarMenores(partes(3, 2, 1), 2).map((p) => p.name)).toEqual(["P0", "P1", "P2"]);
  });
});
