import { ArrowRight, Receipt } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDateDisplay } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import { useLancamentosRecentes } from "../hooks/useLancamentosRecentes";

/** Atalho para Lançamentos: ver os últimos e criar um novo sem sair da Visão Geral. */
export function LancamentosRecentesCard({
  onNovoLancamento,
  onVerTodos,
}: {
  onNovoLancamento?: () => void;
  onVerTodos: () => void;
}) {
  const formatCurrency = useMoneyMask();
  const { data: recentes = [], isLoading } = useLancamentosRecentes(5);

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-3">
        <div className="space-y-1.5">
          <CardTitle className="text-base">Lançamentos recentes</CardTitle>
          <CardDescription>Últimos registros no financeiro</CardDescription>
        </div>
        <Button variant="ghost" size="xs" className="shrink-0 gap-1 text-muted-foreground" onClick={onVerTodos}>
          Ver todos
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : recentes.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Nenhum lançamento ainda"
            description="Registre a primeira receita ou despesa para acompanhar o financeiro."
            action={onNovoLancamento ? { label: "Novo lançamento", onClick: onNovoLancamento } : undefined}
            className="py-6"
          />
        ) : (
          <ul className="divide-y divide-black/5">
            {recentes.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{l.descricao}</p>
                  <p className="text-xs text-muted-foreground">{formatDateDisplay(l.data_vencimento)}</p>
                </div>
                <span
                  className={cn(
                    "whitespace-nowrap text-sm font-semibold tabular-nums",
                    l.tipo === "receita"
                      ? "text-positive-strong"
                      : l.tipo === "despesa"
                        ? "text-negative-strong"
                        : "text-muted-foreground"
                  )}
                >
                  {l.tipo === "despesa" ? "- " : l.tipo === "receita" ? "+ " : ""}
                  {formatCurrency(l.valor)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
