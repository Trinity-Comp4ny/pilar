import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { type PrazoEvento, ESTADO_CHIP, WEEKDAYS, fmtKey, todayKey, startOfWeek, addDays } from "./eventos";
import { EventoChip } from "./EventoItem";
import { ALTURA_HORA, posicionarDia, temHorario, topoDoMinuto } from "./semanaGrade";

interface SemanaViewProps {
  cursor: Date;
  eventosPorDia: Map<string, PrazoEvento[]>;
  onEventoClick: (evento: PrazoEvento) => void;
}

const HORAS = Array.from({ length: 24 }, (_, h) => h);
const COLUNAS = "grid-cols-[3rem_repeat(7,minmax(0,1fr))]";
const hh = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Semana em grade por hora (como no Google Agenda): prazos no topo, reuniões posicionadas por horário. */
export function SemanaView({ cursor, eventosPorDia, onEventoClick }: SemanaViewProps) {
  const dias = useMemo(() => {
    const start = startOfWeek(cursor);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursor]);

  // Linha do "agora": reavalia a cada minuto.
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Abre perto do horário útil: uma hora antes de agora se hoje está na semana, senão 07:00.
  const rolagem = useRef<HTMLDivElement>(null);
  const hojeNaSemana = dias.some((d) => fmtKey(d) === todayKey());
  useEffect(() => {
    if (!rolagem.current) return;
    const hora = hojeNaSemana ? Math.max(agora.getHours() - 1, 0) : 7;
    rolagem.current.scrollTop = hora * ALTURA_HORA;
    // Só ao trocar de semana: não puxar a rolagem a cada minuto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor]);

  const diaTodoPorDia = dias.map((d) => (eventosPorDia.get(fmtKey(d)) ?? []).filter((e) => !temHorario(e)));
  const temDiaTodo = diaTodoPorDia.some((l) => l.length > 0);
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border bg-card">
      {/* Cabeçalho dos dias */}
      <div className={cn("grid border-b", COLUNAS)}>
        <span />
        {dias.map((d, idx) => {
          const isToday = fmtKey(d) === todayKey();
          return (
            <div key={idx} className="flex flex-col items-center gap-0.5 border-l py-2">
              <span className="text-2xs font-medium uppercase text-muted-foreground">{WEEKDAYS[idx]}</span>
              <span
                className={cn(
                  "text-sm",
                  isToday
                    ? "flex h-7 w-7 items-center justify-center rounded-full bg-brand font-semibold text-ink"
                    : "text-ink"
                )}
              >
                {d.getDate()}
              </span>
            </div>
          );
        })}
      </div>

      {/* Prazos e dias inteiros */}
      {temDiaTodo && (
        <div className={cn("grid max-h-32 overflow-y-auto border-b", COLUNAS)}>
          <span className="pr-2 pt-1.5 text-right text-3xs text-muted-foreground">dia todo</span>
          {diaTodoPorDia.map((lista, idx) => (
            <div key={idx} className="space-y-0.5 border-l p-1">
              {lista.map((e, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onEventoClick(e)}
                  className="block w-full text-left transition-opacity hover:opacity-80"
                  title="Abrir"
                >
                  <EventoChip evento={e} />
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Grade por hora */}
      <div ref={rolagem} className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn("relative grid", COLUNAS)} style={{ height: 24 * ALTURA_HORA }}>
          <div className="relative">
            {HORAS.slice(1).map((h) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-1/2 text-3xs text-muted-foreground"
                style={{ top: h * ALTURA_HORA }}
              >
                {String(h).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {dias.map((d, idx) => {
            const key = fmtKey(d);
            const isToday = key === todayKey();
            const blocos = posicionarDia(eventosPorDia.get(key) ?? [], key);
            return (
              <div key={idx} className={cn("relative border-l", (idx === 5 || idx === 6) && "bg-muted/20")}>
                {HORAS.map((h) => (
                  <Fragment key={h}>
                    <div className="absolute inset-x-0 border-t border-border/60" style={{ top: h * ALTURA_HORA }} />
                  </Fragment>
                ))}
                {blocos.map((b) => (
                  <button
                    key={b.evento.id}
                    type="button"
                    onClick={() => onEventoClick(b.evento)}
                    title={`${b.evento.titulo} · ${hh(b.evento.inicio!)}–${hh(b.evento.fim!)}`}
                    className={cn(
                      "absolute overflow-hidden rounded border-l-2 px-1.5 py-0.5 text-left text-2xs leading-tight transition-opacity hover:opacity-80",
                      b.evento.colega ? b.evento.colega.classe : ESTADO_CHIP[b.evento.estado]
                    )}
                    style={{
                      top: topoDoMinuto(b.inicioMin),
                      height: topoDoMinuto(b.fimMin - b.inicioMin) - 2,
                      left: `calc(${(b.coluna / b.colunas) * 100}% + 2px)`,
                      width: `calc(${100 / b.colunas}% - 4px)`,
                    }}
                  >
                    <span className="block truncate font-medium">{b.evento.titulo}</span>
                    <span className="block truncate text-3xs opacity-80">{hh(b.evento.inicio!)}</span>
                  </button>
                ))}
                {isToday && (
                  <div
                    aria-hidden
                    data-testid="linha-agora"
                    className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-chart-danger"
                    style={{ top: topoDoMinuto(minutosAgora) }}
                  >
                    <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-chart-danger" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
