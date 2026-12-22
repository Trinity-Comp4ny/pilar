import { useState } from "react";
import { Bot, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getSafeErrorMessage } from "@/lib/safeError";
import { type PedidoProjetoMcp, useMcpProjetosRevisar } from "./hooks/useMcpProjetos";
export function McpProjetoCard({ pedido }: { pedido: PedidoProjetoMcp }) {
  const [decisao, setDecisao] = useState<"aprovar" | "rejeitar" | null>(null);
  const revisar = useMcpProjetosRevisar();
  const confirmar = async () => {
    if (!decisao) return;
    try {
      await revisar.mutateAsync({ id: pedido.id, aprovar: decisao === "aprovar" });
      toast.success(decisao === "aprovar" ? "Status do projeto atualizado" : "Solicitação rejeitada");
      setDecisao(null);
    } catch (e) {
      toast.error("Não foi possível revisar a solicitação", {
        description: getSafeErrorMessage(
          e,
          "Confira o projeto e as permissões. Se o projeto mudou, solicite uma nova alteração."
        ),
      });
    }
  };
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Bot className="h-3.5 w-3.5 shrink-0" />{" "}
          {pedido.origem === "chat" ? "Chat da Pilar" : "Aplicativo externo · MCP"}
        </p>
        <div className="space-y-1">
          <h3 className="break-words text-sm font-semibold text-ink">{pedido.projeto_nome}</h3>
          <p className="text-xs text-muted-foreground">Alteração de status</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>{pedido.status_anterior}</span>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">{pedido.status_destino}</span>
          </div>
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
        title={decisao === "aprovar" ? "Atualizar status do projeto?" : "Rejeitar solicitação?"}
        itemName={pedido.projeto_nome}
        description={
          decisao === "aprovar"
            ? `O status vai mudar de ${pedido.status_anterior} para ${pedido.status_destino}. As disciplinas não serão alteradas.`
            : "O pedido será encerrado sem alterar o projeto."
        }
        variant={decisao === "aprovar" ? "default" : "destructive"}
        confirmText={decisao === "aprovar" ? "Aprovar mudança" : "Rejeitar"}
        loading={revisar.isPending}
        keepOpen
        onConfirm={() => void confirmar()}
      />
    </Card>
  );
}
