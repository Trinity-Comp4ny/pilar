import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { erroDosMarcos, novoMarco, somaPercentuais, valorDoMarco, type MarcoRascunho } from "../lib/marcosCobranca";

interface Props {
  marcos: MarcoRascunho[];
  onChange: (marcos: MarcoRascunho[]) => void;
  /** Valor do contrato: base para o valor calculado de cada etapa. */
  contrato: number;
}

/** Cobrança por etapa: percentual (a soma fecha 100%), valor calculado, prazo limite e dias para pagar. */
export function MarcosCobrancaEditor({ marcos, onChange, contrato }: Props) {
  const soma = somaPercentuais(marcos);
  const erro = erroDosMarcos(marcos);
  const percentuais = marcos.map((m) => Number(String(m.percentual).replace(",", ".")) || 0);

  const mudar = (chave: string, campo: keyof MarcoRascunho, valor: string) =>
    onChange(marcos.map((m) => (m.chave === chave ? { ...m, [campo]: valor } : m)));

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {marcos.map((m, i) => (
          <li key={m.chave} className="space-y-2 rounded-lg border p-3">
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={`marco-nome-${m.chave}`} className="text-xs">
                  Etapa {i + 1}
                </Label>
                <Input
                  id={`marco-nome-${m.chave}`}
                  value={m.nome}
                  onChange={(e) => mudar(m.chave, "nome", e.target.value)}
                  placeholder="Ex: Entrada, Estudo preliminar, Entrega"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`marco-pct-${m.chave}`} className="text-xs">
                  Percentual
                </Label>
                <div className="relative">
                  <Input
                    id={`marco-pct-${m.chave}`}
                    inputMode="decimal"
                    value={m.percentual}
                    onChange={(e) => mudar(m.chave, "percentual", e.target.value)}
                    className="pr-6 text-right"
                    placeholder="0"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    %
                  </span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 items-end gap-3">
              <div className="space-y-1.5">
                <span className="text-xs text-muted-foreground">Valor</span>
                <p className="h-9 content-center text-sm font-medium tabular-nums">
                  {contrato > 0 ? formatCurrency(valorDoMarco(contrato, percentuais, i)) : "Defina o valor"}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`marco-prazo-${m.chave}`} className="text-xs">
                  Prazo limite
                </Label>
                <DatePicker
                  id={`marco-prazo-${m.chave}`}
                  value={m.prazo_limite}
                  onChange={(v) => mudar(m.chave, "prazo_limite", v)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`marco-dias-${m.chave}`} className="text-xs">
                  Pagar em (dias)
                </Label>
                <Input
                  id={`marco-dias-${m.chave}`}
                  type="number"
                  min="0"
                  max="365"
                  value={m.dias_para_pagar}
                  onChange={(e) => mudar(m.chave, "dias_para_pagar", e.target.value)}
                />
              </div>
            </div>
            {marcos.length > 1 && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange(marcos.filter((x) => x.chave !== m.chave))}
                  aria-label={`Remover etapa ${i + 1}`}
                >
                  <Trash2 className="h-4 w-4" /> Remover
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...marcos, novoMarco()])}>
          <Plus className="h-4 w-4" /> Adicionar etapa
        </Button>
        <p
          role="status"
          className={cn(
            "text-sm font-medium tabular-nums",
            soma === 100 ? "text-success-strong" : "text-warning-strong"
          )}
        >
          Soma: {soma}%
        </p>
      </div>
      {erro && soma !== 100 && <p className="text-xs text-muted-foreground">{erro}</p>}
      <p className="text-xs text-muted-foreground">
        O título a receber nasce quando a etapa é concluída: vencimento = data de conclusão + dias para pagar. Antes
        disso a etapa fica prevista no prazo limite; sem prazo limite, em "A receber sem data".
      </p>
    </div>
  );
}
