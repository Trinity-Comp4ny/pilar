import { CalendarRange } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TONE_BADGE, type StatusTone } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDateDisplay } from "@/lib/dateUtils";
import type { EtapaAReceber } from "../lib/etapasAReceber";

// Fora do registry de status de propósito: o registry fica no chunk de entrada, que está colado no teto do bundle.
const SITUACAO: Record<EtapaAReceber["situacao"], { label: string; tone: StatusTone }> = {
  prevista: { label: "Prevista", tone: "info" },
  sem_data: { label: "A receber sem data", tone: "warning" },
};

/** Etapas de cobrança por etapa que ainda não viraram receita: prevista (prazo limite) e a receber sem data. */
export function EtapasAReceberCard({ etapas }: { etapas: EtapaAReceber[] }) {
  const formatCurrency = useMoneyMask();
  const total = etapas.reduce((s, e) => s + e.valor, 0);

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarRange size={18} className="text-muted-foreground" />
          Etapas a faturar
        </CardTitle>
        <CardDescription>
          Cobrança por etapa ainda não concluída{etapas.length > 0 ? `: ${formatCurrency(total)} no total` : ""}. O
          título nasce na conclusão.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div>
          {etapas.map((e) => (
            <div key={e.id} className="flex items-center gap-3 py-2.5 border-b border-border/50 last:border-0">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink-soft truncate">{e.projeto}</p>
                <p className="text-2xs text-ink-disabled truncate">
                  {e.etapa}
                  {e.data ? ` · até ${formatDateDisplay(e.data)}` : ""}
                </p>
              </div>
              <Badge variant="outline" className={cn("border-transparent", TONE_BADGE[SITUACAO[e.situacao].tone])}>
                {SITUACAO[e.situacao].label}
              </Badge>
              <p className="text-sm font-semibold text-ink-soft text-right shrink-0 w-24">{formatCurrency(e.valor)}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
