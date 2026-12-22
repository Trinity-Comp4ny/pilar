import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterPopover } from "./FilterBar";
import { filterTriggerClass } from "./filterStyles";

export interface FiltroAgrupado {
  id: string;
  /** O filtro em si (`FilterSelect`, `MultiSelectFilter`, `FiltroPeriodo`). */
  controle: ReactNode;
  /** O que está filtrando agora ("Origem: Site"). Vazio quando o filtro não está em uso. */
  ativo?: string | null | false;
  onLimpar: () => void;
}

interface Props {
  filtros: FiltroAgrupado[];
  /** Limpa só os filtros deste grupo. */
  onLimparTudo: () => void;
  /** Quantas linhas a lista mostra agora. */
  resultados?: number;
}

/**
 * Um botão "Filtros" no lugar de uma fileira deles; na barra ficam só os que estão em uso,
 * cada um com o próprio "x".
 */
export function FiltrosAgrupados({ filtros, onLimparTudo, resultados }: Props) {
  const emUso = filtros.filter((f) => f.ativo);
  return (
    <>
      <FilterPopover count={emUso.length} onClear={onLimparTudo} align="start" resultados={resultados}>
        <div className="flex flex-col gap-2 p-4 [&_button]:w-full [&_button]:max-w-none [&_button]:justify-start [&_button>span.truncate]:flex-1 [&_button>span.truncate]:text-left">
          {filtros.map((f) => (
            <div key={f.id}>{f.controle}</div>
          ))}
        </div>
      </FilterPopover>
      {emUso.map((f) => (
        <Button
          key={f.id}
          variant="outline"
          onClick={f.onLimpar}
          aria-label={`Tirar filtro ${f.ativo}`}
          className={filterTriggerClass(true)}
        >
          <span className="truncate">{f.ativo}</span>
          <X className="h-3 w-3 shrink-0" aria-hidden />
        </Button>
      ))}
    </>
  );
}
