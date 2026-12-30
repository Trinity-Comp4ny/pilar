import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  isAdmin: true,
  apps: [] as unknown[],
  appsEstado: { isLoading: false, isError: false },
  refetch: vi.fn(),
  revogar: vi.fn(),
  status: { data: { conectado: false, email: null, conectadoEm: null }, isLoading: false, isError: false } as Record<
    string,
    unknown
  >,
  conectar: vi.fn(),
  desconectar: vi.fn(),
  agenda: { data: { conectado: false, reconectar: false }, isLoading: false, isError: false } as Record<
    string,
    unknown
  >,
  conectarAgenda: vi.fn(),
  desconectarAgenda: vi.fn(),
  definirAviso: vi.fn(),
  definirModo: vi.fn(),
  agendas: [] as unknown[],
  definirAgenda: vi.fn(),
  sincronizar: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../integracoes/appsDeIa", () => ({
  useAppsDeIa: () => ({ data: h.apps, ...h.appsEstado, refetch: h.refetch }),
  revogarConexao: h.revogar,
}));
vi.mock("../integracoes/DetalheApp", () => ({
  DetalheApp: ({ onVerHistorico }: { onVerHistorico: () => void }) => (
    <button type="button" onClick={onVerHistorico}>
      Ver histórico
    </button>
  ),
}));
vi.mock("../PedidosDoApp", () => ({
  PedidosDoApp: ({ excluir }: { excluir: string[] }) => <p>histórico sem {excluir.join(",")}</p>,
}));
vi.mock("../Autodesk", () => ({ LinhaAutodesk: () => null }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ isAdmin: h.isAdmin }) }));
vi.mock("@/hooks/useGoogleDrive", () => ({ CHAVE_STATUS_DRIVE: ["s"], useStatusDrive: () => h.status }));
vi.mock("@/lib/googleDrive", () => ({ conectarGoogleDrive: h.conectar, desconectarDrive: h.desconectar }));
vi.mock("@/hooks/useGoogleAgenda", () => ({
  CHAVE_STATUS_AGENDA: ["a"],
  CHAVE_EVENTOS_AGENDA: ["b"],
  CHAVE_AGENDAS_DA_CONTA: ["c"],
  useStatusAgenda: () => h.agenda,
  useAgendasDaConta: () => ({ data: h.agendas }),
}));
vi.mock("@/lib/googleAgenda", () => ({
  OPCOES_COMPARTILHAMENTO: [
    { valor: "ninguem", rotulo: "Ninguém" },
    { valor: "ocupado", rotulo: "Só ocupado" },
    { valor: "detalhes", rotulo: "Detalhes" },
  ],
  definirCompartilhamento: h.definirModo,
  OPCOES_AVISO: [
    { valor: 10, rotulo: "10 minutos antes" },
    { valor: 30, rotulo: "30 minutos antes" },
  ],
  conectarGoogleAgenda: h.conectarAgenda,
  desconectarAgenda: h.desconectarAgenda,
  definirAvisoPadrao: h.definirAviso,
  definirAgendaVisivel: h.definirAgenda,
  sincronizarAgenda: h.sincronizar,
}));
vi.mock("sonner", () => ({ toast: h.toast }));

import { IntegracoesPanel } from "./IntegracoesPanel";

// Select do Radix no jsdom.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

const abrir = () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IntegracoesPanel />
    </QueryClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  h.isAdmin = true;
  h.apps = [];
  h.appsEstado = { isLoading: false, isError: false };
  h.status = { data: { conectado: false, email: null, conectadoEm: null }, isLoading: false, isError: false };
  h.conectar.mockResolvedValue(undefined);
  h.desconectar.mockResolvedValue({ ok: true });
  h.agenda = { data: { conectado: false, reconectar: false }, isLoading: false, isError: false };
  h.conectarAgenda.mockResolvedValue(undefined);
  h.desconectarAgenda.mockResolvedValue({ ok: true });
  h.definirAviso.mockResolvedValue(undefined);
  h.definirModo.mockResolvedValue(undefined);
  h.agendas = [];
  h.definirAgenda.mockResolvedValue(undefined);
  h.sincronizar.mockResolvedValue({ ok: true, eventos: 3 });
});

