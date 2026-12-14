import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

// Telas de Fluxos: lista (vazia e com fluxos), criar com etapas e
// disciplinas em paralelo, reordenar colunas, duração/responsáveis/tarefas, editar,
// excluir com confirmação, validações e erro do servidor.

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("@/pages/projetos/components/SincronizarProjetosDialog", () => ({
  SincronizarProjetosDialog: ({ fluxo, onOpenChange }: { fluxo: unknown; onOpenChange: (v: boolean) => void }) =>
    fluxo ? <button onClick={() => onOpenChange(false)}>fechar-sincronizacao</button> : null,
}));
const permissao = vi.hoisted(() => ({ editar: true }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => permissao.editar }) }));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({
    title,
    primaryAction,
    children,
  }: {
    title: string;
    primaryAction?: { label: string; onClick: () => void };
    children: React.ReactNode;
  }) => (
    <div>
      <h1>{title}</h1>
      {primaryAction && <button onClick={primaryAction.onClick}>{primaryAction.label}</button>}
      {children}
    </div>
  ),
}));
vi.mock("@/pages/projetos/hooks/useProjetosData", () => ({
  useProjetosData: () => ({ disciplinas, pessoas }),
}));
vi.mock("./useProjetosPorFluxo", () => ({ useProjetosPorFluxo: () => ({ data: { "f-1": 2 } }) }));
vi.mock("sonner", () => ({ toast }));
const fx = vi.hoisted(() => ({ lista: [] as unknown[], criar: vi.fn(), atualizar: vi.fn(), excluir: vi.fn() }));
vi.mock("@/hooks/useFluxosDisciplinas", () => ({
  useFluxosDisciplinas: () => ({ data: fx.lista }),
  useCreateFluxo: () => ({ mutateAsync: fx.criar, isPending: false }),
  useUpdateFluxo: () => ({ mutateAsync: fx.atualizar, isPending: false }),
  useDeleteFluxo: () => ({ mutateAsync: fx.excluir, isPending: false }),
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/pages/projetos/components/TarefasEditor", () => ({
  TarefasEditor: ({ onChange }: { onChange: (v: unknown[]) => void }) => (
    <button onClick={() => onChange([{ texto: "Memorial", dias_uteis: 2, responsavel_id: "pes-1" }])}>
      definir-tarefas
    </button>
  ),
}));
vi.mock("@/components/SeletorResponsaveis", () => ({
  SeletorResponsaveis: ({ onChange }: { onChange: (ids: string[]) => void }) => (
    <button onClick={() => onChange(["pes-2", "fantasma"])}>escolher-responsaveis</button>
  ),
}));

Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
})) as unknown as typeof window.matchMedia;

import { MemoryRouter, Route, Routes } from "react-router-dom";
import FluxosPage from "./FluxosPage";
import FluxoEditorPage from "./FluxoEditorPage";

const disciplinas = [
  { id: "c-1", nome: "Arquitetura" },
  { id: "c-2", nome: "Estrutural" },
  { id: "c-3", nome: "Elétrica" },
];
const pessoas = [
  { id: "pes-1", nome: "Ana" },
  { id: "pes-2", nome: "Bruno" },
];

function montar(url = "/projetos/fluxos") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/projetos/fluxos" element={<FluxosPage />} />
        <Route path="/projetos/fluxos/:fluxoId" element={<FluxoEditorPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function escolher(placeholder: string, opcao: string) {
  const combo = screen.getAllByRole("combobox").find((c) => c.textContent?.includes(placeholder))!;
  fireEvent.keyDown(combo, { key: "Enter" });
  fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: opcao }));
}

