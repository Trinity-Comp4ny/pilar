import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import {
  agruparDespesas,
  classificarAbc,
  type ClasseAbc,
  type DespesaAgrupavel,
} from "@/pages/obras/lib/despesasAgrupadas";
import { formatNumber } from "@/lib/format";

type Por = "fornecedor" | "item";
const OPCOES: ViewOption<Por>[] = [
  { value: "fornecedor", label: "Por fornecedor" },
  { value: "item", label: "Por item" },
];

const COR_CLASSE: Record<ClasseAbc, string> = {
  A: "bg-danger-soft text-danger-strong",
  B: "bg-warning-soft text-warning-strong",
  C: "bg-muted text-muted-foreground",
};

/** Onde o dinheiro da obra foi: despesas somadas por fornecedor ou por item comprado. */
export function ObraDespesasAgrupadas({
  lancamentos,
  nomeFornecedor,
}: {
  lancamentos: ReadonlyArray<DespesaAgrupavel>;
  nomeFornecedor: ReadonlyMap<string, string>;
}) {
  const formatCurrency = useMoneyMask();
  const [por, setPor] = useState<Por>("fornecedor");
  const grupos = useMemo(() => agruparDespesas(lancamentos, por, nomeFornecedor), [lancamentos, por, nomeFornecedor]);
  const total = grupos.reduce((a, g) => a + g.total, 0);
  const abc = useMemo(() => classificarAbc(grupos), [grupos]);
  if (grupos.length === 0) return null;
  const resumo = (["A", "B", "C"] as const).map((c) => {
    const itens = abc.filter((g) => g.classe === c);
    return {
      classe: c,
      qtd: itens.length,
      pct: total > 0 ? Math.round((itens.reduce((a, g) => a + g.total, 0) / total) * 100) : 0,
    };
  });

  return (
    <Card className="h-full rounded-2xl border border-black/5 bg-white">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-ink">Onde o dinheiro foi</h3>
            <p className="text-xs text-muted-foreground">Despesas da obra somadas por {por}.</p>
          </div>
          <ViewSwitcher options={OPCOES} value={por} onChange={setPor} ariaLabel="Agrupar despesas" />
        </div>
        <p className="text-xs text-muted-foreground" aria-label="Resumo da curva ABC">
          Curva ABC:{" "}
          {resumo.map((r) => `${r.classe} ${r.qtd} ${r.qtd === 1 ? "item" : "itens"} (${r.pct}%)`).join(" · ")}
        </p>
        <ul className="space-y-3">
          {abc.map((g) => {
            const pct = total > 0 ? (g.total / total) * 100 : 0;
            return (
              <li key={g.chave} className="text-sm">
                <div className="flex items-center gap-3">
                  <span
                    title={`Classe ${g.classe}: ${g.acumuladoPct}% do gasto acumulado`}
                    className={cn(
                      "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs font-semibold",
                      COR_CLASSE[g.classe]
                    )}
                  >
                    {g.classe}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-ink">{g.rotulo}</p>
                  <span className="shrink-0 tabular-nums text-ink">{formatCurrency(g.total)}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div className="barra-viva h-full rounded-full bg-brand" style={{ width: `${Math.max(pct, 2)}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {g.lancamentos} {g.lancamentos === 1 ? "lançamento" : "lançamentos"}
                  {g.quantidade != null && ` · ${formatNumber(g.quantidade)}${g.unidade ? ` ${g.unidade}` : ""}`}
                  {total > 0 && ` · ${Math.round(pct)}%`}
                </p>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
