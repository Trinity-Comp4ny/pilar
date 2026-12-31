import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

export type FaixaVencimento = "vencido" | "ate_7" | "ate_30" | "ate_60" | "depois";
export type FinanceiroVisao = {
  /** Parte vencida dos indicadores "A receber" e "A pagar", no período. */
  vencido: { receber: number; pagar: number };
  /** Posição de hoje, sem período. */
  vencimentos: { faixa: FaixaVencimento; receber: number; pagar: number }[];
  /** Os cinco de maior movimento no período, do melhor resultado ao pior. */
  projetos: { id: string; nome: string; receitas: number; despesas: number }[];
  projetos_total: number;
  clientes: { id: string | null; nome: string; valor: number }[];
  /** Saldo de hoje, sem período. */
  contas: { id: string; nome: string; saldo: number }[];
};

/** Vencimentos, projetos, clientes e contas da Visão Geral, somados no banco. */
export function useFinanceiroVisao(dateFrom?: Date, dateTo?: Date) {
  return useQuery({
    // Sob "finance-data": tudo que já atualiza os indicadores atualiza estes painéis junto.
    queryKey: ["finance-data", "visao", dateFrom, dateTo],
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<FinanceiroVisao> => {
      const { data, error } = await supabase.rpc("financeiro_visao", {
        p_data_inicio: dateFrom && format(dateFrom, "yyyy-MM-dd"),
        p_data_fim: dateTo && format(dateTo, "yyyy-MM-dd"),
      });
      if (error) throw error;
      return data as unknown as FinanceiroVisao;
    },
  });
}
