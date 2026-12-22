import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface RelatorioObra {
  id: string;
  texto: string;
  publicada_em: string | null;
  publicada_por_nome: string | null;
  retirada_em: string | null;
  vista_em: string | null;
}

const chave = (obraId: string) => ["obra-relatorios", obraId] as const;

/** Rascunho guardado (no máximo um) e os últimos relatórios enviados ao portal, inclusive retirados. */
export function useRelatoriosObra(obraId: string) {
  return useQuery({
    queryKey: chave(obraId),
    queryFn: async (): Promise<{ rascunho: RelatorioObra | null; enviados: RelatorioObra[] }> => {
      const { data, error } = await supabase
        .from("projeto_atualizacoes")
        .select("id, texto, publicada_em, publicada_por_nome, retirada_em, vista_em")
        .eq("obra_id", obraId)
        .order("criada_em", { ascending: false })
        .limit(20);
      if (error) throw error;
      return { rascunho: data.find((a) => !a.publicada_em) ?? null, enviados: data.filter((a) => a.publicada_em) };
    },
  });
}

export function useSalvarRelatorioObra(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ texto, publicar }: { texto: string; publicar: boolean }) => {
      const { error } = await supabase.rpc("obra_relatorio_salvar", {
        p_obra: obraId,
        p_texto: texto,
        p_publicar: publicar,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chave(obraId) }),
  });
}

export function useRetirarRelatorioObra(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("projeto_atualizacao_retirar", { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chave(obraId) }),
  });
}
