import { type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockRpc = vi.fn();
const mockOrder = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: () => ({ select: () => ({ eq: () => ({ order: mockOrder }) }) }),
  },
}));

import { salvarMarcosCobranca, useConcluirMarco, useMarcosCobranca, useSalvarMarcos } from "./useMarcosCobranca";
import { novoMarco } from "../lib/marcosCobranca";

function montar<T>(hook: () => T) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidar = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { invalidar, ...renderHook(hook, { wrapper }) };
}

beforeEach(() => {
  mockRpc.mockReset().mockResolvedValue({ error: null });
  mockOrder.mockReset();
});

describe("useMarcosCobranca", () => {
  it("lista as etapas convertendo o percentual para número", async () => {
    mockOrder.mockResolvedValue({ data: [{ id: "m1", ordem: 1, nome: "Entrada", percentual: "40.00" }], error: null });
    const { result } = montar(() => useMarcosCobranca("p1"));
    await waitFor(() => expect(result.current.data).toEqual([{ id: "m1", ordem: 1, nome: "Entrada", percentual: 40 }]));
  });

  it("sem dados devolve lista vazia e erro do banco vira erro da query", async () => {
    mockOrder.mockResolvedValue({ data: null, error: null });
    const ok = montar(() => useMarcosCobranca("p1"));
    await waitFor(() => expect(ok.result.current.data).toEqual([]));
    mockOrder.mockResolvedValue({ data: null, error: new Error("rls") });
    const ruim = montar(() => useMarcosCobranca("p2"));
    await waitFor(() => expect(ruim.result.current.isError).toBe(true));
  });

  it("sem projeto não consulta", () => {
    const { result } = montar(() => useMarcosCobranca(undefined));
    expect(result.current.fetchStatus).toBe("idle");
    expect(mockOrder).not.toHaveBeenCalled();
  });
});

describe("salvarMarcosCobranca", () => {
  it("chama a RPC com o projeto e as etapas", async () => {
    await salvarMarcosCobranca("p1", [novoMarco("Entrega", "100")]);
    expect(mockRpc).toHaveBeenCalledWith(
      "rpc_salvar_marcos_cobranca",
      expect.objectContaining({ p_projeto_id: "p1", p_marcos: expect.any(Array) })
    );
  });

  it("propaga o erro da RPC", async () => {
    mockRpc.mockResolvedValue({ error: new Error("soma") });
    await expect(salvarMarcosCobranca("p1", [novoMarco("A", "50")])).rejects.toThrow("soma");
  });
});

describe("useConcluirMarco", () => {
  it("conclui e atualiza etapas, pagamentos, receitas e o Financeiro", async () => {
    const { result, invalidar } = montar(() => useConcluirMarco("p1"));
    await act(() => result.current.mutateAsync({ marcoId: "m1", data: "2026-12-02" }));
    expect(mockRpc).toHaveBeenCalledWith("rpc_concluir_marco_cobranca", { p_marco_id: "m1", p_data: "2026-12-02" });
    for (const chave of ["pagamentos-projeto", "receitas", "lancamentos-pagina", "financeiro-etapas-a-receber"])
      expect(invalidar).toHaveBeenCalledWith({ queryKey: [chave] });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["marcos-cobranca", "p1"] });
  });

  it("erro da RPC rejeita sem invalidar", async () => {
    mockRpc.mockResolvedValue({ error: new Error("falhou") });
    const { result, invalidar } = montar(() => useConcluirMarco("p1"));
    await expect(act(() => result.current.mutateAsync({ marcoId: "m1", data: "2026-12-02" }))).rejects.toThrow(
      "falhou"
    );
    expect(invalidar).not.toHaveBeenCalled();
  });
});

describe("useSalvarMarcos", () => {
  it("salva as etapas e atualiza a lista e os pagamentos", async () => {
    const { result, invalidar } = montar(() => useSalvarMarcos("p1"));
    await act(() => result.current.mutateAsync([novoMarco("Entrega", "100")]));
    expect(mockRpc).toHaveBeenCalledWith("rpc_salvar_marcos_cobranca", expect.objectContaining({ p_projeto_id: "p1" }));
    expect(invalidar).toHaveBeenCalledTimes(2);
  });

  it("erro da RPC rejeita sem invalidar", async () => {
    mockRpc.mockResolvedValue({ error: new Error("concluídas") });
    const { result, invalidar } = montar(() => useSalvarMarcos("p1"));
    await expect(act(() => result.current.mutateAsync([novoMarco("A", "100")]))).rejects.toThrow("concluídas");
    expect(invalidar).not.toHaveBeenCalled();
  });
});
