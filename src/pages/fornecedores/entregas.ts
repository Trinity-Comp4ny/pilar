import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { dataLocalIso } from "@/lib/registrosObra";
import type { StatusTone } from "@/lib/status";

/** Pedido confirmado com o fornecedor: o dia combinado e o dia em que chegou tudo (SPEC 216). */
export interface Entrega {
  pedido_id: string;
  fornecedor_id: string;
  obra_id: string;
  obra_nome: string;
  descricao: string;
  prometida_em: string;
  /** Null enquanto falta chegar parte do pedido. */
  entregue_em: string | null;
}

export interface ResumoEntregas {
  /** Pedidos que já chegaram por inteiro. */
  entregues: number;
  /** Média de dias de atraso dos entregues. Adiantado conta como no prazo; null sem entrega. */
  atrasoMedio: number | null;
  /** Pedidos que já passaram do dia combinado e não chegaram. */
  atrasadas: number;
}

/** Dias depois do combinado (negativo = adiantado). Pendente conta até hoje. */
export function diasDeDiferenca(e: Entrega, hoje: string): number {
  return differenceInCalendarDays(parseISO(e.entregue_em ?? hoje), parseISO(e.prometida_em));
}

export function resumirEntregas(entregas: ReadonlyArray<Entrega>, hoje: string): ResumoEntregas {
  const chegaram = entregas.filter((e) => e.entregue_em);
  // Um pedido adiantado não paga o atraso de outro: a obra parou do mesmo jeito.
  const atraso = chegaram.reduce((total, e) => total + Math.max(0, diasDeDiferenca(e, hoje)), 0);
  return {
    entregues: chegaram.length,
    atrasoMedio: chegaram.length ? atraso / chegaram.length : null,
    atrasadas: entregas.filter((e) => !e.entregue_em && diasDeDiferenca(e, hoje) > 0).length,
  };
}

/** A partir daqui o atraso já costuma mexer com a semana da obra. */
const ATRASO_GRAVE_DIAS = 3;

export function rotuloAtraso(dias: number): { texto: string; tom: StatusTone } {
  if (dias <= 0) return { texto: "no prazo", tom: "positive" };
  // Média pequena não pode arredondar para "+0 dia".
  const n = Math.max(0.1, Math.round(dias * 10) / 10);
  return {
    texto: `+${n.toLocaleString("pt-BR")} ${n < 2 ? "dia" : "dias"}`,
    tom: n >= ATRASO_GRAVE_DIAS ? "danger" : "attention",
  };
}

/** Entregas da empresa, ou de um fornecedor só. */
export function useEntregas(fornecedorId?: string) {
  return useQuery({
    queryKey: ["fornecedores", "entregas", fornecedorId ?? "todos"],
    staleTime: 1000 * 60 * 2,
    queryFn: async (): Promise<Entrega[]> => {
      const { data, error } = await supabase.rpc(
        "rpc_fornecedor_entregas",
        fornecedorId ? { p_fornecedor_id: fornecedorId } : {}
      );
      if (error) throw error;
      return (data ?? []) as unknown as Entrega[];
    },
  });
}

/** Resumo por fornecedor, para a lista. */
export function useResumoEntregas(): Map<string, ResumoEntregas> {
  const { data } = useEntregas();
  return useMemo(() => {
    const hoje = dataLocalIso();
    const grupos = new Map<string, Entrega[]>();
    for (const e of data ?? []) grupos.set(e.fornecedor_id, [...(grupos.get(e.fornecedor_id) ?? []), e]);
    return new Map([...grupos].map(([id, lista]) => [id, resumirEntregas(lista, hoje)]));
  }, [data]);
}
