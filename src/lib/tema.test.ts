import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  FONTES,
  PILULA,
  TEMA_PADRAO,
  aplicarTema,
  contrasteComTexto,
  guardarTema,
  hexParaHsl,
  iniciarTema,
  lerTema,
  sanear,
  temaEmTexto,
  variaveisDoTema,
} from "./tema";

const raiz = document.documentElement.style;
afterEach(() => {
  localStorage.clear();
  aplicarTema(TEMA_PADRAO);
});

describe("tema", () => {
  it("o padrão da tela é o mesmo do tema.css", () => {
    const css = readFileSync("src/styles/tema.css", "utf8");
    const valor = (nome: string) => css.match(new RegExp(`${nome}:\\s*([^;]+);`))?.[1];
    const { h, s, l } = hexParaHsl(TEMA_PADRAO.verde);
    expect(valor("--tema-verde")).toBe(`${h} ${s}% ${l}%`);
    expect(valor("--tema-fonte")).toBe(FONTES[TEMA_PADRAO.fonte].css);
    expect(valor("--tema-canto-botao")).toBe(`${TEMA_PADRAO.cantoBotao}px`);
    expect(valor("--tema-canto-campo")).toBe(`${TEMA_PADRAO.cantoCampo}px`);
    expect(valor("--tema-canto-cartao")).toBe(`${TEMA_PADRAO.cantoCartao}px`);
    expect(valor("--tema-canto-selo")).toBe(`${TEMA_PADRAO.cantoSelo}px`);
    expect(valor("--tema-peso-forte")).toBe(String(TEMA_PADRAO.pesoForte));
    expect(valor("--tema-icone-traco")).toBe(String(TEMA_PADRAO.traco));
  });

  it("padrão não grava nada por cima do css", () => {
    expect(variaveisDoTema(TEMA_PADRAO)).toEqual({});
    guardarTema(TEMA_PADRAO);
    expect(localStorage).toHaveLength(0);
  });

  it("guarda, reaplica ao abrir e volta ao padrão", () => {
    guardarTema({ ...TEMA_PADRAO, cantoBotao: PILULA, verde: "#7AC4FF" });
    raiz.removeProperty("--tema-canto-botao");
    iniciarTema();
    expect(raiz.getPropertyValue("--tema-canto-botao")).toBe("999px");
    expect(raiz.getPropertyValue("--tema-verde")).toBe("207 100% 74%");
    expect(lerTema().cantoBotao).toBe(PILULA);
    guardarTema(TEMA_PADRAO);
    expect(raiz.getPropertyValue("--tema-canto-botao")).toBe("");
  });

  it("valor adulterado no armazenamento cai no padrão", () => {
    expect(sanear({ verde: "red;} body{", fonte: "url(x)", cantoBotao: 7, traco: "9" })).toEqual(TEMA_PADRAO);
    localStorage.setItem("pilar:aparencia", "{quebrado");
    expect(lerTema()).toEqual(TEMA_PADRAO);
  });

  it("texto para copiar só traz o que mudou; contraste acusa verde escuro", () => {
    expect(temaEmTexto({ ...TEMA_PADRAO, traco: 2 })).toContain("--tema-icone-traco: 2;");
    expect(temaEmTexto({ ...TEMA_PADRAO, traco: 2 })).not.toContain("--tema-verde");
    expect(temaEmTexto(TEMA_PADRAO)).toContain("igual ao padrão");
    expect(contrasteComTexto("#A4EC86")).toBeGreaterThan(4.5);
    expect(contrasteComTexto("#1F5B45")).toBeLessThan(4.5);
  });
});
