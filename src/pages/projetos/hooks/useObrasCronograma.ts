import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";

export interface FaseCronograma {
  id: string;
  nome: string;
  nivel: string;
  ordem: number;
  data_inicio: string | null;
  data_fim: string | null;
}

export interface ObraCronograma {
  id: string;
  nome: string;
  status: string;
  cliente_id: string | null;
  responsavel_id: string | null;
  data_inicio_prevista: string | null;
  data_fim_prevista: string | null;
  data_inicio_real: string | null;
  data_fim_real: string | null;
  responsavel: { id: string; nome: string } | null;
  obra_frente: FaseCronograma[];
}

const SELECT =
  "id, nome, status, cliente_id, responsavel_id, data_inicio_prevista, data_fim_prevista, data_inicio_real, data_fim_real, responsavel:pessoas(id, nome), obra_frente(id, nome, nivel, ordem, data_inicio, data_fim)";

/** Obras com datas e fases para o cronograma geral (SPEC 190). Só consulta para quem vê Obras. */
export function useObrasCronograma() {
  const { can } = usePermissions();
  const podeVer = can("obras", "view");
  const query = useQuery({
    // Embaixo de "obras": criar, editar ou excluir uma obra já invalida esta lista.
    queryKey: ["obras", "cronograma-geral"],
    enabled: podeVer,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("obras")
        .select(SELECT)
        .is("deleted_at", null)
        .order("nome")
        .returns<ObraCronograma[]>();
      if (error) throw error;
      return data ?? [];
    },
  });
  return { ...query, podeVer };
}
