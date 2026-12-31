import { AdicionarNaColuna } from "@/components/kanban/AdicionarNaColuna";
import { aceitaLeadNovo, acoesDaEtapa } from "@/pages/leads/lib/acoesDaEtapa";
import { KanbanColumn, KanbanColunas, KanbanDraggable } from "@/components/kanban/KanbanColumn";
import { KANBAN_BOARD_CLASS } from "@/components/kanban/kanbanLayout";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import type { Lead } from "@/hooks/useLeads";
import type { Proposta } from "@/hooks/usePropostas";
import type { LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";
import type { useEtapasDoFunil } from "@/pages/leads/hooks/useEtapasDoFunil";
import { valorNoFunil } from "@/pages/leads/lib/comercial";
import { corDaEtapaLead } from "@/pages/leads/lib/etapas";
import type { Situacao } from "@/pages/leads/lib/proximoPasso";
import { LeadKanbanCard } from "./LeadKanbanCard";
import { NovaEtapaInline } from "./NovaEtapaInline";

type Props = {
  etapas: LeadEtapa[];
  leadsDaEtapa: (etapaId: string) => Lead[];
  /** Colunas que a pessoa abriu ou fechou em relação ao padrão. */
  alternadas: Set<string>;
  onAlternar: (etapaId: string) => void;
  gestao: ReturnType<typeof useEtapasDoFunil>;
  canEdit: boolean;
  podeVerValor: boolean;
  leadNome: (lead: Lead) => string;
  proposta: (leadId: string) => Proposta | null;
  responsavelNome: (id?: string | null) => string | null;
  situacao: (lead: Lead) => Situacao | null;
  onAbrir: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  onDelete: (id: string) => void;
  onNovo: (etapaId: string) => void;
  /** Mesmo caminho do arraste: usado por "Mover para o topo/fim". */
  onSoltar: (leadId: string, etapaId: string, antesDe: string | null) => void;
};

/** Funil no desktop. Ganho e Perdido começam minimizadas; cada coluna soma o que tem. */
export function QuadroLeads({
  etapas,
  leadsDaEtapa,
  alternadas,
  onAlternar,
  gestao,
  canEdit,
  podeVerValor,
  leadNome,
  proposta,
  responsavelNome,
  situacao,
  onAbrir,
  onEdit,
  onDelete,
  onNovo,
  onSoltar,
}: Props) {
  const formatarValor = useMoneyMask();
  return (
    <div className={`hidden md:flex ${KANBAN_BOARD_CLASS}`}>
      <KanbanColunas>
        {etapas.map((etapa, idx) => {
          const items = leadsDaEtapa(etapa.id);
          const fechada = etapa.bucket === "Ganho" || etapa.bucket === "Perdido";
          return (
            <KanbanColumn
              key={etapa.id}
              id={etapa.id}
              title={etapa.nome}
              color={corDaEtapaLead(etapa.cor, etapa.bucket)}
              count={items.length}
              resumo={
                podeVerValor ? formatarValor(items.reduce((t, l) => t + valorNoFunil(l, proposta(l.id)), 0)) : undefined
              }
              collapsed={alternadas.has(etapa.id) !== fechada}
              onCollapse={() => onAlternar(etapa.id)}
              posicao={canEdit ? idx : undefined}
              footer={
                canEdit && aceitaLeadNovo(etapa) ? (
                  <AdicionarNaColuna rotulo="Adicionar lead" coluna={etapa.nome} onClick={() => onNovo(etapa.id)} />
                ) : undefined
              }
              actions={canEdit ? acoesDaEtapa(etapa, idx, etapas.length, gestao) : undefined}
            >
              {items.map((lead, index) => (
                <KanbanDraggable
                  key={lead.id}
                  id={lead.id}
                  index={index}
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
                  {(isDragging) => (
                    <LeadKanbanCard
                      lead={lead}
                      leadNome={leadNome}
                      onClick={() => onAbrir(lead)}
                      canEdit={canEdit}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      dragging={isDragging}
                      proposta={proposta(lead.id)}
                      responsavelNome={responsavelNome(lead.responsavel_id)}
                      situacao={situacao(lead)}
                    />
                  )}
                </KanbanDraggable>
              ))}
            </KanbanColumn>
          );
        })}
      </KanbanColunas>

      {canEdit && <NovaEtapaInline busy={gestao.criando} onCreate={gestao.criarEtapa} />}
    </div>
  );
}
