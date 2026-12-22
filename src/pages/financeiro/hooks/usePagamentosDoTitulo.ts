import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Lancamento } from "./useLancamentosUnified";

/** Pagamentos parciais de um título ou, aberto pelo pagamento, o título a que ele pertence (SPEC 204). */
export function usePagamentosDoTitulo(l: Lancamento | null) {
  const { data } = useQuery({
    queryKey: ["pagamentos-do-titulo", l?.id, l?.valor],
    enabled: !!l && (!!l.baixa_de_id || !!l.valor_original),
    queryFn: async (): Promise<Lancamento[]> => {
      const base = supabase.from("lancamentos").select("*");
      const { data, error } = await (
        l!.baixa_de_id ? base.eq("id", l!.baixa_de_id) : base.eq("baixa_de_id", l!.id)
      ).order("data_efetivacao", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as Lancamento[];
    },
  });
  const linhas = data ?? [];
  return l?.baixa_de_id ? { titulo: linhas[0] ?? null, parciais: [] } : { titulo: null, parciais: linhas };
}
