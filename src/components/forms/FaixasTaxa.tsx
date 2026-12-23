import { Trash2 } from "lucide-react";
import { NumberInput } from "@/components/forms/NumberInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { MeioRascunho } from "@/lib/meiosRecebimentoForm";

type Faixas = MeioRascunho["faixas"];

/** Taxa do cartão por número de parcelas: cada linha vale daquele número até a próxima. */
export function FaixasTaxa({ value, onChange }: { value: Faixas; onChange: (f: Faixas) => void }) {
  const mudar = (j: number, patch: Partial<Faixas[number]>) =>
    onChange(value.map((f, k) => (k === j ? { ...f, ...patch } : f)));

  return value.map((f, j) => (
    <div key={j} className="flex items-end gap-3">
      <div className="w-[140px] space-y-1.5">
        <Label>A partir de (parcelas)</Label>
        <NumberInput
          aria-label="A partir de (parcelas)"
          min={1}
          max={24}
          className="h-8 text-xs"
          value={f.parcelas}
          onChange={(parcelas) => mudar(j, { parcelas })}
        />
      </div>
      <div className="w-[120px] space-y-1.5">
        <Label>Taxa (%)</Label>
        <NumberInput
          aria-label="Taxa (%)"
          allowDecimal
          min={0}
          max={99.9}
          suffix="%"
          className="h-8 text-xs"
          value={f.taxa}
          onChange={(taxa) => mudar(j, { taxa })}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Remover faixa"
        onClick={() => onChange(value.filter((_, k) => k !== j))}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  ));
}
