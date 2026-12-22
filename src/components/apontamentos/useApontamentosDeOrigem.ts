import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Prioridade } from "@/lib/apontamentos";

export type OrigemApontamento = { mensagem: string } | { registro: string };

/** Mesma raiz da lista do projeto: criar daqui atualiza a aba Coordenação. */
const chave = (projetoId: string) => ["projeto-apontamentos", projetoId, "origem"];

export function useApontamentosDeOrigem(projetoId: string, habilitado: boolean) {
  return useQuery({
    queryKey: chave(projetoId),
    enabled: habilitado,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("apontamentos")
        .select("numero, mensagem_id, registro_id")
        .eq("projeto_id", projetoId)
        .or("mensagem_id.not.is.null,registro_id.not.is.null");
      if (error) throw error;
      return data;
    },
  });
}

export function useDisciplinasParaApontar(projetoId: string) {
  return useQuery({
    queryKey: ["projeto-apontamentos", projetoId, "disciplinas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projeto_disciplinas")
        .select("id, nome")
        .eq("projeto_id", projetoId)
        .order("nome");
      if (error) throw error;
      return data;
    },
  });
}

export interface DadosDeOrigem {
  titulo: string;
  descricao: string;
  prioridade: Prioridade;
  disciplinas: string[];
}

export function useCriarDeOrigem(projetoId: string, origem: OrigemApontamento) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dados: DadosDeOrigem) => {
      const daMensagem = "mensagem" in origem;
      const { error } = await supabase.rpc("apontamento_de_origem", {
        p_projeto: projetoId,
        p_dados: { ...dados, categoria: daMensagem ? "pedido_cliente" : "interferencia" },
        ...(daMensagem ? { p_mensagem: origem.mensagem } : { p_registro: origem.registro }),
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projeto-apontamentos", projetoId] }),
  });
}
