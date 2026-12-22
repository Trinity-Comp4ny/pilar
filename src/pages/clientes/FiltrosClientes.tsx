import { cn } from "@/lib/utils";
import { FilterPopover } from "@/components/filters/FilterBar";
import type { FiltroTriplo } from "@/hooks/useClientes";

interface FiltrosClientesValor {
  tipo: string;
  origem: string;
  projeto: FiltroTriplo;
  portal: FiltroTriplo;
}

interface Props {
  valor: FiltrosClientesValor;
  origens: string[];
  onChange: (proximo: FiltrosClientesValor) => void;
  resultados?: number;
}

function Secao({
  titulo,
  opcoes,
  atual,
  onEscolher,
}: {
  titulo: string;
  opcoes: { value: string; label: string }[];
  atual: string;
  onEscolher: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={titulo} className="space-y-2 border-b px-4 py-3 last:border-b-0">
      <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={atual === o.value}
            onClick={() => onEscolher(o.value)}
            className={cn(
              "rounded-control border px-3 py-1.5 text-sm transition-colors",
              atual === o.value
                ? "border-ink bg-brand-soft text-ink"
                : "border-border text-ink-soft hover:border-ink/30"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const TODOS = { value: "all", label: "Todos" };

/** Um botão "Filtros" no lugar de quatro seletores sempre abertos. */
export function FiltrosClientes({ valor, origens, onChange, resultados }: Props) {
  const ativos =
    (valor.tipo !== "all" ? 1 : 0) +
    (valor.origem !== "all" ? 1 : 0) +
    (valor.projeto !== "all" ? 1 : 0) +
    (valor.portal !== "all" ? 1 : 0);

  return (
    <FilterPopover
      count={ativos}
      resultados={resultados}
      onClear={() => onChange({ tipo: "all", origem: "all", projeto: "all", portal: "all" })}
    >
      <Secao
        titulo="Tipo"
        atual={valor.tipo}
        onEscolher={(tipo) => onChange({ ...valor, tipo })}
        opcoes={[TODOS, { value: "PF", label: "Pessoa física" }, { value: "PJ", label: "Empresa" }]}
      />
      {origens.length > 0 && (
        <Secao
          titulo="Origem"
          atual={valor.origem}
          onEscolher={(origem) => onChange({ ...valor, origem })}
          opcoes={[TODOS, ...origens.map((o) => ({ value: o, label: o }))]}
        />
      )}
      <Secao
        titulo="Projeto"
        atual={valor.projeto}
        onEscolher={(projeto) => onChange({ ...valor, projeto: projeto as FiltroTriplo })}
        opcoes={[TODOS, { value: "com", label: "Com projeto" }, { value: "sem", label: "Sem projeto" }]}
      />
      <Secao
        titulo="Portal"
        atual={valor.portal}
        onEscolher={(portal) => onChange({ ...valor, portal: portal as FiltroTriplo })}
        opcoes={[TODOS, { value: "com", label: "Com portal" }, { value: "sem", label: "Sem portal" }]}
      />
    </FilterPopover>
  );
}
