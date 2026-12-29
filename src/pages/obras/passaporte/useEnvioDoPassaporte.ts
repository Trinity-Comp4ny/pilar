import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { nomeSalvo, pavimentoComPlanta, type Planta } from "@/lib/planta";
import type { PlantaDoPdf } from "@/lib/passaporte/pdf";
import { chavePassaporte } from "./usePassaporte";

// Começa igual à do passaporte: mudar qualquer coisa nele pergunta de novo se a versão enviada ficou para trás.
const chave = (obraId: string) => [...chavePassaporte(obraId), "envio"] as const;

export interface SituacaoDoEnvio {
  no_portal: boolean;
  enviado_em: string | null;
  mudou: boolean;
  planta_lida_em: string | null;
  vista_em: string | null;
  vista_por_nome: string | null;
}

export function useSituacaoDoEnvio(obraId: string) {
  return useQuery({
    queryKey: chave(obraId),
    queryFn: async (): Promise<SituacaoDoEnvio | null> => {
      const { data, error } = await supabase.rpc("obra_passaporte_situacao", { p_obra: obraId });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
}

/** Só o que o PDF desenha, já com os nomes que o escritório deu. Estrutura, elétrica e hidráulica ficam de fora. */
export function plantaParaEnvio({ planta, nomes }: PlantaDoPdf): Planta {
  return {
    obra: "",
    pavs: planta.pavs.filter(pavimentoComPlanta).map((p) => ({
      nome: p.nome,
      base: p.base,
      comodos: p.comodos.map((c) => ({ ...c, n: nomeSalvo(nomes, p.nome, c)?.nome ?? c.n })),
      rotas: [],
      equip: [],
      pilares: [],
      vigas: [],
      fontes: [],
    })),
  };
}

export function useEnviarPassaporte(obraId: string) {
  const qc = useQueryClient();
  const aoTerminar = { onSuccess: () => qc.invalidateQueries({ queryKey: chave(obraId) }) };
  const enviar = useMutation({
    mutationFn: async (planta: PlantaDoPdf | null) => {
      const { error } = await supabase.rpc("obra_passaporte_enviar", {
        p_obra: obraId,
        ...(planta && {
          p_planta: plantaParaEnvio(planta) as unknown as Json,
          p_planta_lida_em: planta.lidaEm ?? undefined,
        }),
      });
      if (error) throw error;
    },
    ...aoTerminar,
  });
  const retirar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("obra_passaporte_retirar", { p_obra: obraId });
      if (error) throw error;
    },
    ...aoTerminar,
  });
  return { enviar, retirar };
}
