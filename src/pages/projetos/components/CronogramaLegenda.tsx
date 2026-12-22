import { DISCIPLINA_STATUS_COLORS } from "@/lib/cronograma";
import { rotuloStatusDisciplina } from "@/lib/disciplinaStatus";
import { cn } from "@/lib/utils";

export interface MarkerDef {
  id: string;
  pct: number;
  label: string;
  lineClass: string;
  chipClass: string;
  chipRow: 0 | 1;
}

interface Props {
  marcadores: MarkerDef[];
  podeArrastar: boolean;
  temPrevisao: boolean;
}

export function CronogramaLegenda({ marcadores, podeArrastar, temPrevisao }: Props) {
  return (
    <div className="flex items-center justify-center flex-wrap gap-4 text-xs text-muted-foreground">
      {Object.entries(DISCIPLINA_STATUS_COLORS).map(([status, colors]) => (
        <div key={status} className="flex items-center gap-1.5">
          <div className={cn("h-2.5 w-6 rounded-sm", colors.bar)} />
          <span>{rotuloStatusDisciplina(status)}</span>
        </div>
      ))}
      {marcadores.map((marker) => (
        <div key={marker.id} className="flex items-center gap-1.5">
          <div className={cn("h-2.5 w-0.5", marker.lineClass)} />
          <span>
            {marker.id === "inicio" && "Início do projeto"}
            {marker.id === "hoje" && "Hoje"}
            {marker.id === "previsao" && "Prazo do projeto (entrega)"}
          </span>
        </div>
      ))}
      <div className="flex items-center gap-1.5">
        <div className="h-1 w-6 rounded-full bg-muted-foreground/40" />
        <span>Data combinada</span>
      </div>
      {temPrevisao && (
        <div className="flex items-center gap-1.5">
          <div className="h-3 border-l-2 border-dashed border-foreground" />
          <span>Previsão informada, a decidir</span>
        </div>
      )}
      {podeArrastar && (
        <div className="flex items-center gap-1.5 text-muted-foreground/50">
          <span>↔</span>
          <span>Arraste as bordas para ajustar datas</span>
        </div>
      )}
    </div>
  );
}
