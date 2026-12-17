import { useState } from "react";
import { Bot } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { type PedidoMcp, useMcpFinanceiroRevisar } from "./hooks/useMcpFinanceiro";

export function McpFinanceiroCard({ pedido }: { pedido: PedidoMcp }) {
  const [decisao, setDecisao] = useState<"aprovar" | "rejeitar" | null>(null);
  const revisar = useMcpFinanceiroRevisar();
  const valor = formatCurrency(pedido.valor_centavos / 100);
  const confirmar = async () => {
    if (!decisao) return;
    try {
      await revisar.mutateAsync({ id: pedido.id, aprovar: decisao === "aprovar" });
      toast.success(decisao === "aprovar" ? "Lançamento criado no Financeiro" : "Solicitação rejeitada");
      setDecisao(null);
    } catch (e) {
      toast.error("Não foi possível revisar a solicitação", {
        description: getSafeErrorMessage(e, "Confira as permissões e tente novamente."),
      });
    }
  };
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Bot className="h-3.5 w-3.5 shrink-0" /> Aplicativo externo · MCP
            </p>
            <h3 className="break-words text-sm font-semibold text-ink">{pedido.descricao}</h3>
            <p className="text-xs text-muted-foreground">
              {pedido.tipo === "receita" ? "Receita prevista" : "Despesa prevista"} · Vencimento{" "}
              {formatDate(pedido.data_vencimento)}
            </p>
            {pedido.projeto_nome && <p className="text-xs text-muted-foreground">{pedido.projeto_nome}</p>}
          </div>
          <p className="shrink-0 text-base font-semibold tabular-nums text-ink">{valor}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setDecisao("rejeitar")}>
            Rejeitar
          </Button>
          <Button variant="brand" size="sm" onClick={() => setDecisao("aprovar")}>
            Revisar e aprovar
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
