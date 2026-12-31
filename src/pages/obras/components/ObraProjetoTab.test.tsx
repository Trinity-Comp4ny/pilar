import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { ObraProjetoTab } from "./ObraProjetoTab";
import "./PlantaViewer"; // a aba carrega sob demanda; aqui já fica pronto
import { conteudoRecusado, recusaDoArquivo, TAMANHO_MAXIMO } from "@/pages/obras/hooks/useObraProjetoArquivos";

const estado = vi.hoisted(() => ({
  arquivos: [] as unknown[],
  isError: false,
  etapas: [] as unknown[],
  enviar: vi.fn(),
  remover: vi.fn(),
  planta: null as unknown,
  renomear: vi.fn(),
  marcar: vi.fn(),
}));

const permissoes = vi.hoisted(() => ({ isUltraAdmin: false }));
vi.mock("@/pages/obras/hooks/useNomesDosAmbientes", () => ({
  useNomesDosAmbientes: () => ({ data: [] }),
  useRenomearAmbiente: () => ({ mutateAsync: estado.renomear }),
  useMarcarEtapa: () => ({ mutateAsync: estado.marcar }),
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => permissoes }));
vi.mock("@/pages/obras/hooks/usePlantaDaObra", () => ({
  usePlantaDaObra: () => ({ data: estado.planta }),
}));

vi.mock("@/pages/obras/hooks/useObraProjetoArquivos", async (original) => ({
  ...(await original<object>()),
  useObraProjetoArquivos: () => ({
    data: estado.arquivos,
    isLoading: false,
    isError: estado.isError,
    refetch: vi.fn(),
  }),
  dispararLeitura: vi.fn(),
  useLeiturasDoMes: () => ({ data: 1 }),
  useEnviarArquivo: () => ({ mutateAsync: estado.enviar, isPending: false }),
  useObraProjetoEtapas: () => ({ data: estado.etapas }),
  useRemoverArquivo: () => ({ mutateAsync: estado.remover, isPending: false }),
}));

const tela = (canEdit = true) => render(<ObraProjetoTab obraId="o1" empresaId="e1" canEdit={canEdit} />);
const linha = {
  id: "a1",
  nome: "terreo.dwg",
  formato: "dwg",
  tamanho_bytes: 2_000_000,
  created_at: "2026-12-07T12:00:00Z",
  status: "revisar",
  detalhe: null,
  caminho: "e1/o1/x.dwg",
  disciplina: "arquitetura",
};
const campo = (nome = "Projeto arquitetônico") => screen.getByLabelText(`Arquivo: ${nome}`);

