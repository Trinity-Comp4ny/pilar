import type { StatusTone } from "./status";
import { dataLocalIso } from "./registrosObra";

/** O que é preciso fotografar antes de sumir atrás do reboco, do forro ou do piso (SPEC 195). */
export interface PedidoDeFoto {
  id: string;
  o_que: string;
  onde: string | null;
  mostrar: string | null;
  fecha_em: string | null;
  fotos_minimas: number;
  /** Fotos já recebidas no pedido. */
  fotos: number;
}

const DIA_MS = 86_400_000;

function diasAte(iso: string, hoje: string): number {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / DIA_MS);
}

/** "fecha amanhã", "fecha em 4 dias", "fechava ontem". Sem data combinada, não diz nada. */
export function quandoFecha(fechaEm: string | null, hoje = dataLocalIso()): string | null {
  if (!fechaEm) return null;
  const d = diasAte(fechaEm, hoje);
  if (d === 0) return "fecha hoje";
  if (d === 1) return "fecha amanhã";
  if (d === -1) return "fechava ontem";
  return d > 0 ? `fecha em ${d} dias` : `fechava há ${-d} dias`;
}

/** Falta foto e fecha hoje, amanhã ou já passou: é agora ou nunca mais. */
export function situacaoDoPedido(
  p: Pick<PedidoDeFoto, "fotos" | "fotos_minimas" | "fecha_em">,
  hoje = dataLocalIso()
): { completo: boolean; tom: StatusTone; rotulo: string } {
  const completo = p.fotos >= p.fotos_minimas;
  const fotos = (n: number) => `${n} ${n === 1 ? "foto" : "fotos"}`;
  if (completo) return { completo, tom: "positive", rotulo: fotos(p.fotos) };
  const rotulo = `${p.fotos} de ${fotos(p.fotos_minimas)}`;
  const urgente = p.fecha_em !== null && diasAte(p.fecha_em, hoje) <= 1;
  return { completo, tom: urgente ? "danger" : "warning", rotulo };
}
