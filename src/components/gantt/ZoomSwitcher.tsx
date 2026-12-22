import type { ZoomLevel } from "@/lib/cronograma";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";

const OPCOES: ViewOption<ZoomLevel>[] = [
  { value: "weeks", label: "Semana" },
  { value: "months", label: "Mês" },
  { value: "quarters", label: "Trimestre" },
];

/** Escala de tempo dos cronogramas (semanas, meses ou trimestres). Um só controle para os três Gantts (SPEC 127). */
export function ZoomSwitcher({ value, onChange }: { value: ZoomLevel; onChange: (zoom: ZoomLevel) => void }) {
  return <ViewSwitcher options={OPCOES} value={value} onChange={onChange} ariaLabel="Escala do cronograma" />;
}
