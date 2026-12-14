import { describe, expect, it } from "vitest";
import { ambienteDaEntradaExterna, entradaExternaPorHost, urlDoLoginExterno } from "./entradasExternas";

describe("subdomínios do Campo e Portal", () => {
  it.each([
    ["campo.pilarsoft.com.br", "campo", "production"],
    ["portal.pilarsoft.com.br", "portal", "production"],
    ["staging.campo.pilarsoft.com.br", "campo", "staging"],
    ["staging.portal.pilarsoft.com.br", "portal", "staging"],
  ])("reconhece a entrada e o ambiente de %s", (host, entrada, ambiente) => {
    expect(entradaExternaPorHost(host)).toBe(entrada);
    expect(ambienteDaEntradaExterna(host)).toBe(ambiente);
  });

  it.each(["localhost", "app.pilarsoft.com.br", "pilar.web.app", "campo.pilarsoft.com.br.example"])(
    "preserva o roteamento padrão de %s",
    (host) => {
      expect(entradaExternaPorHost(host)).toBeNull();
      expect(ambienteDaEntradaExterna(host)).toBeNull();
    }
  );
});

describe("urlDoLoginExterno", () => {
  it.each([
    ["app.pilarsoft.com.br", "campo", "https://campo.pilarsoft.com.br/campo/login"],
    ["app.pilarsoft.com.br", "portal", "https://portal.pilarsoft.com.br/cliente/login"],
    ["staging.app.pilarsoft.com.br", "portal", "https://staging.portal.pilarsoft.com.br/cliente/login"],
    ["localhost", "campo", "/campo/login"],
  ] as const)("de %s para %s", (host, entrada, esperado) => {
    expect(urlDoLoginExterno(entrada, host)).toBe(esperado);
  });
});
