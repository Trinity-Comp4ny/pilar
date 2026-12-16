import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getPortalToken } from "@/hooks/useClienteAuth";

export interface AditivoPortal {
  id: string;
  projeto_nome: string;
  descricao: string;
  motivo: string;
  valor: number;
  impacto_prazo_dias: number;
  responder_ate: string;
  status: string;
  enviado_em: string;
  resposta: "aceito" | "recusado" | null;
  respondido_em: string | null;
  respondido_por: string | null;
  comentario: string | null;
}

/** Aguarda o cliente: sem resposta e o escritório ainda não decidiu. */
export const aguardaResposta = (a: AditivoPortal) => !a.resposta && a.status === "pendente_aprovacao";

/** Aditivos que o escritório enviou. Sem `projetoId`, os de todos os projetos do cliente. */
export function usePortalAditivos(projetoId?: string) {
  const token = getPortalToken();
  return useQuery({
    queryKey: ["portal-aditivos", token, projetoId ?? null],
    enabled: !!token,
    retry: false,
    queryFn: async (): Promise<AditivoPortal[]> => {
      const { data, error } = await supabase.rpc("portal_listar_aditivos", {
        p_token: token!,
        p_projeto_id: projetoId,
      });
      if (error) throw error;
      return (data ?? []) as AditivoPortal[];
    },
  });
}

export function useResponderAditivo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      aditivo: AditivoPortal;
      resposta: "aceito" | "recusado";
      nome: string;
      comentario: string;
    }) => {
      const { error } = await supabase.rpc("portal_responder_aditivo", {
        p_token: getPortalToken()!,
        p_aditivo: args.aditivo.id,
        p_resposta: args.resposta,
        p_nome: args.nome,
        p_enviado_em: args.aditivo.enviado_em,
        p_comentario: args.comentario.trim() || undefined,
      });
      if (error) throw error;
    },
    // Também no erro: o escritório pode ter reenviado enquanto a tela estava aberta.
    onSettled: () => qc.invalidateQueries({ queryKey: ["portal-aditivos"] }),
  });
}
