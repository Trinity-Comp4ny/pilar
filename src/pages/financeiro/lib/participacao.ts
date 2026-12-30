// Participação de cada parte no total, para as roscas e listas da Visão Geral.

/** Cor de tudo o que foi somado em "Outras". */
export const COR_OUTRAS = "hsl(var(--c-gray-300))";

/** "36%"; fatia que existe mas não chega a 1% vira "<1%", nunca "0%". */
export function participacao(valor: number, total: number): string {
  if (total <= 0 || valor <= 0) return "0%";
  const pct = (valor / total) * 100;
  return pct < 1 ? "<1%" : `${Math.round(pct)}%`;
}

export interface Parte {
  name: string;
  value: number;
  color: string;
}

/** Mantém as maiores e soma o resto numa só. Uma que sobra sozinha fica com o próprio nome. */
export function juntarMenores(
  partes: Parte[],
  manter: number,
  nomeDoResto: (qtd: number) => string = (n) => `Outras (${n})`
): Parte[] {
  const ordenadas = [...partes].sort((a, b) => b.value - a.value);
  if (ordenadas.length <= manter + 1) return ordenadas;
  const resto = ordenadas.slice(manter);
  return [
    ...ordenadas.slice(0, manter),
    { name: nomeDoResto(resto.length), value: resto.reduce((s, p) => s + p.value, 0), color: COR_OUTRAS },
  ];
}
