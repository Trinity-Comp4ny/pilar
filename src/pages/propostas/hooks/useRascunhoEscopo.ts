import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { edgeFunctionErrorMessage } from "@/lib/edgeFunctionError";
import { briefingDoLead, type RascunhoDeEscopo } from "../lib/rascunhoEscopo";

/** Notas e histórico do lead, na ordem em que aconteceram. */
export function useBriefingDoLead(leadId: string | null | undefined, ativo: boolean) {
  return useQuery({
    queryKey: ["briefing-do-lead", leadId],
    enabled: ativo && !!leadId,
    queryFn: async () => {
      const [lead, atividades] = await Promise.all([
        supabase.from("leads").select("notas").eq("id", leadId!).maybeSingle(),
        supabase
          .from("lead_atividades")
          .select("texto")
          .eq("lead_id", leadId!)
          .order("ocorrido_em", { ascending: false })
          .limit(50),
      ]);
      const erro = lead.error ?? atividades.error;
      if (erro) throw erro;
      return briefingDoLead(lead.data?.notas, [...(atividades.data ?? [])].reverse());
    },
  });
}

/** Separa o briefing em itens de escopo (SPEC 207). Gasta créditos de IA e não grava nada. */
export function useRascunhoEscopo() {
  return useMutation({
    mutationFn: async (p: { briefing: string; fluxoId: string | null }): Promise<RascunhoDeEscopo> => {
      const { data, error } = await supabase.functions.invoke("proposta-rascunho", {
        body: { briefing: p.briefing.trim(), fluxo_id: p.fluxoId },
      });
      if (error) throw new Error(await edgeFunctionErrorMessage(error, "Não consegui falar com a IA agora."));
      return data as RascunhoDeEscopo;
    },
  });
}
