import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useConfirmacoesSemAcesso, usePrevisoesAlemDoPrazo, useRecusarPrevisao } from "./useConfirmacoesSemAcesso";

const h = vi.hoisted(() => ({
  linhas: [] as unknown[],
  erro: null as Error | null,
  evidencias: [] as unknown[],
  rpc: vi.fn(async () => ({ error: null as Error | null })),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }) }));
vi.mock("@/hooks/useConfirmacoes", () => ({
  useEvidencias: () => ({
    data: new Map((h.evidencias as { confirmacao_id: string }[]).map((e) => [e.confirmacao_id, e])),
  }),
}));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = () => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is", "in"]) q[m] = () => q;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: h.linhas, error: h.erro }).then(ok);
    return q;
  };
  return { supabase: { from: consulta, rpc: h.rpc } };
});

const envolver = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
const montar = <T,>(hook: () => T) => renderHook(hook, { wrapper: envolver });

const disciplina = (nome: string, data_fim: string | null, pessoas: string[] = []) => ({
  nome,
  data_fim,
  projeto_disciplina_responsaveis: pessoas.map((p) => ({ pessoas: { nome: p } })),
});
const linha = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  disciplina_id: `d-${id}`,
  projeto_id: "p1",
  origem: "pilar",
  pedido_a: null,
  projetos: { nome: "Horizonte", deleted_at: null },
  projeto_disciplinas: disciplina("Estrutural", "2027-01-08", ["Carla Menezes"]),
  ...extra,
});

beforeEach(() => {
  h.linhas = [];
  h.erro = null;
  h.evidencias = [];
  h.rpc.mockClear();
});

describe("useConfirmacoesSemAcesso", () => {
  it("ordena pelo prazo, junta os responsáveis e ignora projeto excluído", async () => {
    h.linhas = [
      linha("sem-prazo", { projeto_disciplinas: disciplina("Elétrica", null) }),
      linha("com-prazo"),
      linha("excluido", { projetos: { nome: "Antigo", deleted_at: "2026-12-01" } }),
      linha("sem-nomes", { projeto_disciplinas: null, projetos: { nome: null, deleted_at: null } }),
    ];
    const { result } = montar(() => useConfirmacoesSemAcesso());
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.map((p) => p.id)).toEqual(["com-prazo", "sem-prazo", "sem-nomes"]);
    expect(result.current.data?.[0]).toMatchObject({ responsaveis: "Carla Menezes", prazo: "2027-01-08" });
    expect(result.current.data?.[2]).toMatchObject({ disciplina: "Disciplina", projeto: "Projeto", responsaveis: "" });
  });

  it("repassa o erro da consulta", async () => {
    h.erro = new Error("falhou");
    const { result } = montar(() => useConfirmacoesSemAcesso());
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("usePrevisoesAlemDoPrazo", () => {
  const evidencia = (id: string, previsao: string | null, extra: Record<string, unknown> = {}) => ({
    confirmacao_id: id,
    previsao,
    previsao_aplicada: false,
    confirmado_por: "Dev",
    ...extra,
  });

  it("só traz o que passa do prazo e diz em nome de quem foi informado", async () => {
    h.evidencias = [
      evidencia("admin", "2027-01-22"),
      evidencia("propria", "2027-01-22", { confirmado_por: null }),
      evidencia("dentro", "2027-01-05"),
      evidencia("aplicada", "2027-01-22", { previsao_aplicada: true }),
    ];
    h.linhas = [linha("admin"), linha("propria", { pedido_a: "u2" }), linha("dentro")];
    const { result } = montar(() => usePrevisoesAlemDoPrazo());
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.map((p) => [p.confirmacao_id, p.informadaPor])).toEqual([
      ["admin", "Dev, em nome de Carla Menezes"],
      ["propria", "Alguém da equipe"],
    ]);
  });

  it("sem previsão em aberto não consulta", () => {
    const { result } = montar(() => usePrevisoesAlemDoPrazo());
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("repassa o erro da consulta", async () => {
    h.evidencias = [evidencia("admin", "2027-01-22")];
    h.erro = new Error("falhou");
    const { result } = montar(() => usePrevisoesAlemDoPrazo());
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useRecusarPrevisao", () => {
  it("chama a função do banco", async () => {
    const { result } = montar(() => useRecusarPrevisao());
    await result.current.mutateAsync("c1");
    expect(h.rpc).toHaveBeenCalledWith("disciplina_previsao_recusar", { p_confirmacao: "c1" });
  });

  it("falha quando o banco recusa", async () => {
    h.rpc.mockResolvedValueOnce({ error: new Error("sem permissão") });
    const { result } = montar(() => useRecusarPrevisao());
    await expect(result.current.mutateAsync("c1")).rejects.toThrow("sem permissão");
  });
});
