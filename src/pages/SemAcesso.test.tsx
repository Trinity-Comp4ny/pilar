import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SemAcesso from "./SemAcesso";

const { authState } = vi.hoisted(() => ({
  authState: { profile: null as null | { role: string; empresas?: { nome?: string } } },
}));

const { rpc, toast } = vi.hoisted(() => ({ rpc: vi.fn(), toast: { error: vi.fn(), info: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => authState }));

function renderPage(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <SemAcesso />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  authState.profile = { role: "colaborador", empresas: { nome: "Escritório Seed" } };
});

describe("SemAcesso", () => {
  it("explica o recurso bloqueado, o perfil atual e o necessário", () => {
    renderPage("/sem-acesso?recurso=admin_portal");
    expect(screen.getByText("Você ainda não tem acesso")).toBeInTheDocument();
    expect(screen.getByText("Admin Portal")).toBeInTheDocument();
    expect(screen.getByText("Colaborador")).toBeInTheDocument();
    expect(screen.getByText("Requer perfil Admin ou Ultra Admin")).toBeInTheDocument();
    expect(screen.getByText("Escritório Seed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute("href", "/inicio");
  });

  it("recurso financeiro indica a delegação possível", () => {
    renderPage("/sem-acesso?recurso=financeiro");
    expect(screen.getByText("Financeiro")).toBeInTheDocument();
    expect(screen.getByText(/acesso financeiro concedido por um administrador/)).toBeInTheDocument();
  });

  it("recurso desconhecido (ou injetado na URL) não é refletido na tela", () => {
    renderPage("/sem-acesso?recurso=<img src=x onerror=alert(1)>");
    expect(screen.getByText("esta página")).toBeInTheDocument();
    expect(screen.getByText("Seu perfil não tem acesso")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("onerror");
  });

  it("sem recurso na URL usa texto genérico", () => {
    renderPage("/sem-acesso");
    expect(screen.getByText("esta página")).toBeInTheDocument();
  });

  it("sem profile mostra 'sem perfil' e omite a empresa", () => {
    authState.profile = null;
    renderPage("/sem-acesso?recurso=pessoas");
    expect(screen.getByText("sem perfil")).toBeInTheDocument();
    expect(screen.queryByText("Empresa")).not.toBeInTheDocument();
  });

  describe("pedir acesso", () => {
    const botao = () => screen.queryByRole("button", { name: "Pedir acesso ao administrador" });

    it("avisa o administrador e confirma na tela", async () => {
      rpc.mockResolvedValue({ data: 2, error: null });
      renderPage("/sem-acesso?recurso=financeiro");
      await userEvent.click(botao()!);
      expect(rpc).toHaveBeenCalledWith("pedir_acesso", { p_recurso: "financeiro" });
      expect(await screen.findByRole("status")).toHaveTextContent("Pedido enviado ao administrador");
      expect(botao()).not.toBeInTheDocument();
    });

    it("sem ninguém para avisar, não diz que enviou", async () => {
      rpc.mockResolvedValue({ data: 0, error: null });
      renderPage("/sem-acesso?recurso=financeiro");
      await userEvent.click(botao()!);
      expect(toast.info).toHaveBeenCalled();
      expect(botao()).toBeInTheDocument();
    });

    it("falha mostra o erro e deixa tentar de novo", async () => {
      rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "Você já pediu este acesso hoje." } });
      renderPage("/sem-acesso?recurso=financeiro");
      await userEvent.click(botao()!);
      expect(toast.error).toHaveBeenCalledWith("O pedido não foi enviado", expect.anything());
      expect(botao()).toBeEnabled();
    });

    it("administrador e área desconhecida não têm o botão", () => {
      const { unmount } = renderPage("/sem-acesso");
      expect(botao()).not.toBeInTheDocument();
      unmount();
      authState.profile = { role: "admin", empresas: { nome: "Escritório Seed" } };
      renderPage("/sem-acesso?recurso=financeiro");
      expect(botao()).not.toBeInTheDocument();
    });
  });
});
