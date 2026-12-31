import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatDateLocal } from "@/lib/businessDays";

export type TituloAberto = {
  id: string;
  tipo: "receita" | "despesa";
  descricao: string;
  contraparte_nome: string | null;
  projeto_nome: string | null;
  valor: number;
  data_vencimento: string;
};
export type PedeAcao = { titulos: TituloAberto[]; mais: number; vencidos: number; aConciliar: number };

const NA_TELA = 6;

/** Vencidos e o que vence em sete dias, do mais antigo ao mais novo, e o extrato por conferir. */
export function usePedeAcao() {
  return useQuery({
    queryKey: ["financeiro-pede-acao"],
    staleTime: 60 * 1000,
    queryFn: async (): Promise<PedeAcao> => {
      const limite = new Date();
      limite.setDate(limite.getDate() + 7);
      const [titulos, vencidos, extrato] = await Promise.all([
        supabase
          .from("lancamentos")
          .select("id, tipo, descricao, contraparte_nome, projeto_nome, valor, data_vencimento", { count: "exact" })
          .in("tipo", ["receita", "despesa"])
          .in("status", ["Pendente", "Atrasado"])
          // Compra no cartão se paga pela fatura, na Carteira.
          .is("fatura_id", null)
          .lte("data_vencimento", formatDateLocal(limite))
          .order("data_vencimento", { ascending: true })
          .limit(NA_TELA),
        supabase
          .from("lancamentos")
          .select("id", { count: "exact", head: true })
          .in("tipo", ["receita", "despesa"])
          .in("status", ["Pendente", "Atrasado"])
          .is("fatura_id", null)
          .lt("data_vencimento", formatDateLocal(new Date())),
        supabase.from("extrato_movimentos").select("id", { count: "exact", head: true }).eq("situacao", "aberta"),
      ]);
      if (titulos.error) throw titulos.error;
      if (vencidos.error) throw vencidos.error;
      if (extrato.error) throw extrato.error;
      const lista = (titulos.data ?? []) as unknown as TituloAberto[];
      return {
        titulos: lista,
        mais: Math.max(0, (titulos.count ?? 0) - lista.length),
        vencidos: vencidos.count ?? 0,
        aConciliar: extrato.count ?? 0,
      };
    },
  });
}
