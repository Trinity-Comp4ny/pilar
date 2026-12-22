import { afterEach, describe, expect, it, vi } from "vitest";
import { ANEXO_MAX_BYTES, erroDoArquivo, palpiteTipo, prepararArquivo } from "./anexos";
import { faturaDaCompra } from "./faturaDaCompra";
import { format } from "date-fns";

const comprimirFoto = vi.fn();
vi.mock("@/lib/comprimirFoto", () => ({ comprimirFoto: (f: File) => comprimirFoto(f) }));

const arquivo = (nome: string, type: string, bytes = 100) => {
  const f = new File(["x"], nome, { type });
  Object.defineProperty(f, "size", { value: bytes });
  return f;
};

afterEach(() => vi.clearAllMocks());

describe("anexos", () => {
  it.each([
    ["Boleto_aluguel.pdf", false, "boleto"],
    ["NF-1234.pdf", true, "nota_fiscal"],
    ["nfse 88.pdf", true, "nota_fiscal"],
    ["comprovante_pix.jpg", false, "comprovante"],
    ["conforme.pdf", true, "comprovante"],
    ["IMG_2031.jpg", true, "comprovante"],
    ["IMG_2031.jpg", false, "nota_fiscal"],
  ])("palpite de %s (pago: %s) é %s", (nome, pago, tipo) => expect(palpiteTipo(nome, pago)).toBe(tipo));

  it("PDF acima de 10 MB é recusado; foto grande passa, porque é reduzida", () => {
    expect(erroDoArquivo(arquivo("a.pdf", "application/pdf", ANEXO_MAX_BYTES + 1))).toMatch(/10 MB/);
    expect(erroDoArquivo(arquivo("a.jpg", "image/jpeg", ANEXO_MAX_BYTES + 1))).toBeNull();
    expect(erroDoArquivo(arquivo("a.zip", "application/zip"))).toMatch(/não é foto nem PDF/);
    expect(erroDoArquivo(arquivo("a.pdf", "application/pdf", 0))).toMatch(/vazio/);
  });

  it("foto vai reduzida; sem suporte à redução, vai a original se o formato serve", async () => {
    const foto = arquivo("a.png", "image/png", 5000);
    comprimirFoto.mockResolvedValueOnce(new Blob(["m"], { type: "image/jpeg" }));
    expect(await prepararArquivo(foto)).toMatchObject({ mime: "image/jpeg", extensao: "jpg" });
    comprimirFoto.mockRejectedValue(new Error("sem suporte"));
    expect(await prepararArquivo(foto)).toMatchObject({ corpo: foto, extensao: "png" });
    await expect(prepararArquivo(arquivo("a.heic", "image/heic"))).rejects.toThrow(/JPG, PNG ou PDF/);
  });
});

// Mesmos casos de supabase/tests/faturas_ciclo.sql: a dica da tela não pode divergir do banco.
describe("faturaDaCompra", () => {
  it.each([
    ["2027-01-30", 10, 20, "2027-02-20"],
    ["2027-01-24", 25, 5, "2027-02-05"],
    ["2027-01-25", 25, 5, "2027-03-05"],
    ["2028-04-29", 31, 10, "2028-05-10"],
    ["2028-04-30", 31, 10, "2028-06-10"],
  ])("compra em %s, fecha %i, vence %i: fatura de %s", (compra, dia_fechamento, dia_vencimento, vence) => {
    const f = faturaDaCompra(new Date(`${compra}T12:00:00`), { dia_fechamento, dia_vencimento });
    expect(format(f!.vencimento, "yyyy-MM-dd")).toBe(vence);
  });
});
