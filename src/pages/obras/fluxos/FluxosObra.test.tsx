import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import type { EstruturaFluxo } from "@/pages/obras/lib/fluxoObra";

Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const h = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn() },
  fluxos: [] as unknown[],
  carregando: false,
  erro: false,
  refetch: vi.fn(),
  pode: (_f: string, _n?: string) => true as boolean,
  salvar: vi.fn(),
  excluir: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/pages/obras/hooks/useFluxosObra", () => ({
  useFluxosObra: () => ({ data: h.fluxos, isLoading: h.carregando, isError: h.erro, refetch: h.refetch }),
  useSalvarFluxoObra: () => ({ mutateAsync: h.salvar, isPending: false }),
  useExcluirFluxoObra: () => ({ mutateAsync: h.excluir, isPending: false }),
}));
vi.mock("@/pages/obras/hooks/useFornecedoresLite", () => ({
  useFornecedoresLite: () => ({ data: [{ id: "f1", nome: "Silva Estruturas" }] }),
}));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: (f: string, n?: string) => h.pode(f, n) }),
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: (p: {
    title: string;
    tabs?: React.ReactNode;
    primaryAction?: { label: string; onClick: () => void };
    children: React.ReactNode;
  }) => (
    <div>
      <h1>{p.title}</h1>
      {p.tabs}
      {p.primaryAction && <button onClick={p.primaryAction.onClick}>{p.primaryAction.label}</button>}
      {p.children}
    </div>
  ),
}));
vi.mock("@/pages/obras/components/SincronizarObrasDialog", () => ({
  SincronizarObrasDialog: ({
    fluxo,
    onOpenChange,
  }: {
    fluxo: { nome: string } | null;
    onOpenChange: (v: boolean) => void;
  }) => (fluxo ? <button onClick={() => onOpenChange(false)}>Sincronizar {fluxo.nome}</button> : null),
}));

import FluxosObraPage from "./FluxosObraPage";
import FluxoObraEditorPage from "./FluxoObraEditorPage";

const estrutura: EstruturaFluxo = [
  {
    nome: "Fundação",
    etapas: [
      {
        nome: "Escavação",
        servicos: [
          { nome: "Locação", duracao_dias: 3, fornecedor_id: null, paralelo: false, tarefas: ["Marcar eixos"] },
        ],
      },
    ],
  },
];
const fluxo = { id: "x1", nome: "Residencial", descricao: "Casas", estrutura };

beforeEach(() => {
  vi.clearAllMocks();
  h.fluxos = [];
  h.carregando = false;
  h.erro = false;
  h.pode = () => true;
  h.salvar.mockResolvedValue("novo");
  h.excluir.mockResolvedValue(undefined);
});

function montar(url = "/obras/fluxos") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/obras/fluxos" element={<FluxosObraPage />} />
        <Route path="/obras/fluxos/:fluxoId" element={<FluxoObraEditorPage />} />
        <Route path="/projetos/fluxos" element={<h1>Fluxos de projeto</h1>} />
      </Routes>
    </MemoryRouter>
  );
  return userEvent.setup();
}
const menu = async (user: ReturnType<typeof userEvent.setup>, acao: string) => {
  await user.click(screen.getByRole("button", { name: "Mais ações de Residencial" }));
  await user.click(await screen.findByRole("menuitem", { name: acao }));
};
const preencher = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText("Fase da linha 1"), "Estrutura");
  await user.type(screen.getByLabelText("Etapa da linha 1"), "Fundação");
  await user.type(screen.getByLabelText("Serviço da linha 1"), "Sapatas");
};

