import { describe, expect, it } from "vitest";
import { PRIVACY_VERSION } from "../../../../src/lib/legalVersions";
import pagina from "./Privacidade.tsx?raw";

/**
 * O site sai antes do app (DECISOES 2026-12-10), e a 2.2 descreve uma opção que o app em
 * produção ainda não tem. No release do app com a 2.2, republicar o texto (commit 7ca78e0d)
 * e trocar para `null`: aí a página volta a ter de ser igual à do app.
 */
const SITE_ESPERANDO_O_APP: { site: string; app: string } | null = { site: "2.1", app: "2.2" };

describe("Política de Privacidade", () => {
  it("a versão publicada é a do app em produção", () => {
    if (SITE_ESPERANDO_O_APP) expect(PRIVACY_VERSION).toBe(SITE_ESPERANDO_O_APP.app);
    expect(pagina).toContain(`const VERSAO = "${SITE_ESPERANDO_O_APP?.site ?? PRIVACY_VERSION}";`);
  });
});

// A verificação do app no Google (docs/operations/GOOGLE_VERIFICACAO.md) depende destes trechos.
describe("Política de Privacidade: dados do Google", () => {
  it("explica a Agenda e o Drive e declara o uso limitado", () => {
    expect(pagina).toContain('titulo="4. Google Agenda e Google Drive"');
    expect(pagina).toContain("Google API Services User Data Policy");
    expect(pagina).toContain("Limited Use");
    expect(pagina).toContain("myaccount.google.com/connections");
  });
});
