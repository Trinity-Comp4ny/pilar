export const espacos = (t: string) => t.replace(/\s+/g, " ");

/** Acha o trecho no texto tolerando só espaço e quebra de linha, e devolve o pedaço exatamente como está lá. */
export function trechoLiteral(texto: string, trecho: string): string | null {
  const alvo = espacos(trecho).trim();
  if (alvo.length < 8) return null;
  const padrao = alvo
    .split(" ")
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const achado = texto.match(new RegExp(padrao, "i"))?.[0];
  return achado ? achado.slice(0, 600) : null;
}
