import { renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
import { useLeadPessoas } from "./useLeadPessoas";
import { useLeadAtividadeLink } from "./useLeadAtividadeLink";
let client: QueryClient;
beforeEach(() => {
  supabaseFake.reset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={["/gestao/leads?lead=l1&comentario=c1&v=lista"]}>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  </MemoryRouter>
);
describe("pessoas e links de atividades", () => {
  it("consulta pessoas com conta e propaga erro de consulta", async () => {
    supabaseFake.respond("pessoas", "select", { error: { message: "negado" } });
    const { result } = renderHook(() => useLeadPessoas(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(supabaseFake.calls[0].chain).toContainEqual(["not", ["profile_id", "is", null]]);
  });
  it("retorna as pessoas disponíveis", async () => {
    supabaseFake.respond("pessoas", "select", { data: [{ id: "p1", nome: "Ana" }] });
    const { result } = renderHook(() => useLeadPessoas(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: "p1", nome: "Ana" }]));
  });
  it("leva o link antigo para a página do lead e devolve o comentário", async () => {
    const { result } = renderHook(() => ({ comentario: useLeadAtividadeLink(), location: useLocation() }), {
      wrapper,
    });
    expect(result.current.comentario).toBe("c1");
    await waitFor(() => expect(result.current.location.pathname).toBe("/gestao/leads/l1"));
  });
});
