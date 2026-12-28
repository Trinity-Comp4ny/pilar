import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Plus } from "lucide-react";
import { esquecerLugares, lembrarEndereco } from "@/lib/voltarAoLugar";
import { PageHeader } from "./PageHeader";

const telaEstreita = vi.hoisted(() => ({ valor: false, media: false }));
vi.mock("@/hooks/use-tela-estreita", () => ({
  useTelaEstreita: () => telaEstreita.valor,
  useTelaMedia: () => telaEstreita.media,
}));

// O header depende de contexto de sidebar e permissões; nos testes, mocka os dois.
vi.mock("@/components/ui/sidebar", () => ({
  useSidebar: () => ({ isMobile: false }),
  SidebarTrigger: () => null,
}));

const getButtonPropsMock = vi.fn(() => ({ disabled: false, title: "", "aria-disabled": false }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ getButtonProps: getButtonPropsMock }),
}));

function renderAt(path: string, ui: React.ReactElement) {
  return render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
}

describe("PageHeader", () => {
  beforeEach(() => {
    telaEstreita.valor = false;
    telaEstreita.media = false;
    getButtonPropsMock.mockReset();
    getButtonPropsMock.mockReturnValue({ disabled: false, title: "", "aria-disabled": false });
  });

  it("no tablet, duas ou mais ações vão para o menu e uma só continua como botão", async () => {
    telaEstreita.valor = true;
    const acao = (label: string) => ({ label, icon: Plus, onClick: vi.fn() });
    const duas = renderAt("/x", <PageHeader title="X" acoes={[acao("Importar"), acao("Reconciliar")]} />);
    expect(screen.queryByRole("button", { name: "Importar" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    expect(screen.getByRole("menuitem", { name: "Reconciliar" })).toBeInTheDocument();
    duas.unmount();

    renderAt("/x", <PageHeader title="X" acoes={[acao("Editar")]} />);
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mais ações" })).not.toBeInTheDocument();
  });

  it("ação de uso eventual fica no menu também no computador, e a situação aparece ao lado do nome", async () => {
    const pausar = vi.fn();
    renderAt(
      "/x",
      <PageHeader
        title="X"
        situacao={<span>Em andamento</span>}
        acoes={[
          { label: "Editar", icon: Plus, onClick: vi.fn() },
          { label: "Pausar", icon: Plus, onClick: pausar, noMenu: true },
        ]}
      />
    );
    expect(screen.getByText("Em andamento")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pausar" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Pausar" }));
    expect(pausar).toHaveBeenCalled();
  });

  it("no tablet deitado, só quatro ou mais ações vão para o menu", () => {
    telaEstreita.media = true;
    const acoes = ["A", "B", "C", "D"].map((label) => ({ label, icon: Plus, onClick: vi.fn() }));
    const tres = renderAt("/x", <PageHeader title="X" acoes={acoes.slice(0, 3)} />);
    expect(screen.getByRole("button", { name: "C" })).toBeInTheDocument();
    tres.unmount();

    renderAt("/x", <PageHeader title="X" acoes={acoes} />);
    expect(screen.queryByRole("button", { name: "D" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mais ações" })).toBeInTheDocument();
  });

  it("renderiza só com title (compat com uso antigo)", () => {
    renderAt("/inicio", <PageHeader title="Início" />);
    expect(screen.getByRole("heading", { name: "Início" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("mostra só o nome da página: nunca renderiza rótulo de módulo", () => {
    renderAt("/projetos", <PageHeader title="Projetos" />);
    // O header exibe o título como heading e nada de módulo em span (spec 006).
    expect(screen.getByRole("heading", { name: "Projetos" })).toBeInTheDocument();
    expect(screen.queryByText("Projetos", { selector: "span" })).not.toBeInTheDocument();
  });

  it("N cria e E edita; sem permissão, N não faz nada", () => {
    const criar = vi.fn();
    const editar = vi.fn();
    const tela = (
      <PageHeader
        title="Clientes"
        acoes={[{ label: "Editar", icon: Plus, onClick: editar }]}
        primaryAction={{ label: "Novo cliente", onClick: criar, feature: "clientes" }}
      />
    );
    const { unmount } = renderAt("/clientes", tela);
    fireEvent.keyDown(document.body, { key: "n" });
    fireEvent.keyDown(document.body, { key: "e" });
    expect(criar).toHaveBeenCalledTimes(1);
    expect(editar).toHaveBeenCalledTimes(1);
    unmount();

    getButtonPropsMock.mockReturnValue({ disabled: true, title: "Sem acesso", "aria-disabled": true });
    renderAt("/clientes", tela);
    fireEvent.keyDown(document.body, { key: "n" });
    expect(criar).toHaveBeenCalledTimes(1);
  });

  it("N abre o menu quando há mais de um jeito de criar", async () => {
    renderAt(
      "/obras",
      <PageHeader
        title="Obras"
        primaryAction={{
          label: "Nova obra",
          onClick: vi.fn(),
          opcoes: [{ label: "Em branco", icon: Plus, onClick: vi.fn() }],
        }}
      />
    );
    fireEvent.keyDown(document.body, { key: "n" });
    expect(await screen.findByRole("menuitem", { name: "Em branco" })).toBeInTheDocument();
  });

  it("a trilha volta para a lista com os últimos filtros", () => {
    lembrarEndereco("/gestao/clientes", "?origem=Site");
    renderAt(
      "/gestao/clientes/1",
      <PageHeader title="Fulano" breadcrumbs={[{ label: "Clientes", to: "/gestao/clientes" }]} />
    );
    expect(screen.getByRole("link", { name: "Clientes" })).toHaveAttribute("href", "/gestao/clientes?origem=Site");
    esquecerLugares();
  });

  it("ação de perigo fica no menu, longe das outras", async () => {
    const excluir = vi.fn();
    renderAt(
      "/clientes/1",
      <PageHeader
        title="Fulano"
        acoes={[
          { label: "Excluir", icon: Plus, onClick: excluir, perigo: true },
          { label: "Editar", icon: Plus, onClick: vi.fn() },
        ]}
      />
    );
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    expect(screen.getAllByRole("menuitem")).toHaveLength(1);
    await userEvent.click(screen.getByRole("menuitem", { name: "Excluir" }));
    expect(excluir).toHaveBeenCalledOnce();
  });

  it("breadcrumbs: ancestral com `to` vira link e a folha é o título", () => {
    renderAt("/clientes/1", <PageHeader title="Fulano" breadcrumbs={[{ label: "Clientes", to: "/clientes" }]} />);
    expect(screen.getByRole("link", { name: "Clientes" })).toHaveAttribute("href", "/clientes");
    expect(screen.getByRole("heading", { name: "Fulano" })).toBeInTheDocument();
  });

  it("breadcrumbs: ancestral com `onClick` dispara sem virar link", async () => {
    const onClick = vi.fn();
    renderAt("/financeiro", <PageHeader title="Fluxo de Caixa" breadcrumbs={[{ label: "Financeiro", onClick }]} />);
    expect(screen.queryByRole("link", { name: "Financeiro" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Financeiro" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("com breadcrumbs, a trilha aparece com o título como folha", () => {
    renderAt(
      "/financeiro",
      <PageHeader title="Fluxo de Caixa" breadcrumbs={[{ label: "Financeiro", onClick: vi.fn() }]} />
    );
    expect(screen.getByRole("navigation", { name: "Trilha de navegação" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fluxo de Caixa" })).toBeInTheDocument();
  });

  it("busca é controlada pela página", async () => {
    const onChange = vi.fn();
    renderAt(
      "/clientes",
      <PageHeader title="Clientes" search={{ value: "", onChange, placeholder: "Buscar clientes" }} />
    );
    await userEvent.type(screen.getByLabelText("Buscar clientes"), "a");
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("atalho / foca a busca; ignora quando um input tem foco", () => {
    const onChange = vi.fn();
    renderAt(
      "/clientes",
      <>
        <input aria-label="outro campo" />
        <PageHeader title="Clientes" search={{ value: "", onChange, placeholder: "Buscar clientes" }} />
      </>
    );
    const busca = screen.getByLabelText("Buscar clientes");

    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(busca);

    const outro = screen.getByLabelText("outro campo");
    outro.focus();
    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(outro);
  });

  it("atalho / não rouba foco de diálogo, composição ou evento já tratado", () => {
    renderAt(
      "/clientes",
      <>
        <div role="dialog" aria-label="Editar cliente">
          <button type="button">Confirmar</button>
        </div>
        <PageHeader title="Clientes" search={{ value: "", onChange: vi.fn() }} />
      </>
    );
    const confirmar = screen.getByRole("button", { name: "Confirmar" });
    confirmar.focus();
    fireEvent.keyDown(confirmar, { key: "/" });
    expect(confirmar).toHaveFocus();
    confirmar.blur();
    const busca = screen.getByRole("textbox", { name: "Buscar" });
    fireEvent.keyDown(window, { key: "/", isComposing: true });
    fireEvent.keyDown(window, { key: "/", repeat: true });
    const tratado = new KeyboardEvent("keydown", { key: "/", cancelable: true });
    tratado.preventDefault();
    window.dispatchEvent(tratado);
    expect(busca).not.toHaveFocus();
  });

  it("Esc limpa a busca", () => {
    const onChange = vi.fn();
    renderAt("/clientes", <PageHeader title="Clientes" search={{ value: "abc", onChange }} />);
    fireEvent.keyDown(screen.getByLabelText("Buscar"), { key: "Escape" });
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("ação primária com feature aplica o gate de permissão", () => {
    getButtonPropsMock.mockReturnValue({ disabled: true, title: "Sem permissão", "aria-disabled": true });
    renderAt(
      "/projetos",
      <PageHeader title="Projetos" primaryAction={{ label: "Novo projeto", onClick: vi.fn(), feature: "projetos" }} />
    );
    const btn = screen.getByRole("button", { name: "Novo projeto" });
    expect(btn).toBeDisabled();
    expect(getButtonPropsMock).toHaveBeenCalledWith("projetos", "edit");
  });

  it("ação primária sem feature dispara onClick", async () => {
    const onClick = vi.fn();
    renderAt("/projetos", <PageHeader title="Projetos" primaryAction={{ label: "Novo projeto", onClick }} />);
    await userEvent.click(screen.getByRole("button", { name: "Novo projeto" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("ação primária com opções abre o menu em vez de chamar onClick", async () => {
    const onClick = vi.fn();
    const estimar = vi.fn();
    renderAt(
      "/obras",
      <PageHeader
        title="Obras"
        primaryAction={{
          label: "Nova obra",
          onClick,
          opcoes: [
            { label: "Começar com estimativa", descricao: "Custo e cronograma", icon: Plus, onClick: estimar },
            { label: "Começar em branco", icon: Plus, onClick },
          ],
        }}
      />
    );
    await userEvent.click(screen.getByRole("button", { name: "Nova obra" }));
    expect(onClick).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("menuitem", { name: /Começar com estimativa/ }));
    expect(estimar).toHaveBeenCalledOnce();
  });
});
