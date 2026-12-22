import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface PagamentoInformado {
  id: string;
  receita_id: string;
  informado_por_nome: string;
  data_pagamento: string;
  observacao: string | null;
  comprovante_path: string;
  comprovante_nome: string;
  created_at: string;
  receitas: { descricao: string; valor: number; projetos: { nome: string } | null } | null;
}

const PAGAMENTOS_INFORMADOS_KEY = ["pagamentos-informados"];
const URL_TTL_S = 60 * 60;

/** Comprovantes que os clientes mandaram pelo portal e o escritório ainda não conferiu (SPEC 203). */
export function usePagamentosInformados(enabled = true) {
  return useQuery({
    queryKey: PAGAMENTOS_INFORMADOS_KEY,
    enabled,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<PagamentoInformado[]> => {
      const { data, error } = await supabase
        .from("pagamentos_informados")
        .select(
          "id, receita_id, informado_por_nome, data_pagamento, observacao, comprovante_path, comprovante_nome, created_at, receitas!inner(descricao, valor, projetos(nome))"
        )
        .eq("status", "em_analise")
        .is("receitas.deleted_at", null)
        .in("receitas.status", ["Pendente", "Atrasado"])
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Link temporário do comprovante. Já vem pronto: abrir janela depois de esperar é bloqueado no celular. */
export function useComprovanteUrl(path: string) {
  return useQuery({
    queryKey: ["comprovante-pagamento-url", path],
    staleTime: (URL_TTL_S / 2) * 1000,
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase.storage.from("comprovantes-pagamento").createSignedUrl(path, URL_TTL_S);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

type Decisao = { id: string } & (
  { confirmar: true; data: string; conta?: string } | { confirmar: false; motivo: string }
);

export function useDecidirPagamentoInformado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (d: Decisao) => {
      const { error } = await supabase.rpc("rpc_decidir_pagamento_informado", {
        p_id: d.id,
        p_confirmar: d.confirmar,
        ...(d.confirmar ? { p_data: d.data, p_conta: d.conta } : { p_motivo: d.motivo }),
      });
      if (error) throw error;
    },
    onSettled: () => {
      for (const queryKey of [PAGAMENTOS_INFORMADOS_KEY, ["financeiro-pede-acao"], ["pagamentos-projeto"]])
        void qc.invalidateQueries({ queryKey });
    },
  });
}
