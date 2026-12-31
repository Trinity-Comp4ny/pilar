import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ChatMessage, Etapa, Saldo } from "./useChat";
import type { Conversa } from "./conversas";

// Tela dos agentes: time e sugestões no vazio, envio por Enter (Shift+Enter quebra linha), projeto em
// foco, prompt vindo do Início enviado uma vez, cada rascunho no card certo, histórico no
// painel, ações da resposta e a aba de pendências.

const h = vi.hoisted(() => ({
  messages: [] as ChatMessage[],
  loading: false,
  saldo: null as Saldo | null,
  send: vi.fn(),
  stop: vi.fn(),
  reset: vi.fn(),
  pendencias: [] as unknown[],
  fila: [] as unknown[],
  patchMensagem: vi.fn(),
  etapa: null as Etapa | null,
  sessionId: undefined as string | undefined,
  abrirConversa: vi.fn(),
  responderDeNovo: vi.fn(),
  conversas: [] as Conversa[],
  gravarVoto: vi.fn(),
  mudar: vi.fn(),
  apagar: vi.fn(),
}));
vi.mock("./useChat", () => ({
  useChat: () => ({
    messages: h.messages,
    send: h.send,
    stop: h.stop,
    loading: h.loading,
    reset: h.reset,
    saldo: h.saldo,
    patchMensagem: h.patchMensagem,
    etapa: h.etapa,
    abrindo: false,
    sessionId: h.sessionId,
    abrirConversa: h.abrirConversa,
    responderDeNovo: h.responderDeNovo,
    confirmarDraft: vi.fn(),
    cancelarDraft: vi.fn(),
    desfazer: vi.fn(),
    desfazerFolha: vi.fn(),
    executarAcao: vi.fn(),
    cancelarAcao: vi.fn(),
  }),
}));
vi.mock("./useConversas", () => ({
  useConversas: () => ({ data: h.conversas, isLoading: false, isError: false, refetch: vi.fn() }),
  useMudarConversa: () => ({ mutate: h.mudar }),
  useApagarConversa: () => ({ mutate: h.apagar }),
}));
vi.mock("./conversas", async (real) => ({ ...(await real<object>()), gravarVoto: h.gravarVoto }));
vi.mock("@/components/ui/sidebar", () => ({ useSidebar: () => ({ state: "expanded", isMobile: false }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: { first_name: "Matheus" } }) }));
vi.mock("@/hooks/useMcpFinanceiroCount", () => ({ useMcpFinanceiroCount: () => 0 }));
vi.mock("@/hooks/useEscopos", () => ({ usePendenciasAgentes: () => ({ data: h.pendencias }) }));
vi.mock("@/hooks/useAgentePendencias", () => ({
  useAgentePendencias: () => ({ data: h.fila, isLoading: false }),
}));
vi.mock("@/components/FeedbackDialog", () => ({
  FeedbackDialog: ({ open, mensagemInicial }: { open: boolean; mensagemInicial?: string }) =>
    open ? <pre data-testid="chamado">{mensagemInicial}</pre> : null,
}));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  return {
    supabase: {
      from: createSupabaseFrom(() => ({
        data: [
          { id: "p1", nome: "Residência Lima" },
          { id: "p2", nome: "Galpão Norte" },
        ],
      })).from,
    },
  };
});
vi.mock("@/components/PageHeader", () => ({
  PageHeader: ({
    title,
    center,
    children,
  }: {
    title: string;
    center?: React.ReactNode;
    children?: React.ReactNode;
  }) => (
    <header>
      <h2>{title}</h2>
      {center}
      {children}
    </header>
  ),
}));
vi.mock("./PendenciasTab", () => ({ PendenciasTab: () => <p>Fila de pendências</p> }));
const arq = vi.hoisted(() => ({
  anexo: null as unknown,
  anexar: vi.fn(),
  tirar: vi.fn(),
  enviar: vi.fn(),
  reusar: vi.fn(() => false),
}));
vi.mock("./useArquivos", () => ({ useArquivos: () => arq }));
// Cada card vira um marcador "card:entidade" para conferir o roteamento.
const card = vi.hoisted(
  () => (nome: string) => (p: { draft?: { entidade: string }; entidade?: string; tipo?: string }) =>
    `${nome}:${p.tipo ?? p.entidade ?? p.draft?.entidade ?? ""}`
);
vi.mock("./FichaCard", () => ({ FichaCard: card("ficha") }));
vi.mock("./FolhaCard", () => ({ FolhaCard: card("folha") }));
vi.mock("./SimpleEntityCard", () => ({ SimpleEntityCard: card("simples") }));
vi.mock("./AcaoCard", () => ({ AcaoCard: () => <p>acao</p> }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.scrollTo ??= () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import ChatPage from "./index";

function Local() {
  const l = useLocation();
  return <p data-testid="state">{JSON.stringify(l.state)}</p>;
}

function montar(state?: unknown) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[{ pathname: "/agentes", state }]}>
        <Routes>
          <Route
            path="/agentes"
            element={
              <>
                <ChatPage />
                <Local />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const draft = (entidade: string, status = "pendente") => ({
  runId: `r-${entidade}`,
  entidade,
  campos: {},
  custoCreditos: 1,
  status,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.messages = [];
  h.loading = false;
  h.saldo = null;
  h.pendencias = [];
  h.fila = [];
  h.etapa = null;
  h.sessionId = undefined;
  h.conversas = [];
  h.gravarVoto.mockResolvedValue(undefined);
  h.abrirConversa.mockResolvedValue(undefined);
});

describe("ChatPage", () => {
  it("vazio: convida a perguntar e envia por Enter", async () => {
    const user = userEvent.setup();
    montar();
    expect(screen.getByRole("heading", { name: "O que você precisa hoje?" })).toBeInTheDocument();
    const caixa = screen.getByLabelText("Mensagem para os agentes");
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    await user.type(caixa, "Quanto entrou{Shift>}{Enter}{/Shift}este mês?");
    expect(h.send).not.toHaveBeenCalled();
    await user.type(caixa, "{Enter}");
    expect(h.send).toHaveBeenCalledWith("Quanto entrou\neste mês?", {});
    expect(caixa).toHaveValue("");
  });

  it("projeto em foco vai junto no envio e pode ser removido", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("combobox", { name: "Escolher projeto em foco" }));
    await user.click(await screen.findByRole("option", { name: "Galpão Norte" }));
    const caixa = screen.getByPlaceholderText("Pergunte sobre o projeto");
    await user.type(caixa, "qual o prazo?");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(h.send).toHaveBeenCalledWith("qual o prazo?", { projetoId: "p2" });
    await user.click(screen.getByRole("button", { name: "Remover projeto em foco" }));
    expect(screen.getByPlaceholderText(/^Pergunte aos agentes/)).toBeInTheDocument();
  });

  it("prompt vindo do Início é enviado uma vez e o state é limpo", async () => {
    montar({ prompt: "  resumo do mês  " });
    await waitFor(() => expect(h.send).toHaveBeenCalledWith("resumo do mês"));
    expect(h.send).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("null"));
  });

  it("cada rascunho abre o card da entidade; resposta mostra o agente sem emoji", async () => {
    h.messages = [
      { id: "1", role: "user", content: "oi" },
      {
        id: "2",
        role: "assistant",
        content: "Você tem **3** projetos",
        agentes: [{ agente: "projetos", agente_label: "📁 Projetos" }],
      },
      { id: "3", role: "assistant", content: "Falhou", erro: true },
      ...["projeto", "receita", "despesa", "cartao", "folha", "cliente", "aditivo", "lead", "marco"].map((e, i) => ({
        id: `d${i}`,
        role: "assistant" as const,
        content: "",
        draft: draft(e) as ChatMessage["draft"],
      })),
      {
        id: "a",
        role: "assistant",
        content: "",
        acao: { operacao: "quitar", runId: "x", custoCreditos: 1, status: "pendente" },
      },
    ];
    h.saldo = { tokens_plano: 1000, tokens_comprado: 0, tokens_restantes: 800 };
    montar();
    expect(screen.getByText("Projetos")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Falhou")).toBeInTheDocument();
    // A ficha carrega sob demanda.
    await screen.findByText("ficha:projeto");
    for (const t of [
      "ficha:projeto",
      "ficha:receita",
      "ficha:despesa",
      "ficha:cartao",
      "folha:folha",
      "ficha:cliente",
      "ficha:aditivo",
      "ficha:lead",
      "simples:marco",
    ]) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
  });

  it("carregando mostra o status e o botão de parar", async () => {
    const user = userEvent.setup();
    h.loading = true;
    h.messages = [{ id: "1", role: "user", content: "oi" }];
    montar();
    expect(screen.getByRole("status")).toHaveTextContent("Entendendo o pedido");
    await user.click(screen.getByRole("button", { name: "Parar geração" }));
    expect(h.stop).toHaveBeenCalled();
  });

  it("a etapa que o servidor conta aparece no lugar da espera", () => {
    h.loading = true;
    h.etapa = { texto: "Consultando recebimentos", agente: "financeiro" };
    h.messages = [{ id: "1", role: "user", content: "oi" }];
    montar();
    expect(screen.getByRole("status")).toHaveTextContent("Consultando recebimentos");
  });

  it("agente escolhido troca as sugestões e vai junto no envio", async () => {
    montar();
    const comercial = screen.getByRole("button", { name: "Comercial" });
    await userEvent.click(comercial);
    expect(comercial).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar um lead" }));
    expect(h.send).toHaveBeenCalledWith("Cadastrar um lead", { agente: "comercial" });
  });

  it("nova conversa começa direto: a anterior fica no histórico", async () => {
    h.messages = [{ id: "1", role: "user", content: "oi" }];
    montar();
    await userEvent.click(screen.getByRole("button", { name: /Nova conversa/ }));
    expect(h.reset).toHaveBeenCalled();
  });

  it("pendências abrem pela gaveta, com a contagem", async () => {
    h.pendencias = [{}, {}];
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Abrir conversas, 2 pendências" }));
    const item = screen.getByRole("button", { name: /^Pendências/ });
    expect(item).toHaveTextContent("2");
    await userEvent.click(item);
    expect(screen.getByText("Fila de pendências")).toBeInTheDocument();
    expect(screen.queryByLabelText("Mensagem para os agentes")).not.toBeInTheDocument();
  });
});

