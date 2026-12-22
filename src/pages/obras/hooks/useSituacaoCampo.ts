import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { faseAtual, ultimoRegistro, type FaseDaObra, type UltimoRegistro } from "@/pages/obras/lib/situacaoCampo";

export type SituacaoCampo = { fase: string | null; registro: UltimoRegistro | null };

/** Fase em curso e último registro do canteiro de cada obra. Uma consulta: o limite é por obra, no banco. */
export function useSituacaoCampo() {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["obras", "situacao-campo", profile?.empresa_id, user?.id],
    enabled: !!user?.id && !!profile?.empresa_id,
    staleTime: 1000 * 60,
    queryFn: async (): Promise<Map<string, SituacaoCampo>> => {
      const { data, error } = await supabase
        .from("obras")
        .select(
          "id, obra_frente(nome, nivel, ordem, data_inicio, data_fim), obra_rdo(created_at), obra_registro(criado_em, tipo, fotos)"
        )
        .is("deleted_at", null)
        .eq("obra_frente.nivel", "fase")
        .order("created_at", { referencedTable: "obra_rdo", ascending: false })
        .limit(1, { referencedTable: "obra_rdo" })
        .order("criado_em", { referencedTable: "obra_registro", ascending: false })
        .limit(1, { referencedTable: "obra_registro" });
      if (error) throw error;
      return new Map(
        (data ?? []).map((o) => [
          o.id,
          {
            fase: faseAtual((o.obra_frente ?? []) as FaseDaObra[]),
            registro: ultimoRegistro(o.obra_rdo?.[0], o.obra_registro?.[0]),
          },
        ])
      );
    },
  });
}
