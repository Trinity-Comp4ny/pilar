import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClientePrivateRoute } from "@/components/ClientePrivateRoute";
import { getPortalToken, setPortalToken } from "@/hooks/useClienteAuth";
import { FaixaPrevia } from "@/pages/cliente/FaixaPrevia";
import { emPrevia } from "@/lib/previaPortal";
import { useVerComoCliente } from "./useVerComoCliente";

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  toast: { error: vi.fn(), info: vi.fn() },
  perm: { isAdmin: false, role: "coordenador", can: (_: string): boolean => true },
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => h.perm }));
vi.mock("sonner", () => ({ toast: h.toast }));

const Onde = () => <p>onde: {useLocation().pathname + useLocation().search}</p>;
function Tela() {
  const v = useVerComoCliente();
  return v.pode ? <button onClick={() => void v.abrir("c1", "/cliente/obra/o1")}>Ver</button> : <p>sem botão</p>;
}
const montar = (rota: string) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Onde />
      <Routes>
        <Route path="/obras/o1" element={<Tela />} />
        <Route path="/cliente/obra/o1" element={<FaixaPrevia cliente="Helena Prado" />} />
        <Route path="/guardada" element={<ClientePrivateRoute />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  h.perm = { isAdmin: false, role: "coordenador", can: () => true };
});

describe("ver como o cliente", () => {
  it("abre o portal com a sessão de prévia e volta para a tela de onde saiu", async () => {
    h.rpc.mockResolvedValue({ data: "tok", error: null });
    montar("/obras/o1?tab=cliente");
    fireEvent.click(screen.getByText("Ver"));
    expect(await screen.findByText(/Você vê o que Helena Prado vê/)).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("portal_iniciar_previa", { p_cliente_id: "c1" });
    expect(getPortalToken()).toBe("tok");
    expect(emPrevia()).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(screen.getByText("onde: /obras/o1?tab=cliente")).toBeInTheDocument();
    expect(getPortalToken()).toBeNull();
    expect(emPrevia()).toBe(false);
  });

  it("recusa do banco vira aviso e não sai da tela", async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error("x") });
    montar("/obras/o1");
    fireEvent.click(screen.getByText("Ver"));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(screen.getByText("onde: /obras/o1")).toBeInTheDocument();
    expect(emPrevia()).toBe(false);
  });

  it("só para quem gerencia o portal e vê o financeiro", () => {
    h.perm = { isAdmin: false, role: "coordenador", can: (f) => f !== "financeiro" };
    const { unmount } = montar("/obras/o1");
    expect(screen.getByText("sem botão")).toBeInTheDocument();
    unmount();
    h.perm = { isAdmin: false, role: "membro", can: () => true };
    montar("/obras/o1");
    expect(screen.getByText("sem botão")).toBeInTheDocument();
  });

  it("prévia vencida volta ao app com aviso, sem cair no login do cliente", async () => {
    sessionStorage.setItem("pilar_portal_token", "velho");
    sessionStorage.setItem("pilar_portal_previa", "/obras/o1");
    h.rpc.mockResolvedValue({ data: null, error: null });
    montar("/guardada");
    expect(await screen.findByText("onde: /obras/o1")).toBeInTheDocument();
    expect(h.toast.info).toHaveBeenCalledTimes(1);
  });

  it("entrar de verdade no portal encerra a prévia", () => {
    sessionStorage.setItem("pilar_portal_previa", "/obras/o1");
    setPortalToken("cliente");
    expect(emPrevia()).toBe(false);
  });
});
