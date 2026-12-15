import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { VersaoVista } from "../lib/listaPropostas";

/** Envio e abertura dos PDFs de todas as propostas, para a coluna "Cliente viu". */
export function useVersoesVistas() {
  return useQuery({
    // Mesmo prefixo de `usePropostaVersoes`: publicar ou registrar envio atualiza a lista.
    queryKey: ["proposta-versoes", "lista"],
    queryFn: async (): Promise<VersaoVista[]> => {
      const { data, error } = await supabase
        .from("proposta_versoes")
        .select("proposta_id, link_token, enviado_em, ultima_abertura_em");
      if (error) throw error;
      return data ?? [];
    },
  });
}
