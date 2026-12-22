import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ObraClienteTab } from "./ObraClienteTab";

const h = vi.hoisted(() => ({
  abrir: vi.fn(),
  podeVer: true,
  perm: { isAdmin: true, role: "admin" },
  cliente: { data: undefined as unknown, isLoading: false, isError: false },
  acessos: { data: undefined as unknown, isLoading: false, isError: false },
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => h.perm }));
vi.mock("@/pages/obras/hooks/useClienteDaObra", () => ({ useClienteDaObra: () => h.cliente }));
vi.mock("@/hooks/useAcessoPortal", () => ({ useAcessosPortal: () => h.acessos }));
vi.mock("@/components/portal/AcessoPortalDialog", () => ({
  AcessoPortalDialog: ({ open }: { open: boolean }) => (open ? <div>dialogo-portal</div> : null),
}));
vi.mock("@/components/portal/useVerComoCliente", () => ({
  useVerComoCliente: () => ({ pode: h.podeVer, abrir: h.abrir, abrindo: false }),
}));
vi.mock("@/components/portal/SolicitacoesDoCliente", () => ({ SolicitacoesDoCliente: () => <div>pedidos</div> }));
vi.mock("./ObraAcessosTab", () => ({ ObraAcessosTab: () => <div>campo</div> }));

const montar = (p: Partial<React.ComponentProps<typeof ObraClienteTab>> = {}) =>
  render(<ObraClienteTab obraId="o1" clienteId="c1" projetoId="p1" canEdit comPedidos {...p} />);

beforeEach(() => {
  h.perm = { isAdmin: true, role: "admin" };
  h.cliente = {
    data: { id: "c1", nome: "Helena Prado", email: null, empresaId: "e1" },
    isLoading: false,
    isError: false,
  };
  h.acessos = { data: [], isLoading: false, isError: false };
});

describe("ObraClienteTab", () => {
  it("abre o portal na própria obra, ou no início quando a obra não aparece no portal", async () => {
    const { unmount } = montar();
    await userEvent.click(screen.getByRole("button", { name: "Ver como o cliente" }));
    expect(h.abrir).toHaveBeenLastCalledWith("c1", "/cliente/obra/o1");
    unmount();
    montar({ comPedidos: false });
    await userEvent.click(screen.getByRole("button", { name: "Ver como o cliente" }));
    expect(h.abrir).toHaveBeenLastCalledWith("c1", undefined);
  });

  it("quem não vê o financeiro não tem o botão", () => {
    h.podeVer = false;
    montar();
    expect(screen.queryByRole("button", { name: "Ver como o cliente" })).not.toBeInTheDocument();
    h.podeVer = true;
  });

  it("lista quem entra no portal, com a situação, e abre os acessos", async () => {
    h.acessos.data = [
      { id: "a1", email: "helena@seed.test", nome: null, status: "ativo", ultimoAcesso: "2026-12-01T12:00:00Z" },
      { id: "a2", email: "roberto@seed.test", nome: "Roberto", status: "convite_pendente", ultimoAcesso: null },
    ];
    montar();
    expect(screen.getByText("Helena Prado")).toBeInTheDocument();
    expect(screen.getByText("Acesso ativo")).toBeInTheDocument();
    expect(screen.getByText("Convite pendente")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Gerenciar acessos" }));
    expect(screen.getByText("dialogo-portal")).toBeInTheDocument();
  });

  it("sem acesso oferece dar; sem cliente explica; com erro avisa", () => {
    const { unmount } = montar();
    expect(screen.getByRole("button", { name: "Dar acesso" })).toBeInTheDocument();
    expect(screen.getByText("Ninguém tem acesso ainda.")).toBeInTheDocument();
    unmount();
    h.cliente.data = null;
    const outra = montar();
    expect(screen.getByText(/Informe o cliente em Editar obra/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dar acesso" })).not.toBeInTheDocument();
    outra.unmount();
    h.cliente.isError = true;
    montar();
    expect(screen.getByText("Não foi possível carregar os acessos ao portal.")).toBeInTheDocument();
  });

  it("carregando mostra o esqueleto", () => {
    h.acessos.isLoading = true;
    montar();
    expect(screen.queryByText("Ninguém tem acesso ainda.")).not.toBeInTheDocument();
  });

  it("cada parte segue a sua permissão", () => {
    h.perm = { isAdmin: false, role: "colaborador" };
    const { unmount } = montar({ canEdit: false });
    expect(screen.queryByText("Portal do cliente")).not.toBeInTheDocument();
    expect(screen.queryByText("campo")).not.toBeInTheDocument();
    expect(screen.getByText("pedidos")).toBeInTheDocument();
    unmount();
    h.perm = { isAdmin: false, role: "coordenador" };
    montar({ comPedidos: false });
    expect(screen.getByText("Portal do cliente")).toBeInTheDocument();
    expect(screen.getByText("campo")).toBeInTheDocument();
    expect(screen.queryByText("pedidos")).not.toBeInTheDocument();
  });
});
