import { useMoneyMask } from "@/hooks/useMoneyMask";

interface TooltipPayloadEntry {
  color: string;
  name: string;
  value: string | number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  /** Texto antes do rótulo do eixo, ex.: "Semana de ". */
  prefixo?: string;
}

export const CustomTooltip = ({ active, payload, label, prefixo }: CustomTooltipProps) => {
  // Moeda com 2 casas e respeitando "ocultar valores" (antes: "R$ 1.234,5" e valor sempre visível).
  const formatCurrency = useMoneyMask();
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-4 border border-black/10 rounded-lg shadow-lg">
        <p className="font-medium text-sm mb-2">
          {prefixo}
          {label}
        </p>
        {payload.map((entry, index) => (
          <div key={index} className="flex items-center gap-2 text-sm">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-ink-muted">{entry.name}:</span>
            <span className="font-medium">
              {typeof entry.value === "number" ? formatCurrency(entry.value) : `R$ ${entry.value}`}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};
