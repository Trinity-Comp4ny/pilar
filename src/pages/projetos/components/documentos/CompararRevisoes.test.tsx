import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Documento } from "@/pages/projetos/lib/documentos";

const h = vi.hoisted(() => ({ ler: vi.fn(), abrir: vi.fn(), desenhar: vi.fn(), apontar: vi.fn() }));
vi.mock("@/lib/googleDrive", () => ({ lerArquivoDoDrive: h.ler }));
vi.mock("@/pages/projetos/lib/pdfFolha", () => ({ abrirPdf: h.abrir, desenharFolha: h.desenhar }));
vi.mock("../coordenacao/ApontamentoDialog", () => ({
  ApontamentoDialog: (p: { inicial: unknown; onSalvo: (t: string) => void; onFechar: () => void }) => {
    h.apontar(p.inicial);
    return (
      <button
        onClick={() => {
          p.onSalvo("Título final");
          p.onFechar();
        }}
      >
        gravar
      </button>
    );
  },
}));

import { CompararRevisoes } from "./CompararRevisoes";

const versao = (revisao: string, url: string, situacao = "substituida") => ({ id: revisao, revisao, url, situacao });
const drive = (id: string) => `https://drive.google.com/file/d/${id}/view`;
const documento = (...versoes: ReturnType<typeof versao>[]) =>
  ({
    id: "d",
    codigo: "ARQ-01",
    titulo: "Térreo",
    disciplina_id: "arq",
    documento_versoes: versoes,
  }) as unknown as Documento;
const doDrive = documento(versao("R02", drive("novo"), "liberada"), versao("R01", drive("velho")));

const folhaDe = (tinta: number, width = 4, height = 2) => {
  const c = document.createElement("canvas");
  Object.assign(c, { width, height });
  c.dataset.tinta = String(tinta);
  return c;
};
const pdf = (nome: string, numPages = 1) => ({ nome, numPages, fingerprints: [nome], destroy: vi.fn() });

const montar = (d = doDrive, canEdit = true) => {
  const onVoltar = vi.fn();
  render(
    <CompararRevisoes
      projetoId="p"
      documento={d}
      disciplinas={[{ id: "arq", nome: "Arquitetura" }]}
      pessoas={[]}
      canEdit={canEdit}
      onVoltar={onVoltar}
    />
  );
  return onVoltar;
};

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal("ImageData", class {});
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    const luz = Number(this.dataset.tinta ?? 255);
    return {
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      putImageData: vi.fn(),
      getImageData: (_x: number, _y: number, w: number, a: number) => ({
        data: Uint8ClampedArray.from({ length: w * a * 4 }, (_, i) => (i % 4 === 3 ? 255 : luz)),
      }),
    };
  } as never;
  h.ler.mockImplementation(async (id: string) => new Blob([id]));
  h.abrir.mockImplementation(async (b: Blob) => pdf(b instanceof File ? b.name : `drive${b.size}`));
  h.desenhar.mockImplementation(async (p: { nome: string }) => folhaDe(p.nome === "drive4" ? 0 : 255));
});

