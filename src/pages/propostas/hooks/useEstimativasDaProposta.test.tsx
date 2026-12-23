import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";

const h = vi.hoisted(() => ({ resolve: vi.fn<(q: ChainQuery) => ChainResult>() }));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  return { supabase: { from: createSupabaseFrom((q) => h.resolve(q)).from } };
});

import { useEstimativasDaProposta } from "./useEstimativasDaProposta";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
beforeEach(() => h.resolve.mockReset());

describe("useEstimativasDaProposta", () => {
  it("traz a faixa quando calculada e o caminho certo de cada tipo", async () => {
    h.resolve.mockReturnValue({
      data: [
        { id: "a", nome: "Casa", modo: null, minimo: 100, maximo: 200 },
        { id: "b", nome: "Muro", modo: "escopo", minimo: null, maximo: null },
        { id: "c", nome: "Torta", modo: null, minimo: "x", maximo: 200 },
      ],
      error: null,
    });
    const { result } = renderHook(() => useEstimativasDaProposta("p1", true), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(3));
    expect(result.current.data).toEqual([
      { id: "a", nome: "Casa", rota: "/obras/estimativas/a", faixa: { minimo: 100, maximo: 200 } },
      { id: "b", nome: "Muro", rota: "/obras/estimativas/escopo/b", faixa: null },
      { id: "c", nome: "Torta", rota: "/obras/estimativas/c", faixa: null },
    ]);
  });

  it("erro aparece como erro, e desligado não consulta", async () => {
    h.resolve.mockReturnValue({ data: null, error: { message: "boom" } });
    const { result } = renderHook(() => useEstimativasDaProposta("p1", true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    h.resolve.mockClear();
    renderHook(() => useEstimativasDaProposta("p1", false), { wrapper });
    expect(h.resolve).not.toHaveBeenCalled();
  });
});
