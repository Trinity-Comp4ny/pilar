import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type Props = { titulo: string; contagem?: number; ver?: { rotulo: string; para: string }; children: ReactNode };

/** Bloco da aba Hoje: título, atalho para a tela de origem e uma lista. */
export function Bloco({ titulo, contagem, ver, children }: Props) {
  return (
    <section aria-label={titulo} className="rounded-xl border border-border/60 bg-surface-card">
      <header className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-3.5">
        <h2 className="text-sm font-semibold text-foreground">
          {titulo}
          {!!contagem && <span className="ml-2 font-normal tabular-nums text-muted-foreground">{contagem}</span>}
        </h2>
        {ver && (
          <Link to={ver.para} className="shrink-0 text-xs text-muted-foreground hover:text-foreground hover:underline">
            {ver.rotulo}
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

export const LISTA = "divide-y divide-border/60";
export const LINHA =
  "flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand";

export function Nada({ children }: { children: string }) {
  return <p className="px-4 pb-4 pt-1 text-sm text-muted-foreground">{children}</p>;
}
