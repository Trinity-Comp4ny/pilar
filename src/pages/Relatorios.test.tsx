import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// Catálogo de relatórios: cada pessoa vê só o que o acesso dela permite, a busca e a área
// recortam a lista, e cada relatório tem endereço próprio (`?r=`).

const perms = vi.hoisted(() => ({ negadas: [] as string[], isAdmin: true, role: "admin" }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    isAdmin: perms.isAdmin,
    role: perms.role,
    can: (f: string) => !perms.negadas.includes(f),
    getButtonProps: () => ({}),
  }),
}));
vi.mock("@/hooks/useRecentes", () => ({ useRegistrarPagina: vi.fn() }));
const titulo = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: titulo }));
vi.mock("@/components/ui/sidebar", () => ({ useSidebar: () => ({ isMobile: false }), SidebarTrigger: () => null }));
vi.mock("@/components/ModuleChipNav", () => ({ ModuleChipNav: () => null }));
vi.mock("@/components/filters/FiltroPeriodo", () => ({
  FiltroPeriodo: ({ from, onChange }: { from?: Date; onChange: (a: Date, b: Date) => void }) => (
    <button onClick={() => onChange(new Date(2025, 0, 1), new Date(2025, 0, 31))}>periodo:{from?.getFullYear()}</button>
  ),
}));

const tela = vi.hoisted(() => (nome: string) => ({ tipo, modo, de }: { tipo?: string; modo?: string; de?: Date }) => (
  <p>{[nome, tipo ?? modo, de?.getFullYear()].filter(Boolean).join("-")}</p>
));
vi.mock("./relatorios/RelatorioFinanceiro", () => ({ default: tela("lancamentos") }));
vi.mock("./relatorios/FechamentoDoMes", () => ({ FechamentoDoMes: tela("fechamento") }));
vi.mock("./relatorios/RelatoriosRentabilidade", () => ({ default: tela("margem") }));
vi.mock("./relatorios/RelatorioPrazos", () => ({ default: tela("prazos") }));
vi.mock("./obras/components/RelatorioObras", () => ({ default: tela("obras") }));
vi.mock("./leads/components/RelatorioFunil", () => ({ default: tela("funil") }));

import Relatorios from "./Relatorios";

const abrir = (url = "/gestao/relatorios") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Relatorios />
    </MemoryRouter>
  );
const cartoes = () => screen.queryAllByRole("link").map((l) => l.getAttribute("href")?.split("?r=")[1]);
const esteAno = new Date().getFullYear();

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(perms, { negadas: [], isAdmin: true, role: "admin" });
});

describe("Relatorios", () => {
  it("mostra os relatórios de todas as áreas; área e busca recortam", () => {
    abrir();
    expect(cartoes()).toHaveLength(9);
    fireEvent.click(screen.getByRole("button", { name: "Projetos" }));
    expect(cartoes()).toEqual(["rentabilidade-projeto", "prazos"]);
    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    fireEvent.change(screen.getByPlaceholderText("Buscar relatório"), { target: { value: "revisoes" } });
    expect(cartoes()).toEqual(["prazos"]);
    fireEvent.change(screen.getByPlaceholderText("Buscar relatório"), { target: { value: "xyz" } });
    expect(screen.getByText("Nenhum relatório encontrado")).toBeInTheDocument();
  });

  it.each([
    ["financeiro", `lancamentos-financeiro-${esteAno}`],
    ["receitas", `lancamentos-receitas-${esteAno}`],
    ["fechamento", "fechamento"],
    ["rentabilidade-cliente", "margem-cliente"],
    ["rentabilidade-projeto", "margem-projeto"],
    ["prazos", `prazos-${esteAno}`],
    ["obras", "obras"],
    ["funil", `funil-${esteAno}`],
  ])("?r=%s abre o relatório direto", async (id, texto) => {
    abrir(`/gestao/relatorios?r=${id}`);
    expect(await screen.findByText(texto)).toBeInTheDocument();
  });

  it("clicar abre com o período deste ano, e trocar o período chega ao relatório", async () => {
    abrir();
    fireEvent.click(screen.getByRole("link", { name: /Funil e conversão/ }));
    expect(await screen.findByText(`funil-${esteAno}`)).toBeInTheDocument();
    expect(titulo).toHaveBeenLastCalledWith("Funil e conversão");
    fireEvent.click(screen.getByRole("button", { name: /^periodo/ }));
    expect(screen.getByText("funil-2025")).toBeInTheDocument();
  });

  it("sem financeiro e sem coordenar, somem os números da empresa e o desempenho das pessoas", () => {
    Object.assign(perms, { negadas: ["financeiro"], isAdmin: false, role: "user" });
    abrir();
    expect(cartoes()).toEqual(["obras", "funil"]);
  });

  it("coordenador sem financeiro vê prazos; o endereço direto de um relatório negado cai na lista", () => {
    Object.assign(perms, { negadas: ["financeiro", "leads"], isAdmin: false, role: "coordenador" });
    abrir("/gestao/relatorios?r=financeiro");
    expect(cartoes()).toEqual(["prazos", "obras"]);
  });

  it("com uma área só não há filtro de área; sem nenhuma, explica", () => {
    Object.assign(perms, { negadas: ["financeiro", "leads"], isAdmin: false, role: "user" });
    const { unmount } = abrir();
    expect(cartoes()).toEqual(["obras"]);
    expect(screen.queryByRole("button", { name: "Todos" })).not.toBeInTheDocument();
    unmount();
    perms.negadas.push("obras");
    abrir();
    expect(screen.getByText("Peça acesso à área que você quer acompanhar.")).toBeInTheDocument();
  });
});
