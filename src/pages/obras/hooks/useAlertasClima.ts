import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  alertasClimaTarefas,
  buscarPrevisao,
  climaPorCodigo,
  VENTO_FORTE_KMH,
  type AlertaClima as AlertaClimaTarefa,
  type TarefaSensivel,
} from "@/pages/obras/lib/clima";

export interface AlertaClima {
  obraId: string;
  obraNome: string;
  cidade: string | null;
  tipo: "chuva" | "vento";
  quando: string;
  label: string;
}

type ObraLocal = { id: string; nome: string; cidade: string | null; latitude: number; longitude: number };

const MAX_OBRAS = 10;

/**
 * Alertas de clima das obras com localização (chuva ou vento forte hoje/amanhã),
 * para o Radar da tela inicial. Só roda quando `enabled` (empresa tem Obras).
 */
export function useAlertasClimaObras(enabled: boolean) {
  const { data: obras = [] } = useQuery({
    queryKey: ["obras", "com-local"],
    enabled,
    staleTime: 1000 * 60 * 10,
    queryFn: async (): Promise<ObraLocal[]> => {
      const { data, error } = await supabase
        .from("obras")
        .select("id, nome, cidade, latitude, longitude")
        .is("deleted_at", null)
        .not("latitude", "is", null)
        .limit(MAX_OBRAS);
      if (error) throw error;
      return (data ?? []) as ObraLocal[];
    },
  });

  const results = useQueries({
    queries: obras.map((o) => ({
      queryKey: ["clima", o.latitude, o.longitude],
      queryFn: () => buscarPrevisao(o.latitude, o.longitude),
      enabled,
      staleTime: 1000 * 60 * 30,
    })),
  });

  const alertas = useMemo(() => {
    const out: AlertaClima[] = [];
    results.forEach((r, i) => {
      const o = obras[i];
      if (!o || !r.data) return;
      const proximos = r.data.dias.slice(0, 2); // hoje + amanhã
      const rotulo = (idx: number) => (idx === 0 ? "hoje" : "amanhã");

      const chuvaIdx = proximos.findIndex((d) => d.chuvaProb >= 60 || climaPorCodigo(d.code).chuva);
      if (chuvaIdx >= 0) {
        const d = proximos[chuvaIdx];
        out.push({
          obraId: o.id,
          obraNome: o.nome,
          cidade: o.cidade,
          tipo: "chuva",
          quando: rotulo(chuvaIdx),
          label: `chuva ${rotulo(chuvaIdx)} (${d.chuvaProb}%)`,
        });
      }

      const ventoIdx = proximos.findIndex((d) => d.ventoMax >= VENTO_FORTE_KMH);
      if (ventoIdx >= 0) {
        const d = proximos[ventoIdx];
        out.push({
          obraId: o.id,
          obraNome: o.nome,
          cidade: o.cidade,
          tipo: "vento",
          quando: rotulo(ventoIdx),
          label: `vento ${d.ventoMax} km/h ${rotulo(ventoIdx)}`,
        });
      }
    });
    return out;
  }, [results, obras]);

  const isLoading = enabled && obras.length > 0 && results.some((r) => r.isLoading);
  return { alertas, isLoading };
}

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

/** Previsão de uma coordenada. Mesma chave de cache do Radar ("clima", lat, long). */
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
): AlertaClimaTarefa[] {
  const { data: previsao } = usePrevisao(latitude, longitude);

  return useMemo(() => (previsao ? alertasClimaTarefas(tarefas, previsao.dias) : []), [previsao, tarefas]);
}
