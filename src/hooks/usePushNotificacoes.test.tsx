import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";

const h = vi.hoisted(() => ({
  resolve: vi.fn<(q: ChainQuery) => ChainResult>(),
  calls: [] as ChainQuery[],
  sub: null as { endpoint: string; unsubscribe: ReturnType<typeof vi.fn> } | null,
  inscrever: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  const chain = createSupabaseFrom((q) => h.resolve(q));
  h.calls = chain.calls;
  return { supabase: { from: chain.from } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }) }));
vi.mock("@/lib/push", async (orig) => ({
  ...(await orig<typeof import("@/lib/push")>()),
  suportePush: () => "suportado",
  permissaoAtual: () => "granted",
  inscricaoAtual: async () => h.sub,
  inscrever: h.inscrever,
}));

import { useAtivarPush, usePushEstado, useRemoverAparelhoPush } from "./usePushNotificacoes";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.calls.length = 0;
  h.sub = null;
  h.resolve.mockImplementation((q) => (q.op === "select" ? { data: null } : { error: null }));
});

describe("usePushNotificacoes", () => {
  it("estado: inscrito no navegador mas sem linha desta conta = desativado", async () => {
    h.sub = { endpoint: "https://fcm/x", unsubscribe: vi.fn() };
    const { result } = renderHook(() => usePushEstado(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toMatchObject({ endpoint: "https://fcm/x", ativo: false });
  });

  it("estado: com a linha desta conta = ativo", async () => {
    h.sub = { endpoint: "https://fcm/x", unsubscribe: vi.fn() };
    h.resolve.mockImplementation((q) => (q.op === "select" ? { data: { id: "p1" } } : { error: null }));
    const { result } = renderHook(() => usePushEstado(), { wrapper });
    await waitFor(() => expect(result.current.data?.ativo).toBe(true));
  });

  it("ativar grava o aparelho da própria conta", async () => {
    h.inscrever.mockResolvedValue({ endpoint: "https://fcm/x", p256dh: "k", auth: "a" });
    const { result } = renderHook(() => useAtivarPush(), { wrapper });
    await result.current.mutateAsync();
    const insert = h.calls.find((c) => c.table === "push_inscricoes" && c.op === "insert");
    expect(insert?.payload).toMatchObject({ user_id: "u1", empresa_id: "e1", endpoint: "https://fcm/x", p256dh: "k", auth: "a" });
  });

  it("remover este navegador apaga a linha e cancela a inscrição local", async () => {
    h.sub = { endpoint: "https://fcm/x", unsubscribe: vi.fn() };
    const { result } = renderHook(() => useRemoverAparelhoPush(), { wrapper });
    await result.current.mutateAsync({ endpoint: "https://fcm/x" });
    expect(h.calls.find((c) => c.op === "delete")?.filters).toContainEqual(["eq", "endpoint", "https://fcm/x"]);
    expect(h.sub.unsubscribe).toHaveBeenCalled();
  });

  it("remover outro aparelho não mexe na inscrição deste navegador", async () => {
    h.sub = { endpoint: "https://fcm/x", unsubscribe: vi.fn() };
    const { result } = renderHook(() => useRemoverAparelhoPush(), { wrapper });
    await result.current.mutateAsync({ id: "a2", endpoint: "https://fcm/outro" });
    expect(h.calls.find((c) => c.op === "delete")?.filters).toContainEqual(["eq", "id", "a2"]);
    expect(h.sub.unsubscribe).not.toHaveBeenCalled();
  });
});
