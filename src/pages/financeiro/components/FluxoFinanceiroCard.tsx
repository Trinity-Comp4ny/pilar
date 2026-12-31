import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useGrafico } from "@/components/motion/useGrafico";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate, formatDateShort, formatPercent } from "@/lib/format";
import { hachuraSaida } from "@/lib/graficoHachura";
import { cn } from "@/lib/utils";
import { useCaixaPrevisto } from "../hooks/useCaixaPrevisto";
import { CustomTooltip } from "./CustomTooltip";
import { LegendaGrafico } from "./LegendaGrafico";

export type GraficoView = "periodo" | "previsao" | "margem";

const OPCOES: ViewOption<GraficoView>[] = [
  { value: "periodo", label: "No período" },
  { value: "previsao", label: "Previsão" },
  { value: "margem", label: "Margem" },
];

interface SerieFluxo {
  rotulo: string;
  receitas: number;
  despesas: number;
}

interface Props {
  view: GraficoView;
  onViewChange: (v: GraficoView) => void;
  /** Um ponto por mês ou por dia, conforme o período. */
  serie: SerieFluxo[];
  porDia: boolean;
  mensal: SerieFluxo[];
  onIrParaCarteira?: () => void;
}

const EIXO = { stroke: "hsl(var(--chart-neutral))", fontSize: 12, tickLine: false, axisLine: false } as const;

type Numero = { rotulo: string; valor: string; nota?: string; negativo?: boolean };

function Numeros({ itens }: { itens: Numero[] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3">
      {itens.map((n) => (
        <div key={n.rotulo}>
          <dt className="text-xs text-muted-foreground">{n.rotulo}</dt>
          <dd className={cn("text-lg font-semibold tabular-nums", n.negativo ? "text-danger-mid" : "text-foreground")}>
            {n.valor}
          </dd>
          {n.nota && <dd className="text-xs text-muted-foreground">{n.nota}</dd>}
        </div>
      ))}
    </dl>
  );
}

const ALTURA_MINIMA = 240;

/** Ocupa a altura que sobra no card, sem encolher abaixo do legível. */
function Quadro({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="relative flex-1" style={{ minHeight: ALTURA_MINIMA }}>
      <div className="absolute inset-0">{children}</div>
    </div>
  );
}

const Vazio = () => (
  <p
    className="flex flex-1 items-center justify-center text-sm text-muted-foreground"
    style={{ minHeight: ALTURA_MINIMA }}
  >
    Sem registros no período
  </p>
);

type Ponto = { rotulo: string; entra: number; sai: number; linha: number };

