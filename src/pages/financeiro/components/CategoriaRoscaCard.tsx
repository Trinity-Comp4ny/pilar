import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGrafico } from "@/components/motion/useGrafico";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { cn } from "@/lib/utils";
import { juntarMenores, participacao, type Parte } from "../lib/participacao";

interface Props {
  id: string;
  titulo: string;
  descricao: string;
  data: Parte[];
  onVerDetalhes: () => void;
}

/** Estilos só desta tela ficam aqui, e não em classe: classe nova pesa no CSS do carregamento inicial. */ const LADO = 184;
const COLUNAS = "10px minmax(0, 1fr) 40px auto";

/** Rosca com a lista ao lado: porcentagem e valor sempre à vista. Apontar para uma parte destaca a fatia. */
export function CategoriaRoscaCard({ id, titulo, descricao, data, onVerDetalhes }: Props) {
  const formatCurrency = useMoneyMask();
  const [ativa, setAtiva] = useState<string | null>(null);
  const partes = juntarMenores(data, 5);
  const total = partes.reduce((s, p) => s + p.value, 0);
  const { serie } = useGrafico(id, partes);
  const destaque = partes.find((p) => p.name === ativa);

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-3">
        <div className="space-y-1.5">
          <CardTitle className="text-base">{titulo}</CardTitle>
          <CardDescription>{descricao}</CardDescription>
        </div>
        {partes.length > 0 && (
          <Button variant="ghost" size="xs" className="shrink-0 gap-1 text-muted-foreground" onClick={onVerDetalhes}>
            Ver detalhes
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="@container">
        {partes.length === 0 ? (
          <p className="flex items-center justify-center text-sm text-muted-foreground" style={{ minHeight: LADO }}>
            Sem registros no período
          </p>
        ) : (
          <div className="flex flex-col items-center gap-4 @md:flex-row @md:gap-6">
            {/* O desenho repete a lista: fica fora do leitor de tela. */}
            <div aria-hidden="true" className="relative shrink-0" style={{ width: LADO, height: LADO }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart accessibilityLayer={false}>
                  <Pie
                    {...serie}
                    data={partes}
                    dataKey="value"
                    innerRadius={62}
                    outerRadius={90}
                    startAngle={90}
                    endAngle={-270}
                    stroke="hsl(var(--card))"
                    strokeWidth={2}
                    rootTabIndex={-1}
                    onMouseEnter={(p: { name?: string }) => setAtiva(p.name ?? null)}
                    onMouseLeave={() => setAtiva(null)}
                  >
                    {partes.map((p) => (
                      <Cell
                        key={p.name}
                        fill={p.color}
                        fillOpacity={destaque && destaque !== p ? 0.3 : 1}
                        className="outline-hidden transition-[fill-opacity] duration-150 motion-reduce:transition-none"
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div
                style={{ inset: 36 }}
                className="pointer-events-none absolute flex flex-col items-center justify-center text-center"
              >
                <span className="text-xl font-semibold tabular-nums text-foreground">
                  {destaque ? participacao(destaque.value, total) : formatCurrency(total, { compact: true })}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {destaque ? formatCurrency(destaque.value, { compact: true }) : "total"}
                </span>
              </div>
            </div>
            <ul aria-label={titulo} className="w-full min-w-0 flex-1">
              {partes.map((p) => (
                <li key={p.name}>
                  <button
                    type="button"
                    onMouseEnter={() => setAtiva(p.name)}
                    onMouseLeave={() => setAtiva(null)}
                    onFocus={() => setAtiva(p.name)}
                    onBlur={() => setAtiva(null)}
                    onClick={() => setAtiva(p.name)}
                    style={{ gridTemplateColumns: COLUNAS }}
                    className={cn(
                      "grid w-full items-center gap-2.5 rounded-md px-2 py-2.5 text-left text-[13px] transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring @md:py-1.5",
                      destaque === p && "bg-muted"
                    )}
                  >
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
                    <span className="truncate" title={p.name}>
                      {p.name}
                    </span>
                    <span className="text-right font-semibold tabular-nums">{participacao(p.value, total)}</span>
                    <span className="text-right tabular-nums text-muted-foreground" style={{ minWidth: 88 }}>
                      {formatCurrency(p.value)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
