import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AccountRecoveryScreen } from "./AccountRecoveryScreen";

const { rpc, refreshSession, refreshProfile, signOut, captureException, auth } = vi.hoisted(() => ({
  rpc: vi.fn(),
  refreshSession: vi.fn(),
  refreshProfile: vi.fn(),
  signOut: vi.fn(),
  captureException: vi.fn(),
  auth: { profileError: false },
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "bia", email: "bia@test.com" }, ...auth, refreshProfile, signOut }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, auth: { refreshSession } } }));
vi.mock("@/lib/monitoring", () => ({ monitoring: { captureException } }));
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: vi.fn() }));
const tela = () => (
  <MemoryRouter>
    <AccountRecoveryScreen />
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  auth.profileError = false;
  rpc.mockResolvedValue({ data: null, error: null });
  refreshSession.mockResolvedValue({ error: null });
  refreshProfile.mockResolvedValue(undefined);
});

describe("AccountRecoveryScreen", () => {
  it("enquanto verifica mostra só o véu da marca", async () => {
    render(tela());
    expect(screen.getByRole("status")).toHaveClass("entry-veil");
    expect(screen.getByText("Verificando o acesso da sua conta")).toHaveClass("sr-only");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Verificar novamente" })).toBeInTheDocument();
  });

  it("sem convite orienta o administrador e permite verificar de novo e sair", async () => {
    render(tela());
    expect(await screen.findByText("Sua conta está sem escritório")).toBeInTheDocument();
    expect(screen.getByText("bia@test.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("recuperação atualiza o JWT antes de recarregar o profile", async () => {
    rpc.mockResolvedValue({ data: "bia", error: null });
    render(tela());
    await waitFor(() => expect(refreshProfile).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith("aceitar_convite_pendente");
    expect(refreshSession.mock.invocationCallOrder[0]).toBeLessThan(refreshProfile.mock.invocationCallOrder[0]);
  });

  it("falha da RPC chega ao monitoramento e permite retry", async () => {
    const error = { message: "network failure" };
    rpc.mockResolvedValueOnce({ data: null, error });
    render(tela());
    expect(await screen.findByText("Não deu para verificar seu acesso")).toBeInTheDocument();
    expect(captureException).toHaveBeenCalledWith(error, expect.objectContaining({ context: "account-recovery" }));
    fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
    expect(await screen.findByText("Sua conta está sem escritório")).toBeInTheDocument();
  });

  it("erro ao carregar profile não consome convite; retry consulta o profile primeiro", async () => {
    auth.profileError = true;
    const view = render(tela());
    expect(screen.getByText("Não deu para verificar seu acesso")).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
    await waitFor(() => expect(refreshProfile).toHaveBeenCalledOnce());
    expect(rpc).not.toHaveBeenCalled();
    auth.profileError = false;
    view.rerender(tela());
    expect(await screen.findByText("Sua conta está sem escritório")).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledOnce();
  });

  it("falha ao renovar sessão mantém erro recuperável", async () => {
    rpc.mockResolvedValue({ data: "bia", error: null });
    refreshSession.mockResolvedValue({ error: new Error("refresh failed") });
    render(tela());
    expect(await screen.findByText("Não deu para verificar seu acesso")).toBeInTheDocument();
    expect(refreshProfile).not.toHaveBeenCalled();
  });
});
