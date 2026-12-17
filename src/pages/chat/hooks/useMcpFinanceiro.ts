import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useFeatureAccess } from "@/hooks/useFeatureAccess";
import { useAuth } from "@/contexts/AuthContext";

export type PedidoMcp = {
  id: string;
  tipo: "receita" | "despesa";
  descricao: string;
  valor_centavos: number;
  data_vencimento: string;
  projeto_id?: string;
  projeto_nome?: string;
};

export function useMcpFinanceiroPendencias(habilitado: boolean) {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["mcp-financeiro-pendencias", user?.id, profile?.empresa_id],
    enabled: habilitado && !!user?.id && !!profile?.empresa_id,
    staleTime: 15_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<PedidoMcp[]> => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("id,result")
        .eq("empresa_id", profile!.empresa_id!)
        .eq("created_by", user!.id)
        .eq("agent_type", "mcp_lancamento_financeiro")
        .eq("status", "pending_review")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const pedidos: PedidoMcp[] = [];
      for (const row of data ?? []) {
        const r = row.result;
        if (!r || typeof r !== "object" || Array.isArray(r)) continue;
        if (
          (r.tipo !== "receita" && r.tipo !== "despesa") ||
          typeof r.descricao !== "string" ||
          typeof r.valor_centavos !== "number" ||
          !Number.isSafeInteger(r.valor_centavos) ||
          typeof r.data_vencimento !== "string"
        )
          continue;
        pedidos.push({
          id: row.id,
          tipo: r.tipo,
          descricao: r.descricao,
          valor_centavos: r.valor_centavos,
          data_vencimento: r.data_vencimento,
          ...(typeof r.projeto_id === "string" ? { projeto_id: r.projeto_id } : {}),
        });
      }
      const ids = [...new Set(pedidos.flatMap((p) => (p.projeto_id ? [p.projeto_id] : [])))];
      if (ids.length) {
        const { data: projetos } = await supabase.from("projetos_safe").select("id,nome").in("id", ids);
        const nomes = new Map((projetos ?? []).map((p) => [p.id, p.nome]));
        for (const pedido of pedidos)
          if (pedido.projeto_id) pedido.projeto_nome = nomes.get(pedido.projeto_id) ?? "Projeto indisponível";
      }
      return pedidos;
    },
  });
}

export function useMcpFinanceiroRevisar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, aprovar }: { id: string; aprovar: boolean }) => {
      const { data, error } = await supabase.rpc("mcp_financeiro_revisar", { p_run_id: id, p_aprovar: aprovar });
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      await Promise.all(
        [
          "mcp-financeiro-pendencias",
          "receitas",
          "despesas",
          "finance-data",
          "lancamentos-resumo",
          "lancamentos-pagina",
          "lancamentos-recentes",
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey: [queryKey] }))
      );
    },
  });
}

export function useMcpFinanceiroCount() {
  const { canEdit } = useFeatureAccess("financeiro");
  const query = useMcpFinanceiroPendencias(canEdit);
  return canEdit ? (query.data?.length ?? 0) : 0;
}
