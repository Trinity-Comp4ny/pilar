import type { Lead } from "@/hooks/useLeads";
import { formatDate } from "@/lib/format";

/** A partir de quantos dias sem registro o lead aparece como parado. */
export const DIAS_PARADO = 7;

export type Situacao = { tom: "normal" | "atrasado" | "parado"; texto: string; quando?: string };

const diaLocal = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const diasEntre = (de: Date, ate: Date) => Math.round((diaLocal(ate) - diaLocal(de)) / 86_400_000);

export function quandoCurto(dia: string, hoje = new Date()): string {
  const n = diasEntre(hoje, new Date(`${dia}T00:00:00`));
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  return formatDate(dia).slice(0, 5);
}

/**
 * O que dizer do lead no card: o próximo passo marcado (atrasado se a data passou)
 * ou, sem passo, há quantos dias ninguém registra nada. Ganho e Perdido não cobram.
 */
export function situacaoDoLead(lead: Lead, ultimoRegistro?: string, hoje = new Date()): Situacao | null {
  if (lead.status === "Ganho" || lead.status === "Perdido") return null;
  if (lead.proximo_passo) {
    const dia = lead.proximo_passo_em;
    if (!dia) return { tom: "normal", texto: lead.proximo_passo };
    const atrasado = diasEntre(hoje, new Date(`${dia}T00:00:00`)) < 0;
    return { tom: atrasado ? "atrasado" : "normal", texto: lead.proximo_passo, quando: quandoCurto(dia, hoje) };
  }
  const base = ultimoRegistro ?? lead.created_at;
  if (!base) return null;
  const dias = diasEntre(new Date(base), hoje);
  return dias >= DIAS_PARADO ? { tom: "parado", texto: `Sem contato há ${dias} dias` } : null;
}
