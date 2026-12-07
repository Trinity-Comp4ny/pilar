import { beforeEach, describe, expect, it, vi } from "vitest";
import { gravarComposicoes } from "./estimativaAdmin";
import type { ComposicaoDaBase } from "./estimativaSinapiImport";

const banco = vi.hoisted(() => ({ lotes: [] as number[], limpezas: [] as unknown[], aceitos: Infinity }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      upsert: (lote: unknown[]) => ({
        select: async () => {
          banco.lotes.push(lote.length);
          return { data: lote.slice(0, banco.aceitos), error: null };
        },
      }),
      delete: () => ({
        in: (_c: string, regimes: string[]) => ({
          neq: async (_d: string, mes: string) => {
            banco.limpezas.push({ regimes, mes });
            return { error: null };
          },
        }),
      }),
    }),
  },
}));

const composicoes = (n: number): ComposicaoDaBase[] =>
  Array.from({ length: n }, (_, i) => ({
    codigo: i + 1,
    regime: "onerado",
    mes_base: "2026-10-01",
    grupo: "g",
    descricao: "d",
    unidade: "m3",
    custos: { SP: 1 },
  }));

describe("gravarComposicoes", () => {
  beforeEach(() => {
    banco.lotes = [];
    banco.limpezas = [];
    banco.aceitos = Infinity;
  });

  it("grava em lotes e só então apaga os outros meses", async () => {
    await gravarComposicoes(composicoes(501), "SINAPI");
    expect(banco.lotes).toEqual([500, 1]);
    expect(banco.limpezas).toEqual([{ regimes: ["onerado"], mes: "2026-10-01" }]);
  });

  it("não apaga nada quando o banco recusa parte do lote", async () => {
    banco.aceitos = 1;
    await expect(gravarComposicoes(composicoes(2), "SINAPI")).rejects.toThrow(/não aceitou/);
    expect(banco.limpezas).toEqual([]);
  });

  it("lista vazia não toca no banco", async () => {
    await gravarComposicoes([], "SINAPI");
    expect(banco.lotes).toEqual([]);
  });
});
