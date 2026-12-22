import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CanalRetorno, RetornoDaProposta, TipoRetorno } from "../lib/retorno";

const CHAVE = ["proposta-retornos"] as const;

/** Quando vale retomar o contato, por proposta enviada (SPEC 180). */
export function useRetornosDasPropostas() {
  return useQuery({
    // Prefixo de "propostas": mudar a situação da proposta recalcula o retorno.
    queryKey: ["propostas", "retorno"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("propostas_retorno")
        .select("proposta_id, enviada_em, contatos, respondida_em, retorno_em");
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.proposta_id as string, r as RetornoDaProposta]));
    },
  });
}

/** O que já foi registrado depois do envio, do mais novo para o mais antigo. */
export function useRetornosDaProposta(propostaId: string) {
  return useQuery({
    queryKey: [...CHAVE, propostaId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposta_retornos")
        .select("id, tipo, canal, texto, created_at")
        .eq("proposta_id", propostaId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

type Registro = { propostaId: string; empresaId: string; tipo: TipoRetorno; canal: CanalRetorno; texto: string };

export function useRegistrarRetorno() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ propostaId, empresaId, tipo, canal, texto }: Registro) => {
      const { error } = await supabase
        .from("proposta_retornos")
        .insert({ proposta_id: propostaId, empresa_id: empresaId, tipo, canal, texto: texto.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CHAVE });
      void qc.invalidateQueries({ queryKey: ["propostas"] });
      void qc.invalidateQueries({ queryKey: ["agente_pendencias"] });
    },
  });
}
