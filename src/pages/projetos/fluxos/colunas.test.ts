import { describe, expect, it } from "vitest";
import { colocarDepoisDe, depoisDe, moverEtapa, renumerar, moverEtapaPara } from "./colunas";

const fluxo = () => [
  { nome: "Arq", ordem: 1 },
  { nome: "Est", ordem: 2 },
  { nome: "Ele", ordem: 2 },
  { nome: "Comp", ordem: 3 },
];
const ver = (l: { nome: string; ordem: number }[]) => l.map((d) => `${d.nome}${d.ordem}`).join(" ");

describe("etapas do fluxo", () => {
  it("lista de quem a disciplina pode depender, sem ela mesma", () => {
    expect(depoisDe(fluxo(), 1)).toEqual({
      opcoes: [
        { valor: 0, rotulo: "Começa o fluxo" },
        { valor: 1, rotulo: "Arq" },
        { valor: 2, rotulo: "Ele" },
        { valor: 3, rotulo: "Comp" },
      ],
      atual: 1,
    });
    expect(depoisDe(fluxo(), 3).opcoes.at(-1)).toEqual({ valor: 2, rotulo: "Est, Ele" });
  });

  it("escolher a dependência põe em paralelo, no começo ou no fim, sem buraco", () => {
    expect(ver(colocarDepoisDe(fluxo(), 3, 1))).toBe("Arq1 Est2 Ele2 Comp2");
    expect(ver(colocarDepoisDe(fluxo(), 1, 0))).toBe("Arq1 Est1 Ele2 Comp3");
    expect(ver(colocarDepoisDe(fluxo(), 0, 2))).toBe("Arq3 Est1 Ele1 Comp2");
    expect(ver(colocarDepoisDe([{ nome: "Só", ordem: 1 }], 0, 0))).toBe("Só1");
  });

  it("manter a opção atual não muda nada", () => {
    fluxo().forEach((_, i) => expect(ver(colocarDepoisDe(fluxo(), i, depoisDe(fluxo(), i).atual))).toBe(ver(fluxo())));
  });

  it("move a etapa inteira e ignora a borda", () => {
    expect(ver(moverEtapa(fluxo(), 2, -1))).toBe("Arq2 Est1 Ele1 Comp3");
    expect(ver(moverEtapa(fluxo(), 3, 1))).toBe(ver(fluxo()));
    expect(ver(moverEtapa(fluxo(), 1, -1))).toBe(ver(fluxo()));
  });

  it("renumera depois de tirar", () => {
    expect(ver(renumerar(fluxo().filter((d) => d.ordem !== 2)))).toBe("Arq1 Comp2");
  });
});

describe("moverEtapaPara", () => {
  const fluxo = [{ ordem: 1 }, { ordem: 2 }, { ordem: 2 }, { ordem: 3 }];
  it("leva a etapa inteira e as do meio andam uma casa", () => {
    expect(moverEtapaPara(fluxo, 2, 0).map((d) => d.ordem)).toEqual([2, 3, 3, 1]);
    expect(moverEtapaPara(fluxo, 0, 2).map((d) => d.ordem)).toEqual([3, 1, 1, 2]);
  });
  it("posição igual ou fora da lista não muda nada", () => {
    expect(moverEtapaPara(fluxo, 1, 1)).toBe(fluxo);
    expect(moverEtapaPara(fluxo, 0, 5)).toBe(fluxo);
  });
});
