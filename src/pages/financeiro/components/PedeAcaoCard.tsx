import { differenceInCalendarDays } from "date-fns";
import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { cn } from "@/lib/utils";
import { usePagamentosInformados } from "@/hooks/usePagamentosInformados";
import { usePedeAcao, type TituloAberto } from "../hooks/usePedeAcao";

export function quandoVence(t: Pick<TituloAberto, "tipo" | "data_vencimento">, hoje = new Date()): string {
  const dias = differenceInCalendarDays(new Date(`${t.data_vencimento}T00:00:00`), hoje);
  if (dias < 0) return `Venceu há ${-dias} ${dias === -1 ? "dia" : "dias"}`;
  const verbo = t.tipo === "receita" ? "A receber" : "A pagar";
  return dias === 0 ? `${verbo} hoje` : dias === 1 ? `${verbo} amanhã` : `${verbo} em ${dias} dias`;
}

const LINHA =
  "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand";

interface Props {
  onAbrirLancamento: (id: string) => void;
  onNavigateTab?: (tab: string) => void;
}

/** O que está vencido, o que vence em sete dias e o extrato por conferir. */
export function PedeAcaoCard({ onAbrirLancamento, onNavigateTab }: Props) {
  const formatCurrency = useMoneyMask();
  const { data, isLoading, isError, refetch } = usePedeAcao();
  const informados = usePagamentosInformados().data ?? [];
  // A parcela com comprovante aparece uma vez, no topo: a ação dela é conferir.
  const titulos = data?.titulos.filter((t) => !informados.some((i) => i.receita_id === t.id)) ?? [];
  if (isLoading) return <Esqueleto forma="painel" />;

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-base">Pede sua ação</CardTitle>
        {!!data?.vencidos && (
          <Badge variant="danger">
            {data.vencidos} {data.vencidos === 1 ? "vencido" : "vencidos"}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="px-4">
        {isError || !data ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-sm">
            Não foi possível carregar.
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : titulos.length === 0 && informados.length === 0 && data.aConciliar === 0 ? (
          <p className="px-2 text-sm text-muted-foreground">Nada vencido e nada a vencer nos próximos 7 dias.</p>
        ) : (
          <ul>
            {informados.map((i) => (
              <li key={i.id}>
                <button type="button" className={LINHA} onClick={() => onAbrirLancamento(i.receita_id)}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{i.informado_por_nome}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      <span className="text-info-strong">Comprovante para conferir</span>
                      {` · ${i.receitas?.projetos?.nome ?? i.receitas?.descricao ?? ""}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    + {formatCurrency(i.receitas?.valor ?? 0)}
                  </span>
                </button>
              </li>
            ))}
            {data.aConciliar > 0 && (
              <li>
                <button type="button" className={LINHA} onClick={() => onNavigateTab?.("conciliacao")}>
                  <span className="min-w-0 flex-1 text-sm">
                    {data.aConciliar === 1
                      ? "1 movimentação do extrato para conferir"
                      : `${data.aConciliar} movimentações do extrato para conferir`}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            )}
            {titulos.map((t) => {
              const quando = quandoVence(t);
              // Sem cliente ou fornecedor a descrição já é o título: não repete embaixo.
              const complemento = t.projeto_nome || (t.contraparte_nome ? t.descricao : null);
              return (
                <li key={t.id}>
                  <button type="button" className={LINHA} onClick={() => onAbrirLancamento(t.id)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{t.contraparte_nome || t.descricao}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        <span className={cn(quando.startsWith("Venceu") && "text-danger-mid")}>{quando}</span>
                        {complemento && ` · ${complemento}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-medium tabular-nums">
                      {t.tipo === "receita" ? "+ " : "- "}
                      {formatCurrency(t.valor)}
                    </span>
                  </button>
                </li>
              );
            })}
            {data.mais > 0 && (
              <li>
                <button
                  type="button"
                  className={cn(LINHA, "text-xs text-muted-foreground")}
                  onClick={() => onNavigateTab?.("lancamentos")}
                >
                  {`Mais ${data.mais} em Lançamentos`}
                </button>
              </li>
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
