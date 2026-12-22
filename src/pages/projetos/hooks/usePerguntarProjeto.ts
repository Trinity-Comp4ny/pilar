import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { edgeFunctionErrorMessage } from "@/lib/edgeFunctionError";

export interface CitacaoDoProjeto {
  tipo: "ata" | "documento" | "apontamento" | "escopo" | "disciplina";
  id: string;
  titulo: string;
  data: string | null;
  obsoleta: boolean;
  trecho: string;
}

export interface RespostaDoProjeto {
  /** `null` quando nada do que está registrado sustenta uma resposta. */
  resposta: string | null;
  citacoes: CitacaoDoProjeto[];
  consultadas: number;
  total: number;
}

/** Pergunta à IA só sobre o que está registrado no projeto (SPEC 189). Gasta créditos; não guarda histórico. */
export function usePerguntarProjeto(projetoId: string) {
  return useMutation({
    mutationFn: async (p: { pergunta: string; incluirObsoletos: boolean }): Promise<RespostaDoProjeto> => {
      const { data, error } = await supabase.functions.invoke<RespostaDoProjeto>("projeto-perguntar", {
        body: { projeto_id: projetoId, pergunta: p.pergunta, incluir_obsoletos: p.incluirObsoletos },
      });
      if (error || !data) {
        throw new Error(await edgeFunctionErrorMessage(error, "Não consegui falar com a IA agora. Tente de novo."));
      }
      return data;
    },
  });
}
