import { AdicionarNaColuna } from "@/components/kanban/AdicionarNaColuna";
import { useState } from "react";
import { DragDropContext, type DropResult } from "@hello-pangea/dnd";
import { KANBAN_BOARD_CLASS } from "@/components/kanban/kanbanLayout";
import { KanbanCardToque, KanbanMobile } from "@/components/kanban/KanbanMobile";
import { useIsMobile } from "@/hooks/use-mobile";
import { KanbanColumn, KanbanDraggable } from "@/components/kanban/KanbanColumn";
import { useOrdemQuadro } from "@/hooks/useOrdemQuadro";
import { ORDEM_DO_QUADRO, type KanbanSort } from "@/lib/kanbanSort";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import type { ResumoCusto } from "@/pages/obras/lib/semaforoCusto";
import { ObraCard, STATUS_OBRA } from "./ObraCard";

const COR_COLUNA: Record<string, string> = {
  planejada: "hsl(var(--status-planning))",
  em_andamento: "hsl(var(--status-progress))",
  paralisada: "hsl(var(--status-paused))",
  concluida: "hsl(var(--status-done))",
};

const idDaObra = (o: ObraResumo) => o.id;
/** Obra que ninguém arrastou fica na ordem em que o servidor entrega. */
const ORDEM_DO_SERVIDOR: KanbanSort = { key: "created", dir: "desc" };
const SEM_ACESSORES = {};

/** Quadro de obras por status, igual ao de Projetos: arrastar o card muda o status. */
export function ObrasQuadro({
  obras,
  podeEditar,
  onNova,
  onMudarStatus,
  todas = obras,
  custos,
  pendencias,
}: {
  obras: ObraResumo[];
  /** Sem filtro: a ordem dos cards é guardada sobre a coluna inteira. */
  todas?: ObraResumo[];
  podeEditar: boolean;
  /** Abre a obra nova já no status da coluna. */
  onNova?: (status: string) => void;
  onMudarStatus: (obra: ObraResumo, status: string) => void;
  custos?: ReadonlyMap<string, ResumoCusto>;
  pendencias?: ReadonlyMap<string, number>;
}) {
  const isMobile = useIsMobile();
  const [sort, setSort] = useState<KanbanSort>(ORDEM_DO_QUADRO);
  const { ordenar, soltar } = useOrdemQuadro<ObraResumo>({
    quadro: "obras",
    sort,
    setSort,
    padrao: ORDEM_DO_SERVIDOR,
    acessores: SEM_ACESSORES,
    idDe: idDaObra,
  });
  const colunaDe = (status: string) =>
    ordenar(
      status,
      obras.filter((o) => o.status === status)
    );
  const mudar = (id: string, status: string, antesDe: string | null) => {
    const obra = obras.find((o) => o.id === id);
    if (!obra) return;
    soltar(
      status,
      id,
      antesDe,
      todas.filter((o) => o.status === status)
    );
    if (obra.status !== status) onMudarStatus(obra, status);
  };
  const irPara = (id: string, status: string) =>
    podeEditar && colunaDe(status).length > 1
      ? (onde: "topo" | "fim") => {
          const primeira = colunaDe(status).find((o) => o.id !== id);
          mudar(id, status, onde === "topo" ? (primeira?.id ?? null) : null);
        }
      : undefined;
  const adicionar = (status: string, titulo: string) =>
    podeEditar && onNova && status !== "concluida" ? (
      <AdicionarNaColuna rotulo="Adicionar obra" coluna={titulo} onClick={() => onNova(status)} />
    ) : undefined;
  const onDragEnd = (r: DropResult) => {
    const { source, destination, draggableId } = r;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    const outros = colunaDe(destination.droppableId)
      .map(idDaObra)
      .filter((id) => id !== draggableId);
    mudar(draggableId, destination.droppableId, outros[destination.index] ?? null);
  };

  if (isMobile) {
    return (
      <KanbanMobile
        ariaLabel="Quadro de obras"
        onMover={podeEditar ? mudar : undefined}
        colunas={STATUS_OBRA.map((col) => {
          const doStatus = colunaDe(col.status);
          return {
            id: col.status,
            titulo: col.titulo,
            cor: COR_COLUNA[col.status],
            quantidade: doStatus.length,
            rodape: adicionar(col.status, col.titulo),
            children: doStatus.map((obra) => (
              <KanbanCardToque key={obra.id} id={obra.id} onExtremo={irPara(obra.id, col.status)}>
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
          const doStatus = colunaDe(col.status);
          return (
            <KanbanColumn
              key={col.status}
              id={col.status}
              title={col.titulo}
              color={COR_COLUNA[col.status]}
              count={doStatus.length}
              dropDisabled={!podeEditar}
              footer={adicionar(col.status, col.titulo)}
            >
              {doStatus.map((obra, index) => (
                <KanbanDraggable key={obra.id} id={obra.id} index={index} onExtremo={irPara(obra.id, col.status)}>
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
