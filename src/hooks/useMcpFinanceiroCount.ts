import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";

/** O shell precisa só da contagem; valores, descrições e projetos ficam na caixa de revisão. */
export function useMcpFinanceiroCount() {
  const { user, profile } = useAuth();
  const { can, ready, isImpersonating, isAdmin } = usePermissions();
  const usuario = user?.id;
  const empresa = profile?.empresa_id;
  const enabled = ready && !isImpersonating && can("financeiro", "edit") && !!usuario && !!empresa;
  const { data } = useQuery({
    queryKey: ["mcp-financeiro-count", usuario, empresa],
    enabled,
    staleTime: 15_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("agent_runs")
        .select("id", { count: "exact", head: true })
        .eq("empresa_id", empresa!)
        .eq("created_by", usuario!)
        .eq("agent_type", "mcp_lancamento_financeiro")
        .eq("status", "pending_review");
      if (error) throw error;
      return count ?? 0;
    },
  });
  const projetosEnabled = ready && !isImpersonating && isAdmin && can("projetos", "edit") && !!usuario && !!empresa;
  const projetos = useQuery({
    queryKey: ["mcp-projetos-count", usuario, empresa],
    enabled: projetosEnabled,
    staleTime: 15_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("agent_runs")
        .select("id", { count: "exact", head: true })
        .eq("empresa_id", empresa!)
        .eq("created_by", usuario!)
        .eq("agent_type", "mcp_projeto_status")
        .eq("status", "pending_review");
      if (error) throw error;
      return count ?? 0;
    },
  });
  return (enabled ? (data ?? 0) : 0) + (projetosEnabled && !projetos.isError ? (projetos.data ?? 0) : 0);
}
