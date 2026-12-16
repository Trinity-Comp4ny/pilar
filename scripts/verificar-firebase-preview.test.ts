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
