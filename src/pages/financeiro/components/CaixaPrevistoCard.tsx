import {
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useIsMobile } from "@/hooks/use-mobile";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate, formatDateShort } from "@/lib/format";
import { hachuraSaida } from "@/lib/graficoHachura";
import { cn } from "@/lib/utils";
import { useCaixaPrevisto } from "../hooks/useCaixaPrevisto";
import { CustomTooltip } from "./CustomTooltip";

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: number; nota?: string }) {
  const formatCurrency = useMoneyMask();
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd
        className={cn(
          "text-2xl font-semibold tabular-nums md:text-xl",
          valor < 0 ? "text-danger-mid" : "text-foreground"
        )}
      >
        {formatCurrency(valor)}
      </dd>
      {nota && <dd className="text-xs text-muted-foreground">{nota}</dd>}
    </div>
  );
}

/** Saldo de hoje e das próximas oito semanas (SPEC 181). Só o que já está lançado: não é meta nem palpite. */
export function CaixaPrevistoCard({ onIrParaCarteira }: { onIrParaCarteira?: () => void }) {
  const formatCurrency = useMoneyMask();
  const celular = useIsMobile();
  const { data, isLoading, isError, refetch } = useCaixaPrevisto();

  if (isLoading) return <Esqueleto forma="painel" />;
  if (isError || !data)
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-5 text-sm">
          Não foi possível calcular a previsão de caixa.
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );

  const { semanas, menor, receber_vencido: vencido } = data;
  const linhas = semanas.map((s) => ({ ...s, semana: formatDateShort(s.inicio) }));

  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Caixa das próximas 8 semanas</CardTitle>
        <CardDescription>
          {celular ? "Pelo que já está lançado." : "Pelo vencimento do que já está lançado e das faturas em aberto."}
          {!celular &&
            vencido.qtd > 0 &&
            ` Fora da conta: ${formatCurrency(vencido.valor)} a receber já vencidos, sem data certa para entrar.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {data.contas === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-soft">
            Cadastre a conta do banco e o saldo dela para ver a previsão.
            {onIrParaCarteira && (
              <Button variant="outline" size="sm" onClick={onIrParaCarteira}>
                Cadastrar conta
              </Button>
            )}
          </div>
        ) : (
          <>
            <dl className="flex flex-wrap gap-x-10 gap-y-3">
              <Numero rotulo="Saldo hoje" valor={data.saldo_hoje} />
              <Numero rotulo="Menor saldo previsto" valor={menor.saldo} nota={`em ${formatDate(menor.dia)}`} />
              {celular && vencido.qtd > 0 && (
                <Numero
                  rotulo="A receber vencido"
                  valor={vencido.valor}
                  nota={`${vencido.qtd} ${vencido.qtd === 1 ? "lançamento, fora" : "lançamentos, fora"} da previsão`}
                />
              )}
            </dl>
            {/* No celular os números bastam: oito barras em 300 px não se leem. */}
            {!celular && (
              <>
                <div aria-hidden="true" className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={linhas} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
                      {hachuraSaida("saida-caixa")}
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--chart-grid))" vertical={false} />
                      <XAxis
                        dataKey="semana"
                        stroke="hsl(var(--chart-neutral))"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="hsl(var(--chart-neutral))"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                        width={72}
                        tickFormatter={(v: number) => formatCurrency(v, { compact: true })}
                      />
                      <ReferenceLine y={0} stroke="hsl(var(--chart-neutral))" />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar
                        dataKey="entra"
                        name="Entra"
                        fill="hsl(var(--chart-success))"
                        radius={[4, 4, 0, 0]}
                        barSize={14}
                      />
                      <Bar
                        dataKey="sai"
                        name="Sai"
                        fill="url(#saida-caixa)"
                        stroke="hsl(var(--chart-danger))"
                        radius={[4, 4, 0, 0]}
                        barSize={14}
                      />
                      <Line
                        dataKey="saldo"
                        name="Saldo"
                        stroke="hsl(var(--foreground))"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <ul aria-hidden="true" className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "hsl(var(--chart-success))" }} />{" "}
                    Entra
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "hsl(var(--chart-danger))" }} /> Sai
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-0.5 w-3 bg-foreground" /> Saldo no fim da semana
                  </li>
                </ul>
              </>
            )}
            <ul className="sr-only">
              {semanas.map((s) => (
                <li key={s.inicio}>
                  {`Semana de ${formatDate(s.inicio)}: entra ${formatCurrency(s.entra)}, sai ${formatCurrency(s.sai)}, saldo ${formatCurrency(s.saldo)}`}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
