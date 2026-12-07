import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Quantos projetos vivos seguem cada fluxo (vínculo `projetos.fluxo_id`). */
export function useProjetosPorFluxo() {
  return useQuery({
    queryKey: ["projetos", "por-fluxo"],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase.from("projetos").select("fluxo_id").is("deleted_at", null);
      if (error) throw error;
      const total: Record<string, number> = {};
      for (const { fluxo_id } of data ?? []) {
        if (fluxo_id) total[fluxo_id] = (total[fluxo_id] ?? 0) + 1;
      }
      return total;
    },
  });
}
