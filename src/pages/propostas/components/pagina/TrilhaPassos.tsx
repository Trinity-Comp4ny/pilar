import { Check } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { PASSOS, type Passo } from "../../lib/passos";

/** Onde a pessoa está no preenchimento. Trocar de passo só navega: não salva nem muda status. */
export function TrilhaPassos({ passo, onIr }: { passo: Passo; onIr: (p: Passo) => void }) {
  return (
    <Card className="rounded-xl p-2 shadow-none lg:p-3">
      <nav aria-label="Passos da proposta" className="flex gap-1 lg:flex-col">
        {PASSOS.map((rotulo, i) => {
          const n = (i + 1) as Passo;
          const atual = n === passo;
          return (
            <button
              key={rotulo}
              type="button"
              aria-current={atual ? "step" : undefined}
              onClick={() => onIr(n)}
              className={cn(
                "flex min-w-0 items-center gap-2.5 rounded-lg p-1 text-left text-xs lg:flex-none",
                atual ? "flex-1 font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-medium",
                  atual && "bg-foreground text-background",
                  !atual && n < passo && "bg-brand/30 text-foreground",
                  !atual && n > passo && "bg-muted"
                )}
              >
                {n < passo ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : n}
              </span>
              {/* No celular só o passo atual mostra o nome. */}
              <span className={cn("truncate", !atual && "max-lg:sr-only")}>{rotulo}</span>
            </button>
          );
        })}
      </nav>
    </Card>
  );
}
