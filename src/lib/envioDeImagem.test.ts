import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { problemaDaImagem } from "@/lib/envioDeImagem";
import { desenharLogo } from "@/lib/pdfMarca";

const arquivo = (type: string, bytes = 10) => new File([new Uint8Array(bytes)], "a", { type });

describe("problemaDaImagem", () => {
  it("SVG serve para o logo, não para a foto", () => {
    expect(problemaDaImagem(arquivo("image/svg+xml"), "logo")).toBeNull();
    expect(problemaDaImagem(arquivo("image/svg+xml"), "foto")?.titulo).toBe("Formato inválido");
  });
  it("recusa acima de 2MB", () => {
    expect(problemaDaImagem(arquivo("image/png", 2 * 1024 * 1024), "foto")).toBeNull();
    expect(problemaDaImagem(arquivo("image/png", 2 * 1024 * 1024 + 1), "foto")?.titulo).toBe("Arquivo muito grande");
  });
});

describe("desenharLogo", () => {
  const doc = (width: number, height: number) => ({
    getImageProperties: () => ({ width, height }),
    addImage: vi.fn(),
  });
  it("mantém a proporção e devolve onde o texto começa", () => {
    for (const [w, h] of [
      [400, 400],
      [1000, 200],
      [200, 1000],
    ]) {
      const d = doc(w, h);
      const x = desenharLogo(d as never, "data:x");
      const [, , , largura, altura] = d.addImage.mock.calls[0] as number[];
      expect(largura / altura).toBeCloseTo(w / h);
      expect(largura).toBeLessThanOrEqual(45);
      expect(altura).toBeLessThanOrEqual(18);
      expect(x).toBeCloseTo(14 + largura + 5);
    }
  });
  it("sem logo, ou com logo ilegível, o texto fica na margem", () => {
    expect(desenharLogo({} as never, undefined)).toBe(14);
    expect(desenharLogo({} as never, "data:x")).toBe(14);
  });
});
