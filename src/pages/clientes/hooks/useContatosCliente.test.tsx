import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { sb } from "@/pages/financeiro/testing/supabaseMock";

const h = vi.hoisted(() => ({ toastError: vi.fn(), captura: vi.fn() }));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/financeiro/testing/supabaseMock")).sb.client,
}));
vi.mock("sonner", () => ({ toast: { error: h.toastError } }));
vi.mock("@/lib/monitoring", () => ({ monitoring: { captureException: h.captura } }));

import { useSalvarContatos } from "./useContatosCliente";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  sb.reset();
});

describe("useSalvarContatos", () => {
  it("grava a lista de contatos no cliente", async () => {
    sb.resultado("clientes.update", { data: null, error: null });
    const { result } = renderHook(() => useSalvarContatos("c1"), { wrapper });
    await result.current.mutateAsync([{ id: "k1", nome: "Marcelo" }]);
    expect(sb.de("clientes", "update")[0].args).toEqual([{ contatos: [{ id: "k1", nome: "Marcelo" }] }]);
    expect(sb.de("clientes", "eq")[0].args).toEqual(["id", "c1"]);
  });

  it("avisa e registra quando a gravação falha", async () => {
    sb.resultado("clientes.update", { data: null, error: new Error("negado") });
    const { result } = renderHook(() => useSalvarContatos("c1"), { wrapper });
    await expect(result.current.mutateAsync([])).rejects.toThrow();
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(h.captura).toHaveBeenCalled();
  });
});
