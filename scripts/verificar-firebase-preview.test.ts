import { describe, expect, it, vi } from "vitest";
// @ts-expect-error módulo .mjs sem tipos
import { comRetentativas, verificarHosting } from "./verificar-firebase-preview.mjs";

describe("comRetentativas", () => {
  it("repete até a verificação passar", async () => {
    const op = vi.fn().mockRejectedValueOnce(new Error("404")).mockResolvedValue("ok");
    await expect(comRetentativas(op, { tentativas: 3, esperaMs: 0 })).resolves.toBe("ok");
    expect(op).toHaveBeenCalledTimes(2);
  });
  it("falha com o último erro ao esgotar as tentativas", async () => {
    const op = vi.fn().mockRejectedValue(new Error("404"));
    await expect(comRetentativas(op, { tentativas: 3, esperaMs: 0 })).rejects.toThrow("404");
    expect(op).toHaveBeenCalledTimes(3);
  });
});

describe("verificarHosting: X-Robots-Tag do app", () => {
  const resposta = (robots?: string) => async () =>
    new Response("<html></html>", {
      headers: { "content-type": "text/html", ...(robots ? { "x-robots-tag": robots } : {}) },
    });
  const app = { origem: "https://exemplo.web.app", alvo: "app" };

  it("reprova staging sem o header", async () => {
    await expect(verificarHosting({ ...app, noindex: true }, resposta())).rejects.toThrow("noindex ausente");
  });

  it("reprova produção com o header", async () => {
    await expect(verificarHosting({ ...app, noindex: false }, resposta("noindex, nofollow"))).rejects.toThrow(
      "noindex indevido"
    );
  });
});

describe("verificarHosting: Markdown da landing", () => {
  const html =
    '<h1>Pilar</h1><link rel="canonical" href="https://www.pilarsoft.com.br/" /><script src="/assets/a.js"></script>';
  const site = (vary: string) => async (url: URL, opcoes?: { headers?: Record<string, string> }) => {
    const perdida = url.pathname.includes("missing");
    const tipo = opcoes?.headers?.Accept === "text/markdown" ? "text/markdown" : "text/html";
    if (url.pathname === "/checkout")
      return new Response(null, {
        status: 307,
        headers: { location: `https://app.pilarsoft.com.br${url.pathname}${url.search}` },
      });
    const contentType =
      url.pathname.endsWith(".js") && !perdida
        ? "text/javascript"
        : url.pathname === "/sitemap.xml"
          ? "application/xml"
          : tipo;
    const corpo = perdida
      ? '<meta content="noindex, follow">'
      : url.pathname === "/sitemap.xml"
        ? "<loc>https://www.pilarsoft.com.br/engenharia</loc>"
        : html;
    return new Response(corpo, {
      status: perdida ? 404 : 200,
      headers: {
        "content-type": contentType,
        "cache-control": "no-cache, immutable",
        "content-security-policy": "x",
        "strict-transport-security": "x",
        vary,
      },
    });
  };
  const landing = { origem: "https://exemplo.web.app", alvo: "marketing", markdown: true };

  it("passa com Markdown negociado", async () => {
    await expect(verificarHosting(landing, site("Accept"))).resolves.toBeUndefined();
  });

  it("reprova sem Accept no Vary", async () => {
    await expect(verificarHosting(landing, site("Accept-Encoding"))).rejects.toThrow("Vary sem Accept");
  });
});
