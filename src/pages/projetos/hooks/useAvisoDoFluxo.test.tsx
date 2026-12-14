import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ tabelas: {} as Record<string, unknown>, updates: [] as unknown[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (tabela: string) => {
      const resposta = { data: banco.tabelas[tabela], error: null };
      const q: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown) => Promise.resolve(resposta).then(ok),
        update: (v: unknown) => (banco.updates.push([tabela, v]), q),
        single: () => Promise.resolve(resposta),
        maybeSingle: () => Promise.resolve(resposta),
      };
      q.select = q.eq = q.is = () => q;
      return q;
    },
  },
}));

import { useAvisoDoFluxo, useResolverAvisoDoFluxo } from "./useAvisoDoFluxo";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

const montar = (fluxo_visto_em: string | null) => {
  banco.tabelas = {
    projetos: { fluxo_id: "f1", fluxo_visto_em, status: "Em Andamento", data_inicio: "2026-01-05" },
    fluxos_disciplinas: { nome: "Galpão", etapas: [{ ordem: 1, nome: "CFTV" }], updated_at: "2026-12-05T10:00:00Z" },
    projeto_disciplinas: [],
  };
  return renderHook(() => useAvisoDoFluxo("p1", true), { wrapper });
};

describe("useAvisoDoFluxo", () => {
  beforeEach(() => {
    banco.updates = [];
  });

  it("avisa quando o fluxo mudou depois da última conferência", async () => {
    const { result } = montar("2026-12-01T10:00:00Z");
    await waitFor(() => expect(result.current.data?.nomeFluxo).toBe("Galpão"));
  });

  it("fica quieto quando a versão já foi conferida", async () => {
    const { result } = montar("2026-12-05T10:00:00Z");
    await waitFor(() => expect(result.current.data).toBeNull());
  });

  it("manter como está só grava a versão vista", async () => {
    montar(null);
    const { result } = renderHook(() => useResolverAvisoDoFluxo("p1"), { wrapper });
    await result.current.mutateAsync({ aviso: { fluxoId: "f1" } as never, aplicar: false });
    expect(banco.updates).toEqual([["projetos", { fluxo_visto_em: "2026-12-05T10:00:00Z" }]]);
  });
});
