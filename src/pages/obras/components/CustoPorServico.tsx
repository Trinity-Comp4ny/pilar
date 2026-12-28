import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { cn } from "@/lib/utils";
import { useCustoPorServico } from "@/pages/obras/hooks/useCustoPorServico";
import type { CustoServico } from "@/pages/obras/lib/custoPorServico";

const VISIVEIS = 5;

function fraseDoDesvio(desvio: number, fmt: (v: number) => string): string {
  if (Math.abs(desvio) < 0.5) return "No previsto";
  return desvio > 0 ? `${fmt(desvio)} acima do previsto` : `${fmt(-desvio)} abaixo do previsto`;
}

const corDoDesvio = (desvio: number) => (desvio >= 0.5 ? "text-danger-strong" : "text-muted-foreground");

function andamento(s: CustoServico): string {
  const gasto = `${s.gastoPct}% do previsto gasto`;
  if (s.base === "sem_tarefas") return `Sem tarefas para medir · ${gasto}`;
  if (s.base === "sem_gasto") return `${s.avanco}% pronto · nenhuma despesa lançada`;
  return `${s.avanco}% pronto · ${gasto}`;
}

/** Em quanto cada serviço termina se o gasto seguir no ritmo de hoje (spec 219). */
export function CustoPorServico({ obraId }: { obraId: string }) {
  const fmt = useMoneyMask();
  const { data: custo, isError, refetch } = useCustoPorServico(obraId);
  const [todos, setTodos] = useState(false);

  if (!custo && !isError) return <Skeleton className="h-40 w-full rounded-2xl" />;
  const servicos = custo?.servicos ?? [];
  const visiveis = todos ? servicos : servicos.slice(0, VISIVEIS);

  return (
    <Card className="rounded-2xl border border-black/5 bg-white">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-ink">Custo por serviço</h3>
            <p className="text-xs text-muted-foreground">
              Em quanto termina se o gasto seguir no ritmo de hoje. Material comprado antes de usar aumenta a conta.
            </p>
          </div>
          {custo?.projecao && (
            <div className="sm:text-right" data-testid="custo-da-obra">
              <p className="text-xs text-muted-foreground">A obra termina em</p>
              <p className="text-lg font-semibold tabular-nums text-ink">{fmt(custo.projecao.projetado)}</p>
              <p className={cn("text-xs", corDoDesvio(custo.projecao.desvio))}>
                {fraseDoDesvio(custo.projecao.desvio, fmt)}
              </p>
            </div>
          )}
        </div>

        {isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-muted-foreground">Não foi possível calcular o custo por serviço.</p>
            <Button variant="outline" size="sm" onClick={refetch}>
              Tentar de novo
            </Button>
          </div>
        ) : servicos.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Preencha o previsto de cada serviço no Cronograma, em Orçamento, para ver em quanto a obra termina.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-black/5" aria-label="Custo por serviço">
              {visiveis.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5 text-sm">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="truncate text-ink" title={s.caminho}>
                      {s.nome}
                    </p>
                    <p className="text-xs text-muted-foreground">{andamento(s)}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="tabular-nums text-ink">
                      <span className="text-xs text-muted-foreground">
                        {s.base === "pronta" ? "Terminou em" : "Termina em"}
                      </span>{" "}
                      {fmt(s.projetado)}
                    </p>
                    <p className={cn("text-xs", corDoDesvio(s.desvio))}>{fraseDoDesvio(s.desvio, fmt)}</p>
                  </div>
                </li>
              ))}
            </ul>
            {servicos.length > VISIVEIS && (
              <Button variant="ghost" size="sm" onClick={() => setTodos(!todos)}>
                {todos ? "Ver menos" : `Ver todos (${servicos.length})`}
              </Button>
            )}
            {custo && custo.foraDosServicos >= 0.5 && (
              <p className="text-xs text-muted-foreground">
                Há {fmt(custo.foraDosServicos)} em despesas sem serviço previsto, já consideradas no total.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
