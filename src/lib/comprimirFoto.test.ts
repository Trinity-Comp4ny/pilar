import { afterEach, describe, expect, it, vi } from "vitest";
import { comprimirFoto } from "./comprimirFoto";

describe("comprimirFoto", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("pinta o fundo de branco antes de desenhar, para o PNG transparente não sair preto", async () => {
    const passos: string[] = [];
    const ctx = {
      fillStyle: "",
      fillRect: () => passos.push(`fundo ${ctx.fillStyle}`),
      drawImage: () => passos.push("imagem"),
    };
    vi.stubGlobal("createImageBitmap", async () => ({ width: 800, height: 600 }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((pronto) => pronto(new Blob(["x"])));

    await comprimirFoto(new File(["x"], "recibo.png", { type: "image/png" }));

    expect(passos).toEqual(["fundo #ffffff", "imagem"]);
  });
});
