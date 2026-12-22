import { useContext, useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { PainelDaPaginaProvider } from "@/components/menu/PainelDaPagina";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { PainelProjeto, PainelProjetoCarregando } from "./PainelProjeto";

const sidebar = vi.hoisted(() => ({ state: "expanded", isMobile: false }));
vi.mock("@/components/ui/sidebar", () => ({ useSidebar: () => sidebar }));

/** Faz o papel da AppSidebar: mostra os itens do módulo ou o espaço da página. */
function Menu() {
  const { ocupado, setEl, fixo } = useContext(PainelDaPaginaContext);
  return (
    <aside aria-label="menu" data-fixo={fixo}>
      {ocupado ? <div ref={setEl} /> : <p>itens do módulo</p>}
    </aside>
  );
}

function Rota() {
  const { pathname, hash } = useLocation();
  return <output>{pathname + hash}</output>;
}

function montar(pagina: ReactNode) {
  return render(
    <MemoryRouter initialEntries={["/projetos/p-1"]}>
      <PainelDaPaginaProvider>
        <Menu />
        <main>{pagina}</main>
        <Rota />
      </PainelDaPaginaProvider>
    </MemoryRouter>
  );
}

const onAbrir = vi.fn();
const painel = (extra = {}) => (
  <PainelProjeto
    nome="Edifício Horizonte"
    cliente="Construtora Horizonte"
    progresso={33.4}
    secaoAtiva="tarefas"
    contadores={{ disciplinas: 6, tarefas: 0 }}
    onAbrir={onAbrir}
    {...extra}
  />
);

beforeEach(() => {
  onAbrir.mockClear();
  Object.assign(sidebar, { state: "expanded", isMobile: false });
});

describe("PainelProjeto", () => {
  it("troca os itens do módulo pelas seções do projeto, dentro do menu", () => {
    montar(painel());
    const menu = screen.getByRole("complementary", { name: "menu" });
    expect(within(menu).queryByText("itens do módulo")).not.toBeInTheDocument();
    expect(within(menu).getByText("Construtora Horizonte")).toBeInTheDocument();
    expect(within(menu).getByText("33%")).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: "Todos os projetos" })).toHaveAttribute("href", "/projetos");
    expect(within(menu).getByRole("link", { name: "Tarefas" })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("link", { name: /Disciplinas/ })).toHaveTextContent("6");
    expect(screen.getByRole("main")).toBeEmptyDOMElement();
  });

  it("abrir uma seção leva ao endereço dela sem sair do projeto", async () => {
    montar(painel());
    await userEvent.click(screen.getByRole("link", { name: "Cronograma" }));
    expect(onAbrir).toHaveBeenCalledWith("cronograma");
    expect(screen.getByRole("status")).toHaveTextContent("/projetos/p-1#cronograma");
  });

  it("esconde a seção que a empresa não tem", () => {
    montar(painel({ oculta: (id: string) => id === "arquivos" }));
    expect(screen.queryByRole("link", { name: "Arquivos" })).not.toBeInTheDocument();
  });

  it("sair do projeto devolve os itens do módulo, e do carregamento ao projeto o menu não some", async () => {
    function Pagina() {
      const [fase, setFase] = useState(0);
      return (
        <>
          <button onClick={() => setFase((f) => f + 1)}>avançar</button>
          {fase === 0 && <PainelProjetoCarregando />}
          {fase === 1 && painel()}
        </>
      );
    }
    montar(<Pagina />);
    const avancar = screen.getByRole("button", { name: "avançar" });
    expect(screen.queryByText("itens do módulo")).not.toBeInTheDocument();
    await userEvent.click(avancar);
    expect(screen.getByRole("navigation", { name: "Seções do projeto" })).toBeInTheDocument();
    await userEvent.click(avancar);
    expect(screen.getByText("itens do módulo")).toBeInTheDocument();
  });

  it.each([
    ["expanded", false, "true"],
    ["collapsed", false, "false"],
    ["expanded", true, "false"],
  ])("menu %s, celular %s: fixo = %s", (state, isMobile, fixo) => {
    Object.assign(sidebar, { state, isMobile });
    montar(null);
    expect(screen.getByRole("complementary", { name: "menu" })).toHaveAttribute("data-fixo", fixo);
  });
});
