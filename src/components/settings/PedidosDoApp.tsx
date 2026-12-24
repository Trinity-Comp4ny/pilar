import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { formatDateTimeCurto } from "@/lib/format";
import { ehStatusTarefa, tituloTarefas } from "@/lib/pedidosMcp";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { StatusTone } from "@/lib/status";

const TIPOS: Record<string, string> = {
  mcp_projeto_status: "Mudar status de projeto",
  mcp_tarefa_status: "Mudar status de tarefas",
  mcp_lancamento_financeiro: "Registrar lançamento",
};
const LIMITE = 5;

type Pedido = { agent_type: string; status: string; result: unknown };

function resultado(pedido: Pedido): Record<string, unknown> {
  const r = pedido.result;
  return r && typeof r === "object" && !Array.isArray(r) ? (r as Record<string, unknown>) : {};
}

function descrever(pedido: Pedido): string {
  const r = resultado(pedido);
  if (pedido.agent_type === "mcp_tarefa_status" && Array.isArray(r.itens) && ehStatusTarefa(r.status_destino))
    return tituloTarefas(r.itens.length, r.status_destino);
  if (pedido.agent_type === "mcp_projeto_status" && typeof r.status_destino === "string")
    return `Projeto: ${r.status_anterior} → ${r.status_destino}`;
  return TIPOS[pedido.agent_type];
}

function situacao(pedido: Pedido): [StatusTone, string] {
  const r = resultado(pedido);
  if (r.desfeito_em) return ["neutral", "Desfeito"];
  if (pedido.status === "pending_review") return ["warning", "Espera você"];
  if (pedido.status === "rejected") return ["neutral", "Recusado"];
  if (pedido.status === "executed") return ["done", r.via === "conversa" ? "Feito pela conversa" : "Aprovado por você"];
  return ["neutral", "Sem retorno"];
}

/** Os últimos pedidos deste aplicativo, com a volta atrás do que já foi aplicado. O banco só devolve os seus. */
export function PedidosDoApp({ clientId }: { clientId: string }) {
  const { user, profile } = useAuth();
  const cache = useQueryClient();
  const [desfazendo, setDesfazendo] = useState<string | null>(null);
  const { data, isError } = useQuery({
    queryKey: ["pedidos-do-app", clientId, user?.id, profile?.empresa_id],
    enabled: !!user?.id && !!profile?.empresa_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("id, agent_type, status, result, created_at")
        .eq("empresa_id", profile!.empresa_id!)
        .eq("created_by", user!.id)
        .in("agent_type", Object.keys(TIPOS))
        .eq("input->>client_id", clientId)
        .order("created_at", { ascending: false })
        .limit(LIMITE);
      if (error) throw error;
      return data ?? [];
    },
  });

  const desfazer = async (id: string, agentType: string) => {
    setDesfazendo(id);
    try {
      const rpc = agentType === "mcp_tarefa_status" ? "mcp_tarefas_desfazer" : "mcp_projetos_desfazer";
      const { error } = await supabase.rpc(rpc, { p_run_id: id });
      if (error) throw error;
      toast.success("Desfeito");
      await cache.invalidateQueries();
    } catch (e) {
      toast.error("Não foi possível desfazer", {
        description: getSafeErrorMessage(e, "Pode ter mudado depois. Ajuste direto na Pilar."),
      });
    } finally {
      setDesfazendo(null);
    }
  };

  if (isError)
    return <p className="text-xs text-muted-foreground">Não foi possível ver os pedidos deste aplicativo.</p>;
  if (!data) return null;
  if (!data.length) return <p className="text-xs text-muted-foreground">Nenhum pedido ainda.</p>;
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-ink-soft">Últimos pedidos</p>
      <ul className="divide-y divide-border">
        {data.map((p) => {
          const [tom, texto] = situacao(p);
          const podeDesfazer =
            p.status === "executed" && p.agent_type !== "mcp_lancamento_financeiro" && !resultado(p).desfeito_em;
          return (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0 space-y-0.5">
                <p className="break-words text-sm text-ink">{descrever(p)}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <time dateTime={p.created_at} className="tabular-nums">
                    {formatDateTimeCurto(p.created_at)}
                  </time>
                  <PontoStatus tom={tom}>{texto}</PontoStatus>
                </p>
              </div>
              {podeDesfazer && (
                <Button
                  variant="outline"
                  size="sm"
                  loading={desfazendo === p.id}
                  disabled={desfazendo !== null}
                  onClick={() => void desfazer(p.id, p.agent_type)}
                >
                  Desfazer
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
