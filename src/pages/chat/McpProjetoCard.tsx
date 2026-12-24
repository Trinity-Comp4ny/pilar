import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getSafeErrorMessage } from "@/lib/safeError";
import { type PedidoProjetoMcp, useMcpProjetosRevisar } from "./hooks/useMcpProjetos";

export function McpProjetoCard({ pedido }: { pedido: PedidoProjetoMcp }) {
  const revisar = useMcpProjetosRevisar();
  const responder = async (aprovar: boolean) => {
    try {
      await revisar.mutateAsync({ id: pedido.id, aprovar });
      toast.success(aprovar ? "Feito" : "Pedido rejeitado");
    } catch (e) {
      toast.error("Não foi possível responder", {
        description: getSafeErrorMessage(e, "Se o projeto mudou, peça de novo."),
      });
    }
  };
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground">
            {pedido.origem === "chat" ? "Chat da Pilar" : "App de IA"} · Projeto
          </p>
          <h3 className="break-words text-sm font-semibold text-ink">{pedido.projeto_nome}</h3>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span>{pedido.status_anterior}</span>
            <ArrowRight className="h-4 w-4 text-muted-foreground" aria-label="para" />
            <span className="font-medium">{pedido.status_destino}</span>
          </p>
          {pedido.status_destino === "Concluído" && (
            <p className="text-xs text-muted-foreground">Também conclui as disciplinas.</p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={revisar.isPending} onClick={() => void responder(false)}>
            Rejeitar
          </Button>
          <Button variant="brand" size="sm" loading={revisar.isPending} onClick={() => void responder(true)}>
            Aprovar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
