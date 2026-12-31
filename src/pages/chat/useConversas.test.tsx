import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";

const h = vi.hoisted(() => ({ resolve: (() => ({ data: [] })) as (q: ChainQuery) => ChainResult }));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  return { supabase: { from: createSupabaseFrom((q) => h.resolve(q)).from } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

import { useApagarConversa, useConversas, useMudarConversa } from "./useConversas";

const lista = [
  { id: "c1", titulo: "Um", fixada_em: null, ultima_mensagem_em: "2026-12-31T10:00:00Z" },
  { id: "c2", titulo: "Dois", fixada_em: null, ultima_mensagem_em: "2026-12-30T10:00:00Z" },
];

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(() => ({ lista: useConversas(), mudar: useMudarConversa(), apagar: useApagarConversa() }), {
    wrapper,
  });
}

beforeEach(() => {
  h.resolve = () => ({ data: lista });
});

describe("useConversas", () => {
  it("lista, renomeia e apaga sem esperar o servidor", async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.lista.data).toHaveLength(2));
    h.resolve = () => ({ data: [{ ...lista[0], titulo: "Novo" }] });
    await act(() => result.current.mudar.mutateAsync({ id: "c1", titulo: "Novo" }));
    await act(() => result.current.apagar.mutateAsync("c2"));
    await waitFor(() => expect(result.current.lista.data?.map((c) => c.titulo)).toEqual(["Novo"]));
  });

  it("falha ao apagar devolve a conversa para a lista", async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.lista.data).toHaveLength(2));
    h.resolve = () => ({ data: null, error: { message: "x" } });
    await act(async () => {
      await expect(result.current.apagar.mutateAsync("c2")).rejects.toBeTruthy();
    });
    expect(result.current.lista.data).toHaveLength(2);
  });
});
