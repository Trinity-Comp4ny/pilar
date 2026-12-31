import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { recusaMcp } from "./recusaMcp";
import { cn } from "@/lib/utils";
import { type PedidoMcp, useMcpFinanceiroRevisar } from "./hooks/useMcpFinanceiro";

export function McpFinanceiroCard({ pedido }: { pedido: PedidoMcp }) {
  const [decisao, setDecisao] = useState<"aprovar" | "rejeitar" | null>(null);
  const [aberto, setAberto] = useState(false);
  const revisar = useMcpFinanceiroRevisar();
  const detalhes = `financeiro-${pedido.id}`;
  const valor = formatCurrency(pedido.valor_centavos / 100);
  const confirmar = async () => {
    if (!decisao) return;
    try {
      await revisar.mutateAsync({ id: pedido.id, aprovar: decisao === "aprovar" });
      toast.success(decisao === "aprovar" ? "Lançamento criado no Financeiro" : "Solicitação rejeitada");
      setDecisao(null);
    } catch (e) {
      const { motivo, definitiva } = recusaMcp(e);
      if (definitiva) setDecisao(null);
      toast.error("Não foi possível revisar a solicitação", { description: motivo });
    }
  };
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs text-muted-foreground">
              App de IA · {pedido.tipo === "receita" ? "Receita" : "Despesa"}
            </p>
            <h3 className="break-words text-sm font-semibold text-ink">{pedido.descricao}</h3>
          </div>
          <p className="shrink-0 text-base font-semibold tabular-nums text-ink">{valor}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 gap-1 px-2 text-muted-foreground"
          aria-expanded={aberto}
          aria-controls={detalhes}
          onClick={() => setAberto((v) => !v)}
        >
          <ChevronDown className={cn("h-4 w-4 transition-transform", aberto && "rotate-180")} />
          {aberto ? "Ocultar" : "Ver detalhes"}
        </Button>
        {aberto && (
          <dl id={detalhes} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Vence em</dt>
            <dd className="tabular-nums text-ink">{formatDate(pedido.data_vencimento)}</dd>
            {pedido.projeto_nome && (
              <>
                <dt className="text-muted-foreground">Projeto</dt>
                <dd className="break-words text-ink">{pedido.projeto_nome}</dd>
              </>
            )}
          </dl>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setDecisao("rejeitar")}>
            Rejeitar
          </Button>
          <Button variant="brand" size="sm" onClick={() => setDecisao("aprovar")}>
            Aprovar
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={!!decisao}
        onOpenChange={(open) => {
          if (!open && !revisar.isPending) setDecisao(null);
        }}
        title={decisao === "aprovar" ? "Criar lançamento financeiro?" : "Rejeitar solicitação?"}
        itemName={pedido.descricao}
        description={
          decisao === "aprovar"
            ? `Será criado um lançamento de ${valor}, com status Pendente. Nenhum pagamento ou recebimento será registrado.`
            : "O pedido será encerrado sem alterar o Financeiro."
        }
        variant={decisao === "aprovar" ? "default" : "destructive"}
        confirmText={decisao === "aprovar" ? "Aprovar lançamento" : "Rejeitar"}
        loading={revisar.isPending}
        keepOpen
        onConfirm={() => void confirmar()}
      />
    </Card>
  );
}
