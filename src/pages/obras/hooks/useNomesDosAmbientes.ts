import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { EtapaId, SituacaoEtapa } from "@/pages/obras/lib/avancoPorAmbiente";
import { nomeSalvo, type PlantaAmbiente } from "@/pages/obras/lib/planta";

export type NomeDeAmbiente = Tables<"obra_planta_ambiente"> & {
  obra_ambiente_etapa: Pick<Tables<"obra_ambiente_etapa">, "etapa" | "situacao">[];
};

const chave = (obraId: string) => ["obra_planta_ambiente", obraId] as const;

export function useNomesDosAmbientes(obraId: string) {
  return useQuery({
    queryKey: chave(obraId),
    queryFn: async (): Promise<NomeDeAmbiente[]> => {
      const { data, error } = await supabase
        .from("obra_planta_ambiente")
        .select("*, obra_ambiente_etapa(etapa, situacao)")
        .eq("obra_id", obraId);
      if (error) throw error;
      return data ?? [];
    },
  });
}

type Renomear = { pavimento: string; ambiente: PlantaAmbiente; nome: string; salvos: NomeDeAmbiente[] };

/** `ambiente` é o lido do planta.json (nome e posição originais): é por eles que o nome volta na próxima leitura. */
export function useRenomearAmbiente(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ pavimento, ambiente, nome, salvos }: Renomear) => {
      const atual = nomeSalvo(salvos, pavimento, ambiente);
      const { error } = atual
        ? await supabase.from("obra_planta_ambiente").update({ nome }).eq("id", atual.id)
        : await supabase.from("obra_planta_ambiente").insert({
            obra_id: obraId,
            pavimento,
            nome_lido: ambiente.n,
            x: ambiente.x,
            y: ambiente.y,
            nome,
          });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chave(obraId) }),
  });
}

type Marcar = { pavimento: string; ambiente: PlantaAmbiente; etapa: EtapaId; situacao: SituacaoEtapa };

/** Situação de uma etapa do ambiente (spec 220). A função do banco guarda o ambiente na primeira marcação. */
export function useMarcarEtapa(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ pavimento, ambiente, etapa, situacao }: Marcar) => {
      const { error } = await supabase.rpc("rpc_obra_ambiente_marcar", {
        p_obra_id: obraId,
        p_pavimento: pavimento,
        p_nome_lido: ambiente.n,
        p_x: ambiente.x,
        p_y: ambiente.y,
        p_etapa: etapa,
        p_situacao: situacao,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chave(obraId) }),
  });
}
