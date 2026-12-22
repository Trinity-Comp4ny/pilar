import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  resposta: { data: [] as unknown, error: null as unknown },
  rpc: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = {
    select: () => consulta,
    eq: () => consulta,
    order: () => consulta,
    limit: () => Promise.resolve(m.resposta),
  };
  return { supabase: { from: () => consulta, rpc: m.rpc, functions: { invoke: m.invoke } } };
});
import type { DadosApontamento } from "./useApontamentos";
import { useAtaMutations, useAtas } from "./useAtas";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
const nova = { titulo: "R", data: "2026-12-15", texto: "T" };

beforeEach(() => {
  m.resposta = { data: [{ id: "a" }], error: null };
  m.rpc.mockReset().mockResolvedValue({ data: "id", error: null });
  m.invoke.mockReset().mockResolvedValue({ data: {}, error: null });
});

describe("useAtas", () => {
  it("lê as atas e repassa o erro", async () => {
    const ok = renderHook(() => useAtas("p"), { wrapper });
    await waitFor(() => expect(ok.result.current.data).toEqual([{ id: "a" }]));
    m.resposta = { data: null, error: new Error("x") };
    const falha = renderHook(() => useAtas("p"), { wrapper });
    await waitFor(() => expect(falha.result.current.isError).toBe(true));
  });

  it("salva, analisa, decide e apaga pelas funções do banco", async () => {
    const { result } = renderHook(() => useAtaMutations("p"), { wrapper });
    const dados = { titulo: "X" } as DadosApontamento;
    await act(async () => {
      expect(await result.current.salvar.mutateAsync(nova)).toBe("id");
      await result.current.analisar.mutateAsync("a");
      await result.current.decidir.mutateAsync({ id: "i", decisao: "rejeitar" });
      await result.current.decidir.mutateAsync({ id: "i", decisao: "criar", dados });
      await result.current.decidir.mutateAsync({ id: "i", decisao: "vincular", apontamento: "ap" });
      await result.current.excluir.mutateAsync("a");
    });
    expect(m.invoke).toHaveBeenCalledWith("ata-analisar", { body: { ata_id: "a" } });
    expect(m.rpc.mock.calls).toEqual([
      ["ata_salvar", { p_projeto: "p", p_titulo: "R", p_data: "2026-12-15", p_texto: "T" }],
      ["ata_item_decidir", { p_id: "i", p_decisao: "rejeitar" }],
      ["ata_item_decidir", { p_id: "i", p_decisao: "criar", p_dados: dados }],
      ["ata_item_decidir", { p_id: "i", p_decisao: "vincular", p_apontamento: "ap" }],
      ["ata_excluir", { p_id: "a" }],
    ]);
  });

  it("repassa a recusa e traduz a falha da IA", async () => {
    m.rpc.mockResolvedValue({ data: null, error: new Error("recusado") });
    m.invoke.mockResolvedValue({ data: null, error: new Error("rede") });
    const { result } = renderHook(() => useAtaMutations("p"), { wrapper });
    await act(async () => {
      await expect(result.current.salvar.mutateAsync(nova)).rejects.toThrow("recusado");
      await expect(result.current.decidir.mutateAsync({ id: "i", decisao: "rejeitar" })).rejects.toThrow("recusado");
      await expect(result.current.excluir.mutateAsync("a")).rejects.toThrow("recusado");
      await expect(result.current.analisar.mutateAsync("a")).rejects.toThrow();
    });
  });
});
