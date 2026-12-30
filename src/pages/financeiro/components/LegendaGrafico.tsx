import { cn } from "@/lib/utils";

/** A mesma listra de `hachuraSaida`, para o que é desenhado em HTML. */
export const SAIDA_HACHURADA =
  "repeating-linear-gradient(135deg, hsl(var(--chart-danger)) 0 3px, hsl(var(--card)) 3px 5px)";

/** Legenda dos gráficos de entrada e saída. A saída é listrada: não depende de ver verde e vermelho. */
export function LegendaGrafico({
  entrada,
  saida,
  linha,
  className,
}: {
  entrada: string;
  saida: string;
  linha?: string;
  className?: string;
}) {
  return (
    <ul aria-hidden="true" className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      <li className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "hsl(var(--chart-success))" }} />
        {entrada}
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SAIDA_HACHURADA }} />
        {saida}
      </li>
      {linha && (
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-foreground" />
          {linha}
        </li>
      )}
    </ul>
  );
}
