import { useRef, useState, type ReactNode } from "react";
import { ChevronsLeftRight, ChevronsRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useArrasteToque } from "./useArrasteToque";
import { KanbanColumnMenu, type KanbanColumnActions } from "./KanbanColumnMenu";
import { ExtremosDoCard, type IrPara } from "./extremos";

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
  /** Menu da coluna (editar, mover, excluir). Omitir quando não se aplica. */
  acoes?: KanbanColumnActions;
  /** Depois dos cards (ex.: adicionar um card nesta coluna). */
  rodape?: ReactNode;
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

/** Colunas recolhidas por quadro, lembradas no aparelho. */
function useRecolhidas(quadro: string) {
  const chave = `kanban-recolhidas:${quadro}`;
  const [recolhidas, setRecolhidas] = useState<Set<string>>(() => {
    try {
      const salvo: unknown = JSON.parse(localStorage.getItem(chave) ?? "[]");
      return new Set(Array.isArray(salvo) ? (salvo as string[]) : []);
    } catch {
      return new Set();
    }
  });
  const alternar = (id: string) =>
    setRecolhidas((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      try {
        localStorage.setItem(chave, JSON.stringify([...next]));
      } catch {
        // sem persistência, sem erro.
      }
      return next;
    });
  return { recolhidas, alternar };
}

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
  const { recolhidas, alternar } = useRecolhidas(ariaLabel);
  return (
    <section aria-label={ariaLabel} className="md:hidden">
      <div
        ref={trilho}
        className="chega-cascata -mx-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {colunas.map((c) => {
          const ponto = (
            <span
              className={cn("h-2.5 w-2.5 shrink-0 rounded-full", ehClasse(c.cor) && c.cor)}
              style={ehClasse(c.cor) ? undefined : { backgroundColor: c.cor }}
            />
          );
          // Recolhida: uma tira estreita, sem lista, então também não recebe card arrastado.
          if (recolhidas.has(c.id)) {
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => alternar(c.id)}
                aria-label={`Expandir coluna ${c.titulo}, ${c.quantidade}`}
                className="flex min-h-48 w-11 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl bg-muted/50 py-3"
              >
                <ChevronsLeftRight className="h-4 w-4 text-muted-foreground" />
                {ponto}
                <span className="text-xs font-medium text-muted-foreground" style={{ writingMode: "vertical-rl" }}>
                  {c.titulo} · {c.quantidade}
                </span>
              </button>
            );
          }
          return (
            <div
              key={c.id}
              role="group"
              data-coluna={c.id}
              aria-label={`${c.titulo}, ${c.quantidade}`}
              className="flex w-[86vw] max-w-[380px] shrink-0 snap-start flex-col rounded-2xl bg-muted/50 p-2 transition-colors"
            >
              <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
                {ponto}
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
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="-my-1 shrink-0 text-muted-foreground"
                  onClick={() => alternar(c.id)}
                  aria-label={`Recolher coluna ${c.titulo}`}
                >
                  <ChevronsRightLeft className="h-4 w-4" />
                </Button>
                {c.acoes && <KanbanColumnMenu {...c.acoes} />}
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
              {c.rodape && <div className="pt-2">{c.rodape}</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Marca um card do quadro do celular como arrastável por toque. */
export function KanbanCardToque({ id, onExtremo, children }: { id: string; onExtremo?: IrPara; children: ReactNode }) {
  return (
    <div data-card-id={id} className="select-none" style={{ WebkitTouchCallout: "none" }}>
      <ExtremosDoCard.Provider value={onExtremo ?? null}>{children}</ExtremosDoCard.Provider>
    </div>
  );
}
