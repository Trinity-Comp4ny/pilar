import { Check } from "lucide-react";
import { PilarEntrada } from "@/components/auth/PilarEntrada";
import { cn } from "@/lib/utils";

interface PainelPilarProps {
  titulo: string;
  texto: string;
  passo?: 1 | 2 | 3;
  /** Até três eventos que aparecem e somem em volta do pilar. Ilustração, sem dado real. */
  avisos?: string[];
  className?: string;
}

const POSICOES = ["left-0 top-[16%]", "right-0 top-[48%]", "left-[4%] bottom-[14%]"];

/** Metade direita das telas de entrada (só no desktop): o pilar e uma frase. */
export function PainelPilar({ titulo, texto, passo, avisos = [], className }: PainelPilarProps) {
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh flex-col items-center justify-center overflow-hidden bg-paper px-14 lg:flex",
        className
      )}
    >
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <div className="relative w-full max-w-[600px]">
          <PilarEntrada passo={passo} className="mx-auto w-full max-w-[520px]" />
          {avisos.slice(0, POSICOES.length).map((aviso, i) => (
            <div
              key={aviso}
              aria-hidden="true"
              className={cn(
                "pe-aviso absolute flex items-center gap-2.5 rounded-xl border border-border bg-surface-card py-2.5 pl-2.5 pr-4 text-sm font-medium text-ink shadow-popover",
                POSICOES[i]
              )}
              style={{ animationDelay: `${2.2 + i * 3}s` }}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand">
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
              {aviso}
            </div>
          ))}
        </div>
      </div>
      <div className="w-full pb-11">
        <p className="max-w-md text-balance text-[28px] font-medium leading-tight tracking-tight text-ink">{titulo}</p>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">{texto}</p>
      </div>
    </aside>
  );
}
