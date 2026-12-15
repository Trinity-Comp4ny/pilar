import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { NumberInput } from "@/components/forms/NumberInput";
import { formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";
import { cn } from "@/lib/utils";
import type { DisciplinaLinha } from "../../lib/disciplinasCalc";
import { parcelaDa } from "../../lib/escopo";

const COLUNAS = "md:grid md:grid-cols-[minmax(0,1fr)_76px_88px_116px_76px_32px] md:items-start md:gap-2";
// Campos sem moldura até o foco: a tabela lê como tabela e continua editável.
const CAMPO =
  "h-8 border-transparent bg-transparent px-2 text-sm shadow-none hover:border-input focus-visible:border-input";

/** Escopo por disciplina: o que entra, em quanto tempo, quantas revisões e quanto vale. */
export function TabelaEscopo({
  linhas,
  onChange,
  totalValor,
}: {
  linhas: DisciplinaLinha[];
  onChange: (linhas: DisciplinaLinha[]) => void;
  totalValor: number;
}) {
  const mudar = (id: string, patch: Partial<DisciplinaLinha>) =>
    onChange(linhas.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const celula = (rotulo: string, filho: React.ReactNode) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-muted-foreground md:sr-only">{rotulo}</span>
      {filho}
    </label>
  );

  return (
    <Card className="overflow-hidden rounded-xl p-0 shadow-none">
      <div className={cn("hidden border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground", COLUNAS)}>
        <span className="px-2">Disciplina e entregáveis</span>
        <span className="text-right">Prazo (dias)</span>
        <span className="text-right">Revisões</span>
        <span className="text-right">Valor</span>
        <span className="text-right">Parcela %</span>
        <span />
      </div>
      <ul className="divide-y divide-border/60">
        {linhas.map((l, i) => (
          <li key={l.id} className={cn("space-y-2 px-3 py-3", COLUNAS, "md:space-y-0 md:py-2")}>
            <div className="min-w-0">
              <Input
                aria-label={`Disciplina ${i + 1}`}
                placeholder="Nome da disciplina"
                value={l.disciplina}
                onChange={(e) => mudar(l.id, { disciplina: e.target.value })}
                className={cn(CAMPO, "font-medium")}
              />
              <Input
                aria-label={`Entregáveis da disciplina ${i + 1}`}
                placeholder="Entregáveis (pranchas, memoriais...)"
                value={l.entregaveis ?? ""}
                onChange={(e) => mudar(l.id, { entregaveis: e.target.value })}
                className={cn(CAMPO, "h-7 text-xs text-muted-foreground")}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 md:contents">
              {celula(
                "Prazo (dias)",
                <NumberInput
                  aria-label={`Prazo da disciplina ${i + 1}`}
                  value={String(l.prazo_dias ?? "")}
                  onChange={(v) => mudar(l.id, { prazo_dias: v === "" ? undefined : Number(v) })}
                  className={cn(CAMPO, "md:text-right")}
                />
              )}
              {celula(
                "Revisões incluídas",
                <NumberInput
                  aria-label={`Revisões da disciplina ${i + 1}`}
                  value={String(l.revisoes ?? "")}
                  onChange={(v) => mudar(l.id, { revisoes: v === "" ? undefined : Number(v) })}
                  className={cn(CAMPO, "md:text-right")}
                />
              )}
              {celula(
                "Valor",
                <MoneyInput
                  aria-label={`Valor da disciplina ${i + 1}`}
                  value={l.valor_venda === 0 ? "" : formatValorToInput(l.valor_venda)}
                  onChange={(v) => mudar(l.id, { valor_venda: parseCurrencyString(v) })}
                  className={cn(CAMPO, "md:text-right")}
                />
              )}
              {celula(
                "Parcela %",
                <NumberInput
                  aria-label={`Parcela da disciplina ${i + 1}`}
                  value={String(l.parcela_pct ?? "")}
                  placeholder={String(parcelaDa({ ...l, parcela_pct: undefined }, totalValor))}
                  max={100}
                  onChange={(v) => mudar(l.id, { parcela_pct: v === "" ? undefined : Number(v) })}
                  className={cn(CAMPO, "md:text-right")}
                />
              )}
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 max-md:ml-auto max-md:flex"
              aria-label={`Remover disciplina ${i + 1}`}
              onClick={() => onChange(linhas.filter((x) => x.id !== l.id))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      <div className="border-t border-border/60 px-3 py-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            onChange([
              ...linhas,
              { id: crypto.randomUUID(), disciplina: "", horas_estimadas: 0, custo_hora: 0, valor_venda: 0 },
            ])
          }
        >
          <Plus className="mr-1.5 h-4 w-4" /> Adicionar disciplina
        </Button>
      </div>
    </Card>
  );
}
