import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Lancamento } from "./useLancamentosUnified";

/**
 * Pagamentos parciais de um título ou, aberto pelo pagamento, o título a que ele pertence (SPEC 204).
 * A taxa do cartão aponta do mesmo jeito para a venda dela (SPEC 212).
 */
export function usePagamentosDoTitulo(l: Lancamento | null) {
  const origem = l?.baixa_de_id ?? l?.taxa_de_receita_id;
  const { data } = useQuery({
    queryKey: ["pagamentos-do-titulo", l?.id, l?.valor],
    enabled: !!l && (!!origem || !!l.valor_original),
    queryFn: async (): Promise<Lancamento[]> => {
      const base = supabase.from("lancamentos").select("*");
      const { data, error } = await (origem ? base.eq("id", origem) : base.eq("baixa_de_id", l!.id)).order(
        "data_efetivacao",
        { ascending: true }
      );
      if (error) throw error;
      return (data ?? []) as unknown as Lancamento[];
    },
  });
  const linhas = data ?? [];
  return origem ? { titulo: linhas[0] ?? null, parciais: [] } : { titulo: null, parciais: linhas };
}
