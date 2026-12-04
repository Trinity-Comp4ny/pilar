import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificacoesPanel } from "./NotificacoesPanel";
import { PermissaoNegadaError } from "@/lib/push";
import type { AparelhoPush, EstadoPush } from "@/hooks/usePushNotificacoes";

const h = vi.hoisted(() => ({
  estado: null as EstadoPush | null,
  aparelhos: [] as AparelhoPush[],
  ativar: vi.fn(),
  remover: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/hooks/usePushNotificacoes", () => ({
  usePushEstado: () => ({ data: h.estado, isLoading: false }),
  usePushAparelhos: () => ({ data: h.aparelhos }),
  useAtivarPush: () => ({ mutate: h.ativar, isPending: false }),
  useRemoverAparelhoPush: () => ({ mutate: h.remover, isPending: false, variables: undefined }),
}));
vi.mock("@/pages/notificacoes/PreferenciasCategorias", () => ({
  PreferenciasCategorias: () => <div data-testid="grade-preferencias" />,
}));
vi.mock("sonner", () => ({ toast: h.toast }));

const base: EstadoPush = { suporte: "suportado", permissao: "default", endpoint: null, ativo: false };

beforeEach(() => {
  vi.clearAllMocks();
  h.estado = base;
  h.aparelhos = [];
});

describe("Configurações › Notificações", () => {
  it("ligar neste aparelho pede a ativação", async () => {
    render(<NotificacoesPanel />);
    const chave = screen.getByRole("switch", { name: /Neste aparelho/ });
    expect(chave).not.toBeChecked();
    await userEvent.click(chave);
    expect(h.ativar).toHaveBeenCalledTimes(1);
  });

  it("desligar neste aparelho remove pelo endpoint deste navegador", async () => {
    h.estado = { ...base, permissao: "granted", ativo: true, endpoint: "https://fcm/este" };
    render(<NotificacoesPanel />);
    const chave = screen.getByRole("switch", { name: /Neste aparelho/ });
    expect(chave).toBeChecked();
    await userEvent.click(chave);
    expect(h.remover.mock.calls[0][0]).toEqual({ endpoint: "https://fcm/este" });
  });

  it("bloqueado no navegador: chave travada e explica como liberar", () => {
    h.estado = { ...base, permissao: "denied" };
    render(<NotificacoesPanel />);
    expect(screen.getByRole("switch", { name: /Neste aparelho/ })).toBeDisabled();
    expect(screen.getByText(/bloqueadas neste navegador/)).toBeInTheDocument();
  });

  it("iPhone sem instalar: ensina a adicionar à Tela de Início", () => {
    h.estado = { ...base, suporte: "precisa-instalar" };
    render(<NotificacoesPanel />);
    expect(screen.getByRole("switch", { name: /Neste aparelho/ })).toBeDisabled();
    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeInTheDocument();
  });

  it("lista os outros aparelhos e remove um deles", async () => {
    h.estado = { ...base, permissao: "granted", ativo: true, endpoint: "https://fcm/este" };
    h.aparelhos = [
      {
        id: "a1",
        endpoint: "https://fcm/este",
        aparelho: "Chrome no Mac",
        created_at: "2026-12-01T10:00:00Z",
        ultimo_envio: null,
      },
      {
        id: "a2",
        endpoint: "https://fcm/celular",
        aparelho: "Chrome no Android",
        created_at: "2026-11-20T10:00:00Z",
        ultimo_envio: null,
      },
    ];
    render(<NotificacoesPanel />);
    expect(screen.queryByText("Chrome no Mac")).toBeNull();
    expect(screen.getByText("Chrome no Android")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remover" }));
    expect(h.remover.mock.calls[0][0]).toEqual({ id: "a2", endpoint: "https://fcm/celular" });
  });

  it.each([
    ["nao-suportado", /não mostra notificações do sistema/],
    ["nao-configurado", /ainda não está disponível neste ambiente/],
  ] as const)("%s: chave travada com o motivo", (suporte, texto) => {
    h.estado = { ...base, suporte };
    render(<NotificacoesPanel />);
    expect(screen.getByRole("switch", { name: /Neste aparelho/ })).toBeDisabled();
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it("ativar recusado no navegador explica como liberar; outro erro mostra o motivo", async () => {
    h.ativar.mockImplementationOnce((_v, o: { onError: (e: Error) => void }) => o.onError(new PermissaoNegadaError()));
    render(<NotificacoesPanel />);
    await userEvent.click(screen.getByRole("switch", { name: /Neste aparelho/ }));
    expect(h.toast.error).toHaveBeenCalledWith("Notificações bloqueadas", expect.anything());
    h.ativar.mockImplementationOnce((_v, o: { onError: (e: Error) => void }) => o.onError(new Error("rede")));
    await userEvent.click(screen.getByRole("switch", { name: /Neste aparelho/ }));
    expect(h.toast.error).toHaveBeenCalledWith("Não foi possível ativar", expect.anything());
  });

  it("desativar com erro mostra o motivo", async () => {
    h.estado = { ...base, permissao: "granted", ativo: true, endpoint: "https://fcm/este" };
    h.remover.mockImplementationOnce((_v, o: { onError: (e: Error) => void }) => o.onError(new Error("rede")));
    render(<NotificacoesPanel />);
    await userEvent.click(screen.getByRole("switch", { name: /Neste aparelho/ }));
    expect(h.toast.error).toHaveBeenCalledWith("Não foi possível desativar", expect.anything());
  });

  it("mostra a grade do que chega por canal", () => {
    render(<NotificacoesPanel />);
    expect(screen.getByTestId("grade-preferencias")).toBeInTheDocument();
  });
});
