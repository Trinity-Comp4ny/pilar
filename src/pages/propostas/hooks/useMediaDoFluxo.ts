import { useQuery } from "@tanstack/react-query";
import { differenceInBusinessDays, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

/** Quantos dias úteis os projetos encerrados deste fluxo levaram de verdade. */
export function useMediaDoFluxo(fluxoId: string | null | undefined) {
  return useQuery({
    queryKey: ["media-do-fluxo", fluxoId],
    enabled: !!fluxoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projetos")
        .select("data_inicio, data_final")
        .eq("fluxo_id", fluxoId as string)
        .is("deleted_at", null)
        .not("data_inicio", "is", null)
        .not("data_final", "is", null)
        .order("data_final", { ascending: false })
        .limit(6);
      if (error) throw error;
      const dias = (data ?? []).map((p) =>
        differenceInBusinessDays(parseISO(p.data_final as string), parseISO(p.data_inicio as string))
      );
      // Uma obra só não é média.
      if (dias.length < 2) return null;
      return { projetos: dias.length, dias: Math.round(dias.reduce((s, d) => s + d, 0) / dias.length) };
    },
  });
}
