import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const tabelas: Record<string, unknown[]> = {
  obras: [
    { id: "o1", nome: "Reforma", status: "em_andamento" },
    { id: "o2", nome: "Casa", status: "concluida" },
    { id: "o3", nome: "Anexo", status: "concluida" },
    { id: "o4", nome: "Sem movimento", status: "em_andamento" },
    { id: "o5", nome: "Zerada", status: "em_andamento" },
  ],
  obra_conta_lancamento: [
    { obra_id: "o1", tipo: "aporte", valor: "100.10" },
    { obra_id: "o1", tipo: "despesa", valor: 30.05 },
    { obra_id: "o2", tipo: "aporte", valor: 50 },
    { obra_id: "o2", tipo: "despesa", valor: 50 },
    { obra_id: "o3", tipo: "despesa", valor: 20 },
    { obra_id: "o5", tipo: "aporte", valor: 0 },
  ],
};
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => {
      const q = {
        select: () => q,
        is: () => q,
        order: () => q,
        range: async () => ({ data: tabelas[t], error: null }),
      };
      return q;
    },
  },
}));

import { useCaixaDasObras } from "./useCaixaDasObras";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe("useCaixaDasObras", () => {
  it("aportes menos despesas; obra concluída só aparece com saldo a acertar", async () => {
    const { result } = renderHook(() => useCaixaDasObras(true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([
      { id: "o3", nome: "Anexo", saldo: -20 },
      { id: "o1", nome: "Reforma", saldo: 70.05 },
      { id: "o5", nome: "Zerada", saldo: 0 },
    ]);
  });
});
