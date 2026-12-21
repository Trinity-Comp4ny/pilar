import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KanbanColumn, KanbanDraggable } from "@/components/kanban/KanbanColumn";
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
  onNovo: () => void;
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
}: Props) {
  const formatarValor = useMoneyMask();
  return (
    <div className={`hidden md:flex ${KANBAN_BOARD_CLASS}`}>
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
            footer={
              idx === 0 && canEdit ? (
                <Button variant="ghost" size="sm" onClick={onNovo}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Adicionar lead
                </Button>
              ) : undefined
            }
            actions={
              canEdit
                ? {
                    primeira: idx === 0,
                    ultima: idx >= etapas.length - 1,
                    onEditar: () =>
                      gestao.setEditandoEtapa({
                        id: etapa.id,
                        nome: etapa.nome,
                        cor: corDaEtapaLead(etapa.cor, etapa.bucket),
                      }),
                    onMover: (dir) => gestao.reordenarEtapa(etapa.id, dir),
                    onExcluir: () => gestao.pedirExcluirEtapa(etapa),
                  }
                : undefined
            }
          >
            {items.map((lead, index) => (
              <KanbanDraggable key={lead.id} id={lead.id} index={index}>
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

      {canEdit && <NovaEtapaInline busy={gestao.criando} onCreate={gestao.criarEtapa} />}
    </div>
  );
}
