import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { lerExtrato } from "./lerExtrato";

const CSV = "Data;Histórico;Valor\n21/11/2026;ALUGUEL;-5.200,00\n22/11/2026;PIX;100,00\n";
const arquivo = (nome: string, conteudo: BlobPart) => new File([conteudo], nome);
const semPdf = vi.fn();

describe("lerExtrato", () => {
  it("lê CSV mantendo o sinal e identifica o arquivo pelo conteúdo, não pelo nome", async () => {
    const a = await lerExtrato(arquivo("a.csv", CSV), semPdf);
    const b = await lerExtrato(arquivo("outro.csv", CSV), semPdf);
    expect(a.linhas).toEqual([
      { data: "2026-11-21", descricao: "ALUGUEL", valorComSinal: -5200 },
      { data: "2026-11-22", descricao: "PIX", valorComSinal: 100 },
    ]);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(b.hash).toBe(a.hash);
  });

  it("lê OFX e planilha", async () => {
    const ofx =
      "<OFX><STMTRS><CURDEF>BRL<BANKTRANLIST><STMTTRN><DTPOSTED>20261121<TRNAMT>-89.00<MEMO>TARIFA</STMTTRN></BANKTRANLIST></STMTRS></OFX>";
    expect((await lerExtrato(arquivo("n.ofx", ofx), semPdf)).linhas[0].valorComSinal).toBe(-89);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Data", "Histórico", "Valor"],
        ["21/11/2026", "PIX", "50,00"],
      ]),
      "x"
    );
    const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    expect((await lerExtrato(arquivo("n.xlsx", bytes), semPdf)).linhas).toHaveLength(1);
  });

  it("PDF vai para a leitura própria", async () => {
    const lerPdf = vi
      .fn()
      .mockResolvedValue({ linhas: [{ data: "2026-11-21", descricao: "X", valorComSinal: 1 }], avisos: [] });
    expect((await lerExtrato(arquivo("n.pdf", "pdf"), lerPdf)).linhas).toHaveLength(1);
    expect(lerPdf).toHaveBeenCalledOnce();
  });

  it("recusa arquivo grande e arquivo sem movimentação", async () => {
    const grande = arquivo("n.csv", "x");
    Object.defineProperty(grande, "size", { value: 6 * 1024 * 1024 });
    await expect(lerExtrato(grande, semPdf)).rejects.toThrow("5 MB");
    await expect(lerExtrato(arquivo("n.csv", "a;b\nc;d\n"), semPdf)).rejects.toThrow("Nenhuma linha");
  });
});
