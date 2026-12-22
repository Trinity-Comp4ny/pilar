import type { StatusTone } from "@/lib/status";

/** O que projeto e obra compartilham sobre apontamentos (SPEC 186 e 192). */
export type Prioridade = "critica" | "alta" | "media" | "baixa";

export const PRIORIDADES: { value: Prioridade; label: string; tom: StatusTone }[] = [
  { value: "critica", label: "Crítica", tom: "danger" },
  { value: "alta", label: "Alta", tom: "attention" },
  { value: "media", label: "Média", tom: "info" },
  { value: "baixa", label: "Baixa", tom: "neutral" },
];
export const codigo = (numero: number) => `AP-${String(numero).padStart(3, "0")}`;
