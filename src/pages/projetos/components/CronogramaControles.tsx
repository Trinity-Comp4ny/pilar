import { CalendarCheck, CalendarDays, ChartNoAxesGantt, Info } from "lucide-react";
import { ZoomSwitcher } from "@/components/gantt/ZoomSwitcher";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { filterTriggerClass } from "@/components/filters/filterStyles";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_CONFIG, type ProjectStatus } from "@/constants";
import { CronogramaMeusToggle } from "./CronogramaMeusToggle";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import type { ZoomLevel } from "@/lib/cronograma";
import type { RecorteCronograma } from "@/pages/projetos/lib/obrasNoCronograma";

export type VisaoCronograma = "linha" | "calendario";

const VISOES: ViewOption<VisaoCronograma>[] = [
  { value: "linha", label: "Linha do tempo", icon: ChartNoAxesGantt },
  { value: "calendario", label: "Calendário", icon: CalendarDays },
];

const RECORTES: Record<RecorteCronograma, string> = {
  tudo: "Projetos e obras",
  projetos: "Só projetos",
  obras: "Só obras",
};

/** Legenda das cores do Gantt num popover: antes era uma linha fixa embaixo do gráfico. */
function Legenda({ cores, podeArrastar }: { cores: Record<string, string>; podeArrastar: boolean }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label="Legenda das cores"
          title="Legenda das cores"
          className={filterTriggerClass(false, "w-9 px-0 justify-center")}
        >
          <Info size={16} aria-hidden className="text-black/60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 space-y-2 p-3 text-xs text-muted-foreground">
        {Object.entries(cores).map(([status, cor]) => (
          <div key={status} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-6 rounded-sm", cor)} aria-hidden />
            <span>{PROJECT_STATUS_CONFIG[status as ProjectStatus]?.label || status}</span>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <span className="ml-2.5 h-2.5 w-0.5 bg-fill-danger" aria-hidden />
          <span className="ml-2.5">Hoje</span>
        </div>
        {podeArrastar && <p className="border-t pt-2">Arraste as bordas da barra para ajustar as datas.</p>}
      </PopoverContent>
    </Popover>
  );
}

interface CronogramaControlesProps {
  meus: boolean;
  onMeus: (meus: boolean) => void;
  status: ProjectStatus | "all";
  onStatus: (status: ProjectStatus | "all") => void;
  statusOptions: Array<{ value: ProjectStatus | "all"; label: string }>;
  visao: VisaoCronograma;
  onVisao: (visao: VisaoCronograma) => void;
  recorte: RecorteCronograma;
  onRecorte: (recorte: RecorteCronograma) => void;
  /** Quem não vê Obras não ganha o recorte. */
  temObras: boolean;
  zoom: ZoomLevel;
  onZoom: (zoom: ZoomLevel) => void;
  onHoje: () => void;
  hojeDesabilitado: boolean;
  total: number;
  isSaving: boolean;
  isDragging: boolean;
  cores: Record<string, string>;
  podeArrastar: boolean;
}

/**
 * Controles do Cronograma de Projetos numa linha só. No desktop, a aba os põe na barra de
 * filtros da página, ao lado de "Filtros", em vez de um card com título próprio acima do
 * Gantt (116 px a menos de altura; auditoria de espaço, 2026-11).
 */
export function CronogramaControles(p: CronogramaControlesProps) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <ViewSwitcher
        options={VISOES}
        value={p.visao}
        onChange={p.onVisao}
        ariaLabel="Visão do cronograma"
        iconOnlyOnMobile
        // No notebook a linha inteira só cabe com esta visão em ícone; sem isso ela cobre "Filtros".
        className="max-[1400px]:[&_button>span]:sr-only"
      />
      {p.temObras && (
        <Select value={p.recorte} onValueChange={(v) => p.onRecorte(v as RecorteCronograma)}>
          <SelectTrigger className={filterTriggerClass(p.recorte !== "tudo", "w-auto")} aria-label="Projetos ou obras">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(RECORTES) as RecorteCronograma[]).map((r) => (
              <SelectItem key={r} value={r} className="text-xs">
                {RECORTES[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <CronogramaMeusToggle value={p.meus} onChange={p.onMeus} />
      <Select value={p.status} onValueChange={(v) => p.onStatus(v as ProjectStatus | "all")}>
        <SelectTrigger className={filterTriggerClass(p.status !== "all", "w-auto")} aria-label="Filtrar por status">
          {/* "Status" quando não filtra (mais curto que "Todos os status"), como os outros filtros. */}
          <SelectValue placeholder="Status">
            {p.status === "all" ? "Status" : p.statusOptions.find((o) => o.value === p.status)?.label}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {p.statusOptions.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} className="text-xs">
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {/* Contagem só em tela larga: no notebook o espaço vai para os controles. */}
      <span className="hidden shrink-0 px-1 text-xs tabular-nums text-muted-foreground 2xl:inline">
        {p.total} projeto{p.total === 1 ? "" : "s"}
      </span>
      {p.isSaving && <span className="shrink-0 text-xs text-muted-foreground animate-pulse">Salvando...</span>}
      {p.isDragging && <span className="shrink-0 text-xs text-muted-foreground">Esc para cancelar</span>}
      {p.visao === "linha" && (
        <>
          <Button
            variant="outline"
            aria-label="Hoje"
            title="Ir para hoje"
            className={filterTriggerClass(false, "w-9 px-0 justify-center")}
            onClick={p.onHoje}
            disabled={p.hojeDesabilitado}
          >
            <CalendarCheck size={16} aria-hidden className="text-black/60" />
          </Button>
          <ZoomSwitcher value={p.zoom} onChange={p.onZoom} />
          <Legenda cores={p.cores} podeArrastar={p.podeArrastar} />
        </>
      )}
    </div>
  );
}