describe("ChatPage: histórico", () => {
  const agora = new Date().toISOString();
  const lista: Conversa[] = [
    { id: "c1", titulo: "Recebimentos atrasados", fixada_em: null, ultima_mensagem_em: agora },
    { id: "c2", titulo: "Prazo do galpão", fixada_em: agora, ultima_mensagem_em: agora },
  ];
  const abrirGaveta = async () => {
    h.conversas = lista;
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Abrir conversas" }));
  };
  const opcao = async (titulo: string, nome: string) => {
    await userEvent.click(screen.getByRole("button", { name: `Opções de ${titulo}` }));
    await userEvent.click(await screen.findByRole("menuitem", { name: nome }));
  };

  it("agrupa, busca e abre a conversa", async () => {
    await abrirGaveta();
    expect(screen.getByRole("region", { name: "Fixadas" })).toHaveTextContent("Prazo do galpão");
    expect(screen.getByRole("region", { name: "Hoje" })).toHaveTextContent("Recebimentos atrasados");
    await userEvent.type(screen.getByLabelText("Buscar conversas"), "receb");
    expect(screen.queryByText("Prazo do galpão")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Recebimentos atrasados" }));
    expect(h.abrirConversa).toHaveBeenCalledWith("c1");
  });

  it("falha ao abrir avisa", async () => {
    h.abrirConversa.mockRejectedValue(new Error("x"));
    await abrirGaveta();
    await userEvent.click(screen.getByRole("button", { name: "Recebimentos atrasados" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it("fixa e desafixa", async () => {
    await abrirGaveta();
    await opcao("Prazo do galpão", "Desafixar");
    expect(h.mudar).toHaveBeenCalledWith({ id: "c2", fixada_em: null });
    await opcao("Recebimentos atrasados", "Fixar");
    expect(h.mudar).toHaveBeenLastCalledWith({ id: "c1", fixada_em: expect.any(String) });
  });

  it("renomeia com Enter; Esc desiste", async () => {
    await abrirGaveta();
    await opcao("Recebimentos atrasados", "Renomear");
    await userEvent.type(await screen.findByLabelText("Novo nome da conversa"), "{Escape}");
    expect(h.mudar).not.toHaveBeenCalled();
    await opcao("Recebimentos atrasados", "Renomear");
    const campo = await screen.findByLabelText("Novo nome da conversa");
    await userEvent.clear(campo);
    await userEvent.type(campo, "Cobranças de dezembro{Enter}");
    expect(h.mudar).toHaveBeenCalledWith({ id: "c1", titulo: "Cobranças de dezembro" });
  });

  it("apagar pede confirmação e limpa a tela quando é a conversa aberta", async () => {
    h.sessionId = "c1";
    await abrirGaveta();
    await opcao("Recebimentos atrasados", "Apagar");
    expect(h.apagar).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Apagar" }));
    expect(h.apagar).toHaveBeenCalledWith("c1");
    expect(h.reset).toHaveBeenCalled();
  });
});

describe("ChatPage: rolagem da conversa", () => {
  it("longe do fim mostra 'descer'; clicar rola até a última mensagem e esconde o botão", async () => {
    const user = userEvent.setup();
    h.messages = [
      { id: "1", role: "user", content: "oi" },
      { id: "2", role: "assistant", content: "olá" },
    ];
    montar();
    const area = screen.getByText("olá").closest(".overflow-y-auto") as HTMLDivElement;
    const scrollTo = vi.fn();
    area.scrollTo = scrollTo as unknown as typeof area.scrollTo;
    Object.defineProperty(area, "scrollHeight", { value: 2000, configurable: true });
    Object.defineProperty(area, "clientHeight", { value: 500, configurable: true });

    area.scrollTop = 1450; // perto do fim: sem botão
    fireEvent.scroll(area);
    expect(screen.queryByRole("button", { name: "Descer para a mensagem mais recente" })).not.toBeInTheDocument();

    area.scrollTop = 100; // longe do fim
    fireEvent.scroll(area);
    await user.click(screen.getByRole("button", { name: "Descer para a mensagem mais recente" }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: "smooth" });
    expect(screen.queryByRole("button", { name: "Descer para a mensagem mais recente" })).not.toBeInTheDocument();
  });
});

describe("ChatPage: conversa útil (SPEC 214)", () => {
  const resposta = (extra: Partial<ChatMessage> = {}): ChatMessage[] => [
    { id: "1", role: "user", content: "quantos m² este ano?" },
    {
      id: "2",
      role: "assistant",
      content: "Foram 1.450,5 m²",
      agentes: [{ agente: "projetos", agente_label: "Projetos" }],
      ...extra,
    },
  ];

  it("vazio sugere o que está aberto no escritório e envia a pergunta", async () => {
    h.fila = [
      { tipo: "pagamento_atrasado", severidade: "high" },
      { tipo: "pagamento_atrasado", severidade: "high" },
    ];
    montar();
    await userEvent.click(screen.getByText("2 contas a pagar vencidas"));
    expect(h.send).toHaveBeenCalledWith("Quais contas a pagar estão vencidas?", {});
  });

  it("joinha para baixo guarda o voto, pergunta o motivo e leva ao chamado", async () => {
    h.messages = resposta({ mensagemId: "m2" });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Resposta ruim" }));
    expect(h.patchMensagem.mock.calls[0][0]).toBe("2");
    expect(h.patchMensagem.mock.calls[0][1]({})).toEqual({ avaliacao: "nao" });
    expect(h.gravarVoto).toHaveBeenCalledWith("m2", { avaliacao: "nao" });
    await userEvent.click(screen.getByRole("button", { name: "Contar para a Pilar" }));
    expect(screen.getByTestId("chamado")).toHaveTextContent("Pergunta: quantos m² este ano?");
    expect(screen.getByTestId("chamado")).toHaveTextContent("Foram 1.450,5 m²");
    await userEvent.click(screen.getByRole("button", { name: "Número errado" }));
    expect(h.gravarVoto).toHaveBeenLastCalledWith("m2", { avaliacao: "nao", motivo_voto: "Número errado" });
    expect(screen.getByText(/Obrigado/)).toBeInTheDocument();
  });

  it("tocar de novo no joinha tira o voto", async () => {
    h.messages = resposta({ mensagemId: "m2", avaliacao: "sim" });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Resposta boa" }));
    expect(h.gravarVoto).toHaveBeenCalledWith("m2", { avaliacao: null });
  });

  it.each([
    ["sim", "Resposta boa", "text-positive-strong"],
    ["nao", "Resposta ruim", "text-negative-strong"],
  ] as const)("voto %s marca o joinha com a cor dele", (avaliacao, nome, cor) => {
    h.messages = resposta({ mensagemId: "m2", avaliacao });
    montar();
    expect(screen.getByRole("button", { name: nome }).firstElementChild).toHaveClass(cor);
  });

  it("copiar fica nas duas mensagens; responder de novo, só na última resposta", async () => {
    h.messages = [...resposta(), ...resposta().map((m) => ({ ...m, id: `b${m.id}` }))];
    montar();
    expect(screen.getAllByRole("button", { name: "Copiar mensagem" })).toHaveLength(4);
    await userEvent.click(screen.getByRole("button", { name: "Responder de novo" }));
    expect(h.responderDeNovo).toHaveBeenCalledTimes(1);
  });

  it("depois de preencher, refazer a conta manda a mesma pergunta", async () => {
    h.messages = resposta({ preencheu: true, completar: [] });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Refazer a conta" }));
    expect(h.send).toHaveBeenCalledWith("quantos m² este ano?", {});
  });

  it("erro e aviso de indisponível não pedem avaliação", () => {
    h.messages = [...resposta({ erro: true }), ...resposta({ sugerir: "x" }).map((m) => ({ ...m, id: `b${m.id}` }))];
    montar();
    expect(screen.queryByRole("button", { name: "Resposta boa" })).not.toBeInTheDocument();
  });
});

describe("arquivos", () => {
  const pdf = new File(["x"], "pix.pdf", { type: "application/pdf" });
  const montarPagina = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/agentes"]}>
          <ChatPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
  afterEach(() => {
    arq.anexo = null;
    h.messages = [];
  });

  it("solta, cola e escolhe: o arquivo vai para a caixa", () => {
    montarPagina();
    const caixa = screen.getByLabelText("Mensagem para os agentes");
    fireEvent.dragOver(caixa, { dataTransfer: { types: ["Files"], files: [pdf] } });
    expect(screen.getByText("Solte o arquivo aqui")).toBeInTheDocument();
    fireEvent.drop(caixa, { dataTransfer: { types: ["Files"], files: [pdf] } });
    expect(screen.queryByText("Solte o arquivo aqui")).not.toBeInTheDocument();
    fireEvent.paste(caixa, { clipboardData: { files: [pdf] } });
    fireEvent.change(screen.getByLabelText("Arquivo para os agentes"), { target: { files: [pdf] } });
    expect(arq.anexar.mock.calls).toEqual([[pdf], [pdf], [pdf]]);
  });

  it("com anexo dá para enviar sem texto, e o agente de texto não é chamado", () => {
    arq.anexo = { arquivo: pdf, tipo: "pdf", detalhe: "PDF, 1 KB" };
    montarPagina();
    expect(screen.getByText("pix.pdf")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(arq.enviar).toHaveBeenCalledWith("", {});
    fireEvent.click(screen.getByRole("button", { name: "Tirar arquivo" }));
    expect(arq.tirar).toHaveBeenCalled();
  });

  it("resposta lida de arquivo diz a origem e não oferece refazer", () => {
    h.messages = [
      { id: "1", role: "user", content: "O que dá?", arquivo: { nome: "pix.pdf", tipo: "pdf", detalhe: "PDF, 1 KB" } },
      {
        id: "2",
        role: "assistant",
        content: "É um comprovante.",
        lidoDe: "do PDF",
        agentes: [{ agente: "financeiro", agente_label: "Financeiro" }],
      },
    ] as never;
    montarPagina();
    expect(screen.getByText("Lido do PDF")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Responder de novo" })).not.toBeInTheDocument();
  });
});
