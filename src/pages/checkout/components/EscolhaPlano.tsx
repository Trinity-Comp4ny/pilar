import { Check } from "lucide-react";
import { CycleToggle, type BillingCycle } from "@/components/CycleToggle";
import { calculateYearlySavingPct, capacidadeDoPlano, type Plan } from "@/hooks/usePlans";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TituloEtapa } from "./TituloEtapa";

interface EscolhaPlanoProps {
  plans: Plan[];
  slug: string;
  cycle: BillingCycle;
  onChange: (slug: string, cycle: BillingCycle) => void;
}

/** Passo 1 do checkout: trocar de plano ou de ciclo sem sair da tela. */
export function EscolhaPlano({ plans, slug, cycle, onChange }: EscolhaPlanoProps) {
  const atual = plans.find((p) => p.slug === slug);
  const economia = atual ? calculateYearlySavingPct(atual) : null;

  return (
    <section id="plano" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TituloEtapa numero={1}>Plano</TituloEtapa>
        <CycleToggle value={cycle} onChange={(novo) => onChange(slug, novo)} yearlySavingPct={economia ?? undefined} />
      </div>
      <div role="radiogroup" aria-label="Plano" className="grid gap-3 sm:grid-cols-3">
        {plans.map((p) => {
          const escolhido = p.slug === slug;
          const valor = cycle === "yearly" ? (p.preco_anual ?? p.preco_mensal * 12) : p.preco_mensal;
          return (
            <button
              key={p.slug}
              type="button"
              role="radio"
              aria-checked={escolhido}
              onClick={() => onChange(p.slug, cycle)}
              className={cn(
                "flex flex-col rounded-2xl border p-4 text-left transition-colors",
                escolhido ? "border-ink bg-brand-soft" : "border-border hover:border-ink/30"
              )}
            >
              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                {p.nome}
                {escolhido && <Check aria-hidden="true" className="h-4 w-4" />}
              </span>
              <span className="mt-2 text-xl font-semibold tracking-tight text-ink">
                {formatCurrency(valor)}
                <span className="text-xs font-normal text-muted-foreground">
                  {cycle === "yearly" ? " /ano" : " /mês"}
                </span>
              </span>
              <span className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                {capacidadeDoPlano(p).map((linha) => (
                  <span key={linha} className="block">
                    {linha}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
