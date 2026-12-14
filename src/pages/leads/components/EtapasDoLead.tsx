import { useEffect, useRef } from "react";
import type { LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";
import { cn } from "@/lib/utils";

type Props = {
  etapas: LeadEtapa[];
  atualId?: string;
  canEdit: boolean;
  onMover: (etapa: LeadEtapa) => void;
};

/** Onde o lead está no funil; clicar numa etapa move o lead para ela. */
export function EtapasDoLead({ etapas, atualId, canEdit, onMover }: Props) {
  const trilha = etapas.filter((e) => e.bucket !== "Perdido" || e.id === atualId);
  const atual = trilha.findIndex((e) => e.id === atualId);
  const lista = useRef<HTMLOListElement>(null);
  // Na tela estreita a trilha rola: a etapa atual precisa estar à vista.
  useEffect(() => {
    const ol = lista.current;
    const item = ol?.querySelector<HTMLElement>('[aria-current="step"]')?.parentElement;
    if (ol && item) ol.scrollLeft = item.offsetLeft - ol.offsetLeft - (ol.clientWidth - item.clientWidth) / 2;
  }, [atualId, trilha.length]);
  return (
    <ol ref={lista} aria-label="Etapas do funil" className="flex gap-1 overflow-x-auto pb-1">
      {trilha.map((etapa, i) => (
        <li key={etapa.id} className="min-w-28 flex-1">
          <button
            type="button"
            disabled={!canEdit || i === atual}
            aria-current={i === atual ? "step" : undefined}
            onClick={() => onMover(etapa)}
            className={cn(
              "h-9 w-full truncate rounded-md px-3 text-sm transition-colors",
              i === atual
                ? "bg-foreground font-medium text-background"
                : i < atual
                  ? "bg-brand/20 text-foreground enabled:hover:bg-brand/30"
                  : "bg-muted text-muted-foreground enabled:hover:bg-muted/70"
            )}
          >
            {etapa.nome}
          </button>
        </li>
      ))}
    </ol>
  );
}
