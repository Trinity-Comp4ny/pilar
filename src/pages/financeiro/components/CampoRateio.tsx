import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { RateioLinha } from "../lib/lancamentoFormSchema";

function RateioSomaBadge({ rateios }: { rateios: { percentual: string }[] }) {
  const soma = rateios.reduce((acc, r) => acc + Number(r.percentual || 0), 0);
  const ok = Math.abs(soma - 100) < 0.01;
  return (
    <Badge
      variant="secondary"
      className={cn("tabular-nums", ok ? "bg-positive/10 text-positive-strong" : "bg-warning-soft text-warning-strong")}
    >
      Soma: {soma.toFixed(2)}%
    </Badge>
  );
}

interface Props {
  ligado: boolean;
  onLigar: (v: boolean) => void;
  rateios: RateioLinha[];
  setRateios: React.Dispatch<React.SetStateAction<RateioLinha[]>>;
  centrosCusto: { id: string; nome: string; codigo: string | null }[];
}

/** Rateio do lançamento entre centros de custo (percentuais que somam 100). */
export function CampoRateio({ ligado: rateioOn, onLigar, rateios, setRateios, centrosCusto }: Props) {
  return (
    <div className="md:col-span-2 space-y-2 rounded-md border p-3 bg-muted/20">
      <div className="flex items-center justify-between">
        <Label>Rateio entre centros de custo</Label>
        <button
          type="button"
          className={cn(
            "text-xs px-2 py-0.5 rounded border",
            rateioOn ? "bg-brand text-ink border-brand" : "bg-transparent text-muted-foreground"
          )}
          onClick={() => {
            const next = !rateioOn;
            onLigar(next);
            if (next && rateios.length === 0) {
              setRateios([
                { centro_custo_id: "", percentual: "" },
                { centro_custo_id: "", percentual: "" },
              ]);
            }
          }}
        >
          {rateioOn ? "ON" : "OFF"}
        </button>
      </div>
      {rateioOn && (
        <>
          <div className="space-y-1.5">
            {rateios.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <Select
                  value={r.centro_custo_id}
                  onValueChange={(v) =>
                    setRateios((prev) => prev.map((p, idx) => (idx === i ? { ...p, centro_custo_id: v } : p)))
                  }
                >
                  <SelectTrigger className="h-8 flex-1 text-xs">
                    <SelectValue placeholder="Centro" />
                  </SelectTrigger>
                  <SelectContent>
                    {centrosCusto.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.codigo ? `${c.codigo} — ` : ""}
                        {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  placeholder="%"
                  className="h-8 w-20 text-xs"
                  value={r.percentual}
                  onChange={(e) =>
                    setRateios((prev) => prev.map((p, idx) => (idx === i ? { ...p, percentual: e.target.value } : p)))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-danger-mid"
                  onClick={() => setRateios((prev) => prev.filter((_, idx) => idx !== i))}
                  aria-label="Remover rateio"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-xs">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRateios((prev) => [...prev, { centro_custo_id: "", percentual: "" }])}
            >
              <Plus className="h-3 w-3 mr-1" />
              Adicionar centro
            </Button>
            <RateioSomaBadge rateios={rateios} />
          </div>
        </>
      )}
    </div>
  );
}
