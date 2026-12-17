import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useMcpFinanceiroPendencias, useMcpFinanceiroRevisar } from "./useMcpFinanceiro";

const ctx = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  profile: { empresa_id: "e1" } as { empresa_id: string } | null,
}));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ctx }));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
const receita = { tipo: "receita", descricao: "Honorários", valor_centavos: 50000, data_vencimento: "2026-12-28" };
beforeEach(() => {
  supabaseFake.reset();
  ctx.user = { id: "u1" };
  ctx.profile = { empresa_id: "e1" };
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});

describe("useMcpFinanceiroPendencias", () => {
  it("filtra empresa, autor e estado, ignora dados inválidos e resolve nomes de projetos", async () => {
    supabaseFake.respond("agent_runs", "select", {
      data: [
        { id: "1", result: receita },
        { id: "2", result: { ...receita, tipo: "despesa", projeto_id: "p1" } },
        { id: "3", result: { ...receita, projeto_id: "p2" } },
        { id: "4", result: { ...receita, projeto_id: "p1" } },
        ...[
          null,
          "texto",
          [],
          { ...receita, tipo: "outro" },
          { ...receita, descricao: 1 },
          { ...receita, valor_centavos: "500" },
          { ...receita, valor_centavos: 1.5 },
          { ...receita, data_vencimento: null },
        ].map((result, i) => ({ id: "bad" + i, result })),
      ],
    });
    supabaseFake.respond("projetos_safe", "select", { data: [{ id: "p1", nome: "Casa A" }] });
    const { result } = renderHook(() => useMcpFinanceiroPendencias(true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([
      { id: "1", ...receita },
      { id: "2", ...receita, tipo: "despesa", projeto_id: "p1", projeto_nome: "Casa A" },
      { id: "3", ...receita, projeto_id: "p2", projeto_nome: "Projeto indisponível" },
      { id: "4", ...receita, projeto_id: "p1", projeto_nome: "Casa A" },
    ]);
    expect(supabaseFake.calls[0].chain).toEqual(
      expect.arrayContaining([
        ["eq", ["empresa_id", "e1"]],
        ["eq", ["created_by", "u1"]],
        ["eq", ["agent_type", "mcp_lancamento_financeiro"]],
        ["eq", ["status", "pending_review"]],
      ])
    );
    expect(supabaseFake.calls[1].chain).toContainEqual(["in", ["id", ["p1", "p2"]]]);
  });

  it("não consulta se desabilitado, sem usuário ou empresa", () => {
    const { rerender } = renderHook(({ enabled }) => useMcpFinanceiroPendencias(enabled), {
      wrapper,
      initialProps: { enabled: false },
    });
    ctx.user = null;
    rerender({ enabled: true });
    ctx.user = { id: "u1" };
    ctx.profile = null;
    rerender({ enabled: true });
    expect(supabaseFake.calls).toHaveLength(0);
  });

  it("trata resposta vazia sem buscar projetos", async () => {
    supabaseFake.respond("agent_runs", "select", { data: null });
    const { result } = renderHook(() => useMcpFinanceiroPendencias(true), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(supabaseFake.calls).toHaveLength(1);
  });

  it("mantém o pedido quando o projeto não pode ser lido", async () => {
    supabaseFake.respond("agent_runs", "select", { data: [{ id: "1", result: { ...receita, projeto_id: "p" } }] });
    supabaseFake.respond("projetos_safe", "select", { error: { message: "negado" }, data: null });
    const { result } = renderHook(() => useMcpFinanceiroPendencias(true), { wrapper });
    await waitFor(() => expect(result.current.data?.[0].projeto_nome).toBe("Projeto indisponível"));
  });

  it("propaga falha de consulta", async () => {
    supabaseFake.respond("agent_runs", "select", { error: { message: "negado" } });
    const { result } = renderHook(() => useMcpFinanceiroPendencias(true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useMcpFinanceiroRevisar", () => {
  it.each([true, false])("revisa via RPC e invalida contagem, fila e finanças (aprovar: %s)", async (aprovar) => {
    supabaseFake.respondRpc("mcp_financeiro_revisar", { data: { status: aprovar ? "executed" : "rejected" } });
    const spy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useMcpFinanceiroRevisar(), { wrapper });
    await act(() => result.current.mutateAsync({ id: "1", aprovar }));
    expect(spy).toHaveBeenCalledWith({ queryKey: ["mcp-financeiro-count"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["mcp-financeiro-pendencias"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["finance-data"] });
  });

  it("não invalida quando a autorização é negada", async () => {
    supabaseFake.respondRpc("mcp_financeiro_revisar", { error: { message: "negado" } });
    const spy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useMcpFinanceiroRevisar(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "1", aprovar: true })).rejects.toEqual({ message: "negado" });
    });
    expect(spy).not.toHaveBeenCalled();
  });
});
