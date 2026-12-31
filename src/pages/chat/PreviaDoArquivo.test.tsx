import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ abrir: vi.fn(), desenhar: vi.fn() }));
vi.mock("@/lib/pdfFolha", () => ({ abrirPdf: h.abrir, desenharFolha: h.desenhar }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { ArquivoChip } from "./ArquivoChip";
import { lembrarArquivo } from "./arquivos";
import type { TipoDeArquivo } from "./chatTipos";

const abrir = async (nome: string, tipo: TipoDeArquivo, partes: string | null) => {
  if (partes !== null) lembrarArquivo(nome, new File([partes], nome));
  render(<ArquivoChip arquivo={{ nome, tipo, detalhe: "Detalhe", chave: nome }} />);
  await userEvent.click(screen.getByRole("button", { name: `Ver ${nome}` }));
  await screen.findByRole("dialog", { name: nome });
};

const originais = { criar: URL.createObjectURL, soltar: URL.revokeObjectURL };
beforeEach(() => {
  vi.clearAllMocks();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  URL.createObjectURL = originais.criar;
  URL.revokeObjectURL = originais.soltar;
});

describe("prévia do arquivo", () => {
  it("planilha: mostra títulos e linhas, com número e data à brasileira", async () => {
    await abrir("gastos.csv", "planilha", "Data;Item;Valor\n2026-12-28;Papel;1\n");
    expect(await screen.findByText("Papel")).toBeInTheDocument();
    expect(screen.getByText("28/12/2026")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Valor" })).toBeInTheDocument();
  });

  it("planilha longa: diz quantas linhas está mostrando", async () => {
    await abrir("longa.csv", "planilha", `Item\n${Array.from({ length: 250 }, (_, i) => `i${i}`).join("\n")}`);
    expect(await screen.findByText("Mostrando 200 de 250 linhas.")).toBeInTheDocument();
  });

  it("imagem: mostra a foto, solta a memória ao fechar e avisa quando não abre", async () => {
    await abrir("foto.jpg", "imagem", "x");
    const img = await screen.findByRole("img", { name: "foto.jpg" });
    expect(img).toHaveAttribute("src", "blob:1");
    fireEvent.error(img);
    expect(screen.getByText(/Não deu para mostrar/)).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1");
  });

  it("PDF: uma imagem por página, até o limite", async () => {
    const destroy = vi.fn();
    h.abrir.mockResolvedValue({ numPages: 40, destroy });
    h.desenhar.mockImplementation(async () => ({ toBlob: (ok: (b: Blob) => void) => ok(new Blob(["x"])) }));
    await abrir("contrato.pdf", "pdf", "x");
    expect(await screen.findByRole("img", { name: "Página 30 de contrato.pdf" })).toBeInTheDocument();
    expect(screen.getByText("Mostrando 30 de 40 páginas.")).toBeInTheDocument();
    expect(h.desenhar).toHaveBeenCalledTimes(30);
    expect(destroy).toHaveBeenCalled();
  });

  it("PDF que não abre: avisa em vez de ficar carregando", async () => {
    h.abrir.mockRejectedValue(new Error("senha"));
    await abrir("trancado.pdf", "pdf", "x");
    expect(await screen.findByText(/Não deu para mostrar/)).toBeInTheDocument();
  });

  it("página recarregada: pede o arquivo de novo", async () => {
    await abrir("velho.pdf", "pdf", null);
    expect(screen.getByText("O arquivo não fica guardado na conversa. Mande de novo para ver.")).toBeInTheDocument();
  });

  it("na caixa, abre o arquivo ainda não enviado e o X só tira", async () => {
    const tirar = vi.fn();
    const dados = { nome: "novo.csv", tipo: "planilha" as const, detalhe: "Planilha" };
    render(<ArquivoChip arquivo={dados} conteudo={new File(["Item\nTinta"], "novo.csv")} onTirar={tirar} />);
    await userEvent.click(screen.getByRole("button", { name: "Tirar arquivo" }));
    expect(tirar).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ver novo.csv" }));
    expect(await screen.findByText("Tinta")).toBeInTheDocument();
  });
});
