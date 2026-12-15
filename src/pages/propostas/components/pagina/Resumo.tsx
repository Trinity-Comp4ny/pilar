import { Lock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { resumoParcelas, revisoesTotais } from "../../lib/escopo";
import type { PropostaFormulario } from "../../hooks/usePropostaFormulario";

export function Resumo({ f, congelada }: { f: PropostaFormulario; congelada: boolean }) {
  const formatCurrency = useMoneyMask();
  const revisoes = revisoesTotais(f.linhas);
  const parcelas = resumoParcelas(f.linhas, f.totais.totalValor);
  const dados = [
    ["Valor total", f.valorTotal ? formatCurrency(f.valorTotal) : "—"],
    ["Prazo", f.prazo ? `${f.prazo} dias úteis` : "—"],
    ["Revisões incluídas", revisoes ? `${revisoes} no total` : "—"],
    ["Parcelas", parcelas ? `${parcelas}, por entrega` : "—"],
  ];

  return (
    <div className="space-y-4">
      <Card className="rounded-xl p-4 shadow-none">
        <h2 className="text-sm font-semibold">Resumo</h2>
        <dl className="mt-1 divide-y divide-border/60">
          {dados.map(([rotulo, valor], i) => (
            <div key={rotulo} className="flex items-baseline justify-between gap-3 py-2.5 text-xs">
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd className={i === 0 ? "text-lg font-semibold tabular-nums" : "font-medium tabular-nums"}>{valor}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="rounded-xl border-brand/50 p-4 shadow-none">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Lock className="h-4 w-4" aria-hidden="true" /> Linha de base
        </h2>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {congelada
            ? "Proposta aceita: escopo, prazos e revisões estão congelados como "
            : "Quando o cliente aceitar, escopo, prazos e revisões ficam congelados como "}
          <b className="font-semibold text-foreground">v1</b>. Tudo o que mudar depois é comparado com ela.
        </p>
      </Card>
    </div>
  );
}