const conectada = (extra: Record<string, unknown> = {}) => ({
  data: {
    conectado: true,
    reconectar: false,
    email: "ana@vrz.com",
    sincronizadoEm: null,
    lembreteMinutos: 10,
    ...extra,
  },
  isLoading: false,
  isError: false,
});
const gerenciarAgenda = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /^Google Agenda/ }));
const opcoes = async (user: ReturnType<typeof userEvent.setup>, nome: string, item: string) => {
  await user.click(screen.getByRole("button", { name: `Opções de ${nome}` }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

describe("IntegracoesPanel: Google Agenda", () => {
  it("qualquer pessoa conecta a própria agenda, mesmo sem ser admin", async () => {
    h.isAdmin = false;
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Conectar Google Agenda" }));
    expect(h.conectarAgenda).toHaveBeenCalled();
  });

  it("acesso revogado no Google pede para reconectar", async () => {
    h.agenda = conectada({ reconectar: true });
    const user = abrir();
    expect(screen.getByText("Conecte de novo")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Conectar Google Agenda" }));
    expect(h.conectarAgenda).toHaveBeenCalled();
    await gerenciarAgenda(user);
    expect(screen.getByText(/recusou o acesso/)).toBeInTheDocument();
  });

  it("conectado mostra a conta e desconecta pelo menu, com confirmação", async () => {
    h.agenda = conectada();
    const user = abrir();
    expect(screen.getByText("Conectado · ana@vrz.com")).toBeInTheDocument();
    await opcoes(user, "Google Agenda", "Desconectar");
    await user.click(screen.getByRole("button", { name: "Desconectar" }));
    await waitFor(() => expect(h.desconectarAgenda).toHaveBeenCalled());
    expect(h.toast.success).toHaveBeenCalledWith("Google Agenda desconectado", expect.anything());
  });

  it("lista as agendas da conta; ligar uma sincroniza, desligar não", async () => {
    h.agenda = {
      data: { conectado: true, reconectar: false, email: "ana@vrz.com", sincronizadoEm: null, lembreteMinutos: 10 },
      isLoading: false,
      isError: false,
    };
    h.agendas = [
      {
        id: "c1",
        calendario_id: "ana@vrz.com",
        nome: "ana@vrz.com",
        cor: "#9fe1e7",
        principal: true,
        pode_editar: true,
        visivel: true,
      },
      {
        id: "c2",
        calendario_id: "obra@group",
        nome: "Obras",
        cor: null,
        principal: false,
        pode_editar: false,
        visivel: false,
      },
    ];
    const user = abrir();
    await gerenciarAgenda(user);
    const lista = screen.getByRole("list", { name: "Agendas do Google" });
    expect(within(lista).getByText("principal")).toBeInTheDocument();
    expect(within(lista).getByText("só leitura")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Obras/ }));
    await waitFor(() => expect(h.definirAgenda).toHaveBeenCalledWith("c2", true));
    expect(h.sincronizar).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("checkbox", { name: /ana@vrz\.com/ }));
    await waitFor(() => expect(h.definirAgenda).toHaveBeenCalledWith("c1", false));
    expect(h.sincronizar).toHaveBeenCalledTimes(1);
  });

  it("muda o aviso padrão das reuniões (10 min de partida)", async () => {
    h.agenda = {
      data: { conectado: true, reconectar: false, email: "ana@vrz.com", sincronizadoEm: null, lembreteMinutos: 10 },
      isLoading: false,
      isError: false,
    };
    const user = abrir();
    await gerenciarAgenda(user);
    const seletor = screen.getByRole("combobox", { name: "Avisar antes das reuniões" });
    expect(seletor).toHaveTextContent("10 minutos antes");
    await user.click(seletor);
    await user.click(await screen.findByRole("option", { name: "Não avisar" }));
    await waitFor(() => expect(h.definirAviso).toHaveBeenCalledWith(null));
    expect(h.toast.success).toHaveBeenCalledWith("Aviso das reuniões atualizado");
  });

  it("escolhe quem da empresa vê a agenda (padrão: só ocupado)", async () => {
    h.agenda = {
      data: {
        conectado: true,
        reconectar: false,
        email: "ana@vrz.com",
        sincronizadoEm: null,
        lembreteMinutos: 10,
        compartilhamento: "ocupado",
      },
      isLoading: false,
      isError: false,
    };
    const user = abrir();
    await gerenciarAgenda(user);
    const seletor = screen.getByRole("combobox", { name: "Quem da empresa vê a minha agenda" });
    expect(seletor).toHaveTextContent("Só ocupado");
    await user.click(seletor);
    await user.click(await screen.findByRole("option", { name: "Detalhes" }));
    await waitFor(() => expect(h.definirModo).toHaveBeenCalledWith("detalhes"));
    expect(h.toast.success).toHaveBeenCalledWith("Quem vê a sua agenda foi atualizado");
  });
});

describe("IntegracoesPanel: Google Drive", () => {
  it("admin conecta: o botão fica esperando enquanto vai para o Google", async () => {
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Conectar Google Drive" }));
    expect(h.conectar).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Conectar Google Drive" })).toBeDisabled();
  });

  it("falha ao abrir o Google avisa e libera o botão", async () => {
    h.conectar.mockRejectedValueOnce(new Error("x"));
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Conectar Google Drive" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Conectar Google Drive" })).toBeEnabled();
  });

  it("membro não conecta: pede ao admin", () => {
    h.isAdmin = false;
    abrir();
    expect(screen.queryByRole("button", { name: "Conectar Google Drive" })).not.toBeInTheDocument();
    expect(screen.getByText(/Peça ao admin/)).toBeInTheDocument();
  });

  it("conectado mostra a conta e o admin desconecta com confirmação", async () => {
    h.status = {
      data: { conectado: true, email: "drive@vrz.com", conectadoEm: null },
      isLoading: false,
      isError: false,
    };
    const user = abrir();
    expect(screen.getByText("Conectado · drive@vrz.com")).toBeInTheDocument();
    await opcoes(user, "Google Drive", "Desconectar");
    await user.click(screen.getByRole("button", { name: "Desconectar" }));
    await waitFor(() => expect(h.desconectar).toHaveBeenCalled());
    expect(h.toast.success).toHaveBeenCalledWith("Google Drive desconectado", expect.anything());
  });
});

