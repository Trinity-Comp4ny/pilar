import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  resposta: { data: [] as object[] | null, error: null as object | null },
  eq: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }) }));
vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {
    eq: (...a: unknown[]) => (h.eq(...a), chain),
    limit: async () => h.resposta,
  };
  for (const m of ["select", "in", "order"]) chain[m] = () => chain;
  return { supabase: { from: () => chain, rpc: h.rpc } };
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
    expect(await screen.findByText("Espera você")).toBeInTheDocument();
    expect(screen.getByText("Aprovado por você")).toBeInTheDocument();
    expect(screen.getByText("Recusado")).toBeInTheDocument();
    expect(screen.getByText("Sem retorno")).toBeInTheDocument();
    expect(screen.getByText("Registrar lançamento")).toBeInTheDocument();
    expect(h.eq).toHaveBeenCalledWith("input->>client_id", "app1");
  });

  it("vazio e erro são ditos", async () => {
    h.resposta = { data: [], error: null };
    const { unmount } = abrir();
    expect(await screen.findByText("Nenhum pedido ainda.")).toBeInTheDocument();
    unmount();
    h.resposta = { data: null, error: { message: "x" } };
    abrir();
    expect(await screen.findByText(/Não foi possível ver os pedidos/)).toBeInTheDocument();
  });

  it("desfaz o que foi feito pela conversa, uma vez só", async () => {
    h.rpc.mockResolvedValue({ error: null });
    h.resposta = {
      data: [
        {
          ...pedido("9", "executed", "mcp_tarefa_status"),
          result: { via: "conversa", status_destino: "concluida", itens: [{}, {}, {}] },
        },
        {
          ...pedido("10", "executed"),
          result: { status_anterior: "Revisão", status_destino: "Concluído", desfeito_em: "2026-12-20" },
        },
      ],
      error: null,
    };
    abrir();
    expect(await screen.findByText("Concluir 3 tarefas")).toBeInTheDocument();
    expect(screen.getByText("Feito pela conversa")).toBeInTheDocument();
    expect(screen.getByText("Projeto: Revisão → Concluído")).toBeInTheDocument();
    expect(screen.getByText("Desfeito")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(h.rpc).toHaveBeenCalledWith("mcp_tarefas_desfazer", { p_run_id: "9" });
  });
});
