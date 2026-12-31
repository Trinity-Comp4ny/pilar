import type { ReactNode } from "react";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { ListChecks, User, Users } from "lucide-react";
import { AlcaArraste } from "@/components/data/AlcaArraste";
import { useIsMobile } from "@/hooks/use-mobile";
import { duracaoEfetiva, responsaveisEfetivos } from "@/lib/fluxoCascata";
import { haptico } from "@/lib/haptico";
import { cn } from "@/lib/utils";
import { colunas } from "./colunas";
import type { FluxoDisciplinaForm } from "./FluxoEditor";

/** Ligação entre duas etapas: desce no celular, segue para o lado no computador. */
function Ligacao() {
  return (
    <div aria-hidden className="flex shrink-0 items-center justify-center md:w-6">
      <svg className="h-8 w-3 md:hidden" viewBox="0 0 12 32">
        <path d="M6 0V26" className="fluxo-traco fill-none stroke-brand" strokeWidth="2" />
        <path d="M2 24l4 6 4-6" className="fill-none stroke-brand" strokeWidth="2" />
      </svg>
      <svg className="hidden h-3 w-6 md:block" viewBox="0 0 24 12">
        <path d="M0 6H18" className="fluxo-traco fill-none stroke-brand" strokeWidth="2" />
        <path d="M16 2l6 4-6 4" className="fill-none stroke-brand" strokeWidth="2" />
      </svg>
    </div>
  );
}

function quemFaz(d: FluxoDisciplinaForm) {
  if (d.tipo_execucao === "terceirizada") return "Serviço terceirizado";
  return responsaveisEfetivos(d).nomes.join(", ");
}

interface Props {
  disciplinas: FluxoDisciplinaForm[];
  onAbrir: (key: string) => void;
  /** Arrastar a etapa pelo título; índices a partir de 0. */
  onMoverEtapa: (de: number, para: number) => void;
  /** Conteúdo do desenho sem nenhuma disciplina (o controle de adicionar). */
  vazio: ReactNode;
}

/**
 * O fluxo desenhado: cada caixa mostra quem faz e quanto dura, e tocar nela abre a edição.
 * As margens automáticas das pontas centralizam o desenho só quando ele cabe: `justify-center`
 * num desenho mais largo que a área corta a primeira etapa, sem rolagem que chegue nela.
 */
export function DesenhoDoFluxo({ disciplinas, onAbrir, onMoverEtapa, vazio }: Props) {
  const isMobile = useIsMobile();
  if (disciplinas.length === 0) {
    return (
      <div className="m-auto flex w-full max-w-64 flex-col gap-3 text-center">
        <p className="text-sm text-muted-foreground">Adicione a primeira disciplina para desenhar o fluxo</p>
        {vazio}
      </div>
    );
  }
  const etapas = colunas(disciplinas);
  return (
    <DragDropContext
      onDragEnd={({ source, destination }) => {
        if (!destination || destination.index === source.index) return;
        haptico("sucesso");
        onMoverEtapa(source.index, destination.index);
      }}
    >
      <Droppable droppableId="etapas" direction={isMobile ? "vertical" : "horizontal"}>
        {(drop) => (
          <div
            ref={drop.innerRef}
            {...drop.droppableProps}
            className="flex flex-col items-stretch md:min-h-full md:min-w-full md:flex-row md:items-center"
          >
            <div aria-hidden className="mx-auto" />
            {etapas.map((ordem, i) => {
              const daEtapa = disciplinas.filter((d) => d.ordem === ordem);
              // Chave pela primeira disciplina: a posição muda ao soltar, a etapa não.
              const chave = daEtapa[0]._key;
              return (
                <Draggable key={chave} draggableId={chave} index={i} isDragDisabled={etapas.length < 2}>
                  {(drag, snap) => (
                    <div
                      ref={drag.innerRef}
                      {...drag.draggableProps}
                      className={cn(
                        "flex flex-col md:grow md:flex-row",
                        // A ligação (24 px) entra na largura, senão a primeira etapa sai maior.
                        i > 0 ? "md:max-w-[17.5rem] md:basis-6" : "md:max-w-64 md:basis-0"
                      )}
                    >
                      {i > 0 && (
                        <div className={cn("flex justify-center", snap.isDragging && "invisible")}>
                          <Ligacao />
                        </div>
                      )}
                      <div className="min-w-36 space-y-2 md:flex-1">
                        {etapas.length < 2 ? (
                          <p className="text-center text-xs font-semibold text-muted-foreground">Etapa {i + 1}</p>
                        ) : (
                          <AlcaArraste
                            alca={drag.dragHandleProps}
                            rotulo={`Arrastar a etapa ${i + 1}`}
                            className="-my-1 mx-auto w-fit gap-1 px-2 py-1 text-xs font-semibold"
                          >
                            Etapa {i + 1}
                          </AlcaArraste>
                        )}
                        <section
                          aria-label={`Etapa ${i + 1}`}
                          className="animate-fade-up space-y-2"
                          style={{ animationDelay: `${i * 90}ms` }}
                        >
                          {daEtapa.map((d) => {
                            const dias = duracaoEfetiva(d);
                            const nomes = quemFaz(d);
                            const tarefas = d.checklist_padrao?.length ?? 0;
                            return (
                              <button
                                key={d._key}
                                type="button"
                                onClick={() => onAbrir(d._key)}
                                className="flex w-full flex-col gap-2 rounded-xl border bg-card p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
                              >
                                <span className="break-words text-sm font-semibold text-foreground">{d.nome}</span>
                                <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                                  {nomes ? (
                                    <Users className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <User className="h-3.5 w-3.5 shrink-0" />
                                  )}
                                  <span className="truncate">{nomes || "Sem responsável"}</span>
                                </span>
                                <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                                  <span className="rounded-tag bg-muted px-2 py-0.5 font-medium tabular-nums text-foreground">
                                    {dias ? `${dias} dias` : "sem prazo"}
                                  </span>
                                  {tarefas > 0 && (
                                    <span className="flex items-center gap-1">
                                      <ListChecks className="h-3.5 w-3.5" />
                                      {tarefas}
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </section>
                      </div>
                    </div>
                  )}
                </Draggable>
              );
            })}
            {drop.placeholder}
            <div aria-hidden className="mx-auto" />
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}
