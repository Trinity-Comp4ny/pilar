import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { getSafeErrorMessage } from "@/lib/safeError";
import { STATUS_TAREFA, tituloTarefas } from "@/lib/pedidosMcp";
import { cn } from "@/lib/utils";
import { type PedidoTarefaMcp, useMcpTarefasRevisar } from "./hooks/useMcpTarefas";

export function McpTarefaCard({ pedido }: { pedido: PedidoTarefaMcp }) {
  const [aberto, setAberto] = useState(false);
  const [desmarcadas, setDesmarcadas] = useState<string[]>([]);
  const revisar = useMcpTarefasRevisar();
  const total = pedido.itens.length;
  const marcadas = total - desmarcadas.length;
  const projetos = [...new Set(pedido.itens.map((i) => i.projeto_nome))];
  const lista = `tarefas-${pedido.id}`;

  const responder = async (aprovar: boolean) => {
    try {
      await revisar.mutateAsync({ id: pedido.id, aprovar, excluir: aprovar ? desmarcadas : [] });
      toast.success(aprovar ? "Feito" : "Pedido rejeitado");
    } catch (erro) {
      toast.error("Não foi possível responder", {
        description: getSafeErrorMessage(erro, "Se alguma tarefa mudou, peça de novo no app de IA."),
      });
    }
  };

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground">
            App de IA · {projetos.length === 1 ? projetos[0] : `${projetos.length} projetos`}
          </p>
          <h3 className="text-sm font-semibold text-ink">{tituloTarefas(total, pedido.status_destino)}</h3>
        </div>

        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 gap-1 px-2 text-muted-foreground"
          aria-expanded={aberto}
          aria-controls={lista}
          onClick={() => setAberto((v) => !v)}
        >
          <ChevronDown className={cn("h-4 w-4 transition-transform", aberto && "rotate-180")} />
          {aberto ? "Ocultar" : total === 1 ? "Ver a tarefa" : `Ver as ${total}`}
        </Button>

        {aberto && (
          <ul id={lista} className="divide-y divide-border rounded-lg border border-border-subtle">
            {pedido.itens.map((item) => (
              <li key={item.tarefa_id}>
                <label className="flex cursor-pointer items-start gap-3 p-3">
                  <Checkbox
                    className="mt-0.5"
                    checked={!desmarcadas.includes(item.tarefa_id)}
                    onCheckedChange={(marcada) =>
                      setDesmarcadas((atual) =>
                        marcada ? atual.filter((id) => id !== item.tarefa_id) : [...atual, item.tarefa_id]
                      )
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm text-ink">{item.titulo}</span>
                    <span className="block text-xs text-muted-foreground">
                      {STATUS_TAREFA[item.status_anterior]} → {STATUS_TAREFA[pedido.status_destino]}
                      {projetos.length > 1 && ` · ${item.projeto_nome}`}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={revisar.isPending} onClick={() => void responder(false)}>
            Rejeitar
          </Button>
          <Button
            variant="brand"
            size="sm"
            loading={revisar.isPending}
            disabled={marcadas === 0}
            onClick={() => void responder(true)}
          >
            {total === 1 ? "Aprovar" : `Aprovar ${marcadas}`}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
