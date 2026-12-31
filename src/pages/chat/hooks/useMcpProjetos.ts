import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { registrarFalhaDeAcao } from "@/lib/falhaDeQuery";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
const STATUS = ["Planejamento", "Em andamento", "Execução", "Revisão"];
// Concluir também passa por aqui; concluído só vale como destino.
const DESTINOS = [...STATUS, "Concluído"];
export type PedidoProjetoMcp = {
  id: string;
  projeto_id: string;
  origem?: "chat";
  projeto_nome: string;
  status_anterior: string;
  status_destino: string;
};
export function useMcpProjetosPendencias(habilitado: boolean) {
  const { user, profile } = useAuth();
  const { isAdmin, isImpersonating } = usePermissions();
  const enabled = habilitado && isAdmin && !isImpersonating && !!user?.id && !!profile?.empresa_id;
  const query = useQuery({
    queryKey: ["mcp-projetos-pendencias", user?.id, profile?.empresa_id],
    enabled,
    staleTime: 15000,
    refetchInterval: 60000,
    queryFn: async (): Promise<PedidoProjetoMcp[]> => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("id,result,input")
        .eq("empresa_id", profile!.empresa_id!)
        .eq("created_by", user!.id)
        .eq("agent_type", "mcp_projeto_status")
        .eq("status", "pending_review")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const pedidos: PedidoProjetoMcp[] = [];
      for (const row of data ?? []) {
        const r = row.result;
        if (
          !r ||
          typeof r !== "object" ||
          Array.isArray(r) ||
          typeof r.projeto_id !== "string" ||
          typeof r.status_anterior !== "string" ||
          typeof r.status_destino !== "string" ||
          !STATUS.includes(r.status_anterior) ||
          !DESTINOS.includes(r.status_destino)
        )
          continue;
        pedidos.push({
          id: row.id,
          ...(row.input && typeof row.input === "object" && !Array.isArray(row.input) && row.input.origem === "chat"
            ? { origem: "chat" as const }
            : {}),
          projeto_id: r.projeto_id,
          projeto_nome: "Projeto indisponível",
          status_anterior: r.status_anterior,
          status_destino: r.status_destino,
        });
      }
      if (pedidos.length) {
        const { data: projetos, error: erro } = await supabase
          .from("projetos_safe")
          .select("id,nome")
          .in("id", [...new Set(pedidos.map((p) => p.projeto_id))]);
        if (erro) throw erro;
        const nomes = new Map((projetos ?? []).map((p) => [p.id, p.nome]));
        for (const p of pedidos) p.projeto_nome = nomes.get(p.projeto_id) ?? "Projeto indisponível";
      }
      return pedidos;
    },
  });
  return { ...query, data: enabled ? query.data : undefined };
}
export function useMcpProjetosRevisar() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, aprovar }: { id: string; aprovar: boolean }) => {
      const { data, error } = await supabase.rpc("mcp_projetos_revisar", { p_run_id: id, p_aprovar: aprovar });
      if (error) throw error;
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        data.status !== (aprovar ? "executed" : "rejected")
      )
        throw new Error("Resultado de revisão inesperado");
      return data;
    },
    // O cartão avisa o motivo; sem onError próprio o app mostraria um segundo aviso genérico.
    onError: registrarFalhaDeAcao,
    onSuccess: () => cache.invalidateQueries(),
  });
}
