import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { marcosParaRpc, type MarcoCobranca, type MarcoRascunho } from "../lib/marcosCobranca";

export const chaveMarcos = (projetoId: string | undefined) => ["marcos-cobranca", projetoId] as const;

/** Etapas de cobrança do projeto (vazio quando a cobrança é só por parcelas). */
export function useMarcosCobranca(projetoId: string | undefined) {
  return useQuery({
    queryKey: chaveMarcos(projetoId),
    enabled: !!projetoId,
    queryFn: async (): Promise<MarcoCobranca[]> => {
      const { data, error } = await supabase
        .from("projeto_marcos_cobranca")
        .select("id, ordem, nome, percentual, prazo_limite, dias_para_pagar, data_conclusao, receita_id")
        .eq("projeto_id", projetoId!)
        .order("ordem");
      if (error) throw error;
      return (data ?? []).map((m) => ({ ...m, percentual: Number(m.percentual) }));
    },
  });
}

/** Grava as etapas do projeto. Usada no cadastro (depois de criar) e pela edição das etapas. */
export async function salvarMarcosCobranca(projetoId: string, marcos: MarcoRascunho[]) {
  const { error } = await supabase.rpc("rpc_salvar_marcos_cobranca", {
    p_projeto_id: projetoId,
    p_marcos: marcosParaRpc(marcos),
  });
  if (error) throw error;
}

/** Conclui a etapa: gera o título a receber com vencimento = conclusão + dias para pagar. */
export function useConcluirMarco(projetoId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ marcoId, data }: { marcoId: string; data: string }) => {
      const { error } = await supabase.rpc("rpc_concluir_marco_cobranca", { p_marco_id: marcoId, p_data: data });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: chaveMarcos(projetoId) });
      queryClient.invalidateQueries({ queryKey: ["pagamentos-projeto"] });
      queryClient.invalidateQueries({ queryKey: ["receitas"] });
      queryClient.invalidateQueries({ queryKey: ["financeiro-etapas-a-receber"] });
    },
  });
}

/** Edição das etapas já cadastradas: regrava o conjunto e atualiza a aba Pagamentos. */
export function useSalvarMarcos(projetoId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (marcos: MarcoRascunho[]) => salvarMarcosCobranca(projetoId!, marcos),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: chaveMarcos(projetoId) });
      queryClient.invalidateQueries({ queryKey: ["pagamentos-projeto"] });
    },
  });
}
