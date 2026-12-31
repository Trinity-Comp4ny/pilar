import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { alertasClimaTarefas, buscarPrevisao, type AlertaClima, type TarefaSensivel } from "@/pages/obras/lib/clima";

export type TarefaSensivelDaObra = TarefaSensivel & { obra_id: string };

/** Etapas marcadas como sensíveis ao clima que caem nos próximos dias, de todas as obras. */
export function useTarefasSensiveis(de: string, ate: string) {
  return useQuery({
    queryKey: ["obra_tarefas", "sensiveis-clima", de, ate],
    staleTime: 1000 * 60 * 2,
    queryFn: async (): Promise<TarefaSensivelDaObra[]> => {
      const { data, error } = await supabase
        .from("tarefas")
        .select("id, titulo, sensivel_clima, data_inicio, prazo, status, obra_id")
        .not("obra_id", "is", null)
        .not("sensivel_clima", "is", null)
        .neq("status", "concluida")
        .lte("data_inicio", ate)
        .gte("prazo", de)
        .order("data_inicio")
        .returns<TarefaSensivelDaObra[]>();
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Previsão de uma coordenada. Chave de cache "clima", a mesma da página de Clima. */
export function usePrevisao(latitude: number | null | undefined, longitude: number | null | undefined) {
  return useQuery({
    queryKey: ["clima", latitude, longitude],
    enabled: latitude != null && longitude != null,
    staleTime: 1000 * 60 * 30,
    queryFn: () => buscarPrevisao(latitude as number, longitude as number),
  });
}

/**
 * Alertas de clima de UMA obra: cruza as tarefas sensíveis do cronograma com a
 * previsão (spec 040). Só busca previsão quando a obra tem coordenada.
 */
export function useAlertasClimaCronograma(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  tarefas: ReadonlyArray<TarefaSensivel>
): AlertaClima[] {
  const { data: previsao } = usePrevisao(latitude, longitude);

  return useMemo(() => (previsao ? alertasClimaTarefas(tarefas, previsao.dias) : []), [previsao, tarefas]);
}
