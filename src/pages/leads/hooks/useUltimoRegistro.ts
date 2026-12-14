import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Data da última atividade de cada lead, para avisar quem está parado. */
export function useUltimoRegistro() {
  return useQuery({
    queryKey: ["lead-atividades", "ultimas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lead_atividades")
        .select("lead_id, ocorrido_em")
        .order("ocorrido_em", { ascending: false })
        .limit(1000);
      if (error) throw error;
      const ultimas = new Map<string, string>();
      for (const a of data ?? []) if (!ultimas.has(a.lead_id)) ultimas.set(a.lead_id, a.ocorrido_em);
      return ultimas;
    },
  });
}