describe("Fluxos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fx.lista = [];
    fx.criar.mockResolvedValue(undefined);
    fx.atualizar.mockResolvedValue(undefined);
    fx.excluir.mockResolvedValue(undefined);
    permissao.editar = true;
  });

  it("sem fluxos mostra o vazio", () => {
    montar();
    expect(screen.getByText("Nenhum fluxo criado ainda")).toBeInTheDocument();
  });

  it("lista fluxos com etapas, prazo e uso", () => {
    fx.lista = [
      {
        id: "f-1",
        nome: "Residencial",
        descricao: null,
        disciplinas: [
          { ordem: 1, nome: "Arquitetura", duracao_dias_uteis: 10 },
          { ordem: 2, nome: "Estrutural", duracao_dias_uteis: 5 },
          { ordem: 2, nome: "Elétrica", duracao_dias_uteis: 8 },
        ],
      },
      { id: "f-2", nome: "Simples", descricao: null, disciplinas: [{ ordem: 1, nome: "Arquitetura" }] },
    ];
    montar();
    expect(screen.getByText("3 disciplinas · 2 etapas")).toBeInTheDocument();
    expect(screen.getByText("Arquitetura → Estrutural, Elétrica")).toBeInTheDocument();
    expect(screen.getByText("18 dias úteis")).toBeInTheDocument();
    expect(screen.getByText("usado em 2 projetos")).toBeInTheDocument();
    expect(screen.getByText("sem prazo")).toBeInTheDocument();
    expect(screen.getByText("usado em 0 projetos")).toBeInTheDocument();
  });

  it("sem permissão de edição não abre o editor nem mostra ações", () => {
    permissao.editar = false;
    fx.lista = [{ id: "f-1", nome: "Residencial", descricao: null, disciplinas: [] }];
    montar("/projetos/fluxos/f-1");
    expect(screen.getByText("Residencial")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ações do fluxo/ })).not.toBeInTheDocument();
  });

  it("duplicar cria uma cópia; erro avisa", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    fx.lista = [{ id: "f-1", nome: "Residencial", descricao: null, disciplinas: [] }];
    montar();
    await user.click(screen.getByRole("button", { name: /Ações do fluxo/ }));
    await user.click(await screen.findByRole("menuitem", { name: /Duplicar/ }));
    await waitFor(() =>
      expect(fx.criar).toHaveBeenCalledWith(expect.objectContaining({ nome: "Residencial (cópia)" }))
    );
    fx.criar.mockRejectedValue(new Error("RLS"));
    await user.click(screen.getByRole("button", { name: /Ações do fluxo/ }));
    await user.click(await screen.findByRole("menuitem", { name: /Duplicar/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Erro ao duplicar fluxo"));
  });

  it("criar exige nome e ao menos uma disciplina", async () => {
    montar("/projetos/fluxos/novo");
    fireEvent.click(screen.getByRole("button", { name: "Criar fluxo" }));
    expect(toast.error).toHaveBeenCalledWith("Nome do fluxo é obrigatório");
    fireEvent.change(screen.getByPlaceholderText("Ex: Fluxo Residencial"), { target: { value: "Comercial" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar fluxo" }));
    expect(toast.error).toHaveBeenCalledWith("Adicione pelo menos uma disciplina");
    expect(fx.criar).not.toHaveBeenCalled();
  });

  it("monta colunas, paralelas, duração, responsáveis e tarefas e cria", async () => {
    montar("/projetos/fluxos/novo");
    expect(screen.getByText("Adicione disciplinas para ver o fluxo montado aqui")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Ex: Fluxo Residencial"), { target: { value: "  Comercial " } });
    fireEvent.change(screen.getByPlaceholderText("Opcional"), { target: { value: "Lojas" } });
    escolher("+ próxima etapa", "Arquitetura");
    escolher("+ próxima etapa", "Estrutural");
    escolher("+ disciplina em paralelo aqui", "Elétrica");

    const duracoes = screen.getAllByPlaceholderText("—");
    fireEvent.change(duracoes[0], { target: { value: "10" } });
    fireEvent.change(duracoes[1], { target: { value: "0" } });
    fireEvent.click(screen.getAllByRole("button", { name: "escolher-responsaveis" })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: "definir-tarefas" })[1]);

    fireEvent.click(screen.getByRole("button", { name: "Criar fluxo" }));
    await waitFor(() => expect(fx.criar).toHaveBeenCalled());
    const payload = fx.criar.mock.calls[0][0];
    expect(payload.nome).toBe("Comercial");
    expect(payload.descricao).toBe("Lojas");
    expect(payload.disciplinas).toHaveLength(3);
    expect(payload.disciplinas[0]).toMatchObject({
      nome: "Arquitetura",
      ordem: 1,
      duracao_dias_uteis: 10,
      responsaveis_ids: ["pes-2", "fantasma"],
      responsaveis_nomes: ["Bruno"],
    });
    expect(payload.disciplinas[0]).not.toHaveProperty("_key");
    expect(payload.disciplinas.find((d: { nome: string }) => d.nome === "Elétrica").duracao_dias_uteis).toBeUndefined();
    expect(payload.disciplinas.find((d: { nome: string }) => d.nome === "Elétrica")).toMatchObject({
      checklist_padrao: [expect.objectContaining({ texto: "Memorial" })],
    });
    // "em paralelo" entra na mesma coluna da primeira disciplina
    expect(payload.disciplinas.find((d: { nome: string }) => d.nome === "Elétrica").ordem).toBe(1);
    expect(payload.disciplinas.find((d: { nome: string }) => d.nome === "Estrutural").ordem).toBe(2);
    expect(toast.success).toHaveBeenCalledWith("Fluxo criado");
    // A volta para a lista é uma navegação: sob carga ela pinta depois do toast.
    expect(await screen.findByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("mover coluna e remover disciplina renumeram as ordens", async () => {
    montar("/projetos/fluxos/novo");
    fireEvent.change(screen.getByPlaceholderText("Ex: Fluxo Residencial"), { target: { value: "F" } });
    escolher("+ próxima etapa", "Arquitetura");
    escolher("+ próxima etapa", "Estrutural");
    escolher("+ próxima etapa", "Elétrica");
    // primeira coluna desce (troca com a segunda)
    const setas = screen.getAllByRole("button").filter((b) => b.querySelector("svg.lucide-arrow-down"));
    fireEvent.click(setas[0]);
    const sobe = screen.getAllByRole("button").filter((b) => b.querySelector("svg.lucide-arrow-up"));
    fireEvent.click(sobe[0]);
    // remove "Arquitetura" (o X ao lado do badge)
    const badge = screen.getAllByText("Arquitetura").find((e) => e.className.includes("text-sm"))!;
    fireEvent.click(
      within(badge.parentElement as HTMLElement)
        .getAllByRole("button")
        .at(-1)!
    );
    fireEvent.click(screen.getByRole("button", { name: "Criar fluxo" }));
    await waitFor(() => expect(fx.criar).toHaveBeenCalled());
    const ordens = fx.criar.mock.calls[0][0].disciplinas.map((d: { nome: string; ordem: number }) => [d.nome, d.ordem]);
    expect(ordens.map((o: [string, number]) => o[0])).not.toContain("Arquitetura");
    expect(ordens.map((o: [string, number]) => o[1]).sort()).toEqual([1, 2]);
  });

  it("editar carrega o fluxo e salva alterações", async () => {
    fx.lista = [
      {
        id: "f-1",
        nome: "Residencial",
        descricao: null,
        disciplinas: [
          { ordem: 1, nome: "Arquitetura", checklist_padrao: [{ texto: "x", dias_uteis: 3, responsavel_id: "pes-1" }] },
        ],
      },
    ];
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Residencial" }));
    expect(screen.getByDisplayValue("Residencial")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(fx.atualizar).toHaveBeenCalledWith(expect.objectContaining({ id: "f-1", nome: "Residencial" }))
    );
    expect(toast.success).toHaveBeenCalledWith("Fluxo atualizado");
    fireEvent.click(await screen.findByRole("button", { name: "fechar-sincronizacao" }));
    expect(screen.getByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("erro ao salvar mantém o formulário", async () => {
    fx.criar.mockRejectedValue(new Error("RLS"));
    montar("/projetos/fluxos/novo");
    fireEvent.change(screen.getByPlaceholderText("Ex: Fluxo Residencial"), { target: { value: "F" } });
    escolher("+ próxima etapa", "Arquitetura");
    fireEvent.click(screen.getByRole("button", { name: "Criar fluxo" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Erro ao salvar fluxo"));
    expect(screen.getByRole("heading", { name: "Novo fluxo" })).toBeInTheDocument();
  });

  it("cancelar volta à lista", () => {
    montar("/projetos/fluxos/novo");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("excluir pede confirmação; erro avisa", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    fx.lista = [{ id: "f-1", nome: "Residencial", descricao: null, disciplinas: [] }];
    montar();
    const excluir = async () => {
      await user.click(screen.getByRole("button", { name: /Ações do fluxo/ }));
      await user.click(await screen.findByRole("menuitem", { name: /Excluir/ }));
      await user.click(await screen.findByRole("button", { name: "Excluir" }));
    };
    await excluir();
    await waitFor(() => expect(fx.excluir).toHaveBeenCalledWith("f-1"));
    expect(toast.success).toHaveBeenCalledWith("Fluxo excluído");

    fx.excluir.mockRejectedValue(new Error("em uso"));
    await excluir();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Erro ao excluir fluxo"));
  });
});
