import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fake, rpcComEmpresa } from "@/pages/obras/testing/supabaseFake";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));
vi.mock("./RdoFormDialog", () => ({
  RdoFormDialog: ({ rdos, onOpenChange }: { rdos: unknown[]; onOpenChange: (v: boolean) => void }) => (
    <button onClick={() => onOpenChange(false)}>dias:{rdos.length}</button>
  ),
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

import { ObraComprasTab } from "./ObraComprasTab";
import { RegistrarDia } from "./RegistrarDia";

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>
  </MemoryRouter>
);
const tabelas: Record<string, unknown> = {
  obra_material: [{ id: "m1", nome: "Cimento", unidade: "sc", categoria: null, deleted_at: null, movimentos: [] }],
  obra_cotacao: [
    { id: "c1", descricao: "Brita", status: "aberta", tipo: "item", quantidade: null, propostas: [] },
    { id: "c2", descricao: "Cimento CP-II", status: "aberta", tipo: "item", quantidade: null, propostas: [] },
  ],
  obra_rdo: [{ id: "r1", data: "2026-12-01" }],
};

beforeEach(() => {
  fake.reset();
  rpcComEmpresa();
  fake.responder((c) =>
    c.op === "select" && c.tabela in tabelas ? { data: tabelas[c.tabela], error: null } : undefined
  );
});

describe("ObraComprasTab", () => {
  it("uma busca só recorta cotações e estoque", async () => {
    render(<ObraComprasTab obraId="o1" canEdit comCotacoes comEstoque />, { wrapper });
    await screen.findByRole("button", { name: /^Brita/ });
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar material ou cotação" }), {
      target: { value: "cimento" },
    });
    expect(screen.queryByRole("button", { name: /^Brita/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Cimento CP-II/ })).toBeInTheDocument();
    expect(screen.getByText("Cimento")).toBeInTheDocument();
  });

  it.each(["Nova cotação", "Registrar movimento"])("%s abre o formulário e fechar devolve a aba", async (nome) => {
    render(<ObraComprasTab obraId="o1" canEdit comCotacoes comEstoque />, { wrapper });
    await screen.findByText("Cimento");
    fireEvent.click(screen.getByRole("button", { name: nome }));
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("cada parte segue a própria permissão", async () => {
    const { unmount } = render(<ObraComprasTab obraId="o1" canEdit={false} comCotacoes={false} comEstoque />, {
      wrapper,
    });
    expect(await screen.findByText("Cimento")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Buscar material" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nova cotação|Registrar movimento/ })).not.toBeInTheDocument();
    unmount();
    render(<ObraComprasTab obraId="o1" canEdit comCotacoes comEstoque={false} />, { wrapper });
    expect(await screen.findByRole("button", { name: /^Brita/ })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Buscar cotação" })).toBeInTheDocument();
    expect(screen.queryByText("Estoque da obra")).not.toBeInTheDocument();
  });
});

describe("RegistrarDia", () => {
  it("só abre depois de ler os dias já registrados, para não repetir um deles", async () => {
    const fechar = vi.fn();
    render(<RegistrarDia obraId="o1" onFechar={fechar} />, { wrapper });
    expect(screen.queryByText(/^dias:/)).not.toBeInTheDocument();
    fireEvent.click(await screen.findByText("dias:1"));
    expect(fechar).toHaveBeenCalled();
  });
});
