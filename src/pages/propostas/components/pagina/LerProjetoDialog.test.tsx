import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ abrir: vi.fn(), desenhar: vi.fn() }));
vi.mock("@/lib/pdfFolha", () => ({ abrirPdf: h.abrir, desenharFolha: h.desenhar }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { LerProjetoDialog } from "./LerProjetoDialog";
import type { AmbienteConferido } from "@/lib/ambientesDoCliente";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

/** Folha com uma linha de texto por item, de cima para baixo. */
const pdf = (...folhas: string[][]) => ({
  numPages: folhas.length,
  loadingTask: { destroy: vi.fn() },
  getPage: async (n: number) => ({
    getViewport: () => ({ width: 1000, height: 700, transform: [1, 0, 0, -1, 0, 700] }),
    getTextContent: async () => ({
      items: folhas[n - 1].map((str, i) => ({
        str,
        width: str.length * 5,
        transform: [10, 0, 0, 10, 100, 650 - i * 40],
      })),
    }),
  }),
});
const arquivo = (nome = "casa.pdf") => new File(["x"], nome, { type: "application/pdf" });

const onUsar = vi.fn();
const onFechar = vi.fn();
const abrir = (p: { gravados?: AmbienteConferido[]; areaAtual?: number } = {}) =>
  render(<LerProjetoDialog gravados={p.gravados ?? []} areaAtual={p.areaAtual} onFechar={onFechar} onUsar={onUsar} />);
const escolher = (...f: File[]) => fireEvent.change(screen.getByLabelText("PDF do projeto"), { target: { files: f } });
const usar = () => screen.getByRole("button", { name: "Usar na proposta" });

beforeEach(() => {
  vi.clearAllMocks();
  h.desenhar.mockImplementation(async () => Object.assign(document.createElement("canvas"), { width: 30, height: 20 }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
});

describe("Ler do projeto", () => {
  it("mostra os ambientes, soma e leva para a proposta só o conferido", async () => {
    h.abrir.mockResolvedValue(pdf(["SALA DE ESTAR 24,60 m²", "COZINHA 15,20 m²", "PISCINA 32,00 m²"]));
    abrir();
    expect(usar()).toBeDisabled();
    escolher(arquivo());
    await screen.findByDisplayValue("SALA DE ESTAR");
    expect(screen.getByText("39,80 m²")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Incluir PISCINA" })).not.toBeChecked();

    const area = screen.getByLabelText("Área de COZINHA, em m²");
    await userEvent.clear(area);
    expect(usar()).toBeDisabled();
    expect(screen.getByText(/Complete ou desmarque/)).toBeInTheDocument();
    await userEvent.type(area, "15,40");
    await userEvent.click(usar());
    expect(onUsar).toHaveBeenCalledWith(
      [
        { nome: "SALA DE ESTAR", area: 24.6, arquivo: "casa.pdf", folha: 1 },
        { nome: "COZINHA", area: 15.4, arquivo: "casa.pdf", folha: 1 },
      ],
      40
    );
  });

  it("com área já preenchida, só troca se a pessoa marcar", async () => {
    h.abrir.mockResolvedValue(pdf(["SALA DE ESTAR 24,60 m²"]));
    abrir({ areaAtual: 320 });
    escolher(arquivo());
    const troca = await screen.findByRole("checkbox", {
      name: /Trocar a área da proposta, de 320,00 m² para 24,60 m²/,
    });
    await userEvent.click(usar());
    expect(onUsar).toHaveBeenLastCalledWith(expect.any(Array), null);
    await userEvent.click(troca);
    await userEvent.click(usar());
    expect(onUsar).toHaveBeenLastCalledWith(expect.any(Array), 24.6);
  });

  it("deixa escolher a área construída escrita e avisa quando a soma passa dela", async () => {
    h.abrir.mockResolvedValue(pdf(["SALA DE ESTAR 24,60 m²", "SALA DE JANTAR 30,00 m²", "ÁREA CONSTRUÍDA 40,00 m²"]));
    abrir();
    escolher(arquivo());
    await userEvent.click(await screen.findByRole("radio", { name: /Área construída escrita/ }));
    expect(screen.getByText(/A soma passa da área construída/)).toBeInTheDocument();
    await userEvent.click(usar());
    expect(onUsar).toHaveBeenCalledWith(expect.any(Array), 40);
  });

  it("o ambiente e a folha se encontram nos dois sentidos, com zoom", async () => {
    h.abrir.mockResolvedValue(pdf(["PLANTA BAIXA DO TÉRREO DA CASA"], ["SALA DE ESTAR 24,60 m²"]));
    abrir();
    escolher(arquivo());
    const folha = await screen.findByRole("img", { name: "Folha 2 de casa.pdf" });
    expect(h.desenhar).toHaveBeenCalledWith(expect.anything(), 2);
    expect(screen.getByRole("button", { name: "Afastar" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Ver SALA DE ESTAR na folha" }));
    expect(folha.parentElement).toHaveStyle({ width: "400%" });
    await userEvent.click(screen.getByRole("button", { name: "Aproximar" }));
    expect(screen.getByRole("button", { name: "Aproximar" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Mostrar SALA DE ESTAR na lista" }));
    expect(screen.getByDisplayValue("SALA DE ESTAR").closest("li")).toHaveClass("bg-brand/15");
    await userEvent.click(screen.getByRole("button", { name: "Fechar a folha" }));
    expect(screen.getByDisplayValue("SALA DE ESTAR").closest("li")).not.toHaveClass("bg-brand/15");
  });

  it("folha que não desenha não derruba a lista", async () => {
    h.abrir.mockResolvedValue(pdf(["SALA DE ESTAR 24,60 m²"]));
    h.desenhar.mockRejectedValue(new Error("sem canvas"));
    abrir();
    escolher(arquivo());
    expect(await screen.findByText(/Não consegui desenhar esta folha/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("SALA DE ESTAR")).toBeInTheDocument();
  });

  it("PDF escaneado diz que não tem texto e deixa digitar", async () => {
    h.abrir.mockResolvedValue(pdf([]));
    abrir();
    escolher(arquivo("scan.pdf"));
    expect(await screen.findByText(/A folha 1 de scan.pdf não tem texto/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Digitar ambiente" }));
    await userEvent.type(screen.getByLabelText("Nome do ambiente"), "Copa");
    await userEvent.type(screen.getByLabelText("Área de Copa, em m²"), "9");
    await userEvent.click(usar());
    expect(onUsar).toHaveBeenCalledWith([{ nome: "Copa", area: 9, arquivo: null, folha: null }], 9);
  });

  it("PDF com texto e sem área escrita diz isso", async () => {
    h.abrir.mockResolvedValue(pdf(["PLANTA BAIXA DO PAVIMENTO TÉRREO"]));
    abrir();
    escolher(arquivo());
    expect(await screen.findByText(/Não achei ambiente com área escrita/)).toBeInTheDocument();
  });

  it("arquivo com senha, quebrado ou repetido avisa sem perder os outros", async () => {
    h.abrir
      .mockRejectedValueOnce(Object.assign(new Error("x"), { name: "PasswordException" }))
      .mockRejectedValueOnce(new Error("x"))
      .mockResolvedValueOnce(pdf(["SALA DE ESTAR 24,60 m²"]));
    abrir();
    escolher(arquivo("senha.pdf"), arquivo("ruim.pdf"), arquivo("casa.pdf"));
    await screen.findByDisplayValue("SALA DE ESTAR");
    const avisos = screen.getAllByRole("alert").map((a) => a.textContent);
    expect(avisos).toEqual([expect.stringContaining("tem senha"), "Não consegui abrir ruim.pdf."]);
    escolher(arquivo("casa.pdf"));
    expect(await screen.findByText("casa.pdf já foi lido.")).toBeInTheDocument();
    expect(screen.getAllByDisplayValue("SALA DE ESTAR")).toHaveLength(1);
  });

  it("caderno grande lê até o limite e diz quantas ficaram de fora", async () => {
    h.abrir.mockResolvedValue(pdf(...Array.from({ length: 42 }, (_, i) => [`SALA NÚMERO ${i} 20,00 m²`])));
    abrir();
    escolher(arquivo());
    expect(await screen.findByText(/li as 40 primeiras de 42 folhas/)).toBeInTheDocument();
    expect(screen.getAllByLabelText("Nome do ambiente")).toHaveLength(40);
  });

  it("reabre com o que foi conferido, e fechar solta o PDF", async () => {
    const doc = pdf(["COPA NOVA DA CASA 9,00 m²"]);
    h.abrir.mockResolvedValue(doc);
    const { unmount } = abrir({
      gravados: [{ nome: "Sala", area: 20, arquivo: "antigo.pdf", folha: 1 }],
      areaAtual: 20,
    });
    expect(screen.getByDisplayValue("Sala")).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).queryByText(/Trocar a área/)).toBeNull();
    escolher(arquivo());
    await screen.findByDisplayValue("COPA NOVA DA CASA");
    expect(screen.queryByDisplayValue("Sala")).toBeNull();
    unmount();
    await waitFor(() => expect(doc.loadingTask.destroy).toHaveBeenCalled());
  });
});
