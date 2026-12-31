import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Celula } from "@/lib/planilha";
import type { ArquivoDaMensagem, TipoDeArquivo } from "./chatTipos";

const h = vi.hoisted(() => ({ invoke: vi.fn(), pdf: vi.fn(), abas: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: h.invoke } } }));
vi.mock("@/lib/pdfText", () => ({ extrairTextoPdf: h.pdf }));
vi.mock("@/lib/documentoParaIa", () => ({
  documentoParaIa: async () => ({ mime_type: "image/jpeg", arquivo_base64: "eA==" }),
}));
vi.mock("@/lib/planilha", async (original) => ({ ...(await original<object>()), lerAbas: h.abas }));

import { lembrarArquivo } from "./arquivos";
import { ArquivoIlegivel, conteudosDaConversa, emTabela } from "./conteudo";

let n = 0;
/** Arquivo já na conversa, com o conteúdo na memória da aba. */
function mandado(nome: string, tipo: TipoDeArquivo, mime = ""): ArquivoDaMensagem {
  const chave = `k${++n}`;
  lembrarArquivo(chave, new File(["x"], nome, { type: mime }));
  return { nome, tipo, detalhe: "", chave };
}
const ler = (arquivos: ArquivoDaMensagem[], atual?: ArquivoDaMensagem, signal = new AbortController().signal) =>
  conteudosDaConversa(arquivos, atual, signal, vi.fn());

beforeEach(() => vi.clearAllMocks());

describe("emTabela", () => {
  it("acha os títulos abaixo do cabeçalho do banco e escreve a data sem deslocar o dia", () => {
    const linhas: Celula[][] = [
      ["Conta 123", "", ""],
      ["Data", "Descrição", "Valor"],
      [new Date(2026, 11, 28), "Papel", -389],
      ["", "", ""],
      [new Date(2026, 11, 29), "Projeto", 4200],
    ];
    expect(emTabela("e.xlsx", linhas)).toEqual({
      formato: "tabela",
      nome: "e.xlsx",
      colunas: ["Data", "Descrição", "Valor"],
      linhas: [
        ["2026-12-28", "Papel", -389],
        ["2026-12-29", "Projeto", 4200],
      ],
      total_linhas: 2,
    });
  });

  it("coluna sem título ou repetida ganha nome próprio", () => {
    expect(
      emTabela("a", [
        ["Nome", "", "Nome"],
        ["Ana", "x", "b"],
        ["Beto", "y", "c"],
      ])
    ).toMatchObject({
      colunas: ["Nome", "Coluna 2", "Nome (2)"],
    });
  });

  it("planilha enorme vai cortada, com o total de verdade", () => {
    const t = emTabela("g", [["A"], ...Array.from({ length: 5000 }, (_, i) => [`v${i}`])]);
    expect(t).toMatchObject({ total_linhas: 5000 });
    expect(t.formato === "tabela" && t.linhas.length).toBe(2000);
  });
});

describe("conteudosDaConversa", () => {
  it("PDF com texto não gasta crédito, e a segunda pergunta não abre de novo", async () => {
    h.pdf.mockResolvedValue("Contrato de projeto executivo. ".repeat(10));
    const a = mandado("c.pdf", "pdf", "application/pdf");
    const [c] = await ler([a], a);
    expect(c).toMatchObject({ formato: "texto", nome: "c.pdf", texto: expect.stringContaining("Contrato") });
    await ler([a]);
    expect(h.pdf).toHaveBeenCalledOnce();
    expect(h.invoke).not.toHaveBeenCalled();
  });

  it("PDF escaneado e foto são transcritos", async () => {
    h.pdf.mockResolvedValue(" ");
    h.invoke.mockResolvedValue({ data: { texto: "Recibo 10", cortado: true }, error: null });
    const pdf = mandado("s.pdf", "pdf", "application/pdf");
    const foto = mandado("f.jpg", "imagem", "image/jpeg");
    expect(await ler([pdf, foto])).toEqual([
      { formato: "texto", nome: "s.pdf", texto: "Recibo 10", cortado: true },
      { formato: "texto", nome: "f.jpg", texto: "Recibo 10", cortado: true },
    ]);
    expect(h.invoke).toHaveBeenCalledWith("arquivo-ler", {
      body: expect.objectContaining({ mime_type: "image/jpeg" }),
    });
  });

  it("cada aba com dados vira uma tabela, e as que ficaram de fora são ditas", async () => {
    const aba = (nome: string) => ({ nome, linhas: [["Item"], ["a"]] });
    h.abas.mockResolvedValue([aba("A"), { nome: "Vazia", linhas: [[""]] }, ...["B", "C", "D", "E"].map(aba)]);
    const lidos = await ler([mandado("o.xlsx", "planilha")]);
    expect(lidos.map((l) => l.nome)).toEqual([
      "o.xlsx (aba A)",
      "o.xlsx (aba B)",
      "o.xlsx (aba C)",
      "o.xlsx (aba D)",
      "o.xlsx",
    ]);
    expect(lidos[4]).toMatchObject({ formato: "ausente", motivo: expect.stringContaining("Ficaram de fora: E") });
  });

  it("página recarregada: vai só o nome", async () => {
    const semArquivo: ArquivoDaMensagem = { nome: "velho.pdf", tipo: "pdf", detalhe: "" };
    expect(await ler([semArquivo, { ...semArquivo, chave: "sumiu" }])).toEqual([
      { formato: "ausente", nome: "velho.pdf" },
      { formato: "ausente", nome: "velho.pdf" },
    ]);
  });

  it("o arquivo desta pergunta tem que abrir; um antigo que falhe não a impede, e é tentado de novo", async () => {
    h.abas.mockRejectedValue(new Error("x"));
    const a = mandado("r.xlsx", "planilha");
    await expect(ler([a], a)).rejects.toThrow(ArquivoIlegivel);
    await expect(ler([a], a)).rejects.toThrow("Use .xlsx, .xls ou .csv.");
    expect(await ler([a])).toEqual([{ formato: "ausente", nome: "r.xlsx" }]);
    expect(h.abas).toHaveBeenCalledTimes(3);
  });

  it("vão os três últimos, e parar interrompe a leitura", async () => {
    h.abas.mockResolvedValue([{ nome: "", linhas: [["Item"], ["a"]] }]);
    const quatro = [1, 2, 3, 4].map((i) => mandado(`${i}.csv`, "planilha"));
    expect((await ler(quatro)).map((l) => l.nome)).toEqual(["2.csv", "3.csv", "4.csv"]);
    h.abas.mockReturnValue(new Promise(() => undefined));
    const c = new AbortController();
    const espera = ler([mandado("p.csv", "planilha")], undefined, c.signal);
    c.abort();
    await expect(espera).rejects.toMatchObject({ name: "AbortError" });
  });
});
