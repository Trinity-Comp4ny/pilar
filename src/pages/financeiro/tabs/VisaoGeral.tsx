import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { formatPercent } from "@/lib/format";
import { CollapsibleKpiSection } from "@/components/CollapsibleKpiSection";
import { KpiResumo } from "@/components/KpiResumo";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { KPICard } from "@/components/KPICard";
import { DataFrescor } from "@/components/DataFrescor";
import { Button } from "@/components/ui/button";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { CategoriaDetalheDialog } from "../components/CategoriaDetalheDialog";
import { CategoriaRoscaCard } from "../components/CategoriaRoscaCard";
import { EtapasAReceberCard } from "../components/EtapasAReceberCard";
import { FinanceErrorState } from "../components/FinanceErrorState";
import { FluxoFinanceiroCard, type GraficoView } from "../components/FluxoFinanceiroCard";
import { LancamentosRecentesCard } from "../components/LancamentosRecentesCard";
import { ParticipacaoCard, ResultadoProjetosCard, VencimentosCard } from "../components/PaineisDaVisao";
import { PedeAcaoCard } from "../components/PedeAcaoCard";
import { useEtapasAReceber } from "../hooks/useEtapasAReceber";
import { useFinanceData } from "@/pages/financeiro/hooks/useFinanceData";
import { useFinanceFilter } from "../hooks/useFinanceFilter";
import { useFinanceiroVisao } from "../hooks/useFinanceiroVisao";
import { juntarMenores } from "../lib/participacao";

