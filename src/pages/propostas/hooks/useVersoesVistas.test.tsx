import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const select = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(() => ({ select })) } }));

import { useVersoesVistas } from "./useVersoesVistas";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useVersoesVistas", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lista envio e abertura das versões", async () => {
    const linha = { proposta_id: "p1", link_token: "t", enviado_em: "2026-12-01", ultima_abertura_em: null };
    select.mockResolvedValue({ data: [linha], error: null });
    const { result } = renderHook(() => useVersoesVistas(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([linha]));
  });

  it("sem dados devolve lista vazia", async () => {
    select.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useVersoesVistas(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
  });

  it("propaga o erro", async () => {
    select.mockResolvedValue({ data: null, error: new Error("falhou") });
    const { result } = renderHook(() => useVersoesVistas(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
