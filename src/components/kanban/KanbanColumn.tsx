import type { ReactNode } from "react";
import { Draggable, Droppable, type DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { KANBAN_COLUMN_WIDTH } from "./kanbanLayout";
import { ListaViva } from "@/components/motion/ListaViva";
import { KanbanColumnMenu, type KanbanColumnActions } from "./KanbanColumnMenu";
import { ExtremosDoCard, type IrPara } from "./extremos";

type Props = {
  /** `droppableId`: id da coluna (etapa). */
  id: string;
  title: string;
  /** Cor do ponto (hex da etapa). */
  color: string;
  count: number;
  /** Linha sob o nome (ex.: soma em reais). */
  resumo?: ReactNode;
  /** Menu da coluna (editar, mover, excluir). Omitir quando o usuário não edita. */
  actions?: KanbanColumnActions;
  /** Quando existe, mostra o botão de minimizar; a tela guarda o estado. */
  onCollapse?: () => void;
  collapsed?: boolean;
  /** Posição no quadro: com ela, arrastar o cabeçalho reordena a coluna (dentro de `KanbanColunas`). */
  posicao?: number;
  /** Coluna só de leitura: não aceita soltar cards (ex.: "Sem coluna"). */
  dropDisabled?: boolean;
  /** Esqueleto mostrado no lugar dos cards enquanto carrega. */
  loading?: ReactNode;
  /** Conteúdo depois dos cards, dentro da superfície (ex.: adicionar rápido). */
  footer?: ReactNode;
  children?: ReactNode;
};

/**
 * Coluna única dos quadros Kanban (SPEC 122): cabeçalho (ponto, nome, contagem,
 * menu), superfície de soltar e estado vazio. Cards entram como `children`,
 * cada um dentro de um `KanbanDraggable`.
 */
export function KanbanColumn({
  id,
  title,
  color,
  count,
  resumo,
  actions,
  onCollapse,
  collapsed,
  dropDisabled,
  loading,
  footer,
  posicao,
  children,
}: Props) {
  const coluna = (alca?: DraggableProvidedDragHandleProps | null) =>
    collapsed ? (
      <button
        {...alca}
        type="button"
        onClick={onCollapse}
        aria-label={`Expandir coluna ${title} · ${count}`}
        className={cn(
          "flex min-h-0 w-10 shrink-0 cursor-pointer flex-col rounded-xl bg-muted/40 transition-colors hover:bg-muted/70",
          posicao != null && "flex-1"
        )}
      >
        <span className="flex flex-col items-center gap-2 py-3">
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        </span>
        <span className="flex flex-1 items-center justify-center">
          <span
            className="whitespace-nowrap text-xs font-medium text-muted-foreground"
            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
          >
            {title} · {count}
          </span>
        </span>
      </button>
    ) : (
      <section className={cn("flex min-h-0 shrink-0 flex-col", KANBAN_COLUMN_WIDTH, posicao != null && "flex-1")}>
        <header
          {...alca}
          // A alça vem como role="button", e o cabeçalho tem botões dentro: seria aninhar controles.
          {...(alca && { role: "group", "aria-roledescription": "coluna arrastável" })}
          className={cn("flex h-10 items-center gap-2 px-1", alca && "cursor-grab active:cursor-grabbing")}
        >
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          <h3 className="truncate text-sm font-medium text-foreground">{title}</h3>
          <span className="rounded-tag bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{count}</span>
          <div className="ml-auto flex items-center">
            {actions && <KanbanColumnMenu {...actions} />}
            {onCollapse && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground"
                onClick={onCollapse}
                title="Minimizar coluna"
                aria-label="Minimizar coluna"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
            )}
          </div>
        </header>
        {resumo && <p className="-mt-2 px-1 pb-1.5 pl-5 text-xs tabular-nums text-muted-foreground">{resumo}</p>}

        <Droppable droppableId={id} isDropDisabled={dropDisabled}>
          {(provided, snapshot) => (
            <ListaViva
              refExterno={provided.innerRef}
              arrastando={snapshot.isDraggingOver || !!snapshot.draggingFromThisWith}
              {...provided.droppableProps}
              className={cn(
                "flex min-h-12 flex-1 flex-col gap-2 overflow-y-auto rounded-xl bg-muted/40 p-2 transition-colors",
                snapshot.isDraggingOver && "bg-brand/5 ring-2 ring-brand/40"
              )}
            >
              {loading ??
                (count === 0 && !snapshot.isDraggingOver ? (
                  <p className="px-1 py-6 text-center text-xs text-muted-foreground">Nada aqui</p>
                ) : (
                  children
                ))}
              {provided.placeholder}
              {footer}
            </ListaViva>
          )}
        </Droppable>
      </section>
    );

  if (posicao == null) return coluna();
  return (
    <Draggable draggableId={`coluna:${id}`} index={posicao}>
      {(provided) => (
        <div ref={provided.innerRef} {...provided.draggableProps} className="flex min-h-0 shrink-0 flex-col">
          {coluna(provided.dragHandleProps)}
        </div>
      )}
    </Draggable>
  );
}

/**
 * Área das colunas que se arrastam. Vai dentro do `DragDropContext` do quadro; o `onDragEnd`
 * trata `result.type === "coluna"`.
 */
export function KanbanColunas({ children }: { children: ReactNode }) {
  return (
    <Droppable droppableId="colunas" type="coluna" direction="horizontal">
      {(provided) => (
        <div ref={provided.innerRef} {...provided.droppableProps} className="flex min-h-0 gap-3">
          {children}
          {provided.placeholder}
        </div>
      )}
    </Droppable>
  );
}

/**
 * Envolve um card arrastável. O arraste por teclado (espaço) fica neste elemento.
 * O dnd ignora arraste que começa em elemento interativo, e o título do card é um
 * botão de largura total: sem `disableInteractiveElementBlocking`, segurar pelo
 * título não move nada (feedback da VRZ, 17/10). O clique sem arrastar segue abrindo o card.
 */
export function KanbanDraggable({
  id,
  index,
  onExtremo,
  children,
}: {
  id: string;
  index: number;
  /** Itens "Mover para o topo/fim" no menu do card. Omitir quando a pessoa não edita. */
  onExtremo?: IrPara;
  children: (isDragging: boolean) => ReactNode;
}) {
  return (
    <Draggable draggableId={id} index={index} disableInteractiveElementBlocking>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          // O card tem botões dentro; role="button" aninharia controles.
          role="group"
          aria-roledescription="cartão arrastável"
        >
          <ExtremosDoCard.Provider value={onExtremo ?? null}>{children(snapshot.isDragging)}</ExtremosDoCard.Provider>
        </div>
      )}
    </Draggable>
  );
}
