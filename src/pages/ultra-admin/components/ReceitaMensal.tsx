import { useValoresOcultos } from "@/contexts/ValoresOcultosContext";
import { formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MesReceita } from "../painelLib";

/** Altura da barra do maior mês, em px. */
const ALTURA = 96;

/** Receita no fim de cada mês. Mês sem retrato mostra "-" e diz por quê: nunca zero inventado. */
export function ReceitaMensal({ meses }: { meses: MesReceita[] }) {
  const { ocultos } = useValoresOcultos();
  const maior = Math.max(1, ...meses.map((m) => m.valor ?? 0));
  const falta = meses.some((m) => m.valor === null);

  return (
    <div className="flex flex-1 flex-col justify-end px-4 pt-2">
      <ol className="flex items-end gap-3">
        {meses.map((m, i) => {
          const atual = i === meses.length - 1;
          return (
            <li key={m.mes} className="flex min-w-0 flex-1 flex-col gap-1.5 text-center text-xs">
              <span className={cn("tabular-nums", atual ? "font-medium text-ink" : "text-ink-muted")}>
                {m.valor === null ? "-" : ocultos ? "••" : formatDecimal(m.valor / 1000, 1)}
              </span>
              <span
                aria-hidden
                className={cn("rounded-t-sm", atual ? "bg-brand" : "bg-brand/35")}
                style={{ height: ((m.valor ?? 0) / maior) * ALTURA }}
              />
              <span className="text-ink-muted">{m.rotulo}</span>
            </li>
          );
        })}
      </ol>
      {falta && (
        <p className="mt-2 text-xs text-ink-muted">Mês com traço: o agente Receita não registrou o valor na época.</p>
      )}
    </div>
  );
}
