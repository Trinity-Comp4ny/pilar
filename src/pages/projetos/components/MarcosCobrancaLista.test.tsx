import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  marcos: [] as unknown[],
  concluir: vi.fn(),
  salvar: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../hooks/useMarcosCobranca", () => ({
  useMarcosCobranca: () => ({ data: h.marcos }),
  useConcluirMarco: () => ({ mutateAsync: h.concluir, isPending: false }),
  useSalvarMarcos: () => ({ mutateAsync: h.salvar, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: h.toast }));

import { MarcosCobrancaLista } from "./MarcosCobrancaLista";

const marco = (extra: Record<string, unknown>) => ({
  id: "m1",
  ordem: 1,
  nome: "Entrada",
  percentual: 40,
  prazo_limite: null,
  dias_para_pagar: 5,
  data_conclusao: null,
  receita_id: null,
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.concluir.mockResolvedValue(undefined);
  h.salvar.mockResolvedValue(undefined);
});

describe("MarcosCobrancaLista", () => {
  it("sem etapas não mostra nada", () => {
    h.marcos = [];
    const { container } = render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit />);
    expect(container).toBeEmptyDOMElement();
  });

  it("mostra prevista, sem data e concluída", () => {
    h.marcos = [
      marco({ id: "a", prazo_limite: "2027-01-10" }),
      marco({ id: "b", ordem: 2, nome: "Projeto", percentual: 30 }),
      marco({ id: "c", ordem: 3, nome: "Entrega", percentual: 30, data_conclusao: "2026-12-01" }),
    ];
    render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit />);
    expect(screen.getByText("Prevista")).toBeInTheDocument();
    expect(screen.getByText("A receber sem data")).toBeInTheDocument();
    expect(screen.getByText("Concluída")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Concluir etapa" })).toHaveLength(2);
  });

  it("quem não edita não vê o botão de concluir", () => {
    h.marcos = [marco({})];
    render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit={false} />);
    expect(screen.queryByRole("button", { name: "Concluir etapa" })).toBeNull();
  });

  it("conclui a etapa com a data e avisa o vencimento", async () => {
    h.marcos = [marco({})];
    render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit />);
    fireEvent.click(screen.getByRole("button", { name: "Concluir etapa" }));
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent("Vencimento:");
    const botoes = screen.getAllByRole("button", { name: "Concluir etapa" });
    fireEvent.click(botoes[botoes.length - 1]);
    await waitFor(() => expect(h.concluir).toHaveBeenCalledWith({ marcoId: "m1", data: expect.any(String) }));
    expect(h.toast.success).toHaveBeenCalledWith("Etapa concluída", expect.anything());
  });

  it("erro ao concluir mostra o aviso e mantém o diálogo", async () => {
    h.marcos = [marco({})];
    h.concluir.mockRejectedValue(new Error("falhou"));
    render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit />);
    fireEvent.click(screen.getByRole("button", { name: "Concluir etapa" }));
    await screen.findByRole("dialog");
    const botoes = screen.getAllByRole("button", { name: "Concluir etapa" });
    fireEvent.click(botoes[botoes.length - 1]);
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("edita e salva as etapas quando nenhuma foi concluída", async () => {
    h.marcos = [marco({ percentual: 40 }), marco({ id: "b", ordem: 2, nome: "Entrega", percentual: 60 })];
    render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit />);
    fireEvent.click(screen.getByRole("button", { name: "Editar etapas" }));
    fireEvent.change(screen.getByLabelText("Etapa 1"), { target: { value: "Sinal" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar etapas" }));
    await waitFor(() => expect(h.salvar).toHaveBeenCalled());
    expect(h.salvar.mock.calls[0][0][0]).toMatchObject({ nome: "Sinal", percentual: "40" });
  });

  it("com etapa concluída a edição fica bloqueada e explica", () => {
    h.marcos = [marco({ data_conclusao: "2026-12-01" }), marco({ id: "b", ordem: 2, percentual: 60 })];
    render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit />);
    expect(screen.getByRole("button", { name: "Editar etapas" })).toBeDisabled();
    expect(screen.getByText(/depois que uma foi concluída/)).toBeInTheDocument();
  });

  it("quem não edita não vê Editar etapas", () => {
    h.marcos = [marco({})];
    render(<MarcosCobrancaLista projetoId="p1" contrato={1000} canEdit={false} />);
    expect(screen.queryByRole("button", { name: "Editar etapas" })).toBeNull();
  });
});
