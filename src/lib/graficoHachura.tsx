/**
 * Listras para a série de saída (despesa, a pagar) nos gráficos: verde e vermelho
 * se confundem em protanopia e deuteranopia. É função, não componente, porque o
 * recharts só repassa para o SVG filhos que são elementos nativos como `<defs>`.
 */
export function hachuraSaida(id: string) {
  return (
    <defs>
      <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="hsl(var(--chart-danger))" />
        <line x1="0" y1="0" x2="0" y2="6" stroke="hsl(var(--card))" strokeWidth="3" />
      </pattern>
    </defs>
  );
}
