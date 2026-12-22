import { describe, expect, it } from "vitest";
import { haQuanto, nomeDaFonte, resumoArquivos, textoDoMotivo } from "./confirmacao";

describe("textos da confirmação", () => {
  it("conta arquivos novos e alterados no singular e no plural", () => {
    expect(resumoArquivos(1, 0)).toBe("1 arquivo novo");
    expect(resumoArquivos(2, 1)).toBe("2 arquivos novos e 1 alterado");
    expect(resumoArquivos(null, 3)).toBe("3 alterados");
    expect(resumoArquivos(0, undefined)).toBe("sem mudança");
  });

  it("conta por dia de calendário e vira data depois de um mês", () => {
    const agora = new Date(2026, 11, 22, 8);
    expect(haQuanto(new Date(2026, 11, 22, 7).toISOString(), agora)).toBe("hoje");
    expect(haQuanto(new Date(2026, 11, 21, 23).toISOString(), agora)).toBe("ontem");
    expect(haQuanto(new Date(2026, 11, 17, 8).toISOString(), agora)).toBe("há 5 dias");
    expect(haQuanto(new Date(2026, 9, 1, 12).toISOString(), agora)).toMatch(/^em 01\/10/);
  });

  it("motivo desconhecido não vira texto; fonte tem nome próprio", () => {
    expect(textoDoMotivo("prazo")).toBe("O prazo está perto ou já passou.");
    expect(textoDoMotivo("outro")).toBeNull();
    expect(textoDoMotivo(null)).toBeNull();
    expect(nomeDaFonte("autodesk")).toBe("Autodesk");
    expect(nomeDaFonte("drive")).toBe("Google Drive");
  });
});
