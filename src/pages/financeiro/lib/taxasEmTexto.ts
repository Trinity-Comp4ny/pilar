const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** {"1": 3.5, "2": 4.9, "7": 6} vira "à vista", "de 2x a 6x" e "7x ou mais". */
export function taxasEmTexto(taxas: Record<string, number>): { faixa: string; taxa: string }[] {
  const inicios = Object.keys(taxas)
    .map(Number)
    .sort((a, b) => a - b);
  return inicios.map((de, i) => {
    const ate = inicios[i + 1] ? inicios[i + 1] - 1 : null;
    const faixa =
      ate === null
        ? de === 1
          ? "em qualquer número de parcelas"
          : `${de}x ou mais`
        : ate === de
          ? de === 1
            ? "à vista"
            : `${de}x`
          : `de ${de}x a ${ate}x`;
    return { faixa, taxa: pct(taxas[String(de)]) };
  });
}
