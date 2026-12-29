import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DadosPassaporte, FotoPassaporte } from "@/lib/passaporte/conteudo";

export const chavePassaporte = (obraId: string) => ["obra_passaporte", obraId] as const;

export function usePassaporte(obraId: string) {
  return useQuery({
    queryKey: chavePassaporte(obraId),
    enabled: !!obraId,
    queryFn: async (): Promise<DadosPassaporte> => {
      const [ambientes, itens, fotos] = await Promise.all([
        supabase.from("obra_passaporte_ambiente").select("*").eq("obra_id", obraId).order("ordem").order("created_at"),
        supabase.from("obra_passaporte_item").select("*").eq("obra_id", obraId).order("ordem").order("created_at"),
        supabase
          .from("obra_passaporte_foto")
          .select("*, registro:obra_registro(data_registro)")
          .eq("obra_id", obraId)
          .order("ordem")
          .order("created_at"),
      ]);
      const erro = ambientes.error ?? itens.error ?? fotos.error;
      if (erro) throw erro;
      return {
        ambientes: ambientes.data ?? [],
        itens: itens.data ?? [],
        fotos: (fotos.data ?? []) as FotoPassaporte[],
      };
    },
  });
}
