import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  chamados: [] as unknown[],
  mensagens: [] as unknown[],
  eventos: [] as unknown[],
  responder: vi.fn(),
  anexar: vi.fn(),
  marcarLidos: vi.fn(),
}));
vi.mock("@/hooks/useNotificacoes", () => ({ useMarcarLidasPorLink: () => ({ mutate: h.marcarLidos }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useChamados", () => ({
  urlAnexoChamado: vi.fn(),
  MAX_ANEXOS_RESPOSTA: 5,
  enviarAnexoChamado: (...a: unknown[]) => h.anexar(...a),
  useEventosChamado: () => ({ data: h.eventos, isLoading: false, isError: false }),
  useMeusChamados: () => ({ data: h.chamados, isLoading: false, error: null, refetch: vi.fn() }),
  useMensagensChamado: () => ({ data: h.mensagens, isLoading: false, isError: false }),
  useResponderChamado: () => ({ mutateAsync: h.responder, isPending: false }),
}));
vi.mock("@/components/FeedbackDialog", () => ({
  FeedbackDialog: ({ open }: { open: boolean }) => (open ? <p>formulário aberto</p> : null),
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({
    title,
    actions,
    children,
  }: {
    title: string;
    actions?: React.ReactNode;
    children: React.ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      {actions}
      {children}
    </main>
  ),
}));

import MeusChamados from "./index";

const chamado = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  protocolo: "CH-2026-000001",
  categoria: "bug",
  tipo: "bug",
  titulo: "Erro ao salvar",
  descricao: "O botão não responde",
  status_atendimento: "aguardando_cliente",
  print_path: null,
  created_at: "2026-11-05T10:00:00Z",
  ultima_interacao_em: "2026-11-06T10:00:00Z",
  resolvido_em: null,
  ...over,
});
const mensagem = (id: string, visibilidade: string, conteudo: string) => ({
  id,
  tipo_autor: "pilar",
  conteudo,
  visibilidade,
  anexos: [],
  created_at: "2026-11-06T10:00:00Z",
});

function montar(url = "/meus-chamados") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <MeusChamados />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.chamados = [chamado(), chamado({ id: "c2", titulo: "Antigo", status_atendimento: "resolvido" })];
  h.mensagens = [mensagem("m1", "publica", "Qual conta?"), mensagem("m2", "interna", "segredo da equipe")];
  h.eventos = [];
  h.responder.mockResolvedValue("m9");
  h.anexar.mockResolvedValue({ path: "u1/a.png" });
});

describe("Meus chamados", () => {
  it("mostra o dia da última interação", () => {
    h.chamados = [chamado({ ultima_interacao_em: "2026-11-06T12:30:00Z" })];
    montar();
    expect(screen.getByText(/06\/11\/2026/)).toBeInTheDocument();
    expect(screen.queryByText("Invalid Date")).not.toBeInTheDocument();
  });

  it("separa em aberto de resolvidos e abre o formulário", async () => {
    const user = userEvent.setup();
    montar();
    expect(screen.getByText("Erro ao salvar")).toBeInTheDocument();
    expect(screen.queryByText("Antigo")).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Resolvidos" }));
    expect(screen.getByText("Antigo")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Enviar feedback/ }));
    expect(screen.getByText("formulário aberto")).toBeInTheDocument();
  });

  it("o link do aviso abre a conversa, sem nota interna, e envia a resposta", async () => {
    const user = userEvent.setup();
    montar("/meus-chamados?chamado=c1");
    const painel = await screen.findByRole("dialog");
    expect(within(painel).getByText("Qual conta?")).toBeInTheDocument();
    expect(within(painel).queryByText("segredo da equipe")).not.toBeInTheDocument();
    await user.type(within(painel).getByRole("textbox", { name: "Sua resposta" }), " Itaú ");
    await user.click(within(painel).getByRole("button", { name: "Enviar resposta" }));
    expect(h.responder).toHaveBeenCalledWith(
      expect.objectContaining({ chamadoId: "c1", conteudo: "Itaú", anexos: [] })
    );
  });

  it("anexa imagens à resposta: sobe cada uma e manda os paths na RPC", async () => {
    const user = userEvent.setup();
    montar("/meus-chamados?chamado=c1");
    const painel = await screen.findByRole("dialog");
    await user.type(within(painel).getByRole("textbox", { name: "Sua resposta" }), "segue o print");
    const arquivo = new File(["x"], "erro.png", { type: "image/png" });
    await user.upload(within(painel).getByLabelText("Anexar imagem", { selector: "input" }), arquivo);
    expect(within(painel).getByText("erro.png")).toBeInTheDocument();
    await user.click(within(painel).getByRole("button", { name: "Enviar resposta" }));
    expect(h.anexar).toHaveBeenCalledWith("u1", arquivo);
    expect(h.responder).toHaveBeenCalledWith(
      expect.objectContaining({ conteudo: "segue o print", anexos: [{ path: "u1/a.png" }] })
    );
  });

  it("remover a imagem antes de enviar não sobe o arquivo", async () => {
    const user = userEvent.setup();
    montar("/meus-chamados?chamado=c1");
    const painel = await screen.findByRole("dialog");
    await user.type(within(painel).getByRole("textbox", { name: "Sua resposta" }), "oi");
    await user.upload(
      within(painel).getByLabelText("Anexar imagem", { selector: "input" }),
      new File(["x"], "erro.png", { type: "image/png" })
    );
    await user.click(within(painel).getByRole("button", { name: "Remover erro.png" }));
    await user.click(within(painel).getByRole("button", { name: "Enviar resposta" }));
    expect(h.anexar).not.toHaveBeenCalled();
  });

  it("mostra na conversa a reabertura do chamado", async () => {
    h.eventos = [
      {
        id: "e1",
        tipo: "status",
        de: "resolvido",
        para: "aguardando_pilar",
        reabertura: true,
        tipo_autor: "cliente",
        created_at: "2026-11-07T10:00:00Z",
      },
    ];
    montar("/meus-chamados?chamado=c1");
    const painel = await screen.findByRole("dialog");
    expect(within(painel).getByText(/Chamado reaberto/)).toBeInTheDocument();
  });

  it("abrir o chamado marca como lidos os avisos dele no sino", async () => {
    montar("/meus-chamados?chamado=c1");
    await screen.findByRole("dialog");
    expect(h.marcarLidos).toHaveBeenCalledWith("/meus-chamados?chamado=c1");
    expect(h.marcarLidos).toHaveBeenCalledTimes(1);
  });

  it("chamado encerrado não aceita resposta", async () => {
    h.chamados = [chamado({ status_atendimento: "encerrado" })];
    montar("/meus-chamados?chamado=c1");
    const painel = await screen.findByRole("dialog");
    expect(within(painel).getByText(/foi encerrado/)).toBeInTheDocument();
    expect(within(painel).queryByRole("textbox")).not.toBeInTheDocument();
  });
});
