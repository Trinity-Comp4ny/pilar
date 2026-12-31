import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";

const OPERACOES = ["converter_lead", "converter_proposta", "convidar_portal"] as const;

export type PedidoOperacaoMcp = {
  id: string;
  operacao: (typeof OPERACOES)[number];
  registro_id: string;
  titulo: string;
  email?: string;
};

export function useMcpOperacoesPendencias() {
  const { user, profile } = useAuth();
  const { isImpersonating } = usePermissions();
  const enabled = !isImpersonating && !!user?.id && !!profile?.empresa_id;
  const query = useQuery({
    queryKey: ["mcp-operacoes-pendencias", user?.id, profile?.empresa_id],
    enabled,
    staleTime: 15000,
    refetchInterval: 60000,
    queryFn: async (): Promise<PedidoOperacaoMcp[]> => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("id,result")
        .eq("empresa_id", profile!.empresa_id!)
        .eq("created_by", user!.id)
        .eq("agent_type", "mcp_operacao")
        .eq("status", "pending_review")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const pedidos: PedidoOperacaoMcp[] = [];
      for (const row of data ?? []) {
        const r = row.result;
        if (!r || typeof r !== "object" || Array.isArray(r)) continue;
        const operacao = OPERACOES.find((o) => o === r.operacao);
        if (!operacao || typeof r.registro_id !== "string") continue;
        if (operacao === "convidar_portal" && typeof r.email !== "string") continue;
        pedidos.push({
          id: row.id,
          operacao,
          registro_id: r.registro_id,
          titulo: typeof r.titulo === "string" ? r.titulo : "",
          ...(typeof r.email === "string" ? { email: r.email } : {}),
        });
      }
      return pedidos;
    },
  });
  return { ...query, data: enabled ? query.data : undefined };
}

export function useMcpOperacoesRevisar() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ pedido, aprovar }: { pedido: PedidoOperacaoMcp; aprovar: boolean }) => {
      // O convite sai pela mesma função da tela; o pedido só é marcado depois que o e-mail foi.
      if (aprovar && pedido.operacao === "convidar_portal") {
        const { data, error } = await supabase.functions.invoke("invite-cliente-portal", {
          body: { cliente_id: pedido.registro_id, email: pedido.email },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      }
      const { error } = await supabase.rpc("mcp_operacao_revisar", { p_run_id: pedido.id, p_aprovar: aprovar });
      if (error) throw error;
    },
    onSuccess: () => cache.invalidateQueries(),
  });
}
