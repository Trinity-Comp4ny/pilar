import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useMcpOperacoesPendencias, useMcpOperacoesRevisar, type PedidoOperacaoMcp } from "./useMcpOperacoes";

const ctx = vi.hoisted(() => ({ user: { id: "u1" }, profile: { empresa_id: "e1" }, isImpersonating: false }));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ctx }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ctx }));

let cache: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={cache}>{children}</QueryClientProvider>
);
const convite: PedidoOperacaoMcp = {
  id: "r1",
  operacao: "convidar_portal",
  registro_id: "c1",
  titulo: "Lima",
  email: "dono@lima.example",
};
beforeEach(() => {
  supabaseFake.reset();
  cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  ctx.isImpersonating = false;
});

describe("MCP operation review", () => {
  it("lista os pedidos da pessoa e ignora os malformados", async () => {
    supabaseFake.respond("agent_runs", "select", {
      data: [
        { id: "r1", result: { operacao: "convidar_portal", registro_id: "c1", titulo: "Lima", email: convite.email } },
        { id: "r2", result: { operacao: "converter_lead", registro_id: "l1" } },
        { id: "r3", result: { operacao: "convidar_portal", registro_id: "c2" } },
        { id: "r4", result: { operacao: "apagar", registro_id: "x" } },
        { id: "r5", result: null },
        {
          id: "r6",
          result: { operacao: "criar_conta", titulo: "Inter", valor: 10, detalhe: "Inter", data: "2026-12-30" },
        },
        { id: "r7", result: { operacao: "fechar_folha", titulo: "12/2026", dados: { mes: 12, ano: 2026 } } },
      ],
    });
    const { result } = renderHook(() => useMcpOperacoesPendencias(), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toEqual([
        convite,
        { id: "r2", operacao: "converter_lead", registro_id: "l1", titulo: "" },
        {
          id: "r6",
          operacao: "criar_conta",
          registro_id: "",
          titulo: "Inter",
          valor: 10,
          detalhe: "Inter",
          data: "2026-12-30",
        },
        { id: "r7", operacao: "fechar_folha", registro_id: "", titulo: "12/2026", mes: 12, ano: 2026 },
      ])
    );
  });

  it("não consulta em modo suporte", () => {
    ctx.isImpersonating = true;
    const { result } = renderHook(() => useMcpOperacoesPendencias(), { wrapper });
    expect(result.current.data).toBeUndefined();
    expect(supabaseFake.callsTo("agent_runs")).toHaveLength(0);
  });

  it("envia o convite antes de registrar a aprovação", async () => {
    supabaseFake.respondInvoke("invite-cliente-portal", { data: {} });
    const { result } = renderHook(() => useMcpOperacoesRevisar(), { wrapper });
    await act(() => result.current.mutateAsync({ pedido: convite, aprovar: true }));
    expect(supabaseFake.invokeCalls).toHaveLength(1);
    expect(supabaseFake.rpcCalls).toHaveLength(1);
  });

  it("não registra a aprovação se o e-mail não saiu", async () => {
    supabaseFake.respondInvoke("invite-cliente-portal", { data: { error: "falhou" } });
    const { result } = renderHook(() => useMcpOperacoesRevisar(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ pedido: convite, aprovar: true })).rejects.toThrow("falhou");
    });
    expect(supabaseFake.rpcCalls).toHaveLength(0);
  });

  it("recusa sem enviar e devolve o erro do banco", async () => {
    supabaseFake.respondRpc("mcp_operacao_revisar", { error: { message: "encerrada" } });
    const { result } = renderHook(() => useMcpOperacoesRevisar(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ pedido: convite, aprovar: false })).rejects.toBeTruthy();
    });
    expect(supabaseFake.invokeCalls).toHaveLength(0);
  });
});
