export type EntradaEsqueci = { produto: "campo" | "portal"; email: string };

/** Corpo do pedido de "Esqueci a senha". Devolve null quando não dá para atender. */
export function lerEntrada(corpo: unknown): EntradaEsqueci | null {
  if (!corpo || typeof corpo !== "object") return null;
  const { produto, email } = corpo as Record<string, unknown>;
  if (produto !== "campo" && produto !== "portal") return null;
  if (typeof email !== "string") return null;
  const limpo = email.trim().toLowerCase();
  if (limpo.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) return null;
  return { produto, email: limpo };
}
