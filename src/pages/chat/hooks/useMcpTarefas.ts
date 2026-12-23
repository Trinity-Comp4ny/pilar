import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";

const STATUS = ["a_fazer", "fazendo", "concluida"] as const;
export type PedidoTarefaMcp = {
  id: string;
  tarefa_id: string;
  projeto_id: string;
  titulo: string;
  projeto_nome: string;
  status_anterior: (typeof STATUS)[number];
  status_destino: (typeof STATUS)[number];
};
export function useMcpTarefasPendencias(habilitado: boolean) {
  const { user, profile } = useAuth();
  const { isAdmin, isImpersonating } = usePermissions();
  const enabled = habilitado && isAdmin && !isImpersonating && !!user?.id && !!profile?.empresa_id;
  const query = useQuery({
    queryKey: ["mcp-tarefas-pendencias", user?.id, profile?.empresa_id],
    enabled,
    staleTime: 15000,
    refetchInterval: 60000,
    queryFn: async (): Promise<PedidoTarefaMcp[]> => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("id,result")
        .eq("empresa_id", profile!.empresa_id!)
        .eq("created_by", user!.id)
        .eq("agent_type", "mcp_tarefa_status")
        .eq("status", "pending_review")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const validos: PedidoTarefaMcp[] = [];
      for (const item of data ?? []) {
        const r = item.result;
        if (
          !r ||
          typeof r !== "object" ||
          Array.isArray(r) ||
          typeof r.tarefa_id !== "string" ||
          typeof r.projeto_id !== "string" ||
          !STATUS.includes(r.status_anterior as (typeof STATUS)[number]) ||
          !STATUS.includes(r.status_destino as (typeof STATUS)[number])
        )
          continue;
        validos.push({
          id: item.id,
          tarefa_id: r.tarefa_id,
          projeto_id: r.projeto_id,
          status_anterior: r.status_anterior as (typeof STATUS)[number],
          status_destino: r.status_destino as (typeof STATUS)[number],
          titulo: "Tarefa indisponível",
          projeto_nome: "Projeto indisponível",
        });
      }
      if (validos.length === 0) return [];
      const ids = [...new Set(validos.map((p) => p.tarefa_id))];
      const projetosIds = [...new Set(validos.map((p) => p.projeto_id))];
      const [tarefas, projetos] = await Promise.all([
        supabase.from("tarefas").select("id,titulo,projeto_id").eq("empresa_id", profile!.empresa_id!).in("id", ids),
        supabase.from("projetos_safe").select("id,nome").eq("empresa_id", profile!.empresa_id!).in("id", projetosIds),
      ]);
      if (tarefas.error || projetos.error) throw tarefas.error ?? projetos.error;
      const nomes = new Map((tarefas.data ?? []).map((t) => [t.id, t]));
      const projetosNomes = new Map((projetos.data ?? []).map((p) => [p.id, p.nome]));
      // Exclude records whose project is no longer accessible; never surface task from different project.
      return validos
        .filter((v) => nomes.get(v.tarefa_id)?.projeto_id === v.projeto_id && projetosNomes.has(v.projeto_id))
        .map((v) => ({
          ...v,
          titulo: nomes.get(v.tarefa_id)?.titulo ?? "Tarefa indisponível",
          projeto_nome: projetosNomes.get(v.projeto_id) ?? "Projeto indisponível",
        }));
    },
  });
  return { ...query, data: enabled ? query.data : undefined };
}
export function useMcpTarefasRevisar() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, aprovar }: { id: string; aprovar: boolean }) => {
      const { data, error } = await supabase.rpc("mcp_tarefas_revisar", { p_run_id: id, p_aprovar: aprovar });
      if (error) throw error;
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        data.status !== (aprovar ? "executed" : "rejected")
      ) {
        throw new Error("Resultado da revisão de tarefa inesperado");
      }
      return data;
    },
    onSuccess: () => cache.invalidateQueries(),
  });
}
