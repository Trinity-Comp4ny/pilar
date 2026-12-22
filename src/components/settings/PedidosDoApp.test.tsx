import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ resposta: { data: [] as object[] | null, error: null as object | null }, eq: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }) }));
vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {
    eq: (...a: unknown[]) => (h.eq(...a), chain),
    limit: async () => h.resposta,
  };
  for (const m of ["select", "in", "order"]) chain[m] = () => chain;
  return { supabase: { from: () => chain } };
});

import { PedidosDoApp } from "./PedidosDoApp";

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PedidosDoApp clientId="app1" />
    </QueryClientProvider>
  );
const pedido = (id: string, status: string, agent_type = "mcp_projeto_status") => ({
  id,
  status,
  agent_type,
  created_at: "2026-12-20T12:00:00Z",
});

describe("PedidosDoApp", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lista o que o aplicativo pediu e o desfecho, só deste aplicativo", async () => {
    h.resposta = {
      data: [
        pedido("1", "pending_review"),
        pedido("2", "executed", "mcp_lancamento_financeiro"),
        pedido("3", "rejected"),
        pedido("4", "outro"),
      ],
      error: null,
    };
    abrir();
    expect(await screen.findByText("Espera a sua aprovação")).toBeInTheDocument();
    expect(screen.getByText("Aprovado por você")).toBeInTheDocument();
    expect(screen.getByText("Recusado")).toBeInTheDocument();
    expect(screen.getByText("Sem retorno")).toBeInTheDocument();
    expect(screen.getByText("Registrar lançamento")).toBeInTheDocument();
    expect(h.eq).toHaveBeenCalledWith("input->>client_id", "app1");
  });

  it("vazio e erro são ditos", async () => {
    h.resposta = { data: [], error: null };
    const { unmount } = abrir();
    expect(await screen.findByText("Nenhum pedido de alteração até agora.")).toBeInTheDocument();
    unmount();
    h.resposta = { data: null, error: { message: "x" } };
    abrir();
    expect(await screen.findByText(/Não foi possível ver os pedidos/)).toBeInTheDocument();
  });
});
