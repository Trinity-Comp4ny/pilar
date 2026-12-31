import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { registrarFalhaDeAcao } from "@/lib/falhaDeQuery";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { ehStatusTarefa, type StatusTarefa } from "@/lib/pedidosMcp";

type ItemTarefaMcp = {
  tarefa_id: string;
  projeto_id: string;
  projeto_nome: string;
  titulo: string;
  status_anterior: StatusTarefa;
};
export type PedidoTarefaMcp = { id: string; status_destino: StatusTarefa; itens: ItemTarefaMcp[] };

function lerItem(item: unknown): Omit<ItemTarefaMcp, "projeto_nome"> | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const i = item as Record<string, unknown>;
  if (typeof i.tarefa_id !== "string" || typeof i.projeto_id !== "string" || !ehStatusTarefa(i.status_anterior))
    return null;
  return {
    tarefa_id: i.tarefa_id,
    projeto_id: i.projeto_id,
    titulo: typeof i.titulo === "string" ? i.titulo : "Tarefa sem título",
    status_anterior: i.status_anterior,
  };
}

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
      const pedidos = (data ?? []).flatMap(({ id, result }) => {
        if (!result || typeof result !== "object" || Array.isArray(result)) return [];
        const { status_destino, itens } = result;
        if (!ehStatusTarefa(status_destino) || !Array.isArray(itens)) return [];
        const lidos = itens.map(lerItem);
        // Um item ilegível invalida o pedido: não se aprova o que não dá para mostrar.
        if (!lidos.length || lidos.some((i) => !i)) return [];
        return [{ id, status_destino, itens: lidos as Omit<ItemTarefaMcp, "projeto_nome">[] }];
      });
      if (!pedidos.length) return [];
      const projetosIds = [...new Set(pedidos.flatMap((p) => p.itens.map((i) => i.projeto_id)))];
      const projetos = await supabase
        .from("projetos_safe")
        .select("id,nome")
        .eq("empresa_id", profile!.empresa_id!)
        .in("id", projetosIds);
      if (projetos.error) throw projetos.error;
      const nomes = new Map((projetos.data ?? []).map((p) => [p.id, p.nome ?? "Projeto"]));
      return pedidos
        .filter((p) => p.itens.every((i) => nomes.has(i.projeto_id)))
        .map((p) => ({ ...p, itens: p.itens.map((i) => ({ ...i, projeto_nome: nomes.get(i.projeto_id)! })) }));
    },
  });
  return { ...query, data: enabled ? query.data : undefined };
}

export function useMcpTarefasRevisar() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, aprovar, excluir = [] }: { id: string; aprovar: boolean; excluir?: string[] }) => {
      const { data, error } = await supabase.rpc("mcp_tarefas_revisar", {
        p_run_id: id,
        p_aprovar: aprovar,
        p_excluir: excluir,
      });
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
    // O cartão avisa o motivo; sem onError próprio o app mostraria um segundo aviso genérico.
    onError: registrarFalhaDeAcao,
    onSuccess: () => cache.invalidateQueries(),
  });
}
