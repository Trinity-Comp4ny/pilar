import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useFilaConciliacao, useIgnorarMovimento, useImportarExtrato, useLancarMovimento } from "./useConciliacao";

const h = vi.hoisted(() => ({ toast: { error: vi.fn() }, texto: "", itens: [] as unknown[] }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/lib/pdfText", () => ({ extrairTextoPdf: async () => h.texto }));
vi.mock("./useImportFinanceiro", () => ({
  useImportFinanceiro: () => ({ extrairTextoIA: async () => ({ itens: h.itens, avisos: [] }) }),
}));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }),
}));

const montar = <T,>(hook: () => T) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  }).result;
};
const args = (fn: string) => supabaseFake.rpcCalls.filter((c) => c.fn === fn).map((c) => c.args);
const pdf = () => new File(["%PDF-1.7"], "extrato.pdf", { type: "application/pdf" });

beforeEach(() => {
  supabaseFake.reset();
  h.toast.error.mockClear();
  h.texto = "10/12 PIX";
  h.itens = [
    { data: "2026-12-10", descricao: "Aluguel", tipo: "despesa", valor: 50 },
    { data: "2026-12-11", descricao: "Cliente", tipo: "receita", valor: 80 },
  ];
});

describe("conciliação", () => {
  it("fila vazia é lista vazia; falha é erro; sem conta não lê", async () => {
    supabaseFake.respondRpc("extrato_fila", { data: null });
    const ok = montar(() => useFilaConciliacao("c1"));
    await waitFor(() => expect(ok.current.data).toEqual([]));
    supabaseFake.respondRpc("extrato_fila", { error: { message: "x" } });
    const falha = montar(() => useFilaConciliacao("c1"));
    await waitFor(() => expect(falha.current.isError).toBe(true));
    expect(montar(() => useFilaConciliacao(null)).current.fetchStatus).toBe("idle");
  });

  it("lançar só manda categoria e projeto quando existem", async () => {
    const r = montar(() => useLancarMovimento());
    const base = { movimento: "m1", descricao: "Taxa" };
    await act(() => r.current.mutateAsync({ ...base, categoriaId: null, projetoId: null }));
    await act(() => r.current.mutateAsync({ ...base, categoriaId: "c", projetoId: "p" }));
    expect(args("extrato_lancar")).toEqual([
      { p_movimento: "m1", p_descricao: "Taxa" },
      { p_movimento: "m1", p_descricao: "Taxa", p_categoria: "c", p_projeto: "p" },
    ]);
  });

  it("recusa do banco avisa quem clicou", async () => {
    supabaseFake.respondRpc("extrato_ignorar", { error: { message: "x", code: "42501" } });
    const r = montar(() => useIgnorarMovimento());
    await act(async () => {
      await r.current.mutateAsync({ movimento: "m1", motivo: "Transferência" }).catch(() => {});
    });
    expect(h.toast.error).toHaveBeenCalledWith("Não foi possível ignorar", expect.anything());
  });

  it("PDF: despesa entra negativa; PDF só de imagem explica o que fazer", async () => {
    supabaseFake.respondRpc("extrato_importar", { data: [{ novas: 2, repetidas: 0, ja_importado_em: null }] });
    const r = montar(() => useImportarExtrato("c1"));
    await act(async () => {
      expect(await r.current.mutateAsync(pdf())).toMatchObject({ arquivo: "extrato.pdf", novas: 2 });
    });
    expect(args("extrato_importar")[0]).toMatchObject({ p_linhas: [{ valor: -50 }, { valor: 80 }] });
    h.texto = " ";
    await act(async () => {
      await r.current.mutateAsync(pdf()).catch(() => {});
    });
    expect(h.toast.error).toHaveBeenLastCalledWith("Não foi possível ler o extrato", {
      description: expect.stringContaining("OFX ou CSV"),
    });
  });

  it("erro do banco ao importar não vaza a mensagem técnica", async () => {
    supabaseFake.respondRpc("extrato_importar", {
      error: Object.assign(new Error("relation secreta"), { code: "42P01" }),
    });
    const r = montar(() => useImportarExtrato("c1"));
    await act(async () => {
      await r.current.mutateAsync(pdf()).catch(() => {});
    });
    expect(JSON.stringify(h.toast.error.mock.calls)).not.toContain("secreta");
  });
});
