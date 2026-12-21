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
});
