import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type SemanaDeCaixa = { inicio: string; fim: string; entra: number; sai: number; saldo: number };
type Vencido = { qtd: number; valor: number };
export type CaixaPrevisto = {
  saldo_hoje: number;
  contas: number;
  semanas: SemanaDeCaixa[];
  /** Pior dia da janela, não o pior fechamento de semana. */
  menor: { dia: string; saldo: number };
  receber_vencido: Vencido;
  pagar_vencido: Vencido;
};

/** Saldo de hoje e das próximas oito semanas pelo que já está lançado (SPEC 181). */
export function useCaixaPrevisto() {
  return useQuery({
    queryKey: ["caixa-previsto"],
    staleTime: 60 * 1000,
    queryFn: async (): Promise<CaixaPrevisto> => {
      const { data, error } = await supabase.rpc("caixa_previsto");
      if (error) throw error;
      return data as unknown as CaixaPrevisto;
    },
  });
}