describe("Fluxos de obra: lista", () => {
  it("sem fluxo explica como criar e abre o editor", async () => {
    const user = montar();
    expect(screen.getByText("Nenhum fluxo de obra ainda")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Novo fluxo" })[1]);
    expect(screen.getByRole("heading", { name: "Novo fluxo de obra" })).toBeInTheDocument();
  });

  it("mostra serviços e duração, e o nome abre o fluxo", async () => {
    h.fluxos = [fluxo];
    const user = montar();
    expect(screen.getByText("1 fase · 1 serviço")).toBeInTheDocument();
    expect(screen.getByText("3 dias")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Residencial" }));
    expect(screen.getByLabelText("Nome")).toHaveValue("Residencial");
  });

  it("carregando não diz que está vazio; falha oferece tentar de novo", async () => {
    h.carregando = true;
    montar();
    expect(screen.queryByText("Nenhum fluxo de obra ainda")).not.toBeInTheDocument();
    document.body.innerHTML = "";
    h.carregando = false;
    h.erro = true;
    const user = montar();
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(h.refetch).toHaveBeenCalled();
  });

  it("abas levam ao fluxo de projeto e somem para quem só tem obras", async () => {
    const user = montar();
    await user.click(screen.getByRole("tab", { name: "Projeto" }));
    expect(screen.getByRole("heading", { name: "Fluxos de projeto" })).toBeInTheDocument();
    document.body.innerHTML = "";
    h.pode = (f) => f === "obras";
    montar();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("quem só vê não edita nem entra no editor pelo endereço", () => {
    h.fluxos = [fluxo];
    h.pode = (_f, n) => n !== "edit";
    montar("/obras/fluxos/x1");
    expect(screen.getByText("Residencial")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mais ações/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
  });

  it("duplica e avisa quando falha", async () => {
    h.fluxos = [fluxo];
    const user = montar();
    await menu(user, "Duplicar");
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Fluxo duplicado"));
    expect(h.salvar).toHaveBeenCalledWith({ nome: "Residencial (cópia)", descricao: "Casas", estrutura });
    h.salvar.mockRejectedValue(new Error("x"));
    await menu(user, "Duplicar");
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Não foi possível duplicar", expect.anything()));
  });

  it("exclui com confirmação e avisa quando falha", async () => {
    h.fluxos = [fluxo];
    h.excluir.mockRejectedValueOnce(new Error("x"));
    const user = montar();
    await menu(user, "Excluir");
    await user.click(await screen.findByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Não foi possível excluir", expect.anything()));
    await menu(user, "Excluir");
    await user.click(await screen.findByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Fluxo excluído"));
    expect(h.excluir).toHaveBeenCalledWith("x1");
  });
});

describe("Fluxos de obra: editor", () => {
  it("cria um fluxo novo e volta para a lista", async () => {
    const user = montar("/obras/fluxos/novo");
    expect(screen.getByRole("button", { name: "Salvar fluxo" })).toBeDisabled();
    await user.type(screen.getByLabelText("Nome"), "Comercial");
    await preencher(user);
    await user.type(screen.getByLabelText("Tarefas da linha 1"), "Armar; Concretar");
    expect(screen.getByText(/5 dias no total/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salvar fluxo" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Fluxo criado"));
    expect(h.salvar.mock.calls[0][0].nome).toBe("Comercial");
    expect(await screen.findByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("adiciona e remove linhas, mudando duração, prestador e paralelo", async () => {
    const user = montar("/obras/fluxos/novo");
    await preencher(user);
    await user.type(screen.getByLabelText(/Descrição/), "Galpões");
    await user.click(screen.getByRole("button", { name: /Adicionar serviço/ }));
    expect(screen.getByLabelText("Fase da linha 2")).toHaveValue("Estrutura");
    await user.type(screen.getByLabelText("Serviço da linha 2"), "D");
    await user.clear(screen.getByLabelText("Duração em dias da linha 2"));
    await user.type(screen.getByLabelText("Duração em dias da linha 2"), "7");
    await user.click(screen.getAllByRole("switch")[1]);
    await user.click(screen.getByLabelText("Prestador da linha 2"));
    await user.click(await screen.findByRole("option", { name: "Silva Estruturas" }));
    await user.click(screen.getByRole("button", { name: "Remover a linha 1" }));
    expect(screen.queryByLabelText("Fase da linha 2")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remover a linha 1" }));
    expect(screen.getByLabelText("Fase da linha 1")).toBeInTheDocument();
  });

  it("editar um fluxo existente oferece atualizar as obras antes de voltar", async () => {
    h.fluxos = [fluxo];
    const user = montar("/obras/fluxos/x1");
    await user.type(screen.getByLabelText("Nome"), " 2");
    await user.click(screen.getByRole("button", { name: "Salvar fluxo" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Fluxo atualizado"));
    await user.click(await screen.findByRole("button", { name: "Sincronizar Residencial 2" }));
    expect(screen.getByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("erro ao salvar avisa e mantém o que foi digitado; cancelar volta", async () => {
    h.salvar.mockRejectedValue(new Error("RLS negou"));
    h.fluxos = [fluxo];
    const user = montar("/obras/fluxos/x1");
    await user.click(screen.getByRole("button", { name: "Salvar fluxo" }));
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledWith("Não foi possível salvar", { description: "RLS negou" })
    );
    expect(screen.getByLabelText("Nome")).toHaveValue("Residencial");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("endereço de fluxo que não existe volta para a lista", () => {
    montar("/obras/fluxos/sumiu");
    expect(screen.getByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("enquanto o fluxo carrega, mostra a forma da tela", () => {
    h.carregando = true;
    montar("/obras/fluxos/x1");
    expect(screen.getByRole("heading", { name: "Fluxo" })).toBeInTheDocument();
  });
});
