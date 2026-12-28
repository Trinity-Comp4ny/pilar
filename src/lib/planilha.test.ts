import { describe, expect, it } from "vitest";
import { emCsv, lerPlanilha } from "./planilha";

const arquivo = (bytes: Uint8Array, nome: string) => {
  const f = new File([bytes as BlobPart], nome);
  // O jsdom não tem File.arrayBuffer.
  Object.defineProperty(f, "arrayBuffer", {
    value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  });
  return f;
};

describe("lerPlanilha", () => {
  it("CSV salvo pelo Excel brasileiro (Windows-1252) mantém os acentos", async () => {
    const bytes = Uint8Array.from("Projeto;Início\nSaguão;01/03/2026", (c) => c.charCodeAt(0));
    expect(await lerPlanilha(arquivo(bytes, "a.CSV"))).toEqual([
      ["Projeto", "Início"],
      ["Saguão", "01/03/2026"],
    ]);
  });

  it("CSV em UTF-8 com BOM", async () => {
    const bytes = new TextEncoder().encode("\uFEFFProjeto;Situação");
    expect(await lerPlanilha(arquivo(bytes, "a.csv"))).toEqual([["Projeto", "Situação"]]);
  });

  it("xlsx entrega as células da primeira aba", async () => {
    const XLSX = await import("xlsx");
    const livro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      livro,
      XLSX.utils.aoa_to_sheet([
        ["Projeto", "Valor"],
        ["Casa", 10.5],
      ]),
      "A"
    );
    const bytes = new Uint8Array(XLSX.write(livro, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
    expect(await lerPlanilha(arquivo(bytes, "a.xlsx"))).toEqual([
      ["Projeto", "Valor"],
      ["Casa", 10.5],
    ]);
  });
});

describe("emCsv", () => {
  it("separa por ponto e vírgula e não deixa texto virar fórmula no Excel", () => {
    const csv = emCsv([
      ["Obra", "Prazo"],
      ["Casa; anexo", 3],
      ["=SOMA(A1)", { numero: "-2,5" }],
    ]);
    const [cabecalho, comSeparador, formula] = csv.split("\n");
    expect(cabecalho).toBe("Obra;Prazo");
    expect(comSeparador).toBe('"Casa; anexo";3');
    expect(formula).not.toMatch(/^=/);
    expect(formula).toMatch(/;-2,5$/);
  });
});
