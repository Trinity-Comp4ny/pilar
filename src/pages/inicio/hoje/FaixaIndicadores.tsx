import { Link } from "react-router-dom";
import { useValoresOcultos } from "@/contexts/ValoresOcultosContext";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import type { PainelGestao } from "@/pages/inicio/hooks/usePainelGestao";
import { indicadoresDoMes } from "./indicadores";

const COR = { bom: "text-positive-strong", ruim: "text-danger-strong" } as const;

/** Os números do mês numa linha só. Cada um abre a tela de onde veio. */
export function FaixaIndicadores({ data }: { data: PainelGestao }) {
  const { can } = usePermissions();
  const { ocultos } = useValoresOcultos();
  const lista = indicadoresDoMes(data).filter((i) => can(i.modulo));
  if (lista.length === 0) return null;
  const dinheiro = (i: (typeof lista)[number], texto: string) =>
    ocultos && i.modulo === "financeiro" ? texto.replace(/R\$\s?[\d.,]+/g, "R$ ••••") : texto;

  return (
    <ul
      aria-label="Números do mês"
      className="grid grid-cols-2 overflow-hidden rounded-xl border border-border/60 bg-surface-card sm:grid-cols-3 lg:flex lg:divide-x lg:divide-border/60"
    >
      {lista.map((i) => (
        <li key={i.id} className="lg:flex-1">
          <Link
            to={i.para}
            className="block h-full px-4 py-3.5 hover:bg-muted/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
          >
            <span className="block text-xs text-muted-foreground">{i.rotulo}</span>
            <span className="mt-1 block text-xl font-medium tabular-nums tracking-tight text-foreground">
              {dinheiro(i, i.valor)}
            </span>
            {i.nota && (
              <span className={cn("mt-0.5 block text-xs", i.tom ? COR[i.tom] : "text-muted-foreground")}>
                {dinheiro(i, i.nota)}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
