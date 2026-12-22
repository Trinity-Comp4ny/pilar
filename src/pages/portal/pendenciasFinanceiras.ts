import { addDays, format } from "date-fns";
import type { ParcelaPortal } from "@/hooks/usePortalFinanceiro";
import { receitaRecebida } from "./receitaRecebida";

type Parcela = Pick<ParcelaPortal, "status" | "data_vencimento" | "informe">;

export const DIAS_AVISO = 7;

/** O escritório está conferindo o comprovante: por enquanto o cliente não tem o que fazer. */
export const emConferencia = (p: Parcela) => !receitaRecebida(p.status) && p.informe?.status === "em_analise";

/** O comprovante mais recente foi recusado e a parcela segue em aberto. */
export const comprovanteRecusado = (p: Parcela) => !receitaRecebida(p.status) && p.informe?.status === "recusado";

/**
 * O que depende do cliente nas parcelas. O início e a página do projeto usam esta mesma conta.
 * Datas locais (YYYY-MM-DD): toISOString (UTC) à noite já cai no dia seguinte e marcava como
 * atrasada a parcela que vence hoje.
 */
export function pendenciasDasParcelas<T extends Parcela>(parcelas: T[]) {
  const hoje = format(new Date(), "yyyy-MM-dd");
  const limite = format(addDays(new Date(), DIAS_AVISO), "yyyy-MM-dd");
  const recusadas = parcelas.filter(comprovanteRecusado);
  const abertas = parcelas.filter(
    (p) => !receitaRecebida(p.status) && !emConferencia(p) && !comprovanteRecusado(p) && p.data_vencimento
  );
  return {
    recusadas,
    atrasadas: abertas.filter((p) => p.data_vencimento! < hoje),
    proximas: abertas.filter((p) => p.data_vencimento! >= hoje && p.data_vencimento! <= limite),
  };
}
