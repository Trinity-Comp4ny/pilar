import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PontoStatus } from "@/components/StatusBadge";
import { formatDateTimeCurto } from "@/lib/format";
import type { StatusTone } from "@/lib/status";

const TIPOS: Record<string, string> = {
  mcp_projeto_status: "Mudar status de projeto",
  mcp_lancamento_financeiro: "Registrar lançamento",
};
const SITUACAO: Record<string, [StatusTone, string]> = {
  pending_review: ["warning", "Espera a sua aprovação"],
  executed: ["done", "Aprovado por você"],
  rejected: ["neutral", "Recusado"],
};
const LIMITE = 5;

/** Os últimos pedidos que este aplicativo preparou e o que aconteceu com cada um. O banco só devolve os seus. */
export function PedidosDoApp({ clientId }: { clientId: string }) {
  const { user, profile } = useAuth();
  const { data, isError } = useQuery({
    queryKey: ["pedidos-do-app", clientId, user?.id, profile?.empresa_id],
    enabled: !!user?.id && !!profile?.empresa_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("id, agent_type, status, created_at")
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

  if (isError)
    return <p className="text-xs text-muted-foreground">Não foi possível ver os pedidos deste aplicativo.</p>;
  if (!data) return null;
  if (!data.length) return <p className="text-xs text-muted-foreground">Nenhum pedido de alteração até agora.</p>;
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-ink-soft">Últimos pedidos de alteração</p>
      <ul className="space-y-1">
        {data.map((p) => {
          const [tom, texto] = SITUACAO[p.status] ?? ["neutral", "Sem retorno"];
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 text-xs">
              <span className="text-ink">
                {TIPOS[p.agent_type]}
                <time dateTime={p.created_at} className="ml-2 tabular-nums text-muted-foreground">
                  {formatDateTimeCurto(p.created_at)}
                </time>
              </span>
              <PontoStatus tom={tom}>{texto}</PontoStatus>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
