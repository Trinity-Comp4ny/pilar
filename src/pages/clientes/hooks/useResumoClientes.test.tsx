import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { sb } from "@/pages/financeiro/testing/supabaseMock";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/financeiro/testing/supabaseMock")).sb.client,
}));

import { resumoOuVazio, useResumoClientes } from "./useResumoClientes";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  sb.reset();
});

describe("useResumoClientes", () => {
  it("conta projetos e obras, soma o que falta receber e acha a última interação", async () => {
    sb.resultado("projetos_safe.select", {
      data: [
        { id: "p1", cliente_id: "c1" },
        { id: null, cliente_id: "c1" },
      ],
      error: null,
    });
    sb.resultado("obras.select", {
      data: [
        { id: "o1", cliente_id: "c1" },
        { id: "o2", cliente_id: null },
      ],
      error: null,
    });
    sb.resultado("cliente_portal_accounts.select", {
      data: [{ cliente_id: "c1", ultimo_acesso: "2026-12-01T10:00:00Z" }],
      error: null,
    });
    sb.resultado("propostas.select", {
      data: [
        { cliente_id: "c1", status: "enviada", updated_at: "2026-12-05T10:00:00Z", created_at: null },
        { cliente_id: "c1", status: "rascunho", updated_at: null, created_at: "2026-11-01T10:00:00Z" },
      ],
      error: null,
    });
    sb.resultado("lancamentos.select", {
      data: [
        { projeto_id: "p1", valor: 1000, status: "Pendente", data_efetivacao: null },
        { projeto_id: "p1", valor: 500, status: "Recebido", data_efetivacao: "2026-12-08T10:00:00Z" },
        { projeto_id: "zz", valor: 99, status: "Pendente", data_efetivacao: null },
      ],
      error: null,
    });

    const { result } = renderHook(() => useResumoClientes(["c1"]), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());

    const r = resumoOuVazio(result.current.data, "c1");
    expect(r.projetos).toBe(1);
    expect(r.obras).toBe(1);
    expect(r.emAberto).toBe(1000);
    expect(r.ultimaInteracao).toEqual({ em: "2026-12-08T10:00:00Z", texto: "pagamento recebido" });
    expect(resumoOuVazio(result.current.data, "outro")).toEqual({
      projetos: 0,
      obras: 0,
      emAberto: 0,
      ultimaInteracao: null,
    });
  });

  it("sem projetos não consulta lançamentos e não roda sem clientes", async () => {
    const { result } = renderHook(() => useResumoClientes([]), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(sb.de("lancamentos", "select")).toHaveLength(0);
    expect(resumoOuVazio(undefined, "x").projetos).toBe(0);
  });

  it("propaga erro de leitura", async () => {
    sb.resultado("projetos_safe.select", { data: null, error: new Error("falhou") });
    const { result } = renderHook(() => useResumoClientes(["c1"]), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
