import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DadosFechamento, Fechamento } from "./fechamento";

export function usePreviaFechamento(mes: string) {
  return useQuery({
    queryKey: ["fechamento", "previa", mes],
    queryFn: async (): Promise<DadosFechamento> => {
      const { data, error } = await supabase.rpc("fechamento_previa", { p_mes: mes });
      if (error) throw error;
      return data as unknown as DadosFechamento;
    },
  });
}

/** Versões já geradas do mês, da mais nova para a mais antiga. */
export function useVersoesFechamento(mes: string) {
  return useQuery({
    queryKey: ["fechamento", "versoes", mes],
    queryFn: async (): Promise<Fechamento[]> => {
      const { data, error } = await supabase
        .from("fechamentos")
        .select("id, mes, versao, dados, comentario, gerado_em, gerado_por_nome")
        .eq("mes", mes)
        .order("versao", { ascending: false });
      if (error) throw error;
      return data as unknown as Fechamento[];
    },
  });
}

export function useGerarFechamento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mes, comentario }: { mes: string; comentario: string }) => {
      // Números, versão, empresa e autoria são preenchidos no banco (gatilho fechamento_montar).
      const linha = { mes, comentario: comentario.trim() || null };
      const { error } = await supabase.from("fechamentos").insert(linha as never);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fechamento"] }),
  });
}
