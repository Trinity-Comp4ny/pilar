import type { QueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

/** convidar_portal usa a edge function (gera senha + e-mail), fora do dispatcher do banco. */
export async function convidarPortal(runId: string, payload: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.functions.invoke("invite-cliente-portal", {
    body: { cliente_id: payload.cliente_id, email: payload.email },
  });
  if (error) throw error;
  await supabase.from("agent_runs").update({ status: "executed", entity_type: "convidar_portal" }).eq("id", runId);
}

/** Mesmo update da tela do projeto, sob RLS; linha nenhuma alterada = sem permissão. */
export async function concluirDisciplina(runId: string, disciplinaId: string, cache: QueryClient): Promise<void> {
  const { data, error } = await supabase
    .from("projeto_disciplinas")
    .update({ status: "Concluído", data_fim_real: format(new Date(), "yyyy-MM-dd") })
    .eq("id", disciplinaId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Sem permissão para concluir esta disciplina");
  await supabase
    .from("agent_runs")
    .update({ status: "executed", result: { acao: "concluir_disciplina", disciplina_id: disciplinaId } })
    .eq("id", runId);
  await cache.invalidateQueries({ queryKey: ["projeto-disciplinas"] });
  await cache.invalidateQueries({ queryKey: ["projetos"] });
}
