import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useAgentesHistorico, useAgentesServicos, useDefinirServico } from "./useAgentesServicos";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }),
}));

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
const chamadas = (fn: string) => supabaseFake.rpcCalls.filter((c) => c.fn === fn).map((c) => c.args);

beforeEach(() => {
  supabaseFake.reset();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});

describe("serviços dos agentes", () => {
  it("lê os serviços; resposta vazia é lista vazia; erro é erro", async () => {
    supabaseFake.respondRpc("agentes_servicos", { data: null });
    const ok = renderHook(() => useAgentesServicos(), { wrapper });
    await waitFor(() => expect(ok.result.current.data).toEqual([]));
    qc.clear();
    supabaseFake.respondRpc("agentes_servicos", { error: { message: "x" } });
    const falha = renderHook(() => useAgentesServicos(), { wrapper });
    await waitFor(() => expect(falha.result.current.isError).toBe(true));
  });

  it("ligar relê a situação mesmo quando o banco recusa", async () => {
    const invalidar = vi.spyOn(qc, "invalidateQueries");
    supabaseFake.respondRpc("agente_servico_definir", { error: { message: "sem permissão" } });
    const r = renderHook(() => useDefinirServico(), { wrapper });
    await act(async () => {
      await expect(r.result.current.mutateAsync({ servico: "confirmacao_tecnica", ativo: true })).rejects.toBeTruthy();
    });
    expect(chamadas("agente_servico_definir")).toEqual([{ p_servico: "confirmacao_tecnica", p_ativo: true }]);
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["agentes_servicos"] });
  });
});

describe("histórico dos agentes", () => {
  it("página cheia pede a seguinte a partir da última linha; página curta encerra", async () => {
    const cheia = Array.from({ length: 50 }, (_, i) => ({ quando: `t${i}` }));
    supabaseFake.respondRpc("agentes_historico", (args) => ({
      data: (args as { p_antes?: string }).p_antes ? [{ quando: "fim" }] : cheia,
    }));
    const r = renderHook(() => useAgentesHistorico({ servico: "confirmacao_tecnica", soFalhas: true }), { wrapper });
    await waitFor(() => expect(r.result.current.hasNextPage).toBe(true));
    await act(async () => {
      await r.result.current.fetchNextPage();
    });
    await waitFor(() => expect(r.result.current.hasNextPage).toBe(false));
    expect(chamadas("agentes_historico")).toEqual([
      { p_limite: 50, p_so_falhas: true, p_servico: "confirmacao_tecnica" },
      { p_limite: 50, p_so_falhas: true, p_servico: "confirmacao_tecnica", p_antes: "t49" },
    ]);
  });

  it("sem filtro não manda serviço; erro é erro", async () => {
    supabaseFake.respondRpc("agentes_historico", { error: { message: "x" } });
    const r = renderHook(() => useAgentesHistorico({ servico: null, soFalhas: false }), { wrapper });
    await waitFor(() => expect(r.result.current.isError).toBe(true));
    expect(chamadas("agentes_historico")).toEqual([{ p_limite: 50, p_so_falhas: false }]);
  });
});
