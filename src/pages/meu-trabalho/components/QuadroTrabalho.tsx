import { KanbanColunas } from "@/components/kanban/KanbanColumn";
import { AdicionarNaColuna } from "@/components/kanban/AdicionarNaColuna";
import { useCallback, useMemo, useState } from "react";
import { DragDropContext, type DropResult } from "@hello-pangea/dnd";
import { AddColumnInline } from "@/components/kanban/AddColumnInline";
import { KANBAN_ADD_COLUMN_CLASSES, KANBAN_BOARD_CLASS } from "@/components/kanban/kanbanLayout";
import { KanbanColumn, KanbanDraggable } from "@/components/kanban/KanbanColumn";
import { KanbanCardToque, KanbanMobile } from "@/components/kanban/KanbanMobile";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOrdemTarefas } from "../useOrdemTarefas";
import type { KanbanSort } from "@/lib/kanbanSort";
import { agruparPorEtapa, type ItemTrabalho } from "../useItensTrabalho";
import type { Etapa } from "@/hooks/tarefas/useEtapas";
import { corDaEtapa, CORES_ETAPA, type Prioridade } from "@/lib/tarefas/status";
import { CardTrabalho } from "./CardTrabalho";

export type EtapaControls = {
  etapas: Etapa[];
  /** Cria a coluna inline. Retorna true no sucesso, para limpar o campo. */
  onCriar: (nome: string, cor: string | null) => Promise<boolean>;
  criando: boolean;
  onEditar: (etapa: Etapa) => void;
  onExcluir: (etapa: Etapa) => void;
  onReordenar: (id: string, dir: -1 | 1) => void;
  /** Coluna do quadro arrastada de uma posição para outra. */
  onArrastar?: (de: number, para: number) => void;
};

type Props = {
  itens: ItemTrabalho[];
  sort: KanbanSort;
  onSort: (sort: KanbanSort) => void;
  /** Todos os itens, sem filtro: a ordem é guardada sobre a coluna inteira. */
  todos: ItemTrabalho[];
  onAbrir: (item: ItemTrabalho) => void;
  onPrioridade: (item: ItemTrabalho, prioridade: Prioridade) => void;
  onExcluir: (item: ItemTrabalho) => void;
  /** Arrastou o card para outra coluna: destino = id da etapa alvo. */
  onMover: (item: ItemTrabalho, destinoEtapaId: string) => void;
  /** "Adicionar tarefa" no fim da coluna: abre o formulário já nela. */
  onCriarNoGrupo?: (etapaId: string) => void;
  etapaControls: EtapaControls;
};

const LS_RECOLHIDAS = "pilar.meu-trabalho.quadro-recolhidas";

function lerRecolhidas(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_RECOLHIDAS) ?? "[]");
    return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

