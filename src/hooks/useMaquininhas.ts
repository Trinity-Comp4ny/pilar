import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lerFaixas } from "@/lib/margemLiquida";
import type { Maquininha } from "@/lib/maquininha";

export const MAQUININHAS_KEY = ["maquininhas"] as const;

export async function buscarMaquininhas(): Promise<Maquininha[]> {
  const { data, error } = await supabase
    .from("maquininhas")
    .select("id, nome, conta_id, taxa_debito, dias_debito, taxas_credito, dias_credito, recebimento")
    .is("deleted_at", null)
    .order("nome");
  if (error) throw error;
  return (data ?? []).map((m) => ({
    ...m,
    taxa_debito: Number(m.taxa_debito),
    taxas_credito: lerFaixas(m.taxas_credito),
    recebimento: m.recebimento === "de_uma_vez" ? "de_uma_vez" : "mes_a_mes",
  }));
}

/** Maquininhas ativas da empresa (SPEC 212). Quem não vê o financeiro recebe a lista vazia. */
export const useMaquininhas = (enabled = true) =>
  useQuery({ queryKey: MAQUININHAS_KEY, enabled, staleTime: 5 * 60 * 1000, queryFn: buscarMaquininhas });
