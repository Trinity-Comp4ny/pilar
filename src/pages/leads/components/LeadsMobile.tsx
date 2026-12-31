import { AdicionarNaColuna } from "@/components/kanban/AdicionarNaColuna";
import { aceitaLeadNovo, acoesDaEtapa } from "@/pages/leads/lib/acoesDaEtapa";
import type { useEtapasDoFunil } from "@/pages/leads/hooks/useEtapasDoFunil";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import type { Lead } from "@/hooks/useLeads";
import type { Proposta } from "@/hooks/usePropostas";
import type { LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";
import { valorNoFunil } from "@/pages/leads/lib/comercial";
import { corDaEtapaLead } from "@/pages/leads/lib/etapas";
import type { Situacao } from "@/pages/leads/lib/proximoPasso";
import { KanbanCardToque, KanbanMobile } from "@/components/kanban/KanbanMobile";
import { LeadKanbanCard } from "./LeadKanbanCard";

type Props = {
  etapas: LeadEtapa[];
  leadsDaEtapa: (etapaId: string) => Lead[];
  leadNome: (lead: Lead) => string;
  canEdit: boolean;
  gestao: ReturnType<typeof useEtapasDoFunil>;
  onNovo: (etapaId: string) => void;
  podeVerValor: boolean;
  proposta: (leadId: string) => Proposta | null;
  responsavelNome: (id?: string | null) => string | null;
  situacao: (lead: Lead) => Situacao | null;
  onAbrir: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  onDelete: (id: string) => void;
  onMover: (leadId: string, etapa: LeadEtapa) => void;
  onSoltar: (leadId: string, etapaId: string, antesDe: string | null) => void;
};

/** Funil no celular: colunas lado a lado, passando com o dedo, com "Mover para" no menu do card. */
export function LeadsMobile({
  etapas,
  leadsDaEtapa,
  leadNome,
  canEdit,
  gestao,
  onNovo,
  podeVerValor,
  proposta,
  responsavelNome,
  situacao,
  onAbrir,
  onEdit,
  onDelete,
  onMover,
  onSoltar,
}: Props) {
  const formatarValor = useMoneyMask();
  const colunas = etapas.map((etapa, idx) => {
    const items = leadsDaEtapa(etapa.id);
    return {
      id: etapa.id,
      titulo: etapa.nome,
      cor: corDaEtapaLead(etapa.cor, etapa.bucket),
      quantidade: items.length,
      resumo: podeVerValor ? formatarValor(items.reduce((t, l) => t + valorNoFunil(l, proposta(l.id)), 0)) : undefined,
      acoes: canEdit ? acoesDaEtapa(etapa, idx, etapas.length, gestao) : undefined,
      rodape:
        canEdit && aceitaLeadNovo(etapa) ? (
          <AdicionarNaColuna rotulo="Adicionar lead" coluna={etapa.nome} onClick={() => onNovo(etapa.id)} />
        ) : undefined,
      children: items.map((lead) => (
        <KanbanCardToque
          key={lead.id}
          id={lead.id}
          onExtremo={
            canEdit && items.length > 1
              ? (onde) =>
                  onSoltar(
                    lead.id,
                    etapa.id,
                    onde === "topo" ? (items.find((l) => l.id !== lead.id)?.id ?? null) : null
                  )
              : undefined
          }
        >
          <LeadKanbanCard
            lead={lead}
            leadNome={leadNome}
            onClick={() => onAbrir(lead)}
            canEdit={canEdit}
            onEdit={onEdit}
            onDelete={onDelete}
            etapas={etapas}
            onMoveEtapa={onMover}
            proposta={proposta(lead.id)}
            responsavelNome={responsavelNome(lead.responsavel_id)}
            situacao={situacao(lead)}
          />
        </KanbanCardToque>
      )),
    };
  });

  return <KanbanMobile colunas={colunas} ariaLabel="Funil de leads" onMover={canEdit ? onSoltar : undefined} />;
}
