import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AgendaView } from "@/components/calendario/AgendaView";
import { CalendarioLegenda } from "@/components/calendario/EventoItem";
import { MesView } from "@/components/calendario/MesView";
import { type PrazoEvento, buildEventosProjetos, groupByDia } from "@/components/calendario/eventos";
import { labelPeriodo, useCalendarioNav } from "@/components/calendario/useCalendario";
import type { ObraCronograma } from "@/pages/projetos/hooks/useObrasCronograma";
import { buildEventosObras } from "@/pages/projetos/lib/obrasNoCronograma";
import type { Projeto } from "@/types/projetos";

interface CronogramaCalendarioProps {
  projetos: Projeto[];
  obras: ObraCronograma[];
  isMobile: boolean;
}

/** Visão Calendário do cronograma geral (SPEC 190): prazo de projeto, disciplina e obra no mês. */
export function CronogramaCalendario({ projetos, obras, isMobile }: CronogramaCalendarioProps) {
  const navigate = useNavigate();
  const { cursor, step, goHoje } = useCalendarioNav();
  const eventos = useMemo(
    () => [...buildEventosProjetos(projetos, "todos", "todos", ""), ...buildEventosObras(obras)],
    [projetos, obras]
  );
  const porDia = useMemo(() => groupByDia(eventos), [eventos]);
  const abrir = (e: PrazoEvento) =>
    navigate(e.camada === "obra" ? `/obras/${e.id}?tab=cronograma` : `/projetos/${e.projetoId}#cronograma`);

  return (
    <div className="flex flex-col gap-3 md:min-h-0 md:flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Mês anterior" onClick={() => step(-1)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Próximo mês" onClick={() => step(1)}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button variant="outline" className="h-9" onClick={goHoje}>
          Hoje
        </Button>
        <h2 className="text-sm font-semibold" aria-live="polite">
          {labelPeriodo("mes", cursor)}
        </h2>
        <div className="ml-auto max-md:hidden">
          <CalendarioLegenda camadas={["projeto", "disciplina", "obra"]} />
        </div>
      </div>
      <div className="md:min-h-0 md:flex-1 md:overflow-y-auto">
        {/* Em 390px a grade de 7 colunas é ilegível: entra a lista do mês. */}
        {isMobile ? (
          <AgendaView cursor={cursor} eventos={eventos} onEventoClick={abrir} />
        ) : (
          <MesView cursor={cursor} eventosPorDia={porDia} onEventoClick={abrir} />
        )}
      </div>
    </div>
  );
}