describe("CompararRevisoes", () => {
  it("lê as duas versões do Drive e sobrepõe", async () => {
    montar();
    expect(await screen.findByRole("img", { name: "Folha 1, R01 e R02 sobrepostas" })).toBeInTheDocument();
    expect(h.ler.mock.calls.map(([id]) => id).sort()).toEqual(["novo", "velho"]);
    expect(screen.getByText("Só na R01 (saiu)")).toBeInTheDocument();
    expect(screen.queryByText(/é igual nas duas/)).not.toBeInTheDocument();
  });

  it("avisa quando o desenho é o mesmo", async () => {
    h.desenhar.mockImplementation(async () => folhaDe(0));
    montar();
    expect(await screen.findByText("O desenho desta folha é igual nas duas versões.")).toBeInTheDocument();
  });

  it("fora do Drive, pede o PDF e usa o arquivo escolhido", async () => {
    montar(documento(versao("R02", drive("novo"), "liberada"), versao("R01", "https://www.exemplo.com/a")));
    expect(await screen.findByText(/está em exemplo.com/)).toBeInTheDocument();
    h.abrir.mockRejectedValueOnce(new Error("senha"));
    await userEvent.upload(
      screen.getByLabelText("PDF da R01"),
      new File(["x"], "ruim.pdf", { type: "application/pdf" })
    );
    expect(await screen.findByText(/Confira se é um PDF sem senha/)).toBeInTheDocument();
    await userEvent.upload(
      screen.getByLabelText("PDF da R01"),
      new File(["x"], "bom.pdf", { type: "application/pdf" })
    );
    expect(await screen.findByRole("img", { name: /sobrepostas/ })).toBeInTheDocument();
  });

  it("explica quando o Drive não entrega o arquivo", async () => {
    h.ler.mockImplementation(async (id: string) => {
      if (id === "velho") return null;
      throw new Error("x");
    });
    montar();
    expect(await screen.findByText(/Este arquivo do Google não é um PDF/)).toBeInTheDocument();
    expect(await screen.findByText("Escolha o PDF da R02")).toBeInTheDocument();
  });

  it("folhas de formatos diferentes ficam lado a lado", async () => {
    h.desenhar.mockImplementation(async (p: { nome: string }) => (p.nome === "drive4" ? folhaDe(0) : folhaDe(0, 2, 4)));
    montar();
    expect(await screen.findByText(/formatos diferentes/)).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Sobrepor" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /Folha 1/ })).toHaveLength(2);
  });

  it("ajusta a folha antiga quando só a escala muda e avisa a folha que falta", async () => {
    h.desenhar.mockImplementation(async (p: { nome: string }, _n: number, t?: { width: number; height: number }) =>
      t || p.nome === "drive4" ? folhaDe(0) : folhaDe(0, 8, 4)
    );
    h.abrir.mockImplementation(async (b: Blob) => pdf(`drive${b.size}`, b.size === 4 ? 2 : 1));
    montar();
    await screen.findByRole("img", { name: /sobrepostas/ });
    expect(h.desenhar).toHaveBeenCalledWith(expect.objectContaining({ nome: "drive5" }), 1, { width: 4, height: 2 });
    await userEvent.click(screen.getByRole("combobox", { name: "Folha" }));
    await userEvent.click(await screen.findByRole("option", { name: "Folha 2 de 2" }));
    expect(await screen.findByText("Esta versão não tem a folha 2.")).toBeInTheDocument();
  });

  it("avisa quando a folha não desenha", async () => {
    h.desenhar.mockRejectedValue(new Error("x"));
    montar();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para desenhar esta folha");
  });

  it("a marca vira apontamento com a evidência preenchida", async () => {
    montar();
    await userEvent.click(await screen.findByRole("button", { name: /Marcar mudança/ }));
    fireEvent.click(screen.getByRole("button", { name: /Marcar mudança/ }), { detail: 0 });
    await userEvent.type(screen.getByLabelText("O que mudou na marca 1"), "Parede andou");
    await userEvent.click(screen.getByRole("button", { name: "Tirar a marca 2" }));
    await userEvent.click(screen.getByRole("button", { name: "Criar apontamento" }));
    expect(h.apontar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: "Parede andou",
        documento_versao_id: "R02",
        disciplinas: ["arq"],
        evidencia: expect.stringMatching(/^ARQ-01, R01 comparada com R02, folha 1, /),
      })
    );
    await userEvent.click(screen.getByText("gravar"));
    expect(screen.getByText("Título final")).toHaveTextContent("Apontamento criado.");
    expect(screen.queryByText(/some ao sair/)).not.toBeInTheDocument();
  });

  it("aumenta, troca para lado a lado com rolagem junta e volta", async () => {
    const onVoltar = montar();
    await screen.findByRole("img", { name: /sobrepostas/ });
    await userEvent.click(screen.getByRole("button", { name: "Aumentar" }));
    expect(screen.getByText("150%")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Diminuir" }));
    expect(screen.getByRole("button", { name: "Diminuir" })).toBeDisabled();
    await userEvent.click(screen.getByText("Lado a lado"));
    const [a, b] = screen
      .getAllByRole("figure")
      .map((f) => within(f).getByRole("img").parentElement?.parentElement as HTMLElement);
    a.scrollTop = 40;
    a.scrollLeft = 30;
    fireEvent.scroll(a);
    expect([b.scrollTop, b.scrollLeft]).toEqual([40, 30]);
    await userEvent.click(screen.getByRole("button", { name: "Documentos" }));
    expect(onVoltar).toHaveBeenCalled();
  });

  it("trocar a versão limpa as marcas", async () => {
    montar(
      documento(
        versao("R03", drive("maisnovo"), "liberada"),
        versao("R02", drive("novo")),
        versao("R01", drive("velho"))
      )
    );
    await userEvent.click(await screen.findByRole("button", { name: /Marcar mudança/ }));
    await userEvent.click(screen.getByRole("combobox", { name: "Versão de antes" }));
    await userEvent.click(await screen.findByRole("option", { name: "R01" }));
    await waitFor(() => expect(screen.queryByLabelText("O que mudou na marca 1")).not.toBeInTheDocument());
    expect(await screen.findByRole("img", { name: "Folha 1, R01 e R03 sobrepostas" })).toBeInTheDocument();
  });

  it("quem só vê não marca", async () => {
    montar(doDrive, false);
    await screen.findByRole("img", { name: /sobrepostas/ });
    expect(screen.queryByRole("button", { name: /Marcar mudança/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Mudanças marcadas")).not.toBeInTheDocument();
  });
});
