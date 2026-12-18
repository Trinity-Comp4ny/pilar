import { describe, expect, it } from "vitest";
import { ofxParaLinhas } from "./importFinanceiroOfx";
import { linhaParaCandidato } from "./importFinanceiro";

const trn = (date = "20261215120000.000[-3:BRT]", amount = "-42.50", id = "a", memo = "Material &amp; obra") =>
  `<STMTTRN><DTPOSTED>${date}<TRNAMT>${amount}<FITID>${id}<MEMO>${memo}</STMTTRN>`;
const document = (transactions: string, currency = "BRL") =>
  `<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>${currency}<BANKTRANLIST>${transactions}</BANKTRANLIST><LEDGERBAL><BALAMT>99999</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
const parse = (text: string) => ofxParaLinhas(new TextEncoder().encode(text).buffer);

describe("OFX bank statements", () => {
  it("parses SGML, preserves the civil date and signed amounts, ignores balances", () => {
    const { linhas, avisos } = parse(document(trn() + trn("20261216", "+1000.00", "b", "PIX")));
    expect(avisos).toEqual([]);
    expect(linhas).toEqual([
      { data: "2026-12-15", descricao: "Material & obra", valorComSinal: -42.5 },
      { data: "2026-12-16", descricao: "PIX", valorComSinal: 1000 },
    ]);
    expect(linhas.map(linhaParaCandidato).map((x) => x.tipo)).toEqual(["despesa", "receita"]);
  });
  it("accepts XML and name fallback", () => {
    const xml = "<STMTTRN><DTPOSTED>20260228</DTPOSTED><TRNAMT>10</TRNAMT><NAME>Recebimento</NAME></STMTTRN>";
    expect(parse(document(xml).replace("<CURDEF>BRL", "<CURDEF>BRL</CURDEF>")).linhas[0].descricao).toBe("Recebimento");
  });
  it("decodes legacy bank encoding", () => {
    const text = "OFXHEADER:100\nCHARSET:1252\n" + document(trn("20261215", "10", "a", "Serviço"));
    expect(ofxParaLinhas(Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer).linhas[0].descricao).toBe("Serviço");
  });
  it("reports invalid dates, amounts and blank descriptions without importing them", () => {
    const result = parse(
      document(trn("20260230") + trn("20261215", "1.001") + trn("20261215", "0") + trn("20261215", "10", "b", ""))
    );
    expect(result.linhas).toHaveLength(0);
    expect(result.avisos).toHaveLength(4);
  });
  it("skips repeated FITIDs and rejects conflicting entries", () => {
    expect(parse(document(trn() + trn())).linhas).toHaveLength(1);
    expect(() => parse(document(trn() + trn("20261215", "15")))).toThrow(/conflitantes/);
  });
  it("rejects foreign, multiple-account, card and malformed statements", () => {
    expect(() => parse(document(trn(), "USD"))).toThrow(/BRL/);
    expect(() => parse("<OFX><STMTRS></STMTRS><STMTRS></STMTRS></OFX>")).toThrow(/única/);
    expect(() => parse("<OFX><CCSTMTRS></CCSTMTRS></OFX>")).toThrow(/cartão/);
    expect(() => parse(document("<STMTTRN>"))).toThrow(/incompletas/);
    expect(() => parse("<!DOCTYPE OFX>" + document(trn()))).toThrow(/inválido/);
    expect(() => parse("data,valor")).toThrow(/inválido/);
  });
  it("limits file size and transaction count", () => {
    expect(() => ofxParaLinhas(new ArrayBuffer(5 * 1024 * 1024 + 1))).toThrow(/5 MB/);
    expect(() => parse(document(trn().repeat(1001)))).toThrow(/1.000/);
  });
});
