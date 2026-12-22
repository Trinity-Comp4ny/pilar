import { useState } from "react";
import { format } from "date-fns";
import { Card, CardContent } from "@/components/ui/card";
import { KPICard } from "@/components/KPICard";
import { formatDate } from "@/lib/format";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { StatusBadge } from "@/components/StatusBadge";
import { statusBadgeClasses } from "@/lib/status";
import { CheckCircle2, Clock, Receipt } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { CopiarButton } from "@/components/CopiarButton";
import { Button } from "@/components/ui/button";
import type { ParcelaPortal } from "@/hooks/usePortalFinanceiro";

import { emPrevia } from "@/lib/previaPortal";
import { InformarPagamentoDialog } from "./InformarPagamentoDialog";
import { comprovanteRecusado, emConferencia, pendenciasDasParcelas } from "./pendenciasFinanceiras";
import { receitaRecebida } from "./receitaRecebida";

interface FinanceiroContentProps {
  parcelas: ParcelaPortal[];
  pixChave?: string | null;
  pixInstrucoes?: string | null;
  /** Proposta ainda sem aceite: as parcelas são só a condição de pagamento, nada a informar. */
  aguardaAprovacao?: boolean;
}

export function FinanceiroContent({ parcelas, pixChave, pixInstrucoes, aguardaAprovacao }: FinanceiroContentProps) {
  const formatCurrency = useMoneyMask();
  const [informando, setInformando] = useState<ParcelaPortal | null>(null);
  const hojeLocal = format(new Date(), "yyyy-MM-dd");
  const { recusadas, atrasadas, proximas } = pendenciasDasParcelas(parcelas);
  const pedeAtencao = new Set([...recusadas, ...atrasadas, ...proximas].map((p) => p.id));
  const mostrarPix =
    !aguardaAprovacao && !!(pixChave || pixInstrucoes) && parcelas.some((p) => !receitaRecebida(p.status));

  const totalPrevisto = parcelas.reduce((s, r) => s + r.valor, 0);
  // "Pago" e "Recebido" contam como recebido (mesmo critério do resto do app).
  const totalPago = parcelas.filter((r) => receitaRecebida(r.status)).reduce((s, r) => s + r.valor, 0);
  const totalPendente = parcelas.filter((r) => !receitaRecebida(r.status)).reduce((s, r) => s + r.valor, 0);

  return (
    <div className="space-y-4">
      {/* Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KPICard label="Total das parcelas" value={totalPrevisto} tone="neutral" />
        <KPICard label="Pago" value={totalPago} tone="positive" />
        <KPICard label="Pendente" value={totalPendente} tone="warning" />
      </div>

      {/* Progresso de pagamento */}
      {totalPrevisto > 0 && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Progresso de Pagamento</span>
              <span className="text-sm font-bold">{((totalPago / totalPrevisto) * 100).toFixed(0)}% pago</span>
            </div>
            <div
              className="w-full bg-muted rounded-full h-3"
              role="progressbar"
              aria-valuenow={Math.round((totalPago / totalPrevisto) * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso de pagamento"
            >
              <div
                className="bg-brand h-3 rounded-full transition-all"
                style={{ width: `${(totalPago / totalPrevisto) * 100}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {mostrarPix && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm font-medium">Como pagar</p>
              {pixChave && (
                <p className="mt-0.5 break-all text-sm">
                  <span className="text-muted-foreground">Chave Pix:</span> {pixChave}
                </p>
              )}
              {pixInstrucoes && (
                <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">{pixInstrucoes}</p>
              )}
            </div>
            {pixChave && <CopiarButton texto={pixChave} rotulo="Copiar chave Pix" className="h-11 sm:h-9" />}
          </CardContent>
        </Card>
      )}

      {/* Lista de parcelas */}
      <Card>
        <CardContent className="p-6">
          <h3 className="text-sm font-semibold mb-4">Parcelas</h3>
          {parcelas.length === 0 ? (
            <EmptyState icon={Receipt} title="Nenhuma parcela registrada" />
          ) : (
            <div className="space-y-3">
              {parcelas.map((r) => {
                const recebida = receitaRecebida(r.status);
                const conferindo = emConferencia(r);
                const recusada = comprovanteRecusado(r);
                const atrasada = !recebida && !!r.data_vencimento && r.data_vencimento < hojeLocal;
                const statusKey = recebida
                  ? "Pago"
                  : conferindo
                    ? "Em conferência"
                    : atrasada
                      ? "Atrasado"
                      : "Pendente";
                return (
                  <div key={r.id} className="space-y-3 rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-1.5 rounded ${statusBadgeClasses("financeiro", statusKey)}`}>
                        {recebida ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{r.descricao}</p>
                        <p className="text-xs text-muted-foreground">
                          Vencimento: {r.data_vencimento ? formatDate(r.data_vencimento) : "A definir"}
                          {r.data_recebimento && ` · Pago em: ${formatDate(r.data_recebimento)}`}
                        </p>
                      </div>
                      <div className="text-right space-y-1.5">
                        <p className="text-sm font-bold">{formatCurrency(r.valor)}</p>
                        <StatusBadge domain="financeiro" status={statusKey} className="text-xs" />
                      </div>
                    </div>
                    {conferindo && (
                      <p className="text-xs text-muted-foreground">
                        Você informou o pagamento em {formatDate(r.informe!.data_pagamento)}. O escritório está
                        conferindo o comprovante.
                      </p>
                    )}
                    {recusada && (
                      <p className="rounded-md bg-danger-soft px-3 py-2 text-xs text-danger-strong">
                        <span className="font-medium">Comprovante recusado:</span> {r.informe!.motivo_recusa}
                      </p>
                    )}
                    {!recebida && !conferindo && !aguardaAprovacao && (
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          variant={pedeAtencao.has(r.id) ? "brand" : "outline"}
                          className="h-11 sm:h-9"
                          disabled={emPrevia()}
                          onClick={() => setInformando(r)}
                        >
                          {recusada ? "Enviar outro comprovante" : "Já paguei"}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {informando && <InformarPagamentoDialog parcela={informando} onClose={() => setInformando(null)} />}
    </div>
  );
}
