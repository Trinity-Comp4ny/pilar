import { Calculator } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import type { EstimativaLigada } from "../hooks/useEstimativasDaProposta";

interface Props {
  estimativas: EstimativaLigada[];
  /** Ausente quando a pessoa não pode estimar ou a negociação já acabou. */
  onEstimar?: () => void;
}

/** A estimativa de obra ligada à proposta: mostra a que já existe ou convida a fazer a primeira. */
export function EstimativaDaProposta({ estimativas, onEstimar }: Props) {
  const formatCurrency = useMoneyMask();
  if (estimativas.length === 0) {
    if (!onEstimar) return null;
    return (
      <div className="space-y-2 rounded-lg border border-brand/40 bg-brand/10 p-3">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Calculator className="h-4 w-4" aria-hidden="true" /> Estimar a obra
        </p>
        <p className="text-xs text-muted-foreground">
          Leve ao cliente uma faixa de custo e um prazo, com fonte de preço. A estimativa fica ligada a esta proposta.
        </p>
        <Button size="sm" variant="outline" onClick={onEstimar}>
          Estimar obra
        </Button>
      </div>
    );
  }
  return (
    <section className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Calculator className="h-4 w-4" aria-hidden="true" /> Estimativa da obra
        </h3>
        {onEstimar && (
          <Button size="sm" variant="ghost" onClick={onEstimar}>
            Fazer outra
          </Button>
        )}
      </div>
      <ul className="divide-y divide-border">
        {estimativas.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2 last:pb-0">
            <span className="min-w-0 text-sm">
              <span className="block truncate text-ink">{e.nome}</span>
              <span className="block text-xs tabular-nums text-ink-soft">
                {e.faixa
                  ? `De ${formatCurrency(e.faixa.minimo)} a ${formatCurrency(e.faixa.maximo)}`
                  : "Abra para ver o valor"}
              </span>
            </span>
            <Button asChild size="sm" variant="outline">
              <Link to={e.rota} aria-label={`Abrir ${e.nome}`}>
                Abrir
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
