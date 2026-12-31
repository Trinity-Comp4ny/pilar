import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useArrasteToque } from "./useArrasteToque";

interface KanbanMobileColuna {
  id: string;
  titulo: string;
  /** Cor do ponto (hex da etapa ou classe `bg-*`). */
  cor: string;
  quantidade: number;
  /** Total da coluna (ex.: valor na etapa). */
  resumo?: string;
  /** Cards da coluna, cada um dentro de um `KanbanCardToque`. */
  children: ReactNode;
}

interface KanbanMobileProps {
  colunas: KanbanMobileColuna[];
  /** Nome do quadro para leitor de tela (ex.: "Quadro de projetos"). */
  ariaLabel: string;
  /**
   * Soltou um card em outro lugar, na mesma coluna ou em outra. `antesDe` é o card que fica
   * depois dele (`null` = fim). Omitir quando a pessoa não edita: sem arraste.
   */
  onMover?: (cardId: string, colunaId: string, antesDe: string | null) => void;
}

const ehClasse = (cor: string) => cor.startsWith("bg-");

/**
 * Quadro Kanban no celular (< md): colunas lado a lado que passam com o dedo, uma por
 * tela com a ponta da próxima aparecendo, como o quadro do ClickUp no app. Sem faixa de
 * filtro por coluna: o título de cada coluna já diz onde a pessoa está (feedback do dono,
 * 14/11). Substitui as colunas empilhadas em acordeão (12/11). Segurar o card arrasta
 * e solta na posição desejada (`useArrasteToque`); o menu "Mover para" do card continua valendo.
 */
export function KanbanMobile({ colunas, ariaLabel, onMover }: KanbanMobileProps) {
  const trilho = useRef<HTMLDivElement>(null);
  useArrasteToque(trilho, onMover);
  return (
    <section aria-label={ariaLabel} className="md:hidden">
      <div
        ref={trilho}
        className="chega-cascata -mx-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {colunas.map((c) => (
          <div
            key={c.id}
            role="group"
            data-coluna={c.id}
            aria-label={`${c.titulo}, ${c.quantidade}`}
            className="flex w-[86vw] max-w-[380px] shrink-0 snap-start flex-col rounded-2xl bg-muted/50 p-2 transition-colors"
          >
            <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
              <span
                className={cn("h-2.5 w-2.5 shrink-0 rounded-full", ehClasse(c.cor) && c.cor)}
                style={ehClasse(c.cor) ? undefined : { backgroundColor: c.cor }}
              />
              <h3 className="truncate text-sm font-semibold text-ink">{c.titulo}</h3>
              {c.resumo && (
                <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">{c.resumo}</span>
              )}
              <span
                className={cn(
                  "rounded-tag bg-surface-card px-2 text-xs tabular-nums text-muted-foreground",
                  !c.resumo && "ml-auto"
                )}
              >
                {c.quantidade}
              </span>
            </header>
            <div data-lista className="flex flex-col gap-2">
              {c.quantidade === 0 ? (
                <p data-vazio className="px-1 py-8 text-center text-sm text-muted-foreground">
                  Nada aqui
                </p>
              ) : (
                c.children
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Marca um card do quadro do celular como arrastável por toque. */
export function KanbanCardToque({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div data-card-id={id} className="select-none" style={{ WebkitTouchCallout: "none" }}>
      {children}
    </div>
  );
}
