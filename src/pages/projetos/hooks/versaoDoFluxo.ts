import { supabase } from "@/integrations/supabase/client";

/** Guarda no projeto a versão atual do fluxo: o aviso só volta se o fluxo mudar de novo. */
export async function marcarFluxoVisto(projetoId: string, fluxoId: string) {
  const { data, error } = await supabase.from("fluxos_disciplinas").select("updated_at").eq("id", fluxoId).single();
  if (error) throw error;
  if (!data) return;
  const { error: erro } = await supabase
    .from("projetos")
    .update({ fluxo_visto_em: data.updated_at })
    .eq("id", projetoId);
  if (erro) throw erro;
}
