import { describe, expect, it } from "vitest";
import { arquivoAceito } from "./arquivoAceito";

const arquivo = (nome: string, tipo = "") => new File(["x"], nome, { type: tipo });

describe("arquivoAceito", () => {
  it("sem accept, aceita qualquer um", () => {
    expect(arquivoAceito(arquivo("a.exe"), undefined)).toBe(true);
  });

  it("confere extensão sem olhar maiúscula", () => {
    expect(arquivoAceito(arquivo("EXTRATO.OFX"), ".ofx")).toBe(true);
    expect(arquivoAceito(arquivo("extrato.pdf"), ".ofx")).toBe(false);
  });

  it("confere tipo exato e família", () => {
    expect(arquivoAceito(arquivo("f", "image/png"), "image/*")).toBe(true);
    expect(arquivoAceito(arquivo("f", "application/pdf"), "image/*")).toBe(false);
    expect(arquivoAceito(arquivo("f", "application/pdf"), ".xlsx, application/pdf")).toBe(true);
  });
});
