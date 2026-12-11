import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

/** Bloco com título da página do cliente. `acao` leva só o "+" de criar (ver Design System). */
export function Secao({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-ink">{titulo}</h2>
          {acao}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/** Indicador do topo das abas do cliente: título, valor leve e uma linha de contexto. */
export function Indicador({ titulo, valor, detalhe }: { titulo: string; valor: ReactNode; detalhe?: string }) {
  return (
    <Card className="min-w-0">
      <CardContent className="space-y-1 p-4 sm:p-5">
        <p className="truncate text-xs text-muted-foreground">{titulo}</p>
        <p className="truncate text-xl font-medium tabular-nums tracking-tight text-ink sm:text-2xl">{valor}</p>
        <p className="min-h-4 truncate text-xs text-muted-foreground">{detalhe ?? "\u00a0"}</p>
      </CardContent>
    </Card>
  );
}

/** Linha clicável de lista: sem divisória, com fundo no hover (padrão das listas da página do cliente). */
export const LINHA =
  "-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none";

/** Ícone em caixinha, usado nas linhas de projeto e no histórico. */
export function IconeCaixa({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
    >
      {children}
    </span>
  );
}
