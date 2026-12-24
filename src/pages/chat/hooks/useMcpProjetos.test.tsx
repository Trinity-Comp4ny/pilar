import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useMcpProjetosPendencias, useMcpProjetosRevisar } from "./useMcpProjetos";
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
beforeEach(() => {
  supabaseFake.reset();
  cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  ctx.isAdmin = true;
  ctx.isImpersonating = false;
});
describe("MCP project review", () => {
  it("filtra autor e tenant e aceita concluir, mas não parte de projeto encerrado", async () => {
    supabaseFake.respond("agent_runs", "select", {
      data: [
        { id: "r1", result: { projeto_id: "p1", status_anterior: "Em andamento", status_destino: "Revisão" } },
        { id: "r2", result: { projeto_id: "p1", status_anterior: "Revisão", status_destino: "Concluído" } },
        { id: "r3", result: { projeto_id: "p1", status_anterior: "Concluído", status_destino: "Revisão" } },
      ],
    });
    supabaseFake.respond("projetos_safe", "select", { data: [{ id: "p1", nome: "Seed" }] });
    const { result } = renderHook(() => useMcpProjetosPendencias(true), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toEqual([
        {
          id: "r1",
          projeto_id: "p1",
          projeto_nome: "Seed",
          status_anterior: "Em andamento",
          status_destino: "Revisão",
        },
        {
          id: "r2",
          projeto_id: "p1",
          projeto_nome: "Seed",
          status_anterior: "Revisão",
          status_destino: "Concluído",
        },
      ])
    );
    expect(supabaseFake.calls[0].chain).toEqual(
      expect.arrayContaining([
        ["eq", ["empresa_id", "e1"]],
        ["eq", ["created_by", "u1"]],
        ["eq", ["agent_type", "mcp_projeto_status"]],
        ["eq", ["status", "pending_review"]],
      ])
    );
  });
  it("não consulta quando simula outro usuário", () => {
    ctx.isImpersonating = true;
    const { result } = renderHook(() => useMcpProjetosPendencias(true), { wrapper });
    expect(result.current.data).toBeUndefined();
    expect(supabaseFake.calls).toHaveLength(0);
  });
  it("só confirma sucesso quando servidor retorna o estado esperado", async () => {
    supabaseFake.respondRpc("mcp_projetos_revisar", { data: { status: "pending_review" } });
    const { result } = renderHook(() => useMcpProjetosRevisar(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "r1", aprovar: true })).rejects.toThrow(
        "Resultado de revisão inesperado"
      );
    });
    supabaseFake.respondRpc("mcp_projetos_revisar", { data: { status: "executed" } });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "r1", aprovar: true })).resolves.toEqual({ status: "executed" });
    });
  });
});
