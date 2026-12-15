export const PASSOS = ["Cliente e obra", "Fluxo e escopo", "Valores e parcelas", "Revisar e enviar"] as const;

export type Passo = 1 | 2 | 3 | 4;

export function lerPasso(valor: string | null, padrao: Passo): Passo {
  const n = Number(valor);
  return n >= 1 && n <= 4 && Number.isInteger(n) ? (n as Passo) : padrao;
}
