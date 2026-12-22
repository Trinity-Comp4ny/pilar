import { describe, expect, it, vi } from "vitest";
import { emPaginas } from "./emPaginas";

describe("emPaginas", () => {
  it("busca a página seguinte enquanto a anterior vier cheia", async () => {
    const linhas = Array.from({ length: 2300 }, (_, i) => i);
    const consulta = vi.fn(async (de: number, ate: number) => ({ data: linhas.slice(de, ate + 1), error: null }));
    expect(await emPaginas(consulta)).toEqual(linhas);
    expect(consulta.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("erro em qualquer página interrompe: soma parcial seria número errado", async () => {
    const consulta = async (de: number) =>
      de === 0
        ? { data: Array.from({ length: 1000 }, () => 1), error: null }
        : { data: null, error: new Error("caiu") };
    await expect(emPaginas(consulta)).rejects.toThrow("caiu");
  });
});
