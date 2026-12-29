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
const catalogo = vi.hoisted(() => ({ criar: vi.fn() }));
vi.mock("@/hooks/useCadastroRapido", () => ({ useCadastroRapido: () => catalogo.criar }));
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

function escolher(campo: string, opcao: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: campo }), { key: "Enter" });
  fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: opcao }));
}
function adicionar(nome: string) {
  fireEvent.click(screen.getByRole("combobox", { name: "Adicionar disciplina ao fluxo" }));
  fireEvent.click(screen.getByRole("option", { name: nome }));
}
/** Disciplinas na ordem em que o desenho as mostra, com a etapa de cada uma. */
const desenho = () =>
  screen.getAllByRole("region", { name: /^Etapa / }).map((etapa) =>
    within(etapa)
      .getAllByRole("button")
      .map((b) => b.querySelector("span span")!.textContent)
  );
const abrirCaixa = (nome: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${nome}`) }));
const fechar = () => fireEvent.click(screen.getByRole("button", { name: "Pronto" }));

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
    fireEvent.change(screen.getByLabelText("Nome do fluxo"), { target: { value: "Comercial" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar fluxo" }));
    expect(toast.error).toHaveBeenCalledWith("Adicione pelo menos uma disciplina");
    expect(fx.criar).not.toHaveBeenCalled();
  });

  it("monta etapas, paralelas, duração, responsáveis e tarefas e cria", async () => {
    montar("/projetos/fluxos/novo");
    expect(screen.getByText("Adicione a primeira disciplina para desenhar o fluxo")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nome do fluxo"), { target: { value: "  Comercial " } });
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Lojas" } });
    adicionar("Arquitetura");
    adicionar("Estrutural");
    adicionar("Elétrica");
    // Sai do fim e passa a começar junto com a primeira.
    abrirCaixa("Elétrica");
    escolher("Elétrica começa depois de", "Começa o fluxo");
    fireEvent.click(screen.getByRole("button", { name: "Tarefas de Elétrica" }));
    fireEvent.click(screen.getByRole("button", { name: "definir-tarefas" }));
    fechar();

    abrirCaixa("Arquitetura");
    fireEvent.change(screen.getByLabelText("Dias úteis de Arquitetura"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "escolher-responsaveis" }));
    fechar();
    abrirCaixa("Estrutural");
    fireEvent.change(screen.getByLabelText("Dias úteis de Estrutural"), { target: { value: "0" } });
    fechar();

    // A caixa mostra o que foi definido, sem precisar abrir.
    expect(screen.getByRole("button", { name: /^Arquitetura/ })).toHaveTextContent("10 dias");
    expect(screen.getByRole("button", { name: /^Arquitetura/ })).toHaveTextContent("Bruno");
    expect(desenho()).toEqual([["Arquitetura", "Elétrica"], ["Estrutural"]]);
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
    // Em paralelo: a mesma etapa da primeira disciplina.
    expect(payload.disciplinas.find((d: { nome: string }) => d.nome === "Elétrica").ordem).toBe(1);
    expect(payload.disciplinas.find((d: { nome: string }) => d.nome === "Estrutural").ordem).toBe(2);
    expect(toast.success).toHaveBeenCalledWith("Fluxo criado");
    // A volta para a lista é uma navegação: sob carga ela pinta depois do toast.
    expect(await screen.findByRole("heading", { name: "Fluxos" })).toBeInTheDocument();
  });

  it("mover a etapa e tirar uma disciplina renumeram as ordens", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    fx.lista = [
      {
        id: "f-1",
        nome: "F",
        descricao: null,
        disciplinas: ["Arquitetura", "Estrutural", "Elétrica"].map((nome, i) => ({ nome, ordem: i + 1 })),
      },
    ];
    montar("/projetos/fluxos/f-1");
    const acao = async (nome: string, item: string) => {
      abrirCaixa(nome);
      // Pelo teclado: no jsdom tudo mede zero e o clique de ponteiro não abre o menu.
      screen.getByRole("button", { name: `Mais ações de ${nome}` }).focus();
      await user.keyboard("{Enter}");
      await user.click(await screen.findByRole("menuitem", { name: item }));
      // Tirar já fecha a edição; mover a mantém aberta.
      const pronto = screen.queryByRole("button", { name: "Pronto" });
      if (pronto) fireEvent.click(pronto);
    };
    await acao("Arquitetura", "Adiar a etapa");
    expect(desenho()).toEqual([["Estrutural"], ["Arquitetura"], ["Elétrica"]]);
    await acao("Elétrica", "Antecipar a etapa");
    expect(desenho()).toEqual([["Estrutural"], ["Elétrica"], ["Arquitetura"]]);
    await acao("Estrutural", "Tirar do fluxo");
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(fx.atualizar).toHaveBeenCalled());
    const salvas = fx.atualizar.mock.calls[0][0].disciplinas as { nome: string; ordem: number }[];
    expect(salvas.map((d) => [d.nome, d.ordem]).sort()).toEqual([
      ["Arquitetura", 2],
      ["Elétrica", 1],
    ]);
  });

  it("cria a disciplina que falta sem sair do fluxo", async () => {
    catalogo.criar.mockResolvedValue("novo-id");
    montar("/projetos/fluxos/novo");
    adicionar("Arquitetura");
    const digitar = (texto: string) => {
      fireEvent.click(screen.getByRole("combobox", { name: "Adicionar disciplina ao fluxo" }));
      fireEvent.change(screen.getByPlaceholderText("Buscar ou digitar um novo"), { target: { value: texto } });
      fireEvent.click(screen.getByText(/como disciplina nova/));
    };
    digitar("Paisagismo");
    expect(await screen.findByRole("button", { name: /^Paisagismo/ })).toBeInTheDocument();
    expect(catalogo.criar).toHaveBeenCalledWith("Paisagismo");
    // Já está no fluxo: não cadastra de novo no catálogo.
    digitar("arquitetura");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(catalogo.criar).toHaveBeenCalledTimes(1);
  });

  it("dias e pessoas das tarefas mandam na etapa", () => {
    fx.lista = [
      {
        id: "f-1",
        nome: "Residencial",
        descricao: null,
        disciplinas: [
          {
            ordem: 1,
            nome: "Arquitetura",
            checklist_padrao: [
              { texto: "a", duracao_dias_uteis: 3, responsaveis_ids: ["pes-1"], responsaveis_nomes: ["Ana"] },
              { texto: "b", duracao_dias_uteis: 4 },
            ],
          },
        ],
      },
    ];
    montar("/projetos/fluxos/f-1");
    expect(screen.getByText("1 disciplina · 7 dias úteis no caminho mais longo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Arquitetura/ })).toHaveTextContent("7 dias");
    abrirCaixa("Arquitetura");
    expect(screen.getByLabelText("Dias úteis de Arquitetura")).toHaveValue(7);
    expect(screen.getByLabelText("Dias úteis de Arquitetura")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Tarefas de Arquitetura" })).toHaveTextContent("2 tarefas");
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
    fireEvent.change(screen.getByLabelText("Nome do fluxo"), { target: { value: "F" } });
    adicionar("Arquitetura");
    fireEvent.click(screen.getByRole("button", { name: "Criar fluxo" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Erro ao salvar fluxo"));
    expect(screen.getByRole("heading", { name: "Novo fluxo" })).toBeInTheDocument();
  });

  it("serviço terceirizado aparece na caixa e o desenho arrasta com o mouse", () => {
    fx.lista = [
      {
        id: "f-1",
        nome: "F",
        descricao: null,
        disciplinas: [{ ordem: 1, nome: "Arquitetura", tipo_execucao: "terceirizada" }],
      },
    ];
    montar("/projetos/fluxos/f-1");
    const caixa = screen.getByRole("button", { name: /^Arquitetura/ });
    expect(caixa).toHaveTextContent("Serviço terceirizado");
    expect(caixa).toHaveTextContent("sem prazo");
    const fundo = caixa.closest("section")!.parentElement!.parentElement!;
    fundo.scrollBy = vi.fn();
    fireEvent.pointerMove(fundo, { pointerType: "touch", buttons: 1 });
    expect(fundo.scrollBy).not.toHaveBeenCalled();
    fireEvent.pointerMove(fundo, { pointerType: "mouse", buttons: 1 });
    expect(fundo.scrollBy).toHaveBeenCalled();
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
