import { avisarExclusao } from "@/lib/avisarExclusao";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MAQUININHAS_KEY } from "@/hooks/useMaquininhas";
import { supabase } from "@/integrations/supabase/client";
import { lerMeiosRecebimento } from "@/lib/margemLiquida";
import type { Maquininha } from "@/lib/maquininha";
import { getSafeErrorMessage } from "@/lib/safeError";
import { softDelete } from "@/lib/softDelete";

const TENTE = "Tente de novo em instantes.";

function useAtualizarTelas() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: MAQUININHAS_KEY });
    void qc.invalidateQueries({ queryKey: ["finance-aux-data"] });
  };
}

export function useSalvarMaquininha() {
  const atualizar = useAtualizarTelas();
  return useMutation({
    mutationFn: async ({ id, dados }: { id: string | null; dados: Omit<Maquininha, "id"> }) => {
      if (id) {
        const { data, error } = await supabase.from("maquininhas").update(dados).eq("id", id).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("row-level security");
        return;
      }
      const { data: empresa_id, error: semEmpresa } = await supabase.rpc("get_user_empresa_id");
      if (semEmpresa || !empresa_id) throw semEmpresa ?? new Error("Usuário não associado");
      const { error } = await supabase.from("maquininhas").insert({ ...dados, empresa_id });
      if (error) throw error;
    },
    onSuccess: (_, { id }) => {
      toast.success(id ? "Maquininha atualizada" : "Maquininha cadastrada");
      atualizar();
    },
    onError: (e) => {
      toast.error("Não foi possível salvar a maquininha", { description: getSafeErrorMessage(e, TENTE) });
    },
  });
}

/** Vendas já lançadas guardam a taxa do dia, então excluir não muda nenhuma delas. */
export function useExcluirMaquininha() {
  const atualizar = useAtualizarTelas();
  return useMutation({
    mutationFn: async (id: string) => {
      const error = await softDelete("maquininhas", id);
      if (error) throw error;
    },
    onSuccess: (_data, id) => {
      avisarExclusao("Maquininha excluída", "maquininhas", id, atualizar);
      atualizar();
    },
    onError: (e) => {
      toast.error("Não foi possível excluir a maquininha", { description: getSafeErrorMessage(e, TENTE) });
    },
  });
}

/** Taxas do cartão que a empresa já digitou em Propostas, para não digitar de novo. */
export function useTaxasDaProposta(enabled: boolean) {
  return useQuery({
    queryKey: ["maquininhas", "taxas-da-proposta"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("empresa_config_comercial").select("meios_recebimento").maybeSingle();
      if (error) throw error;
      const cartao = lerMeiosRecebimento(data?.meios_recebimento).find((m) =>
        Object.values(m.faixas ?? {}).some((t) => t > 0)
      );
      return cartao?.faixas ?? null;
    },
  });
}
