import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ClienteDashboard from "./ClienteDashboard";

const h = vi.hoisted(() => ({
  rpcs: {} as Record<string, { data: unknown; error: unknown }>,
  rpc: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: h.rpc, auth: { getSession: h.getSession } },
}));
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const ACCOUNT = { id: "c1", cliente_id: "cl1", empresa_id: "e1", nome: "Marina Prado", email: "marina@seed.test" };

const PROJETO = {
  projeto_id: "p1",
  projeto_nome: "Residência Seed",
  projeto_codigo: "P-01",
  projeto_status: "Em Andamento",
  data_inicio: "2026-01-10",
  data_previsao: "2026-06-30",
  valor_contrato: 1000,
  disciplinas: [{ status: "Concluído" }, { status: "Concluído" }, { status: "Em Andamento" }, { status: "A Fazer" }],
  empresa_nome: "Escritório Seed",
};

const ProjetoAberto = () => <div data-testid="projeto">{(useLocation().state as { nome?: string } | null)?.nome}</div>;

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/cliente/dashboard"]}>
        <Routes>
          <Route path="/cliente" element={<Outlet context={ACCOUNT} />}>
            <Route path="dashboard" element={<ClienteDashboard />} />
          </Route>
          <Route path="/cliente/login" element={<div data-testid="login" />} />
          <Route path="/cliente/projeto/:id" element={<ProjetoAberto />} />
          <Route path="/gestao/clientes" element={<div data-testid="painel" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  sessionStorage.setItem("pilar_portal_token", "tok");
  h.getSession.mockResolvedValue({ data: { session: null } });
  h.rpcs = {
    get_cliente_projetos: { data: [PROJETO], error: null },
    get_cliente_obras: { data: [], error: null },
    portal_logout: { data: null, error: null },
  };
  h.rpc.mockImplementation((name: string) => Promise.resolve(h.rpcs[name] ?? { data: null, error: null }));
});