describe("ObraProjetoTab", () => {
  beforeEach(() => {
    permissoes.isUltraAdmin = false;
    estado.arquivos = [];
    estado.isError = false;
    estado.planta = null;
    estado.enviar.mockReset().mockResolvedValue(undefined);
    estado.remover.mockReset().mockResolvedValue(undefined);
  });

  it("empresa de Ultra Admin não mostra limite de leituras", () => {
    permissoes.isUltraAdmin = true;
    tela();
    expect(screen.getByText("1 leitura neste mês, sem limite")).toBeInTheDocument();
  });

  it("pede o arquitetônico primeiro e recusa o que não é DWG ou IFC", async () => {
    tela();
    expect(screen.getByText("Comece por aqui")).toBeInTheDocument();
    expect(screen.getAllByText("Depois do arquitetônico")).toHaveLength(4);
    expect(screen.getByText("1 de 5 leituras usadas neste mês")).toBeInTheDocument();
    fireEvent.change(campo(), {
      target: {
        files: [new File(["x"], "foto.png"), new File(["ISO-10303-21;\nDATA;\nEND-ISO-10303-21;"], "casa.IFC")],
      },
    });
    await waitFor(() => expect(estado.enviar).toHaveBeenCalledTimes(1));
    expect(estado.enviar).toHaveBeenCalledWith(expect.objectContaining({ disciplina: "arquitetura" }));
  });

  it("mostra o status e remove só depois de confirmar", async () => {
    estado.arquivos = [linha];
    tela();
    expect(screen.getByText("Revisar")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remover terreo.dwg" }));
    expect(estado.remover).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(estado.remover).toHaveBeenCalledWith(linha));
  });

  it("sem permissão de edição não envia nem remove", () => {
    estado.arquivos = [linha];
    tela(false);
    expect(screen.queryByLabelText(/^Arquivo:/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remover/ })).not.toBeInTheDocument();
  });

  it("mostra o erro de carga", () => {
    estado.isError = true;
    tela();
    expect(screen.getByText("Não foi possível carregar os arquivos")).toBeInTheDocument();
  });

  it("solta arquivos, recusa repetido e avisa quando o envio ou a remoção falham", async () => {
    estado.arquivos = [{ ...linha, tamanho_bytes: 6 }];
    estado.enviar.mockRejectedValue(new Error("rede"));
    estado.remover.mockRejectedValue(new Error("rede"));
    tela();
    const area = screen.getByText("Projeto arquitetônico");
    const dataTransfer = {
      types: ["Files"],
      files: [new File(["AC1032"], "terreo.dwg"), new File(["AC1032"], "novo-ARQ.dwg")],
    };
    fireEvent.dragOver(area, { dataTransfer });
    fireEvent.dragLeave(area);
    fireEvent.drop(area, { dataTransfer });
    await waitFor(() => expect(estado.enviar).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Remover terreo.dwg" }));
    fireEvent.click(screen.getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(estado.remover).toHaveBeenCalled());
  });

  it("acompanha a leitura ao vivo e fecha sem interromper", () => {
    estado.arquivos = [{ ...linha, status: "lendo" }];
    estado.etapas = [{ id: "e", texto: "Arquitetura lida", detalhe: "2 pavimentos", estado: "alerta" }];
    tela();
    fireEvent.click(screen.getByRole("button", { name: "Acompanhar a leitura" }));
    expect(screen.getByText("Arquitetura lida")).toBeInTheDocument();
    expect(screen.getByText("Aguardando a leitura")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continuar em segundo plano" }));
    expect(screen.queryByText("Arquitetura lida")).not.toBeInTheDocument();
  });

  it("envia com a disciplina do campo, mesmo que o nome sugira outra", async () => {
    estado.arquivos = [linha];
    tela();
    fireEvent.change(campo("Hidráulico"), { target: { files: [new File(["AC1032"], "casa-ELÉTRICO.dwg")] } });
    await waitFor(() =>
      expect(estado.enviar).toHaveBeenCalledWith(expect.objectContaining({ disciplina: "hidráulica" }))
    );
  });

  it("recusa conteúdo trocado ou cortado", async () => {
    expect(await conteudoRecusado(new File(["AC1032 dados"], "a.dwg"))).toBeNull();
    expect(await conteudoRecusado(new File(["%PDF-1.7"], "a.dwg"))).toMatch("não é de um DWG");
    expect(await conteudoRecusado(new File(["ISO-10303-21;\nDATA;"], "a.ifc"))).toMatch("incompleto");
  });

  it("recusa arquivo acima do limite", () => {
    expect(recusaDoArquivo({ name: "a.dwg", size: TAMANHO_MAXIMO + 1 } as File)).toBe("Passa de 200 MB.");
  });
  it("com a planta lida, desenha o pavimento e deixa os arquivos ao lado", async () => {
    estado.arquivos = [linha];
    estado.planta = {
      obra: "o1",
      pavs: [
        {
          nome: "térreo",
          base: [[0, 0, 10, 0]],
          comodos: [
            {
              n: "Sala",
              a: 14.6,
              x: 3,
              y: 2,
              poly: [
                [
                  [0, 0],
                  [5, 0],
                  [5, 3],
                  [0, 3],
                ],
              ],
            },
          ],
          rotas: [],
          equip: [],
          pilares: [],
          vigas: [],
          fontes: [],
        },
      ],
    };
    tela();
    expect(await screen.findByRole("img", { name: "Planta do pavimento térreo" })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Arquivos do projeto" })).toBeInTheDocument();
    // camada sem arquivo enviado fica desligada
    expect(screen.getByRole("button", { name: "Hidráulica" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Arquitetura" })).toHaveAttribute("aria-pressed", "true");
  });

  it("salva o nome e o andamento do ambiente e aguenta a falha", async () => {
    estado.arquivos = [linha];
    estado.planta = {
      obra: "o1",
      pavs: [
        {
          nome: "térreo",
          base: [[0, 0, 10, 0]],
          comodos: [
            {
              n: "Sala",
              x: 3,
              y: 2,
              poly: [
                [
                  [0, 0],
                  [5, 0],
                  [5, 3],
                  [0, 3],
                ],
              ],
            },
          ],
          rotas: [],
          equip: [],
          pilares: [],
          vigas: [],
          fontes: [],
        },
      ],
    };
    estado.renomear.mockReset().mockRejectedValue(new Error("rede"));
    const { container } = tela();
    await screen.findByRole("img", { name: "Planta do pavimento térreo" });
    fireEvent.click(container.querySelector("path.cursor-pointer")!);
    fireEvent.change(screen.getByLabelText("Nome do ambiente"), { target: { value: "Estar" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(estado.renomear).toHaveBeenCalledWith(expect.objectContaining({ pavimento: "térreo", nome: "Estar" }))
    );

    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.scrollIntoView = () => {};
    const erro = vi.spyOn(toast, "error");
    estado.marcar.mockReset().mockRejectedValue(new Error("rede"));
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Situação: Pintura" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Pronta" }));
    await waitFor(() => expect(erro).toHaveBeenCalledWith("O andamento não foi salvo", expect.anything()));
    expect(estado.marcar).toHaveBeenCalledWith(
      expect.objectContaining({ pavimento: "térreo", etapa: "pintura", situacao: "pronta" })
    );
  });
});
