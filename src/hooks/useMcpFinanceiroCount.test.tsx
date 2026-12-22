import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useMcpFinanceiroCount } from "./useMcpFinanceiroCount";

const ctx = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  profile: { empresa_id: "e1" } as { empresa_id: string } | null,
  ready: true,
  isAdmin: false,
  isImpersonating: false,
  can: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ctx }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ctx }));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  supabaseFake.reset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  ctx.user = { id: "u1" };
  ctx.profile = { empresa_id: "e1" };
  ctx.ready = true;
  ctx.isAdmin = false;
  ctx.isImpersonating = false;
  ctx.can.mockReset().mockReturnValue(true);
});

describe("useMcpFinanceiroCount", () => {
  it("conta solicitações de projetos sem exigir permissão financeira", async () => {
    ctx.isAdmin = true;
    ctx.can.mockImplementation((feature) => feature === "projetos");
    supabaseFake.respond("agent_runs", "select", { count: 2 });
    const { result } = renderHook(() => useMcpFinanceiroCount(), { wrapper });
    await waitFor(() => expect(result.current).toBe(2));
    expect(supabaseFake.calls[0].chain).toEqual(expect.arrayContaining([["eq", ["agent_type", "mcp_projeto_status"]]]));
  });
  it("consulta só contagem exata, filtrando autor, empresa, ferramenta e status", async () => {
    supabaseFake.respond("agent_runs", "select", { count: 3 });
    const { result } = renderHook(() => useMcpFinanceiroCount(), { wrapper });
    await waitFor(() => expect(result.current).toBe(3));
    expect(ctx.can).toHaveBeenCalledWith("financeiro", "edit");
    expect(supabaseFake.calls[0].chain).toEqual(
      expect.arrayContaining([
        ["select", ["id", { count: "exact", head: true }]],
        ["eq", ["empresa_id", "e1"]],
        ["eq", ["created_by", "u1"]],
        ["eq", ["agent_type", "mcp_lancamento_financeiro"]],
        ["eq", ["status", "pending_review"]],
      ])
    );
  });

  it("não consulta nem exibe contagem quando perde permissão, mesmo com cache", () => {
    client.setQueryData(["mcp-financeiro-count", "u1", "e1"], 5);
    ctx.can.mockReturnValue(false);
    const { result } = renderHook(() => useMcpFinanceiroCount(), { wrapper });
    expect(result.current).toBe(0);
    expect(supabaseFake.calls).toHaveLength(0);
  });

  it("retorna zero se não houver contagem e não exibe valores em caso de erro", async () => {
    supabaseFake.respond("agent_runs", "select", { count: null });
    const { result } = renderHook(() => useMcpFinanceiroCount(), { wrapper });
    await waitFor(() => expect(client.getQueryState(["mcp-financeiro-count", "u1", "e1"])?.status).toBe("success"));
    expect(result.current).toBe(0);
    supabaseFake.respond("agent_runs", "select", { error: { message: "negado" } });
    await client.invalidateQueries({ queryKey: ["mcp-financeiro-count"] });
    await waitFor(() => expect(client.getQueryState(["mcp-financeiro-count", "u1", "e1"])?.status).toBe("error"));
    expect(result.current).toBe(0);
  });

  it("não consulta se a identidade ou a empresa estiverem ausentes", () => {
    ctx.user = null;
    const { result, rerender } = renderHook(() => useMcpFinanceiroCount(), { wrapper });
    expect(result.current).toBe(0);
    ctx.user = { id: "u1" };
    ctx.profile = null;
    rerender();
    expect(supabaseFake.calls).toHaveLength(0);
  });

  it("não consulta em impersonação ou com permissões ainda carregando", () => {
    ctx.isImpersonating = true;
    const { result, rerender } = renderHook(() => useMcpFinanceiroCount(), { wrapper });
    expect(result.current).toBe(0);
    ctx.isImpersonating = false;
    ctx.ready = false;
    rerender();
    expect(result.current).toBe(0);
    expect(supabaseFake.calls).toHaveLength(0);
  });
});