function VisaoGeralSkeleton() {
  return (
    <div className="space-y-4 w-full max-w-none">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4 w-full">
        {[1, 2, 3, 4, 5].map((i) => (
          <Card key={i} className="w-full">
            <CardHeader className="pb-2">
              <Skeleton className="h-3 w-24" />
            </CardHeader>
            <CardContent className="space-y-2">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="w-full">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[350px] w-full" />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
        {[1, 2].map((i) => (
          <Card key={i} className="w-full">
            <CardHeader>
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-[320px] w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

interface VisaoGeralProps {
  /** Troca de aba dentro do Financeiro (ex.: atalho "Ver todos" → Lançamentos). */
  onNavigateTab?: (tab: string) => void;
  /** Abre o seletor de tipo de lançamento (botão global "Novo lançamento" do header). */
  onNovoLancamento?: () => void;
}

export default function VisaoGeral({ onNavigateTab, onNovoLancamento }: VisaoGeralProps) {
  const { visualizacao, dateFrom, dateTo } = useFinanceFilter();
  const {
    data: dashboardData,
    isLoading,
    isFetching,
    dataUpdatedAt,
    isError,
    isPlaceholderData,
    refetch,
  } = useFinanceData(dateFrom, dateTo);
  const visao = useFinanceiroVisao(dateFrom, dateTo);
  const { data: etapasAReceber = [] } = useEtapasAReceber();
  const formatCurrency = useMoneyMask();
  const [, setSearchParams] = useSearchParams();

  const [detalheCategoria, setDetalheCategoria] = useState<"receitas" | "despesas" | null>(null);
  const [chartView, setChartView] = useState<GraficoView>("periodo");

  if (isLoading) return <VisaoGeralSkeleton />;

  if (isError) return <FinanceErrorState onRetry={() => void refetch()} />;

  const stats = dashboardData?.stats || {
    receitasTotal: 0,
    receitasMes: 0,
    despesasTotal: 0,
    despesasMes: 0,
    saldo: 0,
    aReceber: { total: 0, count: 0 },
    aPagar: { total: 0, count: 0 },
  };
  const categoriaData = dashboardData?.categoriaData || [];
  const despesasCategoriaData = dashboardData?.despesasCategoriaData || [];

  const mensal = (dashboardData?.chartData ?? []).map(({ mes, ...m }) => ({ rotulo: mes, ...m }));
  // Um mês só daria uma coluna sozinha: aí o gráfico abre os dias.
  const porDia = visualizacao === "dia" || mensal.length === 1;
  const serie = porDia
    ? (dashboardData?.chartDataDiario ?? []).map(({ dia, ...d }) => ({ rotulo: dia, ...d }))
    : mensal;

  const vencido = visao.data?.vencido;
  const emAberto = (count: number, atrasado = 0) =>
    atrasado > 0
      ? ({ subtitle: `${formatCurrency(atrasado)} vencidos`, subtitleTone: "danger" } as const)
      : { subtitle: `${count} lançamento(s) pendente(s)` };
  const contas = visao.data?.contas ?? [];
  const clientes = visao.data?.clientes ?? [];

  const margem = stats.receitasTotal > 0 ? formatPercent((stats.saldo / stats.receitasTotal) * 100) : "0%";

  const abrirLancamento = (id: string) => {
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      params.set("lancamento", id);
      return params;
    });
    onNavigateTab?.("lancamentos");
  };

  const provisorio = cn(
    "transition-opacity duration-200 motion-reduce:transition-none",
    isPlaceholderData && "opacity-50 delay-100"
  );
  const irParaCarteira = onNavigateTab && (() => onNavigateTab("carteira"));

  return (
    <div className="w-full max-w-none space-y-4">
      {/* Esmaecido = ainda é o número do período anterior. */}
      <div aria-busy={isPlaceholderData} className={provisorio}>
        {/* KPIs uniformes: Lucro líquido é o primeiro do grid (métrica da tagline), margem no subtítulo.
          Os 5 numa linha pela largura real (container): em 1440 px o grid de 3 colunas quebrava
          em 2 linhas (~220 px). O "Atualizado" divide a linha do gatilho, e a faixa recolhe com
          resumo (auditoria de espaço, 2026-11). */}
        <CollapsibleKpiSection
          storageKey="financeiro-visao"
          controls={<DataFrescor updatedAt={dataUpdatedAt} isFetching={isFetching} onRefresh={() => void refetch()} />}
          resumo={
            <KpiResumo
              itens={[
                {
                  texto: `lucro ${formatCurrency(stats.saldo, { compact: true })} (${margem})`,
                  alerta: stats.saldo < 0,
                },
                { texto: `receitas ${formatCurrency(stats.receitasTotal, { compact: true })}` },
                { texto: `despesas ${formatCurrency(stats.despesasTotal, { compact: true })}` },
                { texto: `a receber ${formatCurrency(stats.aReceber.total, { compact: true })}` },
                { texto: `a pagar ${formatCurrency(stats.aPagar.total, { compact: true })}` },
              ]}
            />
          }
        >
          <div className="@container pb-2">
            <div className="grid w-full grid-cols-2 gap-2 @3xl:grid-cols-3 @5xl:grid-cols-5">
              <KPICard
                density="compact"
                emphasis="primary"
                className="col-span-2 @3xl:col-span-1"
                label="Lucro líquido"
                value={stats.saldo}
                tone={stats.saldo >= 0 ? "positive" : "danger"}
                subtitle={`Margem de ${margem}`}
              />
              <KPICard
                density="compact"
                label="Receitas totais"
                value={stats.receitasTotal}
                tone="positive"
                delta={{ value: Number(stats.receitasMes) }}
              />
              <KPICard
                density="compact"
                label="Despesas totais"
                value={stats.despesasTotal}
                delta={{ value: Number(stats.despesasMes), invert: true }}
              />
              <KPICard
                density="compact"
                label="A receber"
                value={stats.aReceber.total}
                tone="positive"
                {...emAberto(stats.aReceber.count, vencido?.receber)}
              />
              <KPICard
                density="compact"
                label="A pagar"
                value={stats.aPagar.total}
                {...emAberto(stats.aPagar.count, vencido?.pagar)}
              />
            </div>
          </div>
        </CollapsibleKpiSection>
      </div>

      <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className={provisorio}>
          <FluxoFinanceiroCard
            view={chartView}
            onViewChange={setChartView}
            serie={serie}
            porDia={porDia}
            mensal={mensal}
            onIrParaCarteira={irParaCarteira}
          />
        </div>
        <PedeAcaoCard onAbrirLancamento={abrirLancamento} onNavigateTab={onNavigateTab} />
      </div>

      <div className={cn("grid w-full grid-cols-1 gap-4 lg:grid-cols-2", provisorio)}>
        <CategoriaRoscaCard
          id="financeiro-receitas"
          titulo="Receitas por categoria"
          descricao="De onde vem o dinheiro"
          data={categoriaData}
          onVerDetalhes={() => setDetalheCategoria("receitas")}
        />
        <CategoriaRoscaCard
          id="financeiro-despesas"
          titulo="Despesas por categoria"
          descricao="Para onde vai o dinheiro"
          data={despesasCategoriaData}
          onVerDetalhes={() => setDetalheCategoria("despesas")}
        />
      </div>

      {visao.isError ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-5 text-sm">
            Não foi possível carregar vencimentos, projetos, contas e clientes.
            <Button variant="outline" size="sm" onClick={() => void visao.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className={cn("grid w-full grid-cols-1 gap-4 lg:grid-cols-2", provisorio)}>
          {visao.data ? (
            <>
              <VencimentosCard vencimentos={visao.data.vencimentos} />
              <ResultadoProjetosCard projetos={visao.data.projetos} total={visao.data.projetos_total} />
            </>
          ) : (
            <>
              <Esqueleto forma="painel" />
              <Esqueleto forma="painel" />
            </>
          )}
        </div>
      )}

      {etapasAReceber.length > 0 && <EtapasAReceberCard etapas={etapasAReceber} />}

      <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {visao.data && !visao.isError && (
          <>
            <ParticipacaoCard
              titulo="Saldo por conta"
              descricao={`${formatCurrency(contas.reduce((s, c) => s + c.saldo, 0))} hoje, pelo que está lançado`}
              partes={juntarMenores(
                contas.map((c) => ({ name: c.nome, value: c.saldo, color: "hsl(var(--c-blue-500))" })),
                5
              )}
              vazio={
                irParaCarteira ? (
                  <Button variant="outline" size="sm" onClick={irParaCarteira}>
                    Cadastrar conta
                  </Button>
                ) : (
                  "Nenhuma conta cadastrada."
                )
              }
            />
            <ParticipacaoCard
              titulo="Receita por cliente"
              descricao="Quanto cada cliente pesa na receita do período"
              partes={juntarMenores(
                clientes.map((c) => ({ name: c.nome, value: c.valor, color: "hsl(var(--c-green-700))" })),
                4,
                (n) => `Outros ${n} clientes`
              )}
              vazio="Sem receitas no período."
            />
          </>
        )}
        <LancamentosRecentesCard
          onNovoLancamento={onNovoLancamento}
          onVerTodos={() => onNavigateTab?.("lancamentos")}
        />
      </div>

      <CategoriaDetalheDialog
        open={detalheCategoria === "receitas"}
        onOpenChange={(v) => !v && setDetalheCategoria(null)}
        titulo="Detalhamento de receitas"
        descricao="Receitas por categoria no período"
        tone="positive"
        data={categoriaData}
      />
      <CategoriaDetalheDialog
        open={detalheCategoria === "despesas"}
        onOpenChange={(v) => !v && setDetalheCategoria(null)}
        titulo="Detalhamento de despesas"
        descricao="Despesas por categoria no período"
        tone="danger"
        data={despesasCategoriaData}
      />
    </div>
  );
}
