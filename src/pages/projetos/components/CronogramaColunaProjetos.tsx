import type { ReactNode } from "react";
import { GANTT_LABEL_W } from "@/components/gantt/ganttStyle";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { AlcaArraste } from "@/components/data/AlcaArraste";
import { haptico } from "@/lib/haptico";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_CONFIG } from "@/constants";
import { type Projeto } from "@/types/projetos";
import { DisciplinaLeftRows } from "./CronogramaDisciplinaRows";

export interface LinhaColunaProjeto {
  projeto: Projeto;
  atrasado: boolean;
  barClass: string;
}

interface CronogramaColunaProjetosProps {
  rows: LinhaColunaProjeto[];
  isMobile: boolean;
  isExpanded: (projetoId: string) => boolean;
  onToggleExpand: (projetoId: string) => void;
  onOpen: (projetoId: string) => void;
  /** Coordenador sem filtro ativo: a alça de arraste aparece (SPEC 143). */
  podeReordenar: boolean;
  /** Gravando a ordem anterior: a alça fica, mas não levanta outra linha. */
  salvandoOrdem?: boolean;
  onReordenar: (de: number, para: number) => void;
  /** Modo "Meus projetos": só as disciplinas dessa pessoa, as outras ficam atrás de um "+N". */
  pessoaId?: string;
  outrasAbertas: Set<string>;
  onToggleOutras: (projetoId: string) => void;
  /** Linhas de obra, abaixo dos projetos, e o rótulo da coluna quando elas aparecem. */
  rotulo?: string;
  faixa?: ReactNode;
  children?: ReactNode;
}

/** Coluna fixa à esquerda do cronograma de projetos: selo de prioridade, nome e disciplinas. */
export function CronogramaColunaProjetos({
  rows,
  isMobile,
  isExpanded,
  onToggleExpand,
  onOpen,
  podeReordenar,
  salvandoOrdem = false,
  onReordenar,
  pessoaId,
  outrasAbertas,
  onToggleOutras,
  rotulo = "Projeto",
  faixa,
  children,
}: CronogramaColunaProjetosProps) {
  const aoSoltar = (r: DropResult) => {
    if (!r.destination || r.destination.index === r.source.index) return;
    haptico("sucesso");
    onReordenar(r.source.index, r.destination.index);
  };

  return (
    // Mobile: a coluna fixa de 260px sozinha consumia 66% de uma tela de 390px; some o status e o
    // cliente, e fica só o nome truncado (um pouco mais larga quando há alça de arraste).
    <div className={cn("shrink-0 border-r bg-muted/30", GANTT_LABEL_W, podeReordenar && "w-[132px]")}>
      <div className="h-10 border-b px-3 flex items-center">
        <span className="text-[11px] font-semibold text-muted-foreground">{pessoaId ? "Meus projetos" : rotulo}</span>
      </div>
      {faixa}
      <DragDropContext onDragEnd={aoSoltar}>
        <Droppable droppableId="cronograma-projetos" isDropDisabled={!podeReordenar}>
          {(drop) => (
            <div ref={drop.innerRef} {...drop.droppableProps}>
              {rows.map((row, index) => {
                const { projeto } = row;
                const cfg = PROJECT_STATUS_CONFIG[projeto.status];
                const aberto = isExpanded(projeto.id);
                return (
                  <Draggable
                    key={projeto.id}
                    draggableId={projeto.id}
                    index={index}
                    isDragDisabled={!podeReordenar || salvandoOrdem}
                  >
                    {(drag, snap) => (
                      <div
                        ref={drag.innerRef}
                        {...drag.draggableProps}
                        className={cn(row.atrasado && "bg-danger-soft/40", snap.isDragging && "bg-card shadow-md")}
                      >
                        {/* A borda fica na própria linha (44 px com borda), igual à linha da barra
                            na linha do tempo; na div de fora somava 1 px por projeto e as
                            colunas desalinhavam. */}
                        <div className="w-full h-11 border-b flex items-stretch">
                          {podeReordenar && (
                            <AlcaArraste
                              alca={drag.dragHandleProps}
                              rotulo={`Arrastar para reordenar ${projeto.nome}`}
                              className="w-5"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleExpand(projeto.id)}
                            className="shrink-0 w-6 flex items-center justify-center hover:bg-muted/50 transition-colors"
                            aria-label={aberto ? "Recolher disciplinas" : "Expandir disciplinas"}
                          >
                            <ChevronRight
                              className={cn(
                                "h-3.5 w-3.5 text-muted-foreground transition-transform",
                                aberto && "rotate-90"
                              )}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpen(projeto.id)}
                            className="flex-1 min-w-0 h-full pr-3 flex flex-col justify-center text-left hover:bg-muted/50 transition-colors"
                          >
                            <div className="flex items-center gap-1.5">
                              {row.atrasado && <AlertTriangle className="h-3 w-3 text-danger-mid shrink-0" />}
                              {projeto.ordem_prioridade != null && (
                                <span
                                  className="shrink-0 rounded bg-brand/40 px-1.5 text-xs font-semibold tabular-nums"
                                  aria-label={`Prioridade ${projeto.ordem_prioridade}`}
                                >
                                  #{projeto.ordem_prioridade}
                                </span>
                              )}
                              <span className="text-xs font-medium truncate">{projeto.nome}</span>
                            </div>
                            {!isMobile && (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span
                                  className={cn("inline-block h-1.5 w-1.5 rounded-full shrink-0", row.barClass)}
                                  aria-hidden
                                />
                                <span className="text-xs text-muted-foreground truncate">
                                  {cfg?.label || projeto.status}
                                  {projeto.cliente_nome && ` · ${projeto.cliente_nome}`}
                                </span>
                              </div>
                            )}
                          </button>
                        </div>
                        {aberto && (
                          <DisciplinaLeftRows
                            projetoId={projeto.id}
                            pessoaId={pessoaId}
                            mostrarOutras={outrasAbertas.has(projeto.id)}
                            onMostrarOutras={() => onToggleOutras(projeto.id)}
                          />
                        )}
                      </div>
                    )}
                  </Draggable>
                );
              })}
              {drop.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
      {children}
    </div>
  );
}
