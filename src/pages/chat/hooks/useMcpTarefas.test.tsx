import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useMcpTarefasPendencias, useMcpTarefasRevisar } from "./useMcpTarefas";

const ctx = vi.hoisted(() => ({
  user: { id: "u1" },
  profile: { empresa_id: "e1" },
  isAdmin: true,
  isImpersonating: false,
}));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ctx }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ctx }));

let cache: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={cache}>{children}</QueryClientProvider>
);
const pedido = (id: string, projeto = "p1", destino = "fazendo") => ({
  id,
  result: {
    status_destino: destino,
    itens: [{ tarefa_id: "t1", projeto_id: projeto, titulo: "Revisar planta", status_anterior: "a_fazer" }],
  },
});

beforeEach(() => {
  supabaseFake.reset();
  cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  ctx.isAdmin = true;
  ctx.isImpersonating = false;
});

describe("MCP task review", () => {
  it("filters by author and tenant and drops unusable requests", async () => {
    supabaseFake.respond("agent_runs", "select", {
      data: [
        pedido("r1"),
        pedido("r2", "p1", "cancelada"),
        pedido("r4", "p9"), // project no longer visible
        { id: "r5", result: null },
        { id: "r6", result: { status_destino: "fazendo", itens: [{ tarefa_id: "t2" }] } },
      ],
    });
    supabaseFake.respond("projetos_safe", "select", { data: [{ id: "p1", nome: "Seed" }] });
    const { result } = renderHook(() => useMcpTarefasPendencias(true), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toEqual([
        {
          id: "r1",
          status_destino: "fazendo",
          itens: [
            {
              tarefa_id: "t1",
              projeto_id: "p1",
              projeto_nome: "Seed",
              titulo: "Revisar planta",
              status_anterior: "a_fazer",
            },
          ],
        },
      ])
    );
    expect(supabaseFake.calls[0].chain).toEqual(
      expect.arrayContaining([
        ["eq", ["empresa_id", "e1"]],
        ["eq", ["created_by", "u1"]],
        ["eq", ["agent_type", "mcp_tarefa_status"]],
        ["eq", ["status", "pending_review"]],
      ])
    );
  });

  it("returns an empty list without looking up projects", async () => {
    supabaseFake.respond("agent_runs", "select", { data: [] });
    const { result } = renderHook(() => useMcpTarefasPendencias(true), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(supabaseFake.calls).toHaveLength(1);
  });

  it("surfaces a failed lookup", async () => {
    supabaseFake.respond("agent_runs", "select", { data: [pedido("r1")] });
    supabaseFake.respond("projetos_safe", "select", { error: { message: "denied" } });
    const { result } = renderHook(() => useMcpTarefasPendencias(true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("does not query for non admins or while impersonating", () => {
    ctx.isImpersonating = true;
    const simulando = renderHook(() => useMcpTarefasPendencias(true), { wrapper });
    ctx.isImpersonating = false;
    ctx.isAdmin = false;
    const semPapel = renderHook(() => useMcpTarefasPendencias(true), { wrapper });
    expect(simulando.result.current.data).toBeUndefined();
    expect(semPapel.result.current.data).toBeUndefined();
    expect(supabaseFake.calls).toHaveLength(0);
  });

  it("only reports success when the server returns the expected state", async () => {
    const { result } = renderHook(() => useMcpTarefasRevisar(), { wrapper });
    supabaseFake.respondRpc("mcp_tarefas_revisar", { data: { status: "pending_review" } });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "r1", aprovar: true })).rejects.toThrow(
        "Resultado da revisão de tarefa inesperado"
      );
    });
    supabaseFake.respondRpc("mcp_tarefas_revisar", { error: { message: "stale" } });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "r1", aprovar: true })).rejects.toBeTruthy();
    });
    supabaseFake.respondRpc("mcp_tarefas_revisar", { data: { status: "rejected" } });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "r1", aprovar: false })).resolves.toEqual({ status: "rejected" });
    });
  });
});
