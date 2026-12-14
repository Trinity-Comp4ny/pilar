import { supabase } from "@/integrations/supabase/client";

/** convidar_portal usa a edge function (gera senha + e-mail), fora do dispatcher do banco. */
export async function convidarPortal(runId: string, payload: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.functions.invoke("invite-cliente-portal", {
    body: { cliente_id: payload.cliente_id, email: payload.email },
  });
  if (error) throw error;
  await supabase.from("agent_runs").update({ status: "executed", entity_type: "convidar_portal" }).eq("id", runId);
}
