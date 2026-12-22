import { Button } from "@/components/ui/button";
import { CheckCircle2, DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateShort } from "@/lib/format";
import { KPICard } from "@/components/KPICard";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import type { Fatura } from "../hooks/useFaturas";
import type { ContaItem } from "../hooks/useContasCartoes";
import { MESES, vencimentoRelativo } from "./faturaHelpers";

interface CarteiraOverviewProps {
  contas: ContaItem[];
  faturas: Fatura[];
  onDetalhe: (fatura: Fatura) => void;
  onPagar: (fatura: Fatura) => void;
}

export function CarteiraOverview({ contas, faturas, onDetalhe, onPagar }: CarteiraOverviewProps) {
  const formatCurrency = useMoneyMask();
  const saldoTotal = contas.reduce((acc, c) => acc + (c.saldo_atual || 0), 0);
  const totalAPagar = faturas.reduce((acc, f) => acc + (f.valor_total - f.valor_pago), 0);

  return (
    <div className="space-y-6">
      {/* Resumo do topo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <KPICard
          label="Saldo em contas"
          value={saldoTotal}
          subtitle={`${contas.length} conta${contas.length === 1 ? "" : "s"}`}
        />
        <KPICard
          label="Faturas a pagar"
          value={totalAPagar}
          valueTone={totalAPagar > 0 ? "danger" : undefined}
          subtitle={`${faturas.length} fatura${faturas.length === 1 ? "" : "s"} em aberto`}
        />
      </div>

      {/* Faturas a pagar */}
      <div>
        <h3 className="text-sm font-semibold mb-3">Faturas a pagar</h3>
        {faturas.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
            <CheckCircle2 className="h-8 w-8 text-positive" />
            <p className="text-sm">Nenhuma fatura em aberto. Tudo em dia.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {faturas.map((f) => {
              const restante = f.valor_total - f.valor_pago;
              const venc = vencimentoRelativo(f.status, f.data_vencimento);
              const isPagavel = f.status !== "Paga" && f.status !== "Aberta" && f.valor_total > 0;
              return (
                // Celular: nome e valor em cima, prazo e Pagar embaixo. Numa linha só, o nome sumia e o botão saía da tela.
                <div
                  key={f.id}
                  className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-lg border p-3 transition-colors hover:bg-muted/50 sm:flex"
                >
                  <button
                    type="button"
                    onClick={() => onDetalhe(f)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: f.cartao_cor || "hsl(var(--chart-neutral))" }}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{f.cartao_nome}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {MESES[f.mes_referencia - 1]} · <span className="max-sm:sr-only">vence </span>
                        {formatDateShort(f.data_vencimento)}
                      </span>
                    </span>
                  </button>
                  <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-negative-strong sm:order-2 sm:w-28">
                    {formatCurrency(restante)}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 pl-[22px] text-xs tabular-nums sm:order-1 sm:pl-0",
                      venc.vencida ? "font-medium text-danger-mid" : "text-muted-foreground"
                    )}
                  >
                    {venc.label}
                  </span>
                  {isPagavel ? (
                    <Button
                      size="sm"
                      variant="brand"
                      className="relative z-10 shrink-0 sm:order-3"
                      onClick={() => onPagar(f)}
                    >
                      <DollarSign className="mr-1 h-4 w-4" />
                      Pagar
                    </Button>
                  ) : (
                    <span className="hidden w-[92px] shrink-0 sm:order-3 sm:block" aria-hidden />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
