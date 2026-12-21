import { PilarLoader } from "./PilarLoader";

interface PageLoaderProps {
  /** Texto do que está acontecendo (ex.: "Abrindo seu convite"). Sem ele, só a marca. */
  label?: string;
  /** "page" ocupa a área de conteúdo; "section" cabe num card ou painel. */
  size?: "page" | "section" | "inline";
  className?: string;
}

const MARCA = { page: 52, section: 38, inline: 26 } as const;
const PAD = { page: "min-h-[60dvh]", section: "py-10", inline: "py-4" } as const;

/**
 * Processo sem formato conhecido (ADR 0069): conferir, gerar, abrir um link. Página, aba,
 * lista e card que carregam dado usam `Esqueleto`. Anuncia a espera para leitor de tela.
 */
export function PageLoader({ label, size = "section", className = "" }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex w-full flex-col items-center justify-center gap-4 ${PAD[size]} ${className}`}
    >
      <PilarLoader size={MARCA[size]} />
      {label ? <p className="text-sm text-ink-muted">{label}</p> : <span className="sr-only">Carregando</span>}
    </div>
  );
}
