import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ resposta: { data: [] as unknown, error: null as unknown }, rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = {
    select: () => consulta,
    eq: () => consulta,
    order: (_: string, o?: object) => (o ? Promise.resolve(m.resposta) : consulta),
  };
  return { supabase: { from: () => consulta, rpc: m.rpc } };
});
import { useDocumentoMutations, useDocumentos } from "./useDocumentos";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
beforeEach(() => {
  m.resposta = { data: [{ id: "a" }], error: null };
  m.rpc.mockReset().mockResolvedValue({ data: "id", error: null });
});

describe("useDocumentos", () => {
  it("lê e repassa o erro", async () => {
    const ok = renderHook(() => useDocumentos("p"), { wrapper });
    await waitFor(() => expect(ok.result.current.data).toEqual([{ id: "a" }]));
    m.resposta = { data: null, error: new Error("x") };
    const falha = renderHook(() => useDocumentos("p"), { wrapper });
    await waitFor(() => expect(falha.result.current.isError).toBe(true));
  });

  it("grava só pelas funções do banco", async () => {
    const { result } = renderHook(() => useDocumentoMutations("p"), { wrapper });
    await act(async () => {
      await result.current.salvar.mutateAsync({ codigo: "A", titulo: "T", disciplina: "" });
      await result.current.salvar.mutateAsync({ id: "d", codigo: "A", titulo: "T", disciplina: "x" });
      await result.current.adicionarVersao.mutateAsync({ documento: "d", revisao: "R0", url: "u", descricao: "" });
      await result.current.mover.mutateAsync({ id: "v", acao: "enviar" });
      await result.current.mover.mutateAsync({ id: "v", acao: "reprovar", motivo: "m" });
      await result.current.mostrar.mutateAsync({ id: "d", mostrar: true });
      await result.current.excluir.mutateAsync("d");
    });
    expect(m.rpc.mock.calls).toEqual([
      ["documento_salvar", { p_projeto: "p", p_codigo: "A", p_titulo: "T" }],
      ["documento_salvar", { p_projeto: "p", p_codigo: "A", p_titulo: "T", p_disciplina: "x", p_id: "d" }],
      ["documento_versao_adicionar", { p_documento: "d", p_revisao: "R0", p_url: "u", p_descricao: "" }],
      ["documento_versao_mover", { p_id: "v", p_acao: "enviar" }],
      ["documento_versao_mover", { p_id: "v", p_acao: "reprovar", p_motivo: "m" }],
      ["documento_mostrar_cliente", { p_id: "d", p_mostrar: true }],
      ["documento_excluir", { p_id: "d" }],
    ]);
  });

  it("repassa a recusa do banco em todas", async () => {
    m.rpc.mockResolvedValue({ data: null, error: new Error("recusado") });
    const { result } = renderHook(() => useDocumentoMutations("p"), { wrapper });
    const r = result.current;
    await act(async () => {
      for (const tentativa of [
        r.salvar.mutateAsync({ codigo: "A", titulo: "T", disciplina: "" }),
        r.adicionarVersao.mutateAsync({ documento: "d", revisao: "R0", url: "u", descricao: "" }),
        r.mover.mutateAsync({ id: "v", acao: "enviar" }),
        r.mostrar.mutateAsync({ id: "d", mostrar: true }),
        r.excluir.mutateAsync("d"),
      ])
        await expect(tentativa).rejects.toThrow("recusado");
    });
  });
});
