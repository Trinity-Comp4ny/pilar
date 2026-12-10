import { origemDaEntradaExterna } from "./entradas-externas.ts";

function verificar(atual: string, esperado: string) {
  if (atual !== esperado) throw new Error(`Esperava ${esperado}, recebeu ${atual}`);
}

Deno.test("convites usam a origem HTTPS configurada para o público e ambiente", () => {
  const values: Record<string, string> = {
    APP_URL: "https://staging.app.pilarsoft.com.br",
    CAMPO_ORIGIN: "https://staging.campo.pilarsoft.com.br/",
    PORTAL_ORIGIN: "https://staging.portal.pilarsoft.com.br",
    ALLOWED_ORIGINS: "https://staging.portal.pilarsoft.com.br, https://staging.campo.pilarsoft.com.br/",
  };
  const env = (key: string) => values[key];
  verificar(origemDaEntradaExterna("campo", env), "https://staging.campo.pilarsoft.com.br");
  verificar(origemDaEntradaExterna("portal", env), "https://staging.portal.pilarsoft.com.br");
});

Deno.test("mantém APP_URL enquanto a origem nova estiver ausente ou fora da allowlist", () => {
  const app = "https://staging.app.pilarsoft.com.br";
  const values: Record<string, string> = { APP_URL: app + "/", CAMPO_ORIGIN: "https://campo.pilarsoft.com.br" };
  const env = (key: string) => values[key];
  verificar(origemDaEntradaExterna("campo", env), app);
  verificar(origemDaEntradaExterna("portal", env), app);
});

Deno.test("a origem externa deve ser HTTPS sem caminho, credenciais ou query", () => {
  for (const origem of ["http://example.com", "https://example.com/path", "https://user@example.com", "https://example.com?q=1"]) {
    const values: Record<string, string> = { PORTAL_ORIGIN: origem, ALLOWED_ORIGINS: origem };
    const env = (key: string) => values[key];
    verificar(origemDaEntradaExterna("portal", env), "https://app.pilarsoft.com.br");
  }
});
