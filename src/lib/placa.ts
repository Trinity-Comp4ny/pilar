// Situação da placa de obra, compartilhada entre projetos, obras e o mapa.
export const PLACA_STATUS = ["sem_placa", "nao_instalada", "instalada", "retirada"] as const;
export type PlacaStatus = (typeof PLACA_STATUS)[number];

export const PLACA_LABEL: Record<PlacaStatus, string> = {
  sem_placa: "Não haverá placa",
  nao_instalada: "Não instalada",
  instalada: "Instalada",
  retirada: "Retirada",
};

/** Normaliza o valor vindo do banco (texto livre ou nulo) para um estado conhecido; sem valor, não haverá placa. */
export function placaStatusDe(valor: string | null | undefined): PlacaStatus {
  return (PLACA_STATUS as readonly string[]).includes(valor ?? "") ? (valor as PlacaStatus) : "sem_placa";
}

/** Data de hoje (AAAA-MM-DD), gravada quando a placa muda de situação. */
export function dataDaPlaca(status: PlacaStatus, hoje = new Date()): string | null {
  return status === "nao_instalada" || status === "sem_placa" ? null : hoje.toISOString().slice(0, 10);
}
