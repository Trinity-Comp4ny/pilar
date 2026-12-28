import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { emPaginas } from "@/lib/emPaginas";
import type { PagoPor } from "@/lib/obras";
import type { MedicaoEmpreiteiro, MedidoNoDiario } from "@/pages/obras/lib/medicaoEmpreiteiro";
import { invalidarFinancas } from "./useObraConta";

// Dentro de "obra_conta": lançar ou excluir despesa também muda a medição.
const chave = (obraId: string) => ["obra_conta", obraId, "medicoes-empreiteiro"] as const;

export function useMedicoesEmpreiteiro(obraId: string) {
  return useQuery({
    queryKey: chave(obraId),
    staleTime: 1000 * 60 * 2,
    queryFn: (): Promise<MedicaoEmpreiteiro[]> =>
      emPaginas((de, ate) =>
        supabase
          .from("obra_medicao_empreiteiro")
          .select(
            "id, fornecedor_id, obra_frente_id, servico, unidade, medido_ate, quantidade_cobrada, valor_unitario, quantidade_aprovada, quantidade_diario, lancamento_id"
          )
          .eq("obra_id", obraId)
          .order("medido_ate", { ascending: false })
          .order("id")
          .range(de, ate)
      ),
  });
}

/** O que o diário mediu na obra, com o dia de cada registro. */
export function useMedidoNoDiario(obraId: string) {
  return useQuery({
    queryKey: ["obra_medicoes", obraId, "com-data"],
    staleTime: 1000 * 60 * 2,
    queryFn: async (): Promise<MedidoNoDiario[]> => {
      const linhas = await emPaginas((de, ate) =>
        supabase
          .from("obra_rdo_medicao")
          .select("item, unidade, quantidade, obra_rdo!inner(data)")
          .eq("obra_id", obraId)
          .order("id")
          .range(de, ate)
      );
      return linhas.map(({ obra_rdo, ...m }) => ({ ...m, data: obra_rdo.data }));
    },
  });
}

export type MedicaoInput = Pick<
  MedicaoEmpreiteiro,
  "fornecedor_id" | "obra_frente_id" | "servico" | "unidade" | "medido_ate" | "quantidade_cobrada" | "valor_unitario"
> & { id?: string };

export function useSalvarMedicao(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...campos }: MedicaoInput): Promise<void> => {
      const tabela = supabase.from("obra_medicao_empreiteiro");
      // Aprovada por outra pessoa enquanto o formulário estava aberto: a policy não acha a linha e o single() avisa.
      const { error } = id
        ? await tabela.update(campos).eq("id", id).select("id").single()
        : await tabela.insert({ ...campos, obra_id: obraId });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chave(obraId) }),
  });
}

export function useExcluirMedicao(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const { error } = await supabase.from("obra_medicao_empreiteiro").delete().eq("id", id).select("id").single();
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chave(obraId) }),
  });
}

/** Aprova e lança a despesa na conta da obra, na mesma transação. */
export function useAprovarMedicao(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      id: string;
      quantidade: number;
      data: string;
      pagoPor: PagoPor;
      confirmadaPortal: boolean;
    }): Promise<void> => {
      const { error } = await supabase.rpc("rpc_obra_medicao_aprovar", {
        p_id: p.id,
        p_quantidade: p.quantidade,
        p_data: p.data,
        p_pago_por: p.pagoPor,
        p_confirmada_portal: p.confirmadaPortal,
      });
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["obra_conta", obraId] });
      invalidarFinancas(qc);
    },
  });
}
