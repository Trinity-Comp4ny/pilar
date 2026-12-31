import { type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fake, rpcComEmpresa } from "@/pages/obras/testing/supabaseFake";

// Página da obra: carregando, obra inexistente, abas por permissão/sub-feature, deep link
// por ?tab=, alerta de clima, edição e exclusão (com erro do servidor).

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const perms = vi.hoisted(() => ({ negadas: new Set<string>() }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    can: (f: string, a = "view") => !perms.negadas.has(`${f}:${a}`) && !perms.negadas.has(f),
  }),
}));
const auth = vi.hoisted(() => ({ empresaId: "emp-1" }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: { empresa_id: auth.empresaId } }) }));
const mobile = vi.hoisted(() => ({ value: false }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => mobile.value }));
vi.mock("@/components/ui/sidebar", async (orig) => ({
  ...(await orig<typeof import("@/components/ui/sidebar")>()),
  useSidebar: () => ({ state: "expanded", isMobile: false, open: true, setOpenMobile: vi.fn() }),
}));
vi.mock("@/components/ModuleChipNav", () => ({ ModuleChipNav: () => null }));
const titulo = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: titulo }));
const clima = vi.hoisted(() => ({ alertas: [] as unknown[] }));
vi.mock("@/pages/obras/hooks/useAlertasClima", () => ({ useAlertasClimaCronograma: () => clima.alertas }));