export function QuadroTrabalho({
  itens,
  sort,
  onSort,
  todos,
  onAbrir,
  onPrioridade,
  onExcluir,
  onMover,
  onCriarNoGrupo,
  etapaControls,
}: Props) {
  const { etapas } = etapaControls;
  const isMobile = useIsMobile();
  const [recolhidas, setRecolhidas] = useState<Set<string>>(() => lerRecolhidas());
  const alternarRecolhida = useCallback((id: string) => {
    setRecolhidas((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(LS_RECOLHIDAS, JSON.stringify([...next]));
      } catch {
        // sem persistência, sem erro.
      }
      return next;
    });
  }, []);
  const { ordenar, mover } = useOrdemTarefas({ sort, onSort, itens, todos, etapas, onMover });
  const grupos = useMemo(
    () => agruparPorEtapa(itens, etapas).map((g) => ({ ...g, itens: ordenar(g.chave, g.itens) })),
    [itens, etapas, ordenar]
  );

  const acoesDaColuna = (etapa: Etapa | undefined, idx: number) =>
    etapa
      ? {
          primeira: idx === 0,
          ultima: idx >= etapas.length - 1,
          onEditar: () => etapaControls.onEditar(etapa),
          onMover: (dir: -1 | 1) => etapaControls.onReordenar(etapa.id, dir),
          // âncora de status não sai
          onExcluir: etapa.bucket == null ? () => etapaControls.onExcluir(etapa) : undefined,
        }
      : undefined;

  // Sozinho na coluna, o card não tem para onde ir.
  const irPara = (grupo: (typeof grupos)[number], key: string) =>
    grupo.itens.length > 1
      ? (onde: "topo" | "fim") =>
          mover(key, grupo.chave, onde === "topo" ? (grupo.itens.find((i) => i.key !== key)?.key ?? null) : null)
      : undefined;

  const onDragEnd = (result: DropResult) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (result.type === "coluna") return etapaControls.onArrastar?.(source.index, destination.index);
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;
    const coluna = grupos.find((g) => g.chave === destination.droppableId);
    const outros = (coluna?.itens ?? []).map((i) => i.key).filter((k) => k !== draggableId);
    mover(draggableId, destination.droppableId, outros[destination.index] ?? null);
  };

  // Celular: colunas que passam com o dedo; mover é arrastando ou pelo menu do card.
  if (isMobile) {
    return (
      <KanbanMobile
        ariaLabel="Quadro de tarefas"
        onMover={mover}
        colunas={grupos.map((grupo) => {
          const etapa = etapas.find((e) => e.id === grupo.chave);
          return {
            id: grupo.chave,
            titulo: grupo.titulo,
            cor: corDaEtapa(etapa?.cor ?? null, etapa?.bucket ?? null),
            quantidade: grupo.itens.length,
            acoes: acoesDaColuna(
              etapa,
              etapas.findIndex((e) => e.id === grupo.chave)
            ),
            rodape: onCriarNoGrupo && (
              <AdicionarNaColuna
                rotulo="Adicionar tarefa"
                coluna={grupo.titulo}
                onClick={() => onCriarNoGrupo(grupo.chave)}
              />
            ),
            children: grupo.itens.map((item) => (
              <KanbanCardToque key={item.key} id={item.key} onExtremo={irPara(grupo, item.key)}>
                <CardTrabalho
                  item={item}
                  onAbrir={onAbrir}
                  onPrioridade={onPrioridade}
                  onExcluir={onExcluir}
                  etapas={etapas}
                  etapaAtualId={grupo.chave}
                  onMover={onMover}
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
        <KanbanColunas>
          {grupos.map((grupo, idx) => {
            const etapa = etapas.find((e) => e.id === grupo.chave);
            return (
              <KanbanColumn
                key={grupo.chave}
                id={grupo.chave}
                title={grupo.titulo}
                color={corDaEtapa(etapa?.cor ?? null, etapa?.bucket ?? null)}
                count={grupo.itens.length}
                collapsed={recolhidas.has(grupo.chave)}
                onCollapse={() => alternarRecolhida(grupo.chave)}
                posicao={etapaControls.onArrastar ? idx : undefined}
                footer={
                  onCriarNoGrupo && (
                    <AdicionarNaColuna
                      rotulo="Adicionar tarefa"
                      coluna={grupo.titulo}
                      onClick={() => onCriarNoGrupo(grupo.chave)}
                    />
                  )
                }
                actions={acoesDaColuna(etapa, idx)}
              >
                {grupo.itens.map((item, index) => (
                  <KanbanDraggable key={item.key} id={item.key} index={index} onExtremo={irPara(grupo, item.key)}>
                    {(isDragging) => (
                      <CardTrabalho
                        item={item}
                        isDragging={isDragging}
                        onAbrir={onAbrir}
                        onPrioridade={onPrioridade}
                        onExcluir={onExcluir}
                      />
                    )}
                  </KanbanDraggable>
                ))}
              </KanbanColumn>
            );
          })}
        </KanbanColunas>

        <AddColumnInline
          colors={CORES_ETAPA}
          busy={etapaControls.criando}
          onCreate={(nome, cor) => etapaControls.onCriar(nome, cor)}
          triggerClassName={KANBAN_ADD_COLUMN_CLASSES.trigger}
          panelClassName={KANBAN_ADD_COLUMN_CLASSES.panel}
        />
      </div>
    </DragDropContext>
  );
}
