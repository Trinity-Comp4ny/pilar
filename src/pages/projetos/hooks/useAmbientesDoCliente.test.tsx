import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ eq: vi.fn(), fim: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: h.eq }) }) },
}));

import { useAmbientesDoCliente } from "./useAmbientesDoCliente";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
h.eq.mockReturnValue({ limit: () => ({ maybeSingle: h.fim }) });

it("traz os ambientes da proposta do projeto; sem leitura, vazio; erro aparece", async () => {
  h.fim.mockResolvedValueOnce({ data: { ambientes: [{ nome: "Sala", area: 20 }] }, error: null });
  const a = renderHook(() => useAmbientesDoCliente("pr1"), { wrapper });
  await waitFor(() => expect(a.result.current.data).toHaveLength(1));
  expect(h.eq).toHaveBeenCalledWith("propostas.projeto_id", "pr1");

  h.fim.mockResolvedValueOnce({ data: null, error: null });
  const b = renderHook(() => useAmbientesDoCliente("pr2"), { wrapper });
  await waitFor(() => expect(b.result.current.data).toEqual([]));

  h.fim.mockResolvedValueOnce({ data: null, error: new Error("rede") });
  const c = renderHook(() => useAmbientesDoCliente("pr3"), { wrapper });
  await waitFor(() => expect(c.result.current.isError).toBe(true));
});
