import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { NavIcon } from "@/lib/navIcon";

interface ItemTrilhoProps {
  icon: NavIcon;
  /** Nome curto, na dica ao passar o mouse. */
  rotulo: string;
  /** Nome para leitor de tela quando diz mais que o rótulo (ex.: "Agentes, 3 pendências"). */
  nome?: string;
  ativo: boolean;
  /** Contador ou ponto no canto do ícone. */
  aviso?: ReactNode;
  to?: string;
  onClick?: () => void;
}

/** Botão do trilho de módulos: só o ícone; o nome vai na dica e no nome acessível. */
export function ItemTrilho({ icon: Icon, rotulo, nome, ativo, aviso, to, onClick }: ItemTrilhoProps) {
  const comum = {
    onClick,
    "aria-label": nome ?? rotulo,
    "aria-current": ativo ? ("page" as const) : undefined,
    "data-ativo": ativo,
    className: cn(
      "relative grid h-10 w-10 shrink-0 place-items-center rounded-control transition-[background-color,color,scale] duration-200 ease-toque active:scale-90 motion-reduce:active:scale-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
      ativo ? "bg-brand text-ink" : "text-ink-soft hover:bg-black/5 hover:text-ink"
    ),
  };
  const miolo = (
    <>
      <Icon size={20} aria-hidden />
      {aviso}
    </>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {to ? (
          <NavLink to={to} {...comum}>
            {miolo}
          </NavLink>
        ) : (
          <button type="button" {...comum}>
            {miolo}
          </button>
        )}
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10} className="text-xs">
        {rotulo}
      </TooltipContent>
    </Tooltip>
  );
}

/** Ponto de "tem coisa nova", no canto do ícone. */
export function PontoAviso() {
  return <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-ink ring-2 ring-surface-rail" />;
}

export function ContadorAviso({ total }: { total: number }) {
  return (
    <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-ink px-1 text-center text-xs font-medium leading-4 text-white tabular-nums ring-2 ring-surface-rail">
      {total}
    </span>
  );
}
