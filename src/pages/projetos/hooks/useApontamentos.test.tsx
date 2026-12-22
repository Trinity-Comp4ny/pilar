import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ resposta: { data: [] as unknown, error: null as unknown }, rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = { select: () => consulta, eq: () => consulta, order: () => Promise.resolve(m.resposta) };
  return { supabase: { from: () => consulta, rpc: m.rpc } };
});
import {
  useApontamentoEventos,
  useApontamentoMutations,
  useApontamentos,
  type DadosApontamento,
} from "./useApontamentos";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
const dados = { titulo: "X", disciplinas: ["d1"] } as DadosApontamento;

beforeEach(() => {
  m.resposta = { data: [{ id: "a1" }], error: null };
  m.rpc.mockReset().mockResolvedValue({ data: 1, error: null });
});

describe("useApontamentos", () => {
  it("lê a lista e o histórico, e repassa o erro", async () => {
    const lista = renderHook(() => useApontamentos("p"), { wrapper });
    await waitFor(() => expect(lista.result.current.data).toEqual([{ id: "a1" }]));
    const eventos = renderHook(() => useApontamentoEventos("p", "a1"), { wrapper });
    await waitFor(() => expect(eventos.result.current.data).toEqual([{ id: "a1" }]));
    m.resposta = { data: null, error: new Error("falhou") };
    const comErro = renderHook(() => ({ a: useApontamentos("p"), b: useApontamentoEventos("p", "a1") }), { wrapper });
    await waitFor(() => expect(comErro.result.current.a.isError && comErro.result.current.b.isError).toBe(true));
  });

  it("chama as funções do banco só com o que foi informado", async () => {
    const { result } = renderHook(() => useApontamentoMutations("p"), { wrapper });
    await act(async () => {
      await result.current.salvar.mutateAsync({ dados });
      await result.current.salvar.mutateAsync({ id: "a1", dados });
      await result.current.mover.mutateAsync({ id: "a1", acao: "iniciar" });
      await result.current.mover.mutateAsync({ id: "a1", acao: "responder", comentario: "ok", disciplina: "d1" });
      expect(await result.current.cobrar.mutateAsync()).toBe(1);
    });
    expect(m.rpc.mock.calls).toEqual([
      ["apontamento_salvar", { p_projeto: "p", p_dados: dados }],
      ["apontamento_salvar", { p_projeto: "p", p_dados: dados, p_id: "a1" }],
      ["apontamento_mover", { p_id: "a1", p_acao: "iniciar" }],
      ["apontamento_mover", { p_id: "a1", p_acao: "responder", p_comentario: "ok", p_disciplina: "d1" }],
      ["apontamentos_cobrar", { p_projeto: "p" }],
    ]);
  });

  it("repassa a recusa do banco", async () => {
    m.rpc.mockResolvedValue({ data: null, error: new Error("recusado") });
    const { result } = renderHook(() => useApontamentoMutations("p"), { wrapper });
    await act(async () => {
      await expect(result.current.salvar.mutateAsync({ dados })).rejects.toThrow("recusado");
      await expect(result.current.mover.mutateAsync({ id: "a1", acao: "iniciar" })).rejects.toThrow("recusado");
      await expect(result.current.cobrar.mutateAsync()).rejects.toThrow("recusado");
    });
  });
});
