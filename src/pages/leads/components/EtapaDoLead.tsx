import { ChevronDown } from "lucide-react";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Lead } from "@/hooks/useLeads";
import { statusDef, statusLabel } from "@/lib/status";
import type { LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";
import { etapaDoLead } from "@/pages/leads/lib/etapas";

/** A etapa do lead é o próprio botão que a troca: um toque abre as outras. */
export function EtapaDoLead({
  lead,
  etapas,
  canEdit,
  onMover,
}: {
  lead: Lead;
  etapas: LeadEtapa[];
  canEdit: boolean;
  onMover: (etapa: LeadEtapa) => void;
}) {
  const atual = etapaDoLead(lead, etapas);
  const outras = etapas.filter((e) => e.id !== atual?.id);
  const nome = atual?.nome ?? statusLabel("lead", lead.status);
  const situacao = <PontoStatus tom={statusDef("lead", lead.status).tone}>{nome}</PontoStatus>;
  if (!canEdit || outras.length === 0) return situacao;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Etapa: ${nome}. Mover para outra`}>
          {situacao}
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuLabel>Mover para</DropdownMenuLabel>
        {outras.map((e) => (
          <DropdownMenuItem key={e.id} onClick={() => onMover(e)}>
            {e.nome}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
