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
  suporte: "suportado" as string,
  navigate: vi.fn(),
  auth: { user: { id: "u1" }, profile: { empresa_id: "e1" } } as {
    user: { id: string } | null;
    profile: { empresa_id: string } | null;
  },
}));

vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  const chain = createSupabaseFrom((q) => h.resolve(q));
  h.calls = chain.calls;
  return { supabase: { from: chain.from } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => h.auth }));
vi.mock("react-router-dom", async (orig) => ({
  ...(await orig<typeof import("react-router-dom")>()),
  useNavigate: () => h.navigate,
}));
vi.mock("@/lib/push", async (orig) => ({
  ...(await orig<typeof import("@/lib/push")>()),
  suportePush: () => h.suporte,
  permissaoAtual: () => "granted",
  inscricaoAtual: async () => h.sub,
  inscrever: h.inscrever,
}));

import {
  useAtivarPush,
  usePushAparelhos,
  usePushEstado,
  usePushMensagensSW,
  useRemoverAparelhoPush,
} from "./usePushNotificacoes";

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
  h.suporte = "suportado";
  h.auth = { user: { id: "u1" }, profile: { empresa_id: "e1" } };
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
    expect(insert?.payload).toMatchObject({
      user_id: "u1",
      empresa_id: "e1",
      endpoint: "https://fcm/x",
      p256dh: "k",
      auth: "a",
    });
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

  it("estado: navegador sem suporte não consulta o banco", async () => {
    h.suporte = "precisa-instalar";
    const { result } = renderHook(() => usePushEstado(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toMatchObject({ suporte: "precisa-instalar", ativo: false, endpoint: null });
    expect(h.calls).toHaveLength(0);
  });

  it("estado: suportado sem inscrição local = desativado", async () => {
    const { result } = renderHook(() => usePushEstado(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toMatchObject({ suporte: "suportado", endpoint: null, ativo: false });
  });

  it("aparelhos: lista os da conta, mais recente primeiro", async () => {
    h.resolve.mockImplementation(() => ({
      data: [{ id: "a1", endpoint: "https://fcm/x", aparelho: "Chrome no Mac" }],
    }));
    const { result } = renderHook(() => usePushAparelhos(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(h.calls[0]).toMatchObject({ table: "push_inscricoes", op: "select" });
  });

  it("ativar sem empresa na sessão falha antes de pedir permissão", async () => {
    h.auth = { user: { id: "u1" }, profile: null };
    const { result } = renderHook(() => useAtivarPush(), { wrapper });
    await expect(result.current.mutateAsync()).rejects.toThrow("Sessão sem empresa definida.");
    expect(h.inscrever).not.toHaveBeenCalled();
  });

  describe("erro do banco aparece para quem chamou", () => {
    const erro = { message: "falhou" };
    beforeEach(() => h.resolve.mockImplementation(() => ({ data: null, error: erro })));

    it("estado", async () => {
      h.sub = { endpoint: "https://fcm/x", unsubscribe: vi.fn() };
      const { result } = renderHook(() => usePushEstado(), { wrapper });
      await waitFor(() => expect(result.current.error).toBe(erro));
    });

    it("lista de aparelhos", async () => {
      const { result } = renderHook(() => usePushAparelhos(), { wrapper });
      await waitFor(() => expect(result.current.error).toBe(erro));
    });

    it("ativar", async () => {
      h.inscrever.mockResolvedValue({ endpoint: "https://fcm/x", p256dh: "k", auth: "a" });
      const { result } = renderHook(() => useAtivarPush(), { wrapper });
      await expect(result.current.mutateAsync()).rejects.toBe(erro);
    });

    it("remover não cancela a inscrição local se o banco falhou", async () => {
      h.sub = { endpoint: "https://fcm/x", unsubscribe: vi.fn() };
      const { result } = renderHook(() => useRemoverAparelhoPush(), { wrapper });
      await expect(result.current.mutateAsync({ endpoint: "https://fcm/x" })).rejects.toBe(erro);
      expect(h.sub.unsubscribe).not.toHaveBeenCalled();
    });
  });

  it("aparelhos: sem dado vira lista vazia", async () => {
    h.resolve.mockImplementation(() => ({ data: null }));
    const { result } = renderHook(() => usePushAparelhos(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
  });

  describe("mensagens do service worker", () => {
    let ouvinte: ((ev: MessageEvent) => unknown) | null = null;
    beforeEach(() => {
      ouvinte = null;
      Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
          addEventListener: (_t: string, f: (ev: MessageEvent) => unknown) => (ouvinte = f),
          removeEventListener: vi.fn(),
        },
      });
    });

    it("push-abrir navega para o caminho interno", async () => {
      renderHook(() => usePushMensagensSW(), { wrapper });
      await ouvinte?.({ data: { tipo: "push-abrir", url: "/obras/1" } } as MessageEvent);
      expect(h.navigate).toHaveBeenCalledWith("/obras/1");
    });

    it("push-abrir com link externo é ignorado", async () => {
      renderHook(() => usePushMensagensSW(), { wrapper });
      await ouvinte?.({ data: { tipo: "push-abrir", url: "//fora.com" } } as MessageEvent);
      expect(h.navigate).not.toHaveBeenCalled();
    });

    it("inscrição trocada sem inscrição nova não grava nada", async () => {
      renderHook(() => usePushMensagensSW(), { wrapper });
      await ouvinte?.({ data: { tipo: "push-inscricao-mudou" } } as MessageEvent);
      expect(h.calls.find((c) => c.op === "insert")).toBeUndefined();
    });

    it("sem service worker no navegador, não escuta nada", () => {
      delete (navigator as unknown as Record<string, unknown>).serviceWorker;
      expect(() => renderHook(() => usePushMensagensSW(), { wrapper })).not.toThrow();
    });

    it("inscrição trocada pelo navegador é regravada", async () => {
      h.sub = {
        endpoint: "https://fcm/novo",
        unsubscribe: vi.fn(),
        toJSON: () => ({ endpoint: "https://fcm/novo", keys: { p256dh: "k", auth: "a" } }),
      } as unknown as typeof h.sub;
      renderHook(() => usePushMensagensSW(), { wrapper });
      await ouvinte?.({ data: { tipo: "push-inscricao-mudou" } } as MessageEvent);
      const insert = h.calls.find((c) => c.op === "insert");
      expect(insert?.payload).toMatchObject({ endpoint: "https://fcm/novo", user_id: "u1" });
    });
  });
});
