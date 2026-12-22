import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getPortalToken } from "@/hooks/useClienteAuth";

interface InformePagamento {
  status: "em_analise" | "confirmado" | "recusado";
  data_pagamento: string;
  enviado_em: string;
  motivo_recusa: string | null;
}

export interface ParcelaPortal {
  id: string;
  descricao: string;
  valor: number;
  data_vencimento: string | null;
  data_recebimento: string | null;
  status: string;
  projeto_id: string;
  projeto_nome: string;
  /** Último comprovante que o cliente mandou desta parcela. */
  informe: InformePagamento | null;
}

export interface PortalFinanceiro {
  pix_chave: string | null;
  pix_instrucoes: string | null;
  /** Projetos com proposta esperando a aprovação do cliente. */
  propostas: { projeto_id: string; projeto_nome: string }[];
  parcelas: ParcelaPortal[];
}

const CHAVE = "portal-financeiro";
const VAZIO: PortalFinanceiro = { pix_chave: null, pix_instrucoes: null, propostas: [], parcelas: [] };

/** Parcelas e propostas de todos os projetos do cliente: o início e o projeto leem a mesma consulta. */
export function usePortalFinanceiro() {
  const token = getPortalToken();
  return useQuery({
    queryKey: [CHAVE, token],
    enabled: !!token,
    staleTime: 30 * 1000,
    retry: false,
    queryFn: async (): Promise<PortalFinanceiro> => {
      const { data, error } = await supabase.rpc("portal_financeiro", { p_token: token! });
      if (error) throw error;
      // A RPC devolve Json; o shape é contrato do backend.
      return (data as unknown as PortalFinanceiro | null) ?? VAZIO;
    },
  });
}

export function useInformarPagamento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { receitaId: string; dataPagamento: string; observacao: string; arquivo: File }) => {
      const corpo = new FormData();
      corpo.append("session_token", getPortalToken() ?? "");
      corpo.append("receita_id", args.receitaId);
      corpo.append("data_pagamento", args.dataPagamento);
      if (args.observacao.trim()) corpo.append("observacao", args.observacao.trim());
      corpo.append("file", args.arquivo);
      const { error } = await supabase.functions.invoke("portal-informar-pagamento", { body: corpo });
      if (error) throw error;
    },
    // Também no erro: o escritório pode ter dado baixa com a tela aberta.
    onSettled: () => qc.invalidateQueries({ queryKey: [CHAVE] }),
  });
}
