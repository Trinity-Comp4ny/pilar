import { describe, expect, it } from "vitest";
import { cadastrosParecidos } from "./cadastrosParecidos";

const c = (id: string, nome: string, usos = 0, tipo?: string) => ({ id, nome, usos, tipo });
const ids = (l: ReturnType<typeof c>[]) => cadastrosParecidos(l).map((p) => `${p.de.id}>${p.para.id}`);

describe("cadastrosParecidos", () => {
  it("acento, caixa, hífen, pontuação e plural não separam; o menos usado vai para o mais usado", () => {
    expect(ids([c("a", "Softwares", 1), c("b", "software", 8), c("d", "Soft-ware!", 3)])).toEqual(["d>b", "a>b"]);
    expect(ids([c("a", "Serviços terceirizados"), c("b", "Servico terceirizado", 2)])).toEqual(["a>b"]);
  });

  it("nomes diferentes e tipos diferentes ficam como estão", () => {
    expect(ids([c("a", "Aluguel"), c("b", "Aluguel de obra")])).toEqual([]);
    expect(ids([c("a", "Outros", 0, "Receita"), c("b", "Outros", 0, "Despesa")])).toEqual([]);
    expect(ids([c("a", "Gás"), c("b", "Ga")])).toEqual([]);
  });
});
