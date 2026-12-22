import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const m = vi.hoisted(() => ({
  ver: true,
  resposta: { data: [] as unknown, error: null as unknown },
  from: vi.fn(),
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => m.ver }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: m.from } }));

import { useObrasCronograma } from "./useObrasCronograma";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe("useObrasCronograma", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.ver = true;
    m.resposta = { data: [{ id: "o1" }], error: null };
    const q = { select: () => q, is: () => q, order: () => q, returns: () => Promise.resolve(m.resposta) };
    m.from.mockReturnValue(q);
  });

  it("traz as obras de quem vê o módulo", async () => {
    const { result } = renderHook(() => useObrasCronograma(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: "o1" }]));
  });

  it("sem permissão nem consulta", () => {
    m.ver = false;
    const { result } = renderHook(() => useObrasCronograma(), { wrapper });
    expect(result.current.podeVer).toBe(false);
    expect(m.from).not.toHaveBeenCalled();
  });

  it("devolve o erro para a tela avisar", async () => {
    m.resposta = { data: null, error: new Error("falhou") };
    const { result } = renderHook(() => useObrasCronograma(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
