import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import {
  useAplicarPrevisao,
  useConfirmarDisciplina,
  useEvidencias,
  usePedidosParaMim,
  usePedirConfirmacao,
} from "./useConfirmacoes";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
let auth: { user: { id: string } | null; profile: { empresa_id: string } | null };
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
const chamadas = (fn: string) => supabaseFake.rpcCalls.filter((c) => c.fn === fn).map((c) => c.args);

beforeEach(() => {
  supabaseFake.reset();
  auth = { user: { id: "u1" }, profile: { empresa_id: "e1" } };
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});

describe("evidências", () => {
  it("indexa por disciplina e só manda o projeto quando há um", async () => {
    supabaseFake.respondRpc("disciplinas_evidencias", { data: [{ disciplina_id: "d1" }] });
    const um = renderHook(() => useEvidencias("p1"), { wrapper });
    await waitFor(() => expect(um.result.current.data?.has("d1")).toBe(true));
    const todos = renderHook(() => useEvidencias(), { wrapper });
    await waitFor(() => expect(todos.result.current.isSuccess).toBe(true));
    expect(chamadas("disciplinas_evidencias")).toEqual([{ p_projeto: "p1" }, {}]);
  });

  it("sem sessão ou desligado não consulta; erro aparece como erro", async () => {
    renderHook(() => useEvidencias("p1", false), { wrapper });
    auth = { user: null, profile: null };
    renderHook(() => useEvidencias(), { wrapper });
    expect(chamadas("disciplinas_evidencias")).toHaveLength(0);
    auth = { user: { id: "u1" }, profile: { empresa_id: "e1" } };
    supabaseFake.respondRpc("disciplinas_evidencias", { error: { message: "x" } });
    const r = renderHook(() => useEvidencias(), { wrapper });
    await waitFor(() => expect(r.result.current.isError).toBe(true));
  });
});

describe("pedidos para mim", () => {
  const linha = (id: string, projetos: unknown, nome: string | null = "Elétrico") => ({
    id,
    disciplina_id: "d1",
    projeto_id: "p1",
    motivo: null,
    evidencia: null,
    pedido_em: "2026-12-20",
    projeto_disciplinas: nome ? { nome } : null,
    projetos,
  });

  it("filtra por empresa e destinatário e descarta projeto excluído", async () => {
    supabaseFake.respond("disciplina_confirmacoes", "select", {
      data: [
        linha("c1", { nome: "Horizonte", deleted_at: null }),
        linha("c2", { nome: "Velho", deleted_at: "2026-01-01" }),
        linha("c3", null),
        linha("c4", { nome: "Clínica", deleted_at: null }, null),
      ],
    });
    const r = renderHook(() => usePedidosParaMim(), { wrapper });
    await waitFor(() => expect(r.result.current.data).toHaveLength(2));
    expect(r.result.current.data?.[0]).toMatchObject({ disciplina: "Elétrico", projeto: "Horizonte", evidencia: {} });
    expect(r.result.current.data?.[1].disciplina).toBe("Disciplina");
    const eqs = supabaseFake.callsTo("disciplina_confirmacoes", "select")[0].chain.filter(([m]) => m === "eq");
    expect(eqs.map(([, a]) => a)).toEqual([
      ["empresa_id", "e1"],
      ["pedido_a", "u1"],
    ]);
  });

  it("falha na leitura é erro, não lista vazia", async () => {
    supabaseFake.respond("disciplina_confirmacoes", "select", { error: { message: "x" } });
    const r = renderHook(() => usePedidosParaMim(), { wrapper });
    await waitFor(() => expect(r.result.current.isError).toBe(true));
  });
});

describe("gravações", () => {
  it("confirmar manda só o que foi preenchido e atualiza as telas", async () => {
    const invalidar = vi.spyOn(qc, "invalidateQueries");
    const r = renderHook(() => useConfirmarDisciplina(), { wrapper });
    await act(() => r.result.current.mutateAsync({ disciplinaId: "d1", resposta: "em_revisao", observacao: "  " }));
    await act(() =>
      r.result.current.mutateAsync({
        disciplinaId: "d1",
        resposta: "bloqueada",
        previsao: "2027-01-10",
        observacao: " falta planta ",
      })
    );
    expect(chamadas("disciplina_confirmar")).toEqual([
      { p_disciplina: "d1", p_resposta: "em_revisao" },
      { p_disciplina: "d1", p_resposta: "bloqueada", p_previsao: "2027-01-10", p_observacao: "falta planta" },
    ]);
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["disciplinas_evidencias"] });
  });

  it("pedir e aplicar chamam a função certa e repassam o erro do banco", async () => {
    const pedir = renderHook(() => usePedirConfirmacao(), { wrapper });
    const aplicar = renderHook(() => useAplicarPrevisao(), { wrapper });
    const confirmar = renderHook(() => useConfirmarDisciplina(), { wrapper });
    await act(() => pedir.result.current.mutateAsync("d1"));
    await act(() => aplicar.result.current.mutateAsync({ confirmacaoId: "c1" }));
    expect(chamadas("disciplina_confirmacao_pedir")).toEqual([{ p_disciplina: "d1" }]);
    expect(chamadas("disciplina_previsao_aplicar")).toEqual([{ p_confirmacao: "c1" }]);
    const sucessoras = [{ id: "d2", inicio: "2027-02-15", fim: "2027-02-26" }];
    await act(() => aplicar.result.current.mutateAsync({ confirmacaoId: "c2", sucessoras }));
    expect(chamadas("disciplina_previsao_aplicar")[1]).toEqual({ p_confirmacao: "c2", p_sucessoras: sucessoras });

    const erro = { message: "sem permissão" };
    for (const fn of ["disciplina_confirmacao_pedir", "disciplina_previsao_aplicar", "disciplina_confirmar"])
      supabaseFake.respondRpc(fn, { error: erro });
    await act(async () => {
      await expect(pedir.result.current.mutateAsync("d1")).rejects.toEqual(erro);
      await expect(aplicar.result.current.mutateAsync({ confirmacaoId: "c1" })).rejects.toEqual(erro);
      await expect(confirmar.result.current.mutateAsync({ disciplinaId: "d1", resposta: "nao_sei" })).rejects.toEqual(
        erro
      );
    });
  });
});
