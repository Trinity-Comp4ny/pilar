import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PedidoDeFoto } from "@/lib/antesDeFechar";

export interface PedidoDaObra extends PedidoDeFoto {
  fechado_em: string | null;
}

export type DadosDoPedido = Pick<PedidoDeFoto, "o_que" | "onde" | "mostrar" | "fecha_em" | "fotos_minimas">;

/** Pedidos de foto da obra (SPEC 195), o que fecha primeiro em cima. As fotos são contadas nos registros. */
export function useAntesDeFechar(obraId: string) {
  return useQuery({
    // Debaixo de "obra_registros": foto que chega ou registro apagado refaz a contagem.
    queryKey: ["obra_registros", obraId, "antes_fechar"],
    queryFn: async (): Promise<PedidoDaObra[]> => {
      const { data, error } = await supabase
        .from("obra_antes_fechar")
        .select("id, o_que, onde, mostrar, fecha_em, fotos_minimas, fechado_em, obra_registro(fotos)")
        .eq("obra_id", obraId)
        .order("fecha_em", { ascending: true, nullsFirst: false })
        .order("criado_em", { ascending: true });
      if (error) throw error;
      return (data ?? []).map(({ obra_registro, ...p }) => ({
        ...p,
        fotos: (obra_registro ?? []).reduce((n, r) => n + (r.fotos?.length ?? 0), 0),
      }));
    },
    staleTime: 15_000,
  });
}

/** Cria (sem id) ou muda um pedido; `fechado_em` marca que já foi fechado. */
export function useSalvarPedido(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...campos }: Partial<DadosDoPedido> & { id?: string; fechado_em?: string | null }) => {
      if (id) {
        const { error } = await supabase.from("obra_antes_fechar").update(campos).eq("id", id);
        if (error) throw error;
        return;
      }
      const { data: empresaId } = await supabase.rpc("get_user_empresa_id");
      if (!empresaId || !campos.o_que) throw new Error("Pedido incompleto");
      const { error } = await supabase
        .from("obra_antes_fechar")
        .insert({ ...campos, o_que: campos.o_que, empresa_id: empresaId, obra_id: obraId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["obra_registros", obraId, "antes_fechar"] }),
  });
}

export function useExcluirPedido(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("obra_antes_fechar").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["obra_registros", obraId] }),
  });
}
