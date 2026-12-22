import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, FileCheck, FileX, Clock, ChevronRight } from "lucide-react";
import type { ParcelaPortal } from "@/hooks/usePortalFinanceiro";

import { emConferencia, pendenciasDasParcelas } from "./pendenciasFinanceiras";

interface PendenciasCardProps {
  baseUrl: string;
  parcelas: ParcelaPortal[];
  /** Há algo pendente mostrado fora deste cartão: não dizer "Nada pendente". */
  haOutraPendencia?: boolean;
}

export function PendenciasCard({ baseUrl, parcelas, haOutraPendencia }: PendenciasCardProps) {
  const navigate = useNavigate();

  const { recusadas, atrasadas, proximas } = pendenciasDasParcelas(parcelas);
  const conferindo = parcelas.filter(emConferencia).length;
  const totalPendencias = recusadas.length + atrasadas.length + proximas.length;

  if (totalPendencias === 0) {
    if (haOutraPendencia) return null;

    return (
      <Card className="border-brand/30 bg-brand/10">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-brand/20 flex items-center justify-center">
            <FileCheck className="h-4 w-4 text-ink" />
          </div>
          <div>
            <p className="text-sm font-medium text-ink">Nada pendente</p>
            <p className="text-xs text-ink/60">
              {conferindo > 0
                ? `O escritório está conferindo ${conferindo === 1 ? "o comprovante" : `${conferindo} comprovantes`} que você enviou.`
                : "Você está em dia com este projeto."}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-warning-mid-border bg-warning-soft/40">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-warning-soft flex items-center justify-center shrink-0">
            <AlertCircle className="h-4 w-4 text-warning-mid" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-warning-strong">Você tem pendências</p>
            <p className="text-xs text-warning-mid/80">
              {totalPendencias} {totalPendencias === 1 ? "item precisa" : "itens precisam"} da sua atenção.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          {recusadas.length > 0 && (
            <button
              onClick={() => navigate(`${baseUrl}/financeiro`)}
              className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-white hover:bg-danger-soft border border-danger-mid-border text-sm transition-colors"
            >
              <div className="flex items-center gap-2">
                <FileX className="h-3.5 w-3.5 text-danger-strong" />
                <span className="text-danger-strong">
                  {recusadas.length === 1 ? "1 comprovante recusado" : `${recusadas.length} comprovantes recusados`}
                </span>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-danger-strong" />
            </button>
          )}
          {atrasadas.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate(`${baseUrl}/financeiro`)}
                className="flex-1 flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-white hover:bg-danger-soft border border-danger-mid-border text-sm transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-danger-strong" />
                  <span className="text-danger-strong">
                    {atrasadas.length} parcela{atrasadas.length === 1 ? "" : "s"} em atraso
                  </span>
                </div>
                <ChevronRight className="h-3.5 w-3.5 text-danger-strong" />
              </button>
            </div>
          )}

          {proximas.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate(`${baseUrl}/financeiro`)}
                className="flex-1 flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-white hover:bg-warning-soft border border-warning-soft-border text-sm transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-warning-mid" />
                  <span>
                    {proximas.length} parcela
                    {proximas.length === 1 ? "" : "s"} vencendo em 7 dias
                  </span>
                </div>
                <ChevronRight className="h-3.5 w-3.5 text-warning-mid" />
              </button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

interface BadgePendenciasProps {
  count: number;
}

export function BadgePendencias({ count }: BadgePendenciasProps) {
  if (count === 0) return null;
  return (
    <Badge variant="warning" className="text-xs">
      {count} pendente{count === 1 ? "" : "s"}
    </Badge>
  );
}
