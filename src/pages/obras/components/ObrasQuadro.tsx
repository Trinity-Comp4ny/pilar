import { DragDropContext, type DropResult } from "@hello-pangea/dnd";
import { KANBAN_BOARD_CLASS } from "@/components/kanban/kanbanLayout";
import { KanbanCardToque, KanbanMobile } from "@/components/kanban/KanbanMobile";
import { useIsMobile } from "@/hooks/use-mobile";
import { KanbanColumn, KanbanDraggable } from "@/components/kanban/KanbanColumn";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import type { ResumoCusto } from "@/pages/obras/lib/semaforoCusto";
import { ObraCard, STATUS_OBRA } from "./ObraCard";

const COR_COLUNA: Record<string, string> = {
  planejada: "hsl(var(--status-planning))",
  em_andamento: "hsl(var(--status-progress))",
  paralisada: "hsl(var(--status-paused))",
  concluida: "hsl(var(--status-done))",
};

/** Quadro de obras por status, igual ao de Projetos: arrastar o card muda o status. */
export function ObrasQuadro({
  obras,
  podeEditar,
  onMudarStatus,
  custos,
  pendencias,
}: {
  obras: ObraResumo[];
  podeEditar: boolean;
  onMudarStatus: (obra: ObraResumo, status: string) => void;
  custos?: ReadonlyMap<string, ResumoCusto>;
  pendencias?: ReadonlyMap<string, number>;
}) {
  const isMobile = useIsMobile();
  const mudar = (id: string, status: string) => {
    const obra = obras.find((o) => o.id === id);
    if (obra) onMudarStatus(obra, status);
  };
  const onDragEnd = (r: DropResult) => {
    if (!r.destination || r.destination.droppableId === r.source.droppableId) return;
    mudar(r.draggableId, r.destination.droppableId);
  };

  if (isMobile) {
    return (
      <KanbanMobile
        ariaLabel="Quadro de obras"
        onMover={podeEditar ? mudar : undefined}
        colunas={STATUS_OBRA.map((col) => {
          const doStatus = obras.filter((o) => o.status === col.status);
          return {
            id: col.status,
            titulo: col.titulo,
            cor: COR_COLUNA[col.status],
            quantidade: doStatus.length,
            children: doStatus.map((obra) => (
              <KanbanCardToque key={obra.id} id={obra.id}>
                <ObraCard
                  obra={obra}
                  canEdit={podeEditar}
                  onMoveStatus={onMudarStatus}
                  custo={custos?.get(obra.id)}
                  pendencias={pendencias?.get(obra.id)}
                />
              </KanbanCardToque>
            )),
          };
        })}
      />
    );
  }

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className={KANBAN_BOARD_CLASS}>
        {STATUS_OBRA.map((col) => {
          const doStatus = obras.filter((o) => o.status === col.status);
          return (
            <KanbanColumn
              key={col.status}
              id={col.status}
              title={col.titulo}
              color={COR_COLUNA[col.status]}
              count={doStatus.length}
              dropDisabled={!podeEditar}
            >
              {doStatus.map((obra, index) => (
                <KanbanDraggable key={obra.id} id={obra.id} index={index}>
                  {(isDragging) => (
                    <ObraCard
                      obra={obra}
                      isDragging={isDragging}
                      canEdit={podeEditar}
                      onMoveStatus={onMudarStatus}
                      custo={custos?.get(obra.id)}
                      pendencias={pendencias?.get(obra.id)}
                    />
                  )}
                </KanbanDraggable>
              ))}
            </KanbanColumn>
          );
        })}
      </div>
    </DragDropContext>
  );
}
