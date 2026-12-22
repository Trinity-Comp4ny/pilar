import { describe, expect, it } from "vitest";
import { agruparPorPrazo } from "./agruparPorPrazo";
import type { ItemTrabalho } from "./useItensTrabalho";

const item = (titulo: string, prazo: string | null, status = "a_fazer") =>
  ({ key: titulo, titulo, prazo, status }) as unknown as ItemTrabalho;
const resumo = (itens: ItemTrabalho[], agora: Date) =>
  agruparPorPrazo(itens, agora).map((g) => [g.titulo, g.itens.map((i) => i.titulo)]);

describe("agruparPorPrazo", () => {
  it("separa por urgência e esconde faixa vazia", () => {
    expect(
      resumo(
        [
          item("depois", "2026-12-28"),
          item("domingo", "2026-12-27"),
          item("sem", null),
          item("amanhã", "2026-12-23"),
          item("hoje", "2026-12-22"),
          item("ontem", "2026-12-21"),
          item("feita", "2026-12-01", "concluida"),
        ],
        new Date(2026, 11, 22, 10)
      )
    ).toEqual([
      ["Atrasadas", ["ontem"]],
      ["Hoje", ["hoje"]],
      ["Esta semana", ["amanhã", "domingo"]],
      ["Depois", ["depois"]],
      ["Sem prazo", ["sem"]],
      ["Concluídas", ["feita"]],
    ]);
  });

  it("no domingo, segunda já é depois", () => {
    expect(resumo([item("segunda", "2026-12-28")], new Date(2026, 11, 27, 10))).toEqual([["Depois", ["segunda"]]]);
  });
});
