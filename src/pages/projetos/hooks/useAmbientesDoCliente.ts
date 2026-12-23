import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lerAmbientes } from "@/lib/ambientesDoCliente";

/** Ambientes conferidos na proposta que virou este projeto (SPEC 210). Sem proposta ou sem leitura, lista vazia. */
export function useAmbientesDoCliente(projetoId: string | undefined) {
  return useQuery({
    queryKey: ["projeto-ambientes-do-cliente", projetoId],
    enabled: !!projetoId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposta_projeto_lido")
        .select("ambientes, propostas!inner(projeto_id)")
        .eq("propostas.projeto_id", projetoId!)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return lerAmbientes(data?.ambientes);
    },
  });
}
