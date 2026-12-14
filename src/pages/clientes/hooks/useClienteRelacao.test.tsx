import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { sb } from "@/pages/financeiro/testing/supabaseMock";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/financeiro/testing/supabaseMock")).sb.client,
}));

import { useClienteRelacao } from "./useClienteRelacao";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  sb.reset();
});

describe("useClienteRelacao", () => {
  it("traz obras, acessos ao portal e recebíveis dos projetos", async () => {
    sb.resultado("obras.select", {
      data: [{ id: "o1", nome: "Obra", status: "Em andamento", created_at: "2026-10-01" }],
      error: null,
    });
    sb.resultado("cliente_portal_accounts.select", {
      data: [
        { email: "a@x.com", nome: "Ana", created_at: "2026-09-01", ultimo_acesso: "2026-12-02" },
        { email: "b@x.com", nome: "Bia", created_at: "2026-09-02", ultimo_acesso: "2026-12-09" },
        { email: "c@x.com", nome: "Cris", created_at: "2026-09-03", ultimo_acesso: null },
      ],
      error: null,
    });
    sb.resultado("lancamentos.select", {
      data: [
        {
          id: "l1",
          descricao: "Parcela 1",
          valor: "1000",
          data_vencimento: "2026-12-10",
          data_efetivacao: null,
          status: "Pendente",
        },
        {
          id: "l2",
          descricao: "Parcela 0",
          valor: 500,
          data_vencimento: "2026-11-10",
          data_efetivacao: "2026-11-09",
          status: "Pago",
        },
      ],
      error: null,
    });

    const { result } = renderHook(() => useClienteRelacao("c1", ["p1"]), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const d = result.current.data!;
    expect(d.obras).toHaveLength(1);
    expect(d.ultimoAcessoPortal).toBe("2026-12-09");
    expect(d.acessosPortal.map((a) => a.email)).toEqual(["a@x.com", "b@x.com", "c@x.com"]);
    expect(d.recebiveis[0].link).toBe(`/gestao/financeiro?tab=lancamentos&lancamento=${d.recebiveis[0].id}`);
    expect(d.recebiveis[0].parcela).toBe("1/1");
    expect(d.recebiveis.map((r) => [r.id, r.valor, r.recebido])).toEqual([
      ["l1", 1000, false],
      ["l2", 500, true],
    ]);
  });

  it("sem projetos não consulta lançamentos", async () => {
    const { result } = renderHook(() => useClienteRelacao("c1", []), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.recebiveis).toEqual([]);
    expect(sb.de("lancamentos", "select")).toHaveLength(0);
  });

  it("propaga erro de obras", async () => {
    sb.resultado("obras.select", { data: null, error: new Error("falhou") });
    const { result } = renderHook(() => useClienteRelacao("c1", []), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
