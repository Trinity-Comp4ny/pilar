import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useMarcarEtapa, useNomesDosAmbientes, useRenomearAmbiente, type NomeDeAmbiente } from "./useNomesDosAmbientes";

const select = vi.fn();
const update = vi.fn();
const insert = vi.fn();
const rpc = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: select }),
      update: (v: unknown) => ({ eq: (_: string, id: string) => update(v, id) }),
      insert,
    }),
    rpc: (nome: string, args: unknown) => rpc(nome, args),
  },
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

const salvo = { id: "n1", pavimento: "térreo", nome_lido: "Sala", x: 1, y: 2, nome: "Living" } as NomeDeAmbiente;
const ambiente = { n: "Sala", x: 1, y: 2 };

describe("nomes dos ambientes", () => {
  beforeEach(() => {
    select.mockResolvedValue({ data: [salvo], error: null });
    update.mockReset().mockResolvedValue({ error: null });
    insert.mockReset().mockResolvedValue({ error: null });
  });

  it("lista os nomes salvos da obra", async () => {
    const { result } = renderHook(() => useNomesDosAmbientes("o1"), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([salvo]));
  });

  it("atualiza o nome que já existe", async () => {
    const { result } = renderHook(() => useRenomearAmbiente("o1"), { wrapper });
    await result.current.mutateAsync({ pavimento: "térreo", ambiente, nome: "Estar", salvos: [salvo] });
    expect(update).toHaveBeenCalledWith({ nome: "Estar" }, "n1");
    expect(insert).not.toHaveBeenCalled();
  });

  it("cria o nome com a posição lida", async () => {
    const { result } = renderHook(() => useRenomearAmbiente("o1"), { wrapper });
    await result.current.mutateAsync({ pavimento: "térreo", ambiente, nome: "Estar", salvos: [] });
    expect(insert).toHaveBeenCalledWith({
      obra_id: "o1",
      pavimento: "térreo",
      nome_lido: "Sala",
      x: 1,
      y: 2,
      nome: "Estar",
    });
  });

  it("repassa o erro do banco", async () => {
    insert.mockResolvedValue({ error: new Error("negado") });
    const { result } = renderHook(() => useRenomearAmbiente("o1"), { wrapper });
    await expect(
      result.current.mutateAsync({ pavimento: "térreo", ambiente, nome: "Estar", salvos: [] })
    ).rejects.toThrow("negado");
  });

  it("marca a etapa pelo nome e posição lidos, e repassa o erro", async () => {
    rpc.mockResolvedValueOnce({ error: null });
    const { result } = renderHook(() => useMarcarEtapa("o1"), { wrapper });
    const pedido = { pavimento: "térreo", ambiente, etapa: "pintura", situacao: "pronta" } as const;
    await result.current.mutateAsync(pedido);
    expect(rpc).toHaveBeenCalledWith("rpc_obra_ambiente_marcar", {
      p_obra_id: "o1",
      p_pavimento: "térreo",
      p_nome_lido: "Sala",
      p_x: 1,
      p_y: 2,
      p_etapa: "pintura",
      p_situacao: "pronta",
    });
    rpc.mockResolvedValueOnce({ error: new Error("negado") });
    await expect(result.current.mutateAsync(pedido)).rejects.toThrow("negado");
  });
});
