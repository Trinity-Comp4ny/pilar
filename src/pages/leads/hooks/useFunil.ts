import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { emPaginas } from "@/lib/emPaginas";
import type { LeadDoFunil } from "../lib/funil";

/** Leads criados no período. Lê todas as páginas: a soma não pode parar nos primeiros mil. */
export function useFunil(de?: Date, ate?: Date) {
  // `ate` chega à meia-noite do último dia, que entra inteiro.
  const inicio = de && new Date(de.getFullYear(), de.getMonth(), de.getDate()).toISOString();
  const fim = ate && new Date(ate.getFullYear(), ate.getMonth(), ate.getDate() + 1).toISOString();
  return useQuery({
    queryKey: ["leads", "relatorio-funil", inicio, fim],
    staleTime: 2 * 60 * 1000,
    queryFn: (): Promise<LeadDoFunil[]> =>
      emPaginas((desde, ateLinha) => {
        // leads_safe mascara o valor para quem não vê o financeiro.
        let q = supabase.from("leads_safe").select("status, etapa_id, origem, motivo_perda, valor_estimado");
        if (inicio) q = q.gte("created_at", inicio);
        if (fim) q = q.lt("created_at", fim);
        return q.order("id").range(desde, ateLinha);
      }),
  });
}
