import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export const COMPROVANTE_EM_CONFERENCIA =
  "O cliente já enviou o comprovante desta parcela. Confira o pagamento antes de cobrar.";

/** O cliente informou o pagamento no portal e o escritório ainda não conferiu (SPEC 203): não se cobra. */
export async function comprovanteEmConferencia(admin: SupabaseClient, receitaId: string): Promise<boolean> {
  const { data, error } = await admin
    .from("pagamentos_informados")
    .select("id")
    .eq("receita_id", receitaId)
    .eq("status", "em_analise")
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}
