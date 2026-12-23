import { useState } from "react";
import { ArrowRight, ListTodo } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getSafeErrorMessage } from "@/lib/safeError";
import { type PedidoTarefaMcp, useMcpTarefasRevisar } from "./hooks/useMcpTarefas";

const status = { a_fazer: "A fazer", fazendo: "Fazendo", concluida: "Concluída" } as const;

export function McpTarefaCard({ pedido }: { pedido: PedidoTarefaMcp }) {
  const [decisao, setDecisao] = useState<"aprovar" | "rejeitar" | null>(null);
  const revisar = useMcpTarefasRevisar();

  const confirmar = async () => {
    if (!decisao) return;
    try {
      await revisar.mutateAsync({ id: pedido.id, aprovar: decisao === "aprovar" });
      toast.success(decisao === "aprovar" ? "Status da tarefa atualizado" : "Solicitação rejeitada");
      setDecisao(null);
    } catch (erro) {
      toast.error("Não foi possível revisar a tarefa", {
        description: getSafeErrorMessage(erro, "Verifique as permissões. Se a tarefa mudou, solicite nova revisão."),
      });
    }
  };
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ListTodo className="h-3.5 w-3.5" />
          Aplicativo externo · MCP · {pedido.projeto_nome}
        </p>
        <div className="space-y-1">
          <h3 className="break-words text-sm font-semibold text-ink">{pedido.titulo}</h3>
          <p className="text-xs text-muted-foreground">Alteração de status da tarefa</p>
          <div className="flex items-center gap-2 text-sm">
            <span>{status[pedido.status_anterior]}</span>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">{status[pedido.status_destino]}</span>
          </div>
        </div>
        <div className="flex justify-end gap-2">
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
        title={decisao === "aprovar" ? "Atualizar status da tarefa?" : "Rejeitar solicitação de tarefa?"}
        itemName={pedido.titulo}
        description={
          decisao === "aprovar"
            ? `Alterar de ${status[pedido.status_anterior]} para ${status[pedido.status_destino]}. O projeto e suas disciplinas não serão alterados.`
            : "O pedido será encerrado sem mudar a tarefa."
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
