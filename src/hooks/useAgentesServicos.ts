import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { ServicoId } from "@/lib/servicosAgentes";

type Funcoes = Database["public"]["Functions"];
export type ServicoEstado = Omit<Funcoes["agentes_servicos"]["Returns"][number], "servico"> & { servico: ServicoId };
export type LinhaHistorico = Omit<Funcoes["agentes_historico"]["Returns"][number], "evidencia" | "servico"> & {
  servico: ServicoId;
  evidencia: Record<string, unknown>;
};

const POR_PAGINA = 50;

/** Situação dos serviços da empresa (SPEC 177): ligado, última execução e o que está preparado. */
export function useAgentesServicos() {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["agentes_servicos", profile?.empresa_id, user?.id],
    enabled: !!user?.id && !!profile?.empresa_id,
    queryFn: async (): Promise<ServicoEstado[]> => {
      const { data, error } = await supabase.rpc("agentes_servicos");
      if (error) throw error;
      return (data ?? []) as ServicoEstado[];
    },
  });
}

export function useDefinirServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ servico, ativo }: { servico: ServicoId; ativo: boolean }) => {
      const { error } = await supabase.rpc("agente_servico_definir", { p_servico: servico, p_ativo: ativo });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["agentes_servicos"] }),
  });
}

/** O que os agentes fizeram, do mais novo ao mais antigo, 50 por vez. */
export function useAgentesHistorico({ servico, soFalhas }: { servico: ServicoId | null; soFalhas: boolean }) {
  const { user, profile } = useAuth();
  return useInfiniteQuery({
    queryKey: ["agentes_historico", profile?.empresa_id, user?.id, servico, soFalhas],
    enabled: !!user?.id && !!profile?.empresa_id,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<LinhaHistorico[]> => {
      const { data, error } = await supabase.rpc("agentes_historico", {
        p_limite: POR_PAGINA,
        p_so_falhas: soFalhas,
        ...(servico ? { p_servico: servico } : {}),
        ...(pageParam ? { p_antes: pageParam } : {}),
      });
      if (error) throw error;
      return (data ?? []) as LinhaHistorico[];
    },
    // A página pode passar de 50: o banco não corta no meio de um mesmo instante.
    getNextPageParam: (ultima) => (ultima.length >= POR_PAGINA ? ultima[ultima.length - 1].quando : undefined),
  });
}
