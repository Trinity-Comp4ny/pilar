import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ResumoCompras = { comprado: number; obras: number; nota: number | null };

const PAGINA = 1000;

/** Compras do ano e nota da equipe por fornecedor. Lê em páginas: soma com corte no meio mentiria. */
export function useResumoFornecedores(ano: number) {
  return useQuery({
    queryKey: ["fornecedores", "resumo-compras", ano],
    staleTime: 1000 * 60 * 2,
    queryFn: async (): Promise<Map<string, ResumoCompras>> => {
      const parcial = new Map<string, { comprado: number; obras: Set<string>; notas: number[] }>();
      const de = (id: string) => {
        const atual = parcial.get(id) ?? { comprado: 0, obras: new Set<string>(), notas: [] };
        parcial.set(id, atual);
        return atual;
      };
      for (let inicio = 0; ; inicio += PAGINA) {
        const { data, error } = await supabase
          .from("obra_conta_lancamento")
          .select("fornecedor_id, obra_id, valor")
          .eq("tipo", "despesa")
          .is("deleted_at", null)
          .not("fornecedor_id", "is", null)
          .gte("data", `${ano}-01-01`)
          .lte("data", `${ano}-12-31`)
          .order("id")
          .range(inicio, inicio + PAGINA - 1);
        if (error) throw error;
        for (const l of data ?? []) {
          if (!l.fornecedor_id) continue;
          const f = de(l.fornecedor_id);
          f.comprado += Number(l.valor);
          f.obras.add(l.obra_id);
        }
        if ((data ?? []).length < PAGINA) break;
      }
      for (let inicio = 0; ; inicio += PAGINA) {
        const { data, error } = await supabase
          .from("fornecedor_avaliacao")
          .select("fornecedor_id, nota_geral")
          .not("nota_geral", "is", null)
          .order("id")
          .range(inicio, inicio + PAGINA - 1);
        if (error) throw error;
        for (const a of data ?? []) if (a.nota_geral !== null) de(a.fornecedor_id).notas.push(Number(a.nota_geral));
        if ((data ?? []).length < PAGINA) break;
      }
      return new Map(
        [...parcial].map(([id, f]) => [
          id,
          {
            comprado: f.comprado,
            obras: f.obras.size,
            nota: f.notas.length ? f.notas.reduce((a, b) => a + b, 0) / f.notas.length : null,
          },
        ])
      );
    },
  });
}
