import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * O canto do botão e do selo mora em src/styles/tema.css (ADR 0068). Canto escrito à mão num
 * <Button> ou <Badge> escapa do ajuste central, então reprova aqui.
 */
const arquivos = (readdirSync("src", { recursive: true }) as string[]).filter(
  (f) => f.endsWith(".tsx") && !f.includes(".test.")
);
const TAG = /<(?:Button|Badge)\b(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*>/g;
const CANTO = /(?<![\w:-])rounded-(?:none|sm|md|lg|xl|2xl|3xl|full)(?![\w-])/;

describe("cantos por papel", () => {
  it("nenhum Button ou Badge define o próprio canto", () => {
    const fora = arquivos.filter((f) =>
      [...readFileSync(join("src", f), "utf8").matchAll(TAG)].some(([tag]) => CANTO.test(tag))
    );
    expect(fora, "Tire o rounded-*: o canto vem de src/styles/tema.css").toEqual([]);
  });

  // A landing não usa o Button do app: aqui a varredura é pela classe. Círculo (ícone, avatar)
  // e barra de progresso seguem redondos, porque não têm espaço lateral.
  it("a landing não tem pílula nem canto de cartão escrito à mão", () => {
    const raiz = "apps/marketing/src";
    const fora = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((f) => f.endsWith(".tsx") && !f.includes(".test."))
      .flatMap((f) =>
        readFileSync(join(raiz, f), "utf8")
          .split("\n")
          .flatMap((linha, i) => {
            const pilula = /rounded-full/.test(linha) && /(?<![\w:-])px-/.test(linha);
            const cartao = /rounded-(?:[a-z]+-)?\[(?:1[0-9]|2[0-9]|3[0-2])px\]/.test(linha);
            return pilula || cartao ? [`${f}:${i + 1}`] : [];
          })
      );
    expect(fora, "Use rounded-control, rounded-tag, rounded-xl ou rounded-2xl").toEqual([]);
  });
});
