import { describe, expect, it } from "vitest";
import { diferencasDoComparativo } from "./comparativoCotacao";

type Entrada = Parameters<typeof diferencasDoComparativo>[0];
const p = (nome: string, x: Partial<Entrada["propostas"][number]> = {}): Entrada["propostas"][number] => ({
  fornecedor: null,
  fornecedor_nome: nome,
  quantidade: null,
  unidade: null,
  itens: [],
  ...x,
});
const it1 = (descricao: string, quantidade: number | null, unidade: string | null) => ({
  descricao,
  quantidade,
  unidade,
});
const ver = (propostas: Entrada["propostas"], quantidade: number | null = null, unidade: string | null = null) =>
  diferencasDoComparativo({ quantidade, unidade, propostas });

describe("diferencasDoComparativo", () => {
  it("nada a dizer com uma proposta, sem medida informada ou com tudo igual", () => {
    expect(ver([p("A", { quantidade: 5 })], 10)).toEqual([]);
    expect(ver([p("A"), p("B")], 10, "un")).toEqual([]);
    expect(
      ver([p("A", { quantidade: 10, unidade: "UN." }), p("B", { quantidade: 10, unidade: "un" })], 10, "un")
    ).toEqual([]);
  });

  it("acusa unidade, quantidade e pedido diferente, um de cada vez", () => {
    const a = p("A", { quantidade: 2, unidade: "rolo" });
    expect(ver([a, p("B", { quantidade: 100, unidade: "m" })])).toEqual(["Unidades diferentes: A, 2 rolo; B, 100 m."]);
    expect(ver([a, p("B", { quantidade: 3, unidade: "rolo" })])).toEqual([
      "Quantidades diferentes: A, 2 rolo; B, 3 rolo.",
    ]);
    expect(ver([a, p("B", { quantidade: 2, unidade: "rolo" })], 4, "rolo")).toEqual([
      "O pedido é de 4 rolo e as propostas são de 2 rolo.",
    ]);
  });

  it("compara as cestas por número de itens e item a item", () => {
    const base = [it1("Cabo 2,5", 100, "m"), it1("Fita", null, null), it1("Luva", 4, "un"), it1("Caixa", 2, "un")];
    const outra = [
      it1("cabo 2,5 ", 50, "m"),
      it1("Luva", 4, "cx"),
      it1("Caixa", 3, "un"),
      it1("Fita", 1, "un"),
      it1("Tê", 1, "un"),
    ];
    expect(ver([p("A", { itens: base }), p("B", { itens: outra })])).toEqual([
      "Número de itens diferente: A, 4 itens; B, 5 itens.",
      "Quantidade ou unidade diferente em: Cabo 2,5, Luva, Caixa.",
    ]);
    const muitos = (q: number) => ["a", "b", "c", "d"].map((d) => it1(d, q, "un"));
    expect(ver([p("A", { itens: muitos(1) }), p("B", { itens: muitos(2) })])[0]).toMatch(/a, b, c e mais 1\.$/);
    expect(ver([p("A", { itens: [it1("x", 1, "un")] }), p("B", { itens: muitos(1) })])[0]).toContain("A, 1 item;");
  });
});
