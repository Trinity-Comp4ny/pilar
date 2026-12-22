import { describe, expect, it } from "vitest";
import { PRIVACY_VERSION } from "../../../../src/lib/legalVersions";
import pagina from "./Privacidade.tsx?raw";

// O cadastro grava PRIVACY_VERSION como a versão aceita: a página no ar tem de ser a mesma.
describe("Política de Privacidade", () => {
  it("a versão publicada é a que o app registra no aceite", () => {
    expect(pagina).toContain(`const VERSAO = "${PRIVACY_VERSION}";`);
  });
});