const stub = vi.hoisted(
  () => (nome: string) =>
    function Stub(props: Record<string, unknown>) {
      return (
        <div data-testid={nome}>
          {nome}
          {typeof props.onRegistrarDia === "function" && (
            <button onClick={props.onRegistrarDia as () => void}>registrar-dia</button>
          )}
          {typeof props.aoMontarCronograma === "function" && (
            <button onClick={props.aoMontarCronograma as () => void}>montar-cronograma</button>
          )}
        </div>
      );
    }
);
vi.mock("../components/ObraClienteTab", () => ({ ObraClienteTab: stub("aba-cliente") }));
vi.mock("../components/ObraTimelineTab", () => ({ ObraTimelineTab: stub("aba-timeline") }));
vi.mock("../components/ObraDiarioTab", () => ({ ObraDiarioTab: stub("aba-diario") }));
vi.mock("../components/ObraCronogramaTab", () => ({ ObraCronogramaTab: stub("aba-cronograma") }));
vi.mock("../components/ObraTarefasTab", () => ({ ObraTarefasTab: stub("aba-tarefas") }));
vi.mock("../components/ObraContaTab", () => ({ ObraContaTab: stub("aba-conta") }));
vi.mock("../components/ObraComprasTab", () => ({
  ObraComprasTab: (p: { comCotacoes: boolean; comEstoque: boolean }) => (
    <div data-testid="aba-compras">{`cotacoes:${p.comCotacoes} estoque:${p.comEstoque}`}</div>
  ),
}));
vi.mock("../components/RegistrarDia", () => ({
  RegistrarDia: ({ onFechar }: { onFechar: () => void }) => <button onClick={onFechar}>form-dia</button>,
}));
const cliente = vi.hoisted(() => ({ pode: true, ver: vi.fn(), valor: { id: "cli-1", nome: "Helena" } as unknown }));
vi.mock("@/components/portal/useVerComoCliente", () => ({
  useVerComoCliente: () => ({ pode: cliente.pode, ver: cliente.ver, abrir: cliente.ver }),
}));
vi.mock("@/pages/obras/hooks/useClienteDaObra", () => ({ useClienteDaObra: () => ({ data: cliente.valor }) }));
vi.mock("../components/ClimaHoje", () => ({ ClimaHoje: () => null }));
vi.mock("../components/ObraResumoExecutivo", () => ({ ObraResumoExecutivo: () => null }));
vi.mock("../components/ObraRelatoriosTab", () => ({ ObraRelatoriosTab: stub("aba-relatorios") }));
vi.mock("../components/ObraFormDialog", () => ({
  ObraFormDialog: ({ open }: { open: boolean }) => (open ? <div role="dialog">form-obra</div> : null),
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

import ObraDetalhePage from "./index";

const obra = {
  id: "obra-1",
  empresa_id: "emp-1",
  nome: "Residência Silva",
  status: "em_andamento",
  projeto_id: "proj-1",
  projeto: { id: "proj-1", nome: "Projeto Silva" },
  responsavel: { id: "p-1", nome: "Ana" },
  cidade: "Campinas",
  localizacao: null,
  data_inicio_prevista: "2026-10-01",
  data_fim_prevista: null,
  latitude: 1,
  longitude: 2,
};

function montar(url = "/obras/obra-1") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/obras/:id" element={children} />
          <Route path="/obras" element={<div>lista-obras</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return render(<ObraDetalhePage />, { wrapper: Wrapper });
}

function comObra(o: Record<string, unknown> | null = obra) {
  fake.responder((c) => {
    if (c.tabela === "obras") return { data: o, error: null };
    return undefined;
  });
}

const abas = () =>
  within(screen.getByRole("tablist", { name: "Seções da obra" }))
    .getAllByRole("tab")
    .map((t) => t.textContent);

async function acaoDaObra(nome: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Mais ações" }));
  await user.click(await screen.findByRole("menuitem", { name: nome }));
}

describe("ObraDetalhePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fake.reset();
    rpcComEmpresa();
    perms.negadas = new Set();
    auth.empresaId = "emp-1";
    mobile.value = false;
    clima.alertas = [];
    cliente.pode = true;
    cliente.valor = { id: "cli-1", nome: "Helena" };
  });

  it("obra inexistente mostra o aviso e volta para a lista", async () => {
    comObra(null);
    montar();
    expect(await screen.findByText("Obra não encontrada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar para Obras" }));
    expect(await screen.findByText("lista-obras")).toBeInTheDocument();
  });

  it("erro ao carregar a obra cai no mesmo aviso", async () => {
    fake.responder(() => ({ data: null, error: { message: "RLS" } }));
    montar();
    expect(await screen.findByText("Obra não encontrada")).toBeInTheDocument();
  });

  it("com todas as permissões mostra todas as abas e o cabeçalho", async () => {
    comObra();
    montar();
    expect(await screen.findByRole("heading", { name: "Residência Silva" })).toBeInTheDocument();
    expect(abas()).toEqual([
      "Visão geral",
      "Diário",
      "Cronograma",
      "Projeto",
      "Tarefas",
      "Compras",
      "Financeiro",
      "Relatórios",
      "Cliente e acessos",
    ]);
    expect(screen.getByRole("link", { name: "Projeto Silva" })).toHaveAttribute("href", "/projetos/proj-1");
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("Campinas")).toBeInTheDocument();
    expect(screen.getByText(/—\s*Sem fim definido/)).toBeInTheDocument();
    expect(screen.getByTestId("aba-timeline")).toBeInTheDocument();
    expect(titulo).toHaveBeenCalledWith("Residência Silva");
  });

  it("sub-features desligadas e sem financeiro escondem as abas; sem edição não há ações", async () => {
    perms.negadas = new Set([
      "obras_diario",
      "obras_cronograma",
      "obras_cotacoes",
      "obras_estoque",
      "obras_projeto",
      "financeiro",
      "obras:edit",
      "obras:delete",
    ]);
    comObra({ ...obra, projeto: null, responsavel: null, cidade: null, data_inicio_prevista: null });
    montar();
    await screen.findByRole("heading", { name: "Residência Silva" });
    expect(abas()).toEqual(["Visão geral", "Tarefas", "Relatórios"]);
    expect(screen.getByText("Sem responsável")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mais ações" })).not.toBeInTheDocument();
  });

  it.each(["compras", "cotacoes", "estoque"])("o link ?tab=%s abre Compras", async (tab) => {
    comObra();
    montar(`/obras/obra-1?tab=${tab}`);
    expect(await screen.findByTestId("aba-compras")).toHaveTextContent("cotacoes:true estoque:true");
  });

  it("quem só tem estoque vê Compras sem as cotações", async () => {
    perms.negadas = new Set(["obras_cotacoes"]);
    comObra();
    montar("/obras/obra-1?tab=cotacoes");
    expect(await screen.findByTestId("aba-compras")).toHaveTextContent("cotacoes:false estoque:true");
  });

  it("o topo mostra a situação e registra o dia de qualquer aba", async () => {
    comObra({ ...obra, avanco: 40, data_fim_prevista: "2027-03-18" });
    montar();
    expect(await screen.findByText(/% · entrega 18\/03\/2027/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar dia" }));
    fireEvent.click(screen.getByRole("button", { name: "form-dia" }));
    expect(screen.queryByRole("button", { name: "form-dia" })).not.toBeInTheDocument();
  });

  it("ver como o cliente aparece só com cliente ligado e permissão", async () => {
    comObra();
    const { unmount } = montar();
    fireEvent.click(await screen.findByRole("button", { name: "Ver como o cliente" }));
    expect(cliente.ver).toHaveBeenCalled();
    unmount();
    cliente.valor = null;
    montar();
    await screen.findByRole("heading", { name: "Residência Silva" });
    expect(screen.queryByRole("button", { name: "Ver como o cliente" })).not.toBeInTheDocument();
  });

  it("no celular, dentro do Diário o botão flutuante é o de gravar", async () => {
    mobile.value = true;
    comObra();
    montar("/obras/obra-1?tab=diario");
    await screen.findByTestId("aba-diario");
    expect(screen.queryByRole("button", { name: "Registrar dia" })).not.toBeInTheDocument();
  });

  it("atalhos das abas trocam de seção", async () => {
    comObra();
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "registrar-dia" }));
    expect(screen.getByRole("button", { name: "form-dia" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Tarefas" }));
    fireEvent.click(await screen.findByRole("button", { name: "montar-cronograma" }));
    expect(await screen.findByTestId("aba-cronograma")).toBeInTheDocument();
  });

  it("alerta de clima lista as etapas e leva ao cronograma", async () => {
    clima.alertas = [
      {
        tarefaId: "t-1",
        titulo: "Concretar laje",
        tipo: "concretagem",
        data: "2026-11-10",
        detalhe: "3 de 4 previsões indicam chuva, cerca de 18 mm",
        nivel: "provavel",
        motivo: "chuva",
      },
      {
        tarefaId: "t-2",
        titulo: "Içar treliça",
        tipo: "icamento",
        data: "2026-11-11",
        detalhe: "vento 60 km/h",
        motivo: "vento",
      },
    ];
    comObra();
    montar();
    expect(await screen.findByText("Clima pode atrapalhar 2 etapas")).toBeInTheDocument();
    expect(screen.getByText("Concretar laje")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver cronograma" }));
    expect(await screen.findByTestId("aba-cronograma")).toBeInTheDocument();
  });

  it("um alerta só usa o singular", async () => {
    clima.alertas = [
      {
        tarefaId: "t-1",
        titulo: "Concretar",
        tipo: "concretagem",
        data: "2026-11-10",
        motivo: "chuva",
        nivel: "possivel",
        detalhe: "2 de 4 previsões indicam chuva, cerca de 6 mm",
      },
    ];
    comObra();
    montar();
    expect(await screen.findByText("Clima pode atrapalhar uma etapa")).toBeInTheDocument();
  });

  it("editar fica no menu de ações e abre o formulário, também no celular", async () => {
    mobile.value = true;
    comObra();
    montar();
    await acaoDaObra("Editar");
    expect(screen.getByRole("dialog")).toHaveTextContent("form-obra");
  });

  it("excluir confirma, remove e volta para a lista", async () => {
    comObra();
    montar();
    await acaoDaObra("Excluir");
    expect(await screen.findByText(/^Excluir obra “.+”\?$/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Obra removida"));
    expect(fake.rpc).toHaveBeenCalledWith("rpc_soft_delete", { p_tabela: "obras", p_id: "obra-1" });
    expect(await screen.findByText("lista-obras")).toBeInTheDocument();
  });

  it("erro ao excluir mantém na página e avisa", async () => {
    rpcComEmpresa({ rpc_soft_delete: { data: null, error: new Error("sem permissão") } });
    comObra();
    montar();
    await acaoDaObra("Excluir");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível remover", { description: "sem permissão" })
    );
    expect(screen.queryByText("lista-obras")).not.toBeInTheDocument();
  });

  it("mantém a aba Cliente e acessos quando a obra é de outra empresa (ultra_admin gerencia qualquer empresa)", async () => {
    auth.empresaId = "emp-2";
    comObra();
    montar();
    expect(await screen.findByRole("heading", { name: "Residência Silva" })).toBeInTheDocument();
    expect(abas()).toContain("Cliente e acessos");
  });
});
