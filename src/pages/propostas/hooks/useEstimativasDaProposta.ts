import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface EstimativaLigada {
  id: string;
  nome: string;
  /** Tela de detalhe: a estimativa por escopo tem a própria. */
  rota: string;
  /** Só existe quando a estimativa já foi calculada em faixa. */
  faixa: { minimo: number; maximo: number } | null;
}

const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Estimativas de obra feitas a partir desta proposta, da mais recente para a mais antiga (SPEC 210). */
export function useEstimativasDaProposta(propostaId: string, ativo: boolean) {
  return useQuery({
    queryKey: ["estimativas-da-proposta", propostaId],
    enabled: ativo,
    // Quem acabou de estimar volta para cá e precisa ver a estimativa.
    refetchOnMount: "always",
    queryFn: async (): Promise<EstimativaLigada[]> => {
      const { data, error } = await supabase
        .from("estimativas_obra")
        .select("id, nome, modo:ficha->modo, minimo:resultado->minimo, maximo:resultado->maximo")
        .eq("proposta_id", propostaId)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((e) => {
        const minimo = numero(e.minimo);
        const maximo = numero(e.maximo);
        return {
          id: e.id,
          nome: e.nome,
          rota: e.modo === "escopo" ? `/obras/estimativas/escopo/${e.id}` : `/obras/estimativas/${e.id}`,
          faixa: minimo !== null && maximo !== null ? { minimo, maximo } : null,
        };
      });
    },
  });
}
