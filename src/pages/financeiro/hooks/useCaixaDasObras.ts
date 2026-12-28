import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { emPaginas } from "@/lib/emPaginas";
import { calcularSaldoConta } from "@/lib/obras";

export interface CaixaDaObra {
  id: string;
  nome: string;
  /** Aportes menos despesas. Negativo: o escritório adiantou. */
  saldo: number;
}

/**
 * Saldo da conta de cada obra que já teve movimento. É dinheiro do cliente (ADR 0013): nunca somar
 * ao saldo do escritório. Obra concluída só aparece se ainda tiver saldo a acertar.
 */
export function useCaixaDasObras(enabled: boolean) {
  return useQuery({
    queryKey: ["obra_conta", "caixa-das-obras"],
    enabled,
    staleTime: 30 * 1000,
    queryFn: async (): Promise<CaixaDaObra[]> => {
      const [obras, lancamentos] = await Promise.all([
        emPaginas((de, ate) =>
          supabase.from("obras").select("id, nome, status").is("deleted_at", null).order("id").range(de, ate)
        ),
        emPaginas((de, ate) =>
          supabase.from("obra_conta_lancamento").select("obra_id, tipo, valor").order("id").range(de, ate)
        ),
      ]);
      const porObra = new Map<string, typeof lancamentos>();
      for (const l of lancamentos) {
        const lista = porObra.get(l.obra_id);
        if (lista) lista.push(l);
        else porObra.set(l.obra_id, [l]);
      }
      return obras
        .filter((o) => porObra.has(o.id))
        .map((o) => ({ ...o, saldo: Math.round(calcularSaldoConta(porObra.get(o.id) ?? []) * 100) / 100 }))
        .filter((o) => o.saldo !== 0 || o.status !== "concluida")
        .map(({ id, nome, saldo }) => ({ id, nome, saldo }))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    },
  });
}
