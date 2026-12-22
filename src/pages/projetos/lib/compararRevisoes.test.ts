import { describe, expect, it } from "vitest";
import { idNoDrive, lugarNaFolha, mesmaProporcao, parInicial, sobrepor, type Cor } from "./compararRevisoes";
import type { Documento, SituacaoVersao } from "./documentos";

const doc = (...versoes: [string, SituacaoVersao][]) =>
  ({ documento_versoes: versoes.map(([revisao, situacao]) => ({ id: revisao, revisao, situacao })) }) as Documento;
const nomes = (d: Documento) => {
  const p = parInicial(d);
  return p && [p.antes.revisao, p.depois.revisao];
};

describe("idNoDrive", () => {
  it.each([
    ["https://drive.google.com/file/d/1aB_c-9/view?usp=sharing", "1aB_c-9"],
    ["https://drive.google.com/file/u/0/d/1aB/view", "1aB"],
    ["https://drive.google.com/open?id=1aB", "1aB"],
    ["https://drive.google.com/drive/folders/1aB", null],
    ["https://docs.google.com/document/d/1aB/edit", null],
    ["https://drive.google.com.exemplo.com/file/d/1aB", null],
    ["https://acc.autodesk.com/x", null],
    ["texto solto", null],
  ])("%s", (url, id) => expect(idNoDrive(url)).toBe(id));
});

describe("parInicial", () => {
  it("compara a mais nova com a que está em uso", () => {
    expect(nomes(doc(["R04", "em_revisao"], ["R03", "reprovada"], ["R02", "liberada"]))).toEqual(["R02", "R04"]);
  });
  it("sem outra em uso, compara com a anterior", () => {
    expect(nomes(doc(["R02", "liberada"], ["R01", "substituida"]))).toEqual(["R01", "R02"]);
    expect(nomes(doc(["R01", "rascunho"], ["R00", "reprovada"]))).toEqual(["R00", "R01"]);
  });
  it("com uma versão só não há par", () => expect(parInicial(doc(["R00", "liberada"]))).toBeNull());
});

describe("sobrepor", () => {
  const cores = { igual: [9, 9, 9] as Cor, saiu: [200, 0, 0] as Cor, entrou: [0, 0, 200] as Cor };
  /** Uma linha de pontos: # é traço, . é papel e o espaço é transparente. */
  const linha = (t: string) =>
    new Uint8ClampedArray(
      [...t].flatMap((c) => (c === "#" ? [0, 0, 0, 255] : c === "." ? [255, 255, 255, 255] : [0, 0, 0, 0]))
    );
  const ler = (antes: string, depois: string) => {
    const r = sobrepor(linha(antes), linha(depois), antes.length, 1, cores);
    const letras = Array.from({ length: antes.length }, (_, i) => {
      const [v, , a] = r.pixels.slice(i * 4, i * 4 + 3);
      return v === 9 ? "=" : v === 200 ? "-" : v === 0 && a === 200 ? "+" : ".";
    });
    return [letras.join(""), r.mudou];
  };

  it("separa o que saiu, o que entrou e o que ficou", () => {
    expect(ler("#....#...", "#.......#")).toEqual(["=....-..+", true]);
  });
  it("um ponto de folga não conta como mudança", () => {
    expect(ler("..#...", "...#..")).toEqual(["..==..", false]);
  });
  it("papel e fundo transparente ficam em branco", () => {
    expect(ler(". .", " . ")).toEqual(["...", false]);
  });
});

it("só encaixa folhas da mesma proporção", () => {
  expect(mesmaProporcao({ width: 841, height: 594 }, { width: 1682, height: 1188 })).toBe(true);
  expect(mesmaProporcao({ width: 841, height: 594 }, { width: 594, height: 841 })).toBe(false);
});

it("diz em palavras onde está a marca", () => {
  expect(lugarNaFolha(0.5, 0.5)).toBe("no centro da folha");
  expect(lugarNaFolha(0.1, 0.1)).toBe("no alto, à esquerda");
  expect(lugarNaFolha(0.9, 0.5)).toBe("no meio, à direita");
  expect(lugarNaFolha(0.5, 0.9)).toBe("embaixo, ao centro");
});
