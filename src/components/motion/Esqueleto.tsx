import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type FormaEsqueleto = "lista" | "tabela" | "cards" | "quadro" | "painel" | "detalhe" | "formulario" | "texto";

const vezes = (n: number, render: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => render(i));

// Larguras variadas, mas fixas: texto de verdade não tem a mesma largura em toda linha.
const LARGURA = ["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-5/12"];
const largura = (i: number) => LARGURA[i % LARGURA.length];

const Indicadores = () => (
  <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
    {vezes(4, (i) => (
      <div key={i} className="space-y-3 rounded-2xl border bg-card p-4">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-5 w-28" />
      </div>
    ))}
  </div>
);

const Linhas = ({ linhas }: { linhas: number }) => (
  <div className="divide-y rounded-2xl border bg-card">
    {vezes(linhas, (i) => (
      <div key={i} className="flex items-center gap-3 px-4 py-3.5">
        <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className={cn("h-3.5", largura(i))} />
          <Skeleton className="h-3 w-1/4" />
        </div>
        <Skeleton className="h-5 w-16 shrink-0 rounded-full" />
      </div>
    ))}
  </div>
);

const Tabela = ({ linhas }: { linhas: number }) => (
  <div className="divide-y rounded-2xl border bg-card">
    {vezes(linhas + 1, (i) => (
      <div key={i} className="grid grid-cols-[2fr_1fr] items-center gap-6 px-4 py-3.5 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <Skeleton className={cn("h-3.5", i === 0 ? "w-16" : largura(i))} />
        <Skeleton className={cn("h-3.5", i === 0 ? "w-12" : "w-20")} />
        <Skeleton className={cn("h-3.5 max-md:hidden", i === 0 ? "w-14" : "w-24")} />
        <Skeleton className={cn("h-3.5 max-md:hidden", i === 0 ? "w-10" : "w-16")} />
      </div>
    ))}
  </div>
);

const Cards = ({ linhas }: { linhas: number }) => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
    {vezes(linhas, (i) => (
      <div key={i} className="space-y-4 rounded-2xl border bg-card p-4">
        <Skeleton className={cn("h-4", largura(i))} />
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="flex justify-between">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-12" />
        </div>
      </div>
    ))}
  </div>
);

const Quadro = () => (
  <div className="flex gap-4 overflow-hidden">
    {vezes(5, (i) => (
      <div key={i} className={cn("w-full shrink-0 space-y-2 md:w-72", i > 0 && "max-md:hidden")}>
        <Skeleton className="mb-3 h-3 w-24" />
        {vezes(3 - (i % 2), (j) => (
          <Skeleton key={j} className="h-24 rounded-xl" />
        ))}
      </div>
    ))}
  </div>
);

const Formulario = () => (
  <div className="max-w-2xl space-y-5">
    {vezes(4, (i) => (
      <div key={i} className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    ))}
  </div>
);

const Texto = ({ linhas }: { linhas: number }) => (
  <div className="space-y-3">
    {vezes(linhas, (i) => (
      <Skeleton key={i} className={cn("h-3.5", i === linhas - 1 ? "w-2/5" : i % 2 ? "w-11/12" : "w-full")} />
    ))}
  </div>
);

function Corpo({ forma, linhas }: { forma: FormaEsqueleto; linhas: number }) {
  switch (forma) {
    case "tabela":
      return <Tabela linhas={linhas} />;
    case "cards":
      return <Cards linhas={linhas} />;
    case "quadro":
      return <Quadro />;
    case "formulario":
      return <Formulario />;
    case "texto":
      return <Texto linhas={linhas} />;
    case "painel":
    case "detalhe":
      return (
        <div className="space-y-6">
          <Indicadores />
          {forma === "detalhe" ? <Linhas linhas={linhas} /> : <Cards linhas={3} />}
        </div>
      );
    default:
      return <Linhas linhas={linhas} />;
  }
}

interface EsqueletoProps {
  /** O desenho do que está vindo: use o mais parecido com o conteúdo final. */
  forma?: FormaEsqueleto;
  /** Quantas linhas ou cards (lista, tabela, cards, detalhe, texto). */
  linhas?: number;
  /** O que está carregando, para leitor de tela. Não aparece na tela. */
  label?: string;
  className?: string;
}

/**
 * Carregamento de página, aba, lista ou card (ADR 0069): o desenho do conteúdo que está
 * vindo, no lugar onde ele vai entrar. Entra com um atraso curto, então carga rápida não
 * pisca. `PageLoader` fica só para processo sem formato conhecido.
 */
export function Esqueleto({ forma = "lista", linhas = 6, label = "Carregando", className }: EsqueletoProps) {
  return (
    <div role="status" data-esqueleto={forma} className={cn("esqueleto-entra w-full", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        <Corpo forma={forma} linhas={linhas} />
      </div>
    </div>
  );
}