describe("IntegracoesPanel: apps de IA", () => {
  const app = {
    nome: "Claude",
    atual: { id: "novo" },
    antigas: [{ id: "velho" }],
  };

  it("sem app, Claude e ChatGPT aparecem com botão de conectar", async () => {
    const user = abrir();
    expect(screen.getByRole("button", { name: "Conectar ChatGPT" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Conectar Claude" }));
    const endereco = screen.getByRole<HTMLInputElement>("textbox", { name: "Endereço do conector" });
    expect(endereco.value).toMatch(/\/functions\/v1\/mcp$/);
    await user.click(screen.getByRole("button", { name: "Copiar" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Endereço copiado"));
    expect(screen.getByRole("link", { name: "Abrir o Claude" })).toHaveAttribute(
      "href",
      "https://claude.ai/customize/connectors"
    );
    await user.keyboard("{Escape}");
    await waitFor(() => expect(h.refetch).toHaveBeenCalled());
  });

  it("app conectado troca o botão pelo estado; o outro segue com o botão", () => {
    h.apps = [app];
    abrir();
    expect(screen.queryByRole("button", { name: "Conectar Claude" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conectar ChatGPT" })).toBeInTheDocument();
  });

  it("enquanto carrega não mostra linha nenhuma, só o esqueleto", () => {
    h.appsEstado = { isLoading: true, isError: false };
    abrir();
    expect(screen.getByRole("status")).toHaveTextContent("Carregando integrações");
    expect(screen.queryByRole("list", { name: "Integrações" })).not.toBeInTheDocument();
  });

  it("erro ao listar oferece tentar de novo", async () => {
    h.appsEstado = { isLoading: false, isError: true };
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Tentar Claude novamente" }));
    expect(h.refetch).toHaveBeenCalled();
  });

  it("uma linha por app; abre os detalhes e o histórico, e volta", async () => {
    h.apps = [app, { nome: "Outro", atual: { id: "x" }, antigas: [] }];
    const user = abrir();
    await user.click(screen.getByRole("button", { name: /^Claude/ }));
    await user.click(screen.getByRole("button", { name: "Ver histórico" }));
    expect(screen.getByText("histórico sem x")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("list", { name: "Integrações" })).toBeInTheDocument();
  });

  it("desconectar tira todas as conexões do app", async () => {
    h.apps = [app];
    const user = abrir();
    await opcoes(user, "Claude", "Desconectar");
    await user.click(screen.getByRole("button", { name: "Desconectar" }));
    await waitFor(() => expect(h.revogar).toHaveBeenCalledTimes(2));
    expect(h.revogar.mock.calls).toEqual([["novo"], ["velho"]]);
  });
});
