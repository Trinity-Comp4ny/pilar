import { useQuery } from "@tanstack/react-query";
import { getPortalToken } from "@/hooks/useClienteAuth";
import { supabase } from "@/integrations/supabase/client";
import type { Planta } from "@/lib/planta";
import type { DadosPassaporte, ObraDoPassaporte } from "@/lib/passaporte/conteudo";

/** Cópia enviada pelo escritório (SPEC 222). O formato é o de `obra_passaporte_conteudo`, no banco. */
export interface PassaporteEnviado {
  conteudo: DadosPassaporte & { obra: ObraDoPassaporte };
  planta: Planta | null;
  planta_lida_em: string | null;
  enviado_em: string;
  escritorio: { nome: string; logo_url: string | null };
}

export async function lerPassaporte(obraId: string, comPlanta = false): Promise<PassaporteEnviado | null> {
  const token = getPortalToken();
  if (!token) return null;
  const { data, error } = await supabase.rpc("portal_passaporte_obra", {
    p_token: token,
    p_obra_id: obraId,
    p_com_planta: comPlanta,
  });
  if (error) throw error;
  return data as unknown as PassaporteEnviado | null;
}

/** Nulo: o escritório não enviou (ou tirou), e a obra não mostra a aba. */
export function usePassaportePortal(obraId: string | undefined) {
  return useQuery({
    queryKey: ["portal_passaporte", getPortalToken(), obraId],
    enabled: !!obraId,
    staleTime: 5 * 60_000,
    queryFn: () => lerPassaporte(obraId!),
  });
}

/** Endereço temporário (5 min) de cada foto da cópia, pela edge que confere a sessão do portal. */
export async function assinarFotosDoPortal(obraId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase.functions.invoke("portal-obra-fotos", {
    body: { session_token: getPortalToken(), passaporte_obra_id: obraId },
  });
  if (error) throw error;
  const fotos = (data as { passaporte_fotos?: { path: string; signed_url: string }[] } | null)?.passaporte_fotos ?? [];
  return new Map(fotos.map((f) => [f.path, f.signed_url]));
}

export function useFotosDoPassaportePortal(obraId: string, enviadoEm: string, temFoto: boolean) {
  return useQuery({
    queryKey: ["portal_passaporte_fotos", obraId, enviadoEm],
    enabled: temFoto,
    staleTime: 4 * 60_000,
    // O endereço vale 5 min: sem renovar, a foto de um ambiente aberto depois disso não carrega.
    refetchInterval: 4 * 60_000,
    queryFn: () => assinarFotosDoPortal(obraId),
  });
}
