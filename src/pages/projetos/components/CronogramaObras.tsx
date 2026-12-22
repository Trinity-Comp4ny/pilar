import { AlertTriangle, ChevronRight } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { barPosition, parseDate, textoSobreBarra } from "@/lib/cronograma";
import { statusLabel } from "@/lib/status";
import { cn } from "@/lib/utils";
import type { ObraCronograma } from "@/pages/projetos/hooks/useObrasCronograma";
import { fasesDaObra, obraAtrasada, periodoDaObra } from "@/pages/projetos/lib/obrasNoCronograma";

const COR: Record<string, string> = {
  planejada: "bg-status-planning",
  em_andamento: "bg-status-progress",
  paralisada: "bg-status-paused",
  concluida: "bg-brand",
};
const data = (d: Date) => d.toLocaleDateString("pt-BR");
const corDaObra = (status: string) => COR[status] ?? "bg-status-unknown";

/** Faixa que separa projetos de obras. Mesma altura nas duas colunas, para as linhas baterem. */
export function FaixaSecao({ children }: { children?: string }) {
  return (
    <div className="flex h-8 items-center border-b bg-muted/40 px-3 text-xs font-medium text-muted-foreground">
      {children}
    </div>
  );
}

interface LinhasProps {
  obras: ObraCronograma[];
  isExpanded: (id: string) => boolean;
  onOpen: (id: string) => void;
}

/** Nomes das obras na coluna fixa do cronograma geral (SPEC 190). */
export function ObrasLeftRows({
  obras,
  isExpanded,
  onOpen,
  onToggleExpand,
  isMobile,
}: LinhasProps & { onToggleExpand: (id: string) => void; isMobile: boolean }) {
  return (
    <>
      {obras.map((obra) => {
        const fases = fasesDaObra(obra);
        const aberta = isExpanded(obra.id);
        const atrasada = obraAtrasada(obra);
        return (
          <div key={obra.id} className={cn(atrasada && "bg-danger-soft/40")}>
            <div className="flex h-11 w-full items-stretch border-b">
              <button
                type="button"
                onClick={() => onToggleExpand(obra.id)}
                className="flex w-6 shrink-0 items-center justify-center transition-colors hover:bg-muted/50"
                aria-label={`${aberta ? "Recolher" : "Expandir"} fases de ${obra.nome}`}
              >
                <ChevronRight
                  className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", aberta && "rotate-90")}
                />
              </button>
              <button
                type="button"
                onClick={() => onOpen(obra.id)}
                className="flex h-full min-w-0 flex-1 flex-col justify-center pr-3 text-left transition-colors hover:bg-muted/50"
              >
                <span className="flex items-center gap-1.5">
                  {atrasada && <AlertTriangle className="h-3 w-3 shrink-0 text-danger-mid" aria-label="Em atraso" />}
                  <span className="truncate text-xs font-medium">{obra.nome}</span>
                </span>
                {!isMobile && (
                  <span className="mt-0.5 flex items-center gap-1.5">
                    <span
                      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", corDaObra(obra.status))}
                      aria-hidden
                    />
                    <span className="truncate text-xs text-muted-foreground">
                      {statusLabel("obra", obra.status)}
                      {obra.responsavel && ` · ${obra.responsavel.nome}`}
                    </span>
                  </span>
                )}
              </button>
            </div>
            {aberta &&
              (fases.length ? (
                fases.map((f) => (
                  <div key={f.id} className="flex h-10 items-center border-b pl-8 pr-3">
                    <span className="truncate text-xs">{f.nome}</span>
                  </div>
                ))
              ) : (
                <div className="flex h-10 items-center border-b pl-8 pr-3 text-xs text-muted-foreground">
                  Nenhuma fase cadastrada
                </div>
              ))}
          </div>
        );
      })}
    </>
  );
}

/** Barras das obras e das fases. Só leitura: as datas da obra mudam no cronograma dela. */
export function ObrasTimelineRows({
  obras,
  isExpanded,
  onOpen,
  timelineStart,
  timelineEnd,
}: LinhasProps & { timelineStart: Date; timelineEnd: Date }) {
  return (
    <>
      {obras.map((obra) => {
        const p = periodoDaObra(obra)!;
        const cor = corDaObra(obra.status);
        const atrasada = obraAtrasada(obra);
        const { leftPct, widthPct } = barPosition(p.inicio, p.fim, timelineStart, timelineEnd);
        const fases = fasesDaObra(obra);
        return (
          <div key={obra.id}>
            <div className={cn("relative h-11 border-b", atrasada && "bg-danger-soft/20")}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onOpen(obra.id)}
                    aria-label={`Abrir o cronograma da obra ${obra.nome}`}
                    className={cn(
                      "absolute top-2 flex h-7 items-center overflow-hidden rounded-md border border-black/5 px-2.5 shadow-sm",
                      cor,
                      atrasada && "ring-2 ring-red-300 ring-offset-1"
                    )}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%`, minWidth: "32px" }}
                  >
                    <span className={cn("truncate text-xs font-medium", textoSobreBarra(cor))}>{obra.nome}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p className="text-sm font-semibold">{obra.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    {statusLabel("obra", obra.status)} · {data(p.inicio)} a {data(p.fim)}
                  </p>
                  {obra.responsavel && (
                    <p className="text-xs text-muted-foreground">Responsável: {obra.responsavel.nome}</p>
                  )}
                </TooltipContent>
              </Tooltip>
            </div>
            {isExpanded(obra.id) &&
              (fases.length ? fases : [null]).map((f, i) => {
                const inicio = parseDate(f?.data_inicio);
                const fim = parseDate(f?.data_fim);
                const pos = inicio && fim ? barPosition(inicio, fim, timelineStart, timelineEnd) : null;
                return (
                  <div key={f?.id ?? i} className="relative flex h-10 items-center justify-center border-b">
                    {pos ? (
                      <div
                        className="absolute top-2 flex h-6 items-center overflow-hidden rounded border border-info-mid-border bg-info-soft"
                        style={{ left: `${pos.leftPct}%`, width: `${pos.widthPct}%`, minWidth: "24px" }}
                      >
                        <span className="mx-2 truncate text-xs font-medium text-info-strong">{f!.nome}</span>
                      </div>
                    ) : (
                      f && <span className="text-xs text-muted-foreground">sem datas</span>
                    )}
                  </div>
                );
              })}
          </div>
        );
      })}
    </>
  );
}
