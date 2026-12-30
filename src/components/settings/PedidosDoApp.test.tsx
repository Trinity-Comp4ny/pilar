import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  resposta: { data: [] as object[] | null, error: null as object | null },
  eq: vi.fn(),
  not: vi.fn(),
  limit: vi.fn(),
  or: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }) }));
vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {
    eq: (...a: unknown[]) => (h.eq(...a), chain),
    not: (...a: unknown[]) => (h.not(...a), chain),
    or: (...a: unknown[]) => (h.or(...a), chain),
    limit: async (n: number) => (h.limit(n), h.resposta),
  };
  for (const m of ["select", "in", "order"]) chain[m] = () => chain;
  return { supabase: { from: () => chain, rpc: h.rpc } };
});

import { PedidosDoApp } from "./PedidosDoApp";

const abrir = (props: { excluir?: string[]; completo?: boolean } = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PedidosDoApp {...props} />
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

  it("lista o que o aplicativo pediu e o desfecho", async () => {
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
    expect(h.not).not.toHaveBeenCalled();
    expect(h.limit).toHaveBeenCalledWith(3);
    // O chat grava pelo mesmo mecanismo, mas não é pedido de app.
    expect(h.or).toHaveBeenCalledWith("input->>origem.is.null,input->>origem.neq.chat");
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

  it("o histórico separa por dia, deixa os outros apps de fora e pagina", async () => {
    const agora = new Date().toISOString();
    h.resposta = {
      data: Array.from({ length: 20 }, (_, i) => ({
        ...pedido(String(i), "rejected"),
        created_at: i === 0 ? agora : "2026-01-02T12:00:00Z",
      })),
      error: null,
    };
    abrir({ completo: true, excluir: ["outro1", "outro2"] });
    expect(await screen.findByRole("heading", { name: "Hoje" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "02/01/2026" })).toBeInTheDocument();
    expect(h.not).toHaveBeenCalledWith("input->>client_id", "in", "(outro1,outro2)");
    await userEvent.click(screen.getByRole("button", { name: "Ver mais" }));
    expect(h.limit).toHaveBeenCalledWith(40);
  });

  it("nomeia cadastro, lead e tarefa pelo que mudou", async () => {
    const feito = (id: string, agent_type: string, result: object) => ({
      ...pedido(id, "pending_review", agent_type),
      result,
    });
    h.resposta = {
      data: [
        feito("1", "mcp_acao", { acao: "diario_criar", titulo: "Obra Casa" }),
        feito("2", "mcp_acao", { acao: "cliente_editar", titulo: "Ana" }),
        feito("3", "mcp_lead", { acao: "criar", lead: "Vitta" }),
        feito("4", "mcp_tarefa_edicao", { acao: "criar", depois: { titulo: "Laje" } }),
        feito("5", "mcp_tarefa_edicao", { antes: { titulo: "Forro" } }),
        feito("6", "mcp_acao", { acao: "centro_custo_criar", titulo: "Sede" }),
      ],
      error: null,
    };
    abrir();
    expect(await screen.findByText("Registrar diário de obra: Obra Casa")).toBeInTheDocument();
    expect(screen.getByText("Editar cliente: Ana")).toBeInTheDocument();
    expect(screen.getByText("Criar lead: Vitta")).toBeInTheDocument();
    expect(screen.getByText("Criar tarefa: Laje")).toBeInTheDocument();
    expect(screen.getByText("Editar tarefa: Forro")).toBeInTheDocument();
    expect(screen.getByText("Registrar centro de custo: Sede")).toBeInTheDocument();
    expect(screen.getAllByText("Não confirmado")).toHaveLength(6);
  });
});
