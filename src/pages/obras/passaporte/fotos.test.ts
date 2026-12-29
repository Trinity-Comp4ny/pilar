import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { carregarFotos } from "./fotos";

const assinar = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ createSignedUrls: assinar }) } },
}));

const drawImage = vi.fn();

describe("carregarFotos", () => {
  beforeEach(() => {
    drawImage.mockClear();
    assinar.mockImplementation(async (paths: string[]) => ({
      data: paths.map((path) => ({ path, signedUrl: path === "sumiu.jpg" ? "" : `https://x/${path}` })),
      error: null,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({ ok: !url.includes("quebrada"), blob: async () => new Blob() }))
    );
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 2200, height: 1100, close: vi.fn() }))
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,x");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reduz a foto inteira e corta só a da capa", async () => {
    const { fotos, capa } = await carregarFotos(["1.jpg", "1.jpg", "2.jpg"], "1.jpg");
    expect([...fotos.keys()]).toEqual(["1.jpg", "2.jpg"]);
    expect(fotos.get("1.jpg")).toEqual({ dataUrl: "data:image/jpeg;base64,x", largura: 1100, altura: 550 });
    expect(capa!.largura / capa!.altura).toBeCloseTo(182 / 86, 1);
    expect(drawImage).toHaveBeenCalledTimes(3);
  });

  it("sem foto não chama o servidor", async () => {
    expect(await carregarFotos([], null)).toEqual({ fotos: new Map(), capa: null });
    expect(assinar).not.toHaveBeenCalled();
  });

  it.each(["sumiu.jpg", "quebrada.jpg"])("falha quando %s não abre", async (path) => {
    await expect(carregarFotos(["1.jpg", path], null)).rejects.toThrow("Foto não abriu");
  });

  it("repassa o erro do servidor", async () => {
    assinar.mockResolvedValueOnce({ data: null, error: new Error("fora do ar") });
    await expect(carregarFotos(["1.jpg"], null)).rejects.toThrow("fora do ar");
  });
});
