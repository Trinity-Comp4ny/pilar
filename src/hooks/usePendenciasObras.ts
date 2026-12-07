import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";

export const PENDENCIAS_PROJETO_KEY = ["pendencias-projeto-obra"] as const;

/**
 * O que espera a pessoa nas obras (SPEC 174): arquivo para revisar ou que falhou.
 * Alimenta o número do menu e do card; só consulta para quem tem a aba Projeto.
 */
export function usePendenciasObras() {
  const { can } = usePermissions();
  return useQuery({
    queryKey: PENDENCIAS_PROJETO_KEY,
    enabled: can("obras_projeto", "view"),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("obra_projeto_arquivo")
        .select("obra_id")
        .in("status", ["revisar", "falhou"]);
      if (error) throw error;
      const porObra = new Map<string, number>();
      for (const { obra_id } of data ?? []) porObra.set(obra_id, (porObra.get(obra_id) ?? 0) + 1);
      return { total: data?.length ?? 0, porObra };
    },
  });
}
