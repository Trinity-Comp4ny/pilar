import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AtualizacaoCliente = {
  id: string;
  texto: string;
  publicada_em: string | null;
  publicada_por_nome: string | null;
  retirada_em: string | null;
  vista_em: string | null;
};

const CHAVE = "projeto-atualizacoes";

/** Rascunho guardado (no máximo um) e as últimas publicadas no portal, inclusive retiradas. */
export function useAtualizacoesCliente(projetoId: string) {
  return useQuery({
    queryKey: [CHAVE, projetoId],
    queryFn: async (): Promise<{ rascunho: AtualizacaoCliente | null; publicadas: AtualizacaoCliente[] }> => {
      const { data, error } = await supabase
        .from("projeto_atualizacoes")
        .select("id, texto, publicada_em, publicada_por_nome, retirada_em, vista_em")
        .eq("projeto_id", projetoId)
        .order("criada_em", { ascending: false })
        .limit(20);
      if (error) throw error;
      return {
        rascunho: data.find((a) => !a.publicada_em) ?? null,
        publicadas: data.filter((a) => a.publicada_em),
      };
    },
  });
}

export function useSalvarAtualizacao(projetoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ texto, publicar }: { texto: string; publicar: boolean }) => {
      const { error } = await supabase.rpc("projeto_atualizacao_salvar", {
        p_projeto: projetoId,
        p_texto: texto,
        p_publicar: publicar,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [CHAVE, projetoId] }),
  });
}

export function useRetirarAtualizacao(projetoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("projeto_atualizacao_retirar", { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [CHAVE, projetoId] }),
  });
}
