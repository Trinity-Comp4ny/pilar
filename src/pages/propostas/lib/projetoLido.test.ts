import { expect, it } from "vitest";
import {
  conferidos,
  construidaEscrita,
  faltaCompletar,
  lerGravado,
  paraRever,
  paraRevisao,
  somar,
  type FolhaDoArquivo,
} from "./projetoLido";

const lugar = { x: 0, y: 0, l: 0.1, a: 0.1 };
const folha = (n: number, itens: [string, number, boolean?][], construida: number | null = null): FolhaDoArquivo => ({
  arquivo: "casa.pdf",
  folha: n,
  temTexto: true,
  construida,
  ambientes: itens.map(([nome, area, externo = false]) => ({ nome, area, externo, lugar })),
});

it("o repetido em outra folha não entra na soma, e diz por quê", () => {
  const lista = paraRevisao([folha(1, [["SUÍTE", 17.2]]), folha(2, [["Suite", 17.2]])]);
  expect(lista.map((a) => a.entra)).toEqual([true, false]);
  expect(lista[1].aviso).toContain("folha 1");
  expect(somar(conferidos(lista))).toBe(17.2);
});

it("repetido em outro arquivo diz qual arquivo", () => {
  const lista = paraRevisao([folha(1, [["Sala", 20]]), { ...folha(1, [["Sala", 20]]), arquivo: "layout.pdf" }]);
  expect(lista[1].aviso).toContain("casa.pdf");
});

it("área externa vem desmarcada; mesmo nome com outra área é outro ambiente", () => {
  const lista = paraRevisao([
    folha(1, [
      ["Piscina", 32, true],
      ["Quarto", 12],
      ["Quarto", 13],
    ]),
  ]);
  expect(lista.map((a) => a.entra)).toEqual([false, true, true]);
});

it("marcado sem nome ou sem área precisa ser completado", () => {
  const [a, b, c] = paraRevisao([
    folha(1, [
      ["Sala", 20],
      ["Copa", 9],
      ["Hall", 5],
    ]),
  ]);
  const lista = [a, { ...b, area: null }, { ...c, nome: " " }];
  expect(faltaCompletar(lista)).toBe(2);
  expect(faltaCompletar(lista.map((x) => ({ ...x, entra: x === a })))).toBe(0);
  expect(conferidos(lista)).toEqual([{ nome: "Sala", area: 20, arquivo: "casa.pdf", folha: 1 }]);
});

it("soma sem sobra de ponto flutuante e pega a maior área construída", () => {
  expect(somar([{ area: 0.1 }, { area: 0.2 }])).toBe(0.3);
  expect(construidaEscrita([folha(1, [], 98.3), folha(2, [], 168.7), folha(3, [])])).toBe(168.7);
  expect(construidaEscrita([folha(1, [])])).toBeNull();
});

it("lê o gravado e ignora o que está fora do formato", () => {
  expect(lerGravado([{ nome: "Sala", area: 20 }, { nome: 3 }, null])).toEqual([
    { nome: "Sala", area: 20, arquivo: null, folha: null },
  ]);
  expect(lerGravado(null)).toEqual([]);
  expect(paraRever(lerGravado([{ nome: "Sala", area: 20 }]))[0]).toMatchObject({ entra: true, lugar: null });
});
