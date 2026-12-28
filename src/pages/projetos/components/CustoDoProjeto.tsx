import { Card, CardContent } from "@/components/ui/card";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatHoras, formatPercent } from "@/lib/format";
import { useProjetoRentabilidade } from "../hooks/useRentabilidade";

/** O que o projeto já custou, ao lado do que ele recebe. Só para quem vê o financeiro (a RPC confere de novo). */
export function CustoDoProjeto({ projetoId, meta }: { projetoId: string; meta: number | null }) {
  const formatCurrency = useMoneyMask();
  const { data, isPending, isError } = useProjetoRentabilidade(projetoId);

  if (isPending) return <Esqueleto forma="painel" linhas={4} label="Calculando o custo do projeto" />;

  const linha = (rotulo: string, valor: string, apoio?: string) => (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="min-w-0 text-sm">
        {rotulo}
        {apoio && <span className="block text-xs text-muted-foreground">{apoio}</span>}
      </dt>
      <dd className="shrink-0 text-sm font-medium tabular-nums">{valor}</dd>
    </div>
  );

  return (
    <Card>
      <CardContent className="p-4">
        <h3 className="text-sm font-semibold">Custo do projeto</h3>
        {isError || !data ? (
          <p role="alert" className="pt-2 text-sm text-muted-foreground">
            Não foi possível calcular o custo agora.
          </p>
        ) : (
          <dl className="mt-1 divide-y divide-border">
            {linha(
              "Equipe",
              formatCurrency(data.custo_mao_de_obra),
              `${formatHoras(data.horas_consumidas) ?? "0h"} nas disciplinas`
            )}
            {linha("Despesas lançadas", formatCurrency(data.despesas_diretas))}
            {linha("Custo até agora", formatCurrency(data.custo_mao_de_obra + data.despesas_diretas))}
            {linha(
              "Margem bruta",
              data.receitas_total > 0 ? formatPercent(data.margem_bruta_pct) : "Sem receita",
              meta === null ? undefined : `Meta líquida da proposta: ${formatPercent(meta)}`
            )}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
