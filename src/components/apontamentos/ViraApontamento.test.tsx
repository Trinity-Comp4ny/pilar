import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ViraApontamento } from "./ViraApontamento";

const h = vi.hoisted(() => ({
  can: vi.fn(),
  rpc: vi.fn(),
  tabelas: {} as Record<string, { data: unknown; error: unknown }>,
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: h.can }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: h.rpc,
    from: (t: string) => {
      const fim = () => Promise.resolve(h.tabelas[t]);
      return { select: () => ({ eq: () => ({ or: fim, order: fim }) }) };
    },
  },
}));

const montar = (origem: { mensagem: string } | { registro: string }, texto = "Mudar a pia de lugar") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ViraApontamento projetoId="p1" origem={origem} texto={texto} />
      </MemoryRouter>
    </QueryClientProvider>
  );

const abrir = async () => fireEvent.click(await screen.findByRole("button", { name: "Criar apontamento" }));

beforeEach(() => {
  vi.clearAllMocks();
  h.can.mockReturnValue(true);
  h.rpc.mockResolvedValue({ data: "novo", error: null });
  h.tabelas = {
    apontamentos: { data: [], error: null },
    projeto_disciplinas: { data: [{ id: "d1", nome: "Hidráulico" }], error: null },
  };
});

describe("ViraApontamento", () => {
  it("cria a partir da mensagem do cliente, ligado a ela", async () => {
    montar({ mensagem: "m1" });
    await abrir();
    expect(screen.getByLabelText("Título")).toHaveValue("Mudar a pia de lugar");
    fireEvent.click(await screen.findByText("Hidráulico"));
    fireEvent.click(screen.getByRole("button", { name: "Criar apontamento" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Apontamento criado"));
    expect(h.rpc).toHaveBeenCalledWith("apontamento_de_origem", {
      p_projeto: "p1",
      p_dados: {
        titulo: "Mudar a pia de lugar",
        descricao: "",
        prioridade: "media",
        disciplinas: ["d1"],
        categoria: "pedido_cliente",
      },
      p_mensagem: "m1",
    });
  });

  it("texto longo do registro vai para a descrição e a falha mantém o formulário", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "Já existe um apontamento" } });
    const longo = "Tubo de esgoto cruza a viga ".repeat(5).trim();
    montar({ registro: "r1" }, longo);
    await abrir();
    expect(screen.getByLabelText("Título")).toHaveValue("");
    expect(screen.getByLabelText("Descrição")).toHaveValue(longo);
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Tubo na viga" } });
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Ver corte" } });
    fireEvent.click(screen.getByText("Alta"));
    fireEvent.click(await screen.findByText("Hidráulico"));
    fireEvent.click(screen.getByRole("button", { name: "Criar apontamento" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.rpc.mock.calls[0][1]).toMatchObject({
      p_registro: "r1",
      p_dados: { categoria: "interferencia", prioridade: "alta", descricao: "Ver corte" },
    });
    expect(screen.getByLabelText("Título")).toBeInTheDocument();
  });

  it("o que já virou apontamento mostra o código com o caminho", async () => {
    h.tabelas.apontamentos.data = [
      { numero: 3, mensagem_id: "m1", registro_id: null },
      { numero: 4, mensagem_id: null, registro_id: "r1" },
    ];
    const { unmount } = montar({ mensagem: "m1" });
    expect(await screen.findByRole("link", { name: "AP-003" })).toHaveAttribute("href", "/projetos/p1#coordenacao");
    unmount();
    montar({ registro: "r1" });
    expect(await screen.findByRole("link", { name: "AP-004" })).toBeInTheDocument();
  });

  it("projeto sem disciplina ou com falha explica o que falta", async () => {
    h.tabelas.projeto_disciplinas = { data: [], error: null };
    const { unmount } = montar({ mensagem: "m1" });
    await abrir();
    expect(await screen.findByText(/Cadastre as disciplinas do projeto/)).toBeInTheDocument();
    unmount();
    h.tabelas.projeto_disciplinas = { data: null, error: new Error("x") };
    montar({ mensagem: "m1" });
    await abrir();
    expect(await screen.findByText("Não foi possível carregar as disciplinas.")).toBeInTheDocument();
  });

  it("quem só vê o projeto não cria; falha na consulta não mostra o botão", async () => {
    h.can.mockImplementation((_f: string, nivel: string) => nivel === "view");
    const { container, unmount } = montar({ mensagem: "m1" });
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    unmount();
    h.can.mockReturnValue(true);
    h.tabelas.apontamentos = { data: null, error: new Error("x") };
    const falha = montar({ mensagem: "m1" });
    await waitFor(() => expect(falha.container).toBeEmptyDOMElement());
  });
});