function EntradasESaidas({
  id,
  pontos,
  nomes,
  prefixo,
}: {
  id: string;
  pontos: Ponto[];
  nomes: { entra: string; sai: string; linha: string };
  prefixo?: string;
}) {
  const formatCurrency = useMoneyMask();
  const { serie, dica } = useGrafico(id, pontos);
  return (
    <>
      <Quadro>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={pontos} accessibilityLayer={false} barGap={2} margin={{ top: 8, left: 0, right: 8 }}>
            {hachuraSaida(`saida-${id}`)}
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--chart-grid))" vertical={false} />
            <XAxis dataKey="rotulo" {...EIXO} />
            <YAxis {...EIXO} width={68} tickFormatter={(v: number) => formatCurrency(v, { compact: true })} />
            <ReferenceLine y={0} stroke="hsl(var(--chart-neutral))" />
            <Tooltip {...dica} content={<CustomTooltip prefixo={prefixo} />} />
            <Bar
              {...serie}
              dataKey="entra"
              name={nomes.entra}
              fill="hsl(var(--chart-success))"
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
            />
            <Bar
              {...serie}
              dataKey="sai"
              name={nomes.sai}
              fill={`url(#saida-${id})`}
              stroke="hsl(var(--chart-danger))"
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
            />
            <Line
              {...serie}
              dataKey="linha"
              name={nomes.linha}
              stroke="hsl(var(--foreground))"
              strokeWidth={2}
              dot={pontos.length > 12 ? false : { r: 3, fill: "hsl(var(--foreground))" }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </Quadro>
      <LegendaGrafico entrada={nomes.entra} saida={nomes.sai} linha={nomes.linha} />
      <ul className="sr-only">
        {pontos.map((p) => (
          <li key={p.rotulo}>
            {`${prefixo ?? ""}${p.rotulo}: ${nomes.entra} ${formatCurrency(p.entra)}, ${nomes.sai} ${formatCurrency(p.sai)}, ${nomes.linha} ${formatCurrency(p.linha)}`}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Por dia, o resultado de cada um sobe e desce sem dizer nada: a linha soma o período até ali. */
function pontosDoPeriodo(serie: SerieFluxo[], porDia: boolean): Ponto[] {
  let acumulado = 0;
  return serie.map((p) => {
    const resultado = p.receitas - p.despesas;
    acumulado += resultado;
    return { rotulo: p.rotulo, entra: p.receitas, sai: p.despesas, linha: porDia ? acumulado : resultado };
  });
}

function NoPeriodo({ serie, porDia }: { serie: SerieFluxo[]; porDia: boolean }) {
  const formatCurrency = useMoneyMask();
  if (!serie.some((p) => p.receitas > 0 || p.despesas > 0)) return <Vazio />;
  const receitas = serie.reduce((s, p) => s + p.receitas, 0);
  const despesas = serie.reduce((s, p) => s + p.despesas, 0);
  const pontos = pontosDoPeriodo(serie, porDia);
  return (
    <>
      <Numeros
        itens={[
          { rotulo: "Receitas", valor: formatCurrency(receitas) },
          { rotulo: "Despesas", valor: formatCurrency(despesas) },
          { rotulo: "Resultado", valor: formatCurrency(receitas - despesas), negativo: receitas < despesas },
        ]}
      />
      <EntradasESaidas
        id="financeiro-periodo"
        pontos={pontos}
        nomes={{ entra: "Receitas", sai: "Despesas", linha: porDia ? "Resultado acumulado" : "Resultado" }}
      />
    </>
  );
}

/** Saldo das próximas oito semanas pelo que já está lançado (SPEC 181): não é meta nem palpite. */
function Previsao({ onIrParaCarteira }: { onIrParaCarteira?: () => void }) {
  const formatCurrency = useMoneyMask();
  const { data, isLoading, isError, refetch } = useCaixaPrevisto();

  if (isLoading) return <Esqueleto forma="painel" />;
  if (isError || !data)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        Não foi possível calcular a previsão de caixa.
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  if (data.contas === 0)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-soft">
        Cadastre a conta do banco e o saldo dela para ver a previsão.
        {onIrParaCarteira && (
          <Button variant="outline" size="sm" onClick={onIrParaCarteira}>
            Cadastrar conta
          </Button>
        )}
      </div>
    );

  const { semanas, menor, receber_vencido: vencido } = data;
  const ultima = semanas[semanas.length - 1];
  return (
    <>
      <Numeros
        itens={[
          { rotulo: "Saldo hoje", valor: formatCurrency(data.saldo_hoje), negativo: data.saldo_hoje < 0 },
          {
            rotulo: "Menor saldo previsto",
            valor: formatCurrency(menor.saldo),
            nota: `em ${formatDate(menor.dia)}`,
            negativo: menor.saldo < 0,
          },
          {
            rotulo: "Saldo no fim",
            valor: formatCurrency(ultima.saldo),
            nota: `em ${formatDate(ultima.fim)}`,
            negativo: ultima.saldo < 0,
          },
        ]}
      />
      <EntradasESaidas
        id="financeiro-previsao"
        prefixo="Semana de "
        pontos={semanas.map((s) => ({ rotulo: formatDateShort(s.inicio), entra: s.entra, sai: s.sai, linha: s.saldo }))}
        nomes={{ entra: "Entra", sai: "Sai", linha: "Saldo no fim da semana" }}
      />
      {vencido.qtd > 0 && (
        <p className="text-xs text-muted-foreground">
          {`Fora da conta: ${formatCurrency(vencido.valor)} a receber já vencidos, sem data certa para entrar.`}
        </p>
      )}
    </>
  );
}

function Margem({ mensal }: { mensal: SerieFluxo[] }) {
  // Mês sem receita não tem margem: fica fora, em vez de aparecer como 0%.
  const pontos = mensal
    .filter((m) => m.receitas > 0)
    .map((m) => ({ rotulo: m.rotulo, margem: ((m.receitas - m.despesas) / m.receitas) * 100 }));
  const { serie, dica } = useGrafico("financeiro-margem", pontos);
  if (pontos.length === 0) return <Vazio />;

  const receitas = mensal.reduce((s, m) => s + m.receitas, 0);
  const despesas = mensal.reduce((s, m) => s + m.despesas, 0);
  const ordenados = [...pontos].sort((a, b) => b.margem - a.margem);
  const melhor = ordenados[0];
  const pior = ordenados[ordenados.length - 1];
  const doPeriodo = ((receitas - despesas) / receitas) * 100;
  return (
    <>
      <Numeros
        itens={[
          { rotulo: "Margem do período", valor: formatPercent(doPeriodo), negativo: doPeriodo < 0 },
          ...(pontos.length > 1
            ? [
                { rotulo: "Melhor mês", valor: formatPercent(melhor.margem), nota: melhor.rotulo },
                { rotulo: "Pior mês", valor: formatPercent(pior.margem), nota: pior.rotulo, negativo: pior.margem < 0 },
              ]
            : []),
        ]}
      />
      <Quadro>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={pontos} accessibilityLayer={false} margin={{ top: 8, left: 0, right: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--chart-grid))" vertical={false} />
            <XAxis dataKey="rotulo" {...EIXO} />
            <YAxis {...EIXO} width={48} tickFormatter={(v: number) => formatPercent(v, 0)} />
            <ReferenceLine y={0} stroke="hsl(var(--chart-neutral))" />
            <Tooltip {...dica} formatter={(v: number) => formatPercent(v)} />
            <Area
              {...serie}
              dataKey="margem"
              name="Margem"
              stroke="hsl(var(--c-green-700))"
              strokeWidth={2}
              fill="hsl(var(--chart-success))"
              fillOpacity={0.18}
              dot={{ r: 3, fill: "hsl(var(--c-green-700))", fillOpacity: 1 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </Quadro>
      <ul className="sr-only">
        {pontos.map((p) => (
          <li key={p.rotulo}>{`${p.rotulo}: margem de ${formatPercent(p.margem)}`}</li>
        ))}
      </ul>
    </>
  );
}

/** Fluxo da Visão Geral: o período escolhido, as próximas oito semanas e a margem. */
export function FluxoFinanceiroCard({ view, onViewChange, serie, porDia, mensal, onIrParaCarteira }: Props) {
  return (
    <Card className="flex h-full w-full flex-col">
      <CardHeader className="flex flex-col gap-3 space-y-0 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle className="text-base">Fluxo financeiro</CardTitle>
          <CardDescription>
            {view === "periodo"
              ? `Receitas e despesas de cada ${porDia ? "dia" : "mês"}, pagas e em aberto`
              : view === "previsao"
                ? "Saldo do banco nas próximas 8 semanas, pelo que já está lançado"
                : "De cada R$ 100 de receita, quanto sobra depois das despesas"}
          </CardDescription>
        </div>
        <ViewSwitcher
          options={OPCOES}
          value={view}
          onChange={onViewChange}
          ariaLabel="Tipo de gráfico"
          larguraTotalNoMobile
        />
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {view === "periodo" ? (
          <NoPeriodo serie={serie} porDia={porDia} />
        ) : view === "previsao" ? (
          <Previsao onIrParaCarteira={onIrParaCarteira} />
        ) : (
          <Margem mensal={mensal} />
        )}
      </CardContent>
    </Card>
  );
}
