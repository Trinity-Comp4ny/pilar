import { formatDateLocal } from "@/lib/businessDays";

/** Domingo que fecha a semana corrente, em ISO. No próprio domingo, é hoje. */
export function fimDaSemana(agora: Date = new Date()): string {
  const fim = new Date(agora);
  fim.setDate(fim.getDate() + ((7 - fim.getDay()) % 7));
  return formatDateLocal(fim);
}
