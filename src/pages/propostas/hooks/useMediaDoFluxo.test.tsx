import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const limit = vi.fn();
const cadeia = {
  select: vi.fn(() => cadeia),
  eq: vi.fn(() => cadeia),
  is: vi.fn(() => cadeia),
  not: vi.fn(() => cadeia),
  order: vi.fn(() => cadeia),
  limit,
};
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(() => cadeia) } }));

import { useMediaDoFluxo } from "./useMediaDoFluxo";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useMediaDoFluxo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("não consulta sem fluxo", () => {
    const { result } = renderHook(() => useMediaDoFluxo(null), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(limit).not.toHaveBeenCalled();
  });

  it("tira a média em dias úteis dos projetos encerrados", async () => {
    limit.mockResolvedValue({
      data: [
        { data_inicio: "2026-11-02", data_final: "2026-11-13" },
        { data_inicio: "2026-11-02", data_final: "2026-11-20" },
      ],
      error: null,
    });
    const { result } = renderHook(() => useMediaDoFluxo("f1"), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ projetos: 2, dias: 12 }));
  });

  it("uma obra só não vira média", async () => {
    limit.mockResolvedValue({ data: [{ data_inicio: "2026-11-02", data_final: "2026-11-13" }], error: null });
    const { result } = renderHook(() => useMediaDoFluxo("f1"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("propaga o erro do servidor", async () => {
    limit.mockResolvedValue({ data: null, error: new Error("falhou") });
    const { result } = renderHook(() => useMediaDoFluxo("f1"), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