describe("ClienteDashboard", () => {
  it("abrir um projeto leva o nome junto, para o título aparecer antes do dado", async () => {
    renderPage();
    await userEvent.click(await screen.findByText("Residência Seed"));
    expect(screen.getByTestId("projeto")).toHaveTextContent("Residência Seed");
  });

  it("saúda pelo primeiro nome e lista projetos com progresso por etapas", async () => {
    renderPage();
    expect(screen.getByText("Olá, Marina")).toBeInTheDocument();
    expect(await screen.findByText("Residência Seed")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Etapas concluídas" })).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByText("30/06/2026")).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("get_cliente_projetos", { p_token: "tok" });
  });

  it("refaz a consulta com a mesma sessão após uma falha, sem recarregar a página", async () => {
    h.rpcs.get_cliente_projetos = { data: null, error: new Error("falha de rede") };
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar seus projetos");
    h.rpcs.get_cliente_projetos = { data: [PROJETO], error: null };
    await userEvent.setup().click(screen.getByRole("button", { name: /Tentar carregar projetos novamente/ }));
    expect(await screen.findByText("Residência Seed")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("o nome do projeto é o título do cartão que leva ao detalhe", async () => {
    renderPage();
    const link = (await screen.findAllByRole("link")).find((l) =>
      l.getAttribute("href")?.startsWith("/cliente/projeto/")
    );
    expect(within(link!).getByRole("heading", { level: 3 })).toHaveTextContent(/\S/);
  });

  it("projeto sem disciplinas mostra 0% e datas ausentes como traço", async () => {
    h.rpcs.get_cliente_projetos = {
      data: [{ ...PROJETO, disciplinas: [], data_inicio: null, data_previsao: null }],
      error: null,
    };
    renderPage();
    expect(await screen.findByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("A definir")).toBeInTheDocument();
  });

  it("Pendências do início juntam as solicitações de projetos e obras, com a origem", async () => {
    const base = { status: "pendente", descricao: null, tipo: "aprovacao", drive_url: null, disciplina_nome: null };
    h.rpcs.portal_listar_solicitacoes = {
      data: [
        {
          ...base,
          id: "s1",
          titulo: "Aprovar piso",
          obra_nome: "Casa Lago",
          projeto_nome: null,
          created_at: "2026-11-10",
        },
        {
          ...base,
          id: "s2",
          titulo: "Enviar RG",
          obra_nome: null,
          projeto_nome: "Residência Seed",
          created_at: "2026-11-11",
        },
        {
          ...base,
          id: "s3",
          status: "aprovado",
          titulo: "Já feita",
          obra_nome: null,
          projeto_nome: "X",
          created_at: "2026-11-01",
        },
      ],
      error: null,
    };
    renderPage();
    expect(await screen.findByText("Aprovar piso")).toBeInTheDocument();
    expect(screen.getByText("Obra: Casa Lago")).toBeInTheDocument();
    expect(screen.getByText("Enviar RG")).toBeInTheDocument();
    expect(screen.queryByText("Já feita")).not.toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("portal_listar_solicitacoes", {
      p_token: "tok",
      p_projeto_id: null,
      p_obra_id: null,
    });
  });

  it("sem solicitações o início diz que está em dia", async () => {
    h.rpcs.portal_listar_solicitacoes = { data: [], error: null };
    renderPage();
    expect(await screen.findByText("Nada pendente. Você está em dia.")).toBeInTheDocument();
  });

  describe("dinheiro em Precisa de você", () => {
    const PARCELA = {
      id: "r1",
      projeto_id: "p1",
      projeto_nome: "Residência Seed",
      descricao: "Entrada",
      valor: 1500,
      data_vencimento: "2020-01-10",
      data_recebimento: null,
      status: "Atrasado",
      informe: null,
    };
    const financeiro = (extra: object) => ({
      data: { pix_chave: null, pix_instrucoes: null, propostas: [], parcelas: [], ...extra },
      error: null,
    });
    const EM_DIA = "Nada pendente. Você está em dia.";
    beforeEach(() => {
      h.rpcs.portal_listar_solicitacoes = { data: [], error: null };
    });

    it("parcela em atraso aparece no início, leva ao financeiro do projeto e tira o 'em dia'", async () => {
      h.rpcs.portal_financeiro = financeiro({ parcelas: [PARCELA, { ...PARCELA, id: "r2", status: "Recebido" }] });
      renderPage();
      expect(await screen.findByText("1 parcela em atraso")).toBeInTheDocument();
      expect(screen.getByText(/Residência Seed · .*1\.500,00 · venceu em 10\/01\/2020/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Ver parcela" })).toHaveAttribute(
        "href",
        "/cliente/projeto/p1/financeiro"
      );
      expect(screen.queryByText(EM_DIA)).not.toBeInTheDocument();
    });

    it("comprovante em conferência não é pendência do cliente", async () => {
      h.rpcs.portal_financeiro = financeiro({ parcelas: [{ ...PARCELA, informe: { status: "em_analise" } }] });
      renderPage();
      expect(await screen.findByText(EM_DIA)).toBeInTheDocument();
    });

    it("comprovante recusado volta para o cliente", async () => {
      h.rpcs.portal_financeiro = financeiro({ parcelas: [{ ...PARCELA, informe: { status: "recusado" } }] });
      renderPage();
      expect(await screen.findByText("1 comprovante recusado")).toBeInTheDocument();
      expect(screen.queryByText("1 parcela em atraso")).not.toBeInTheDocument();
    });

    it("proposta sem aceite aparece, e as parcelas dela não são cobradas", async () => {
      h.rpcs.portal_financeiro = financeiro({
        propostas: [{ projeto_id: "p1", projeto_nome: "Residência Seed" }],
        parcelas: [PARCELA],
      });
      renderPage();
      expect(await screen.findByText("Proposta aguardando sua aprovação")).toBeInTheDocument();
      expect(screen.queryByText("1 parcela em atraso")).not.toBeInTheDocument();
      expect(screen.queryByText(EM_DIA)).not.toBeInTheDocument();
    });

    it("falha ao ler as parcelas não vira 'em dia'", async () => {
      h.rpcs.portal_financeiro = { data: null, error: new Error("falha") };
      renderPage();
      expect(await screen.findByText("Não foi possível conferir suas parcelas agora.")).toBeInTheDocument();
      expect(screen.queryByText(EM_DIA)).not.toBeInTheDocument();
      h.rpcs.portal_financeiro = financeiro({});
      await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
      expect(await screen.findByText(EM_DIA)).toBeInTheDocument();
    });
  });

  it("clicar no projeto abre o detalhe", async () => {
    renderPage();
    await userEvent.setup().click(await screen.findByText("Residência Seed"));
    expect(await screen.findByTestId("projeto")).toBeInTheDocument();
  });

  it("sem projetos nem obras mostra estado vazio com contato de suporte", async () => {
    h.rpcs.get_cliente_projetos = { data: [], error: null };
    renderPage();
    expect(await screen.findByText("Você ainda não tem projetos liberados")).toBeInTheDocument();
    expect(screen.getByText("Fale com o escritório para liberar seu acesso.")).toBeInTheDocument();
    // S4: o contato agora é o botão primário do EmptyState ("Falar com o escritório"),
    // que abre o mailto do suporte via onClick — não há mais link <a> no estado vazio.
    expect(screen.getByRole("button", { name: "Falar com o escritório" })).toBeInTheDocument();
  });

  it("erro ao carregar mostra mensagem amigável sem detalhe técnico", async () => {
    h.rpcs.get_cliente_projetos = {
      data: null,
      error: new Error("permission denied for function get_cliente_projetos"),
    };
    renderPage();
    expect(await screen.findByText(/Não foi possível carregar seus projetos agora/)).toBeInTheDocument();
    expect(screen.queryByText(/permission denied/)).not.toBeInTheDocument();
    expect(screen.queryByText("Você ainda não tem projetos liberados")).not.toBeInTheDocument();
  });

  it("obras liberadas aparecem mesmo sem projetos", async () => {
    h.rpcs.get_cliente_projetos = { data: [], error: null };
    h.rpcs.get_cliente_obras = {
      data: [
        {
          id: "o1",
          nome: "Obra Seed",
          status: "em_andamento",
          avanco_pct: 35,
          data_inicio_prevista: null,
          data_fim_prevista: null,
        },
      ],
      error: null,
    };
    renderPage();
    expect(await screen.findByText("Obra Seed")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Tarefas concluídas" })).toHaveAttribute("aria-valuenow", "35");
    expect(screen.queryByText("Você ainda não tem projetos liberados")).not.toBeInTheDocument();
  });

  it("cliente comum não vê 'Voltar ao painel'", async () => {
    renderPage();
    await screen.findByText("Residência Seed");
    expect(screen.queryByRole("button", { name: "Voltar ao painel" })).not.toBeInTheDocument();
  });

  it("admin pré-visualizando (com sessão interna) vê 'Voltar ao painel'", async () => {
    h.getSession.mockResolvedValue({ data: { session: { user: { id: "admin" } } } });
    renderPage();
    await userEvent.setup().click(await screen.findByRole("button", { name: "Voltar ao painel" }));
    expect(await screen.findByTestId("painel")).toBeInTheDocument();
  });

  it("Sair invalida o token no servidor, limpa local e volta ao login", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Marina/ }));
    await user.click(await screen.findByRole("menuitem", { name: /Sair/ }));
    expect(await screen.findByTestId("login")).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("portal_logout", { p_token: "tok" });
    expect(sessionStorage.getItem("pilar_portal_token")).toBeNull();
  });

  it("Sair limpa o token mesmo se o logout no servidor falhar", async () => {
    h.rpc.mockImplementation((name: string) =>
      name === "portal_logout"
        ? Promise.reject(new Error("offline"))
        : Promise.resolve(h.rpcs[name] ?? { data: null, error: null })
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Marina/ }));
    await user.click(await screen.findByRole("menuitem", { name: /Sair/ }));
    expect(await screen.findByTestId("login")).toBeInTheDocument();
    expect(sessionStorage.getItem("pilar_portal_token")).toBeNull();
  });

  it("Trocar senha abre o diálogo com o formulário e Cancelar fecha", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Marina/ }));
    await user.click(await screen.findByRole("menuitem", { name: /Trocar senha/ }));
    expect(await screen.findByRole("dialog", { name: "Trocar senha" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
