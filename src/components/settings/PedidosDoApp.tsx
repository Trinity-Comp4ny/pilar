import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTimeCurto } from "@/lib/format";
import { ehStatusTarefa, tituloOperacao, tituloTarefas } from "@/lib/pedidosMcp";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { StatusTone } from "@/lib/status";

const TIPOS: Record<string, string> = {
  mcp_projeto_status: "Mudar status de projeto",
  mcp_tarefa_status: "Mudar status de tarefas",
  mcp_tarefa_edicao: "Mudar tarefa",
  mcp_lead: "Mudar lead",
  mcp_acao: "Cadastro",
  mcp_lancamento_financeiro: "Registrar lançamento",
  mcp_operacao: "Converter ou convidar",
};
const DESFAZER = {
  mcp_projeto_status: "mcp_projetos_desfazer",
  mcp_tarefa_status: "mcp_tarefas_desfazer",
  mcp_tarefa_edicao: "mcp_tarefa_edicao_desfazer",
  mcp_lead: "mcp_lead_desfazer",
  mcp_acao: "mcp_acao_desfazer",
} as const;
const ASSUNTOS: Record<string, string> = {
  cotacao: "cotação",
  centro_custo: "centro de custo",
  diario: "diário de obra",
};
const ULTIMOS = 3;
const PAGINA = 20;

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
  if (pedido.agent_type === "mcp_tarefa_edicao") {
    const depois = (r.depois ?? {}) as Record<string, unknown>;
    const antes = (r.antes ?? {}) as Record<string, unknown>;
    return `${r.acao === "criar" ? "Criar" : "Editar"} tarefa: ${depois.titulo ?? antes.titulo ?? ""}`;
  }
  if (pedido.agent_type === "mcp_lead") return `${r.acao === "criar" ? "Criar" : "Mover"} lead: ${r.lead ?? ""}`;
  if (pedido.agent_type === "mcp_acao") {
    const partes = String(r.acao).split("_");
    const verbo = partes.pop();
    const assunto = partes.join("_");
    const nome = ASSUNTOS[assunto] ?? assunto;
    return `${verbo === "editar" ? "Editar" : "Registrar"} ${nome}: ${r.titulo ?? ""}`;
  }
  if (pedido.agent_type === "mcp_operacao") return tituloOperacao(String(r.operacao), String(r.titulo ?? ""));
  return TIPOS[pedido.agent_type];
}

function situacao(pedido: Pedido): [StatusTone, string] {
  const r = resultado(pedido);
  if (r.desfeito_em) return ["neutral", "Desfeito"];
  // Tarefa e lead só se confirmam na conversa: não há o que aprovar aqui.
  if (pedido.status === "pending_review")
    return ["mcp_tarefa_edicao", "mcp_lead", "mcp_acao"].includes(pedido.agent_type)
      ? ["neutral", "Não confirmado"]
      : ["warning", "Espera você"];
  if (pedido.status === "rejected") return ["neutral", "Recusado"];
  if (pedido.status === "executed") return ["done", r.via === "conversa" ? "Feito pela conversa" : "Aprovado por você"];
  return ["neutral", "Sem retorno"];
}

function dia(iso: string, agora = new Date()): string {
  const data = new Date(iso);
  const ontem = new Date(agora);
  ontem.setDate(agora.getDate() - 1);
  if (data.toDateString() === agora.toDateString()) return "Hoje";
  if (data.toDateString() === ontem.toDateString()) return "Ontem";
  return formatDate(iso);
}

/**
 * O que os apps de IA pediram, com a volta atrás do que já foi aplicado. O banco só devolve os seus.
 * Sem `completo`, são os últimos; com ele, o histórico por dia, em páginas.
 */
export function PedidosDoApp({ excluir = [], completo = false }: { excluir?: string[]; completo?: boolean }) {
  const [limite, setLimite] = useState(completo ? PAGINA : ULTIMOS);
  const { user, profile } = useAuth();
  const cache = useQueryClient();
  const [desfazendo, setDesfazendo] = useState<string | null>(null);
  const { data, isError } = useQuery({
    queryKey: ["pedidos-do-app", excluir, limite, user?.id, profile?.empresa_id],
    placeholderData: keepPreviousData,
    enabled: !!user?.id && !!profile?.empresa_id,
    queryFn: async () => {
      let consulta = supabase
        .from("agent_runs")
        .select("id, agent_type, status, result, created_at")
        .eq("empresa_id", profile!.empresa_id!)
        .eq("created_by", user!.id)
        .in("agent_type", Object.keys(TIPOS))
        // O chat grava pelo mesmo mecanismo, mas não é pedido de app.
        .or("input->>origem.is.null,input->>origem.neq.chat");
      if (excluir.length) consulta = consulta.not("input->>client_id", "in", `(${excluir.join(",")})`);
      const { data, error } = await consulta.order("created_at", { ascending: false }).limit(limite);
      if (error) throw error;
      return data ?? [];
    },
  });

  const desfazer = async (id: string, agentType: string) => {
    setDesfazendo(id);
    try {
      const rpc = DESFAZER[agentType as keyof typeof DESFAZER];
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
    return <p className="py-3 text-xs text-muted-foreground">Não foi possível ver os pedidos deste aplicativo.</p>;
  if (!data) return null;
  if (!data.length) return <p className="py-3 text-xs text-muted-foreground">Nenhum pedido ainda.</p>;

  const linha = (p: (typeof data)[number]) => {
    const [tom, texto] = situacao(p);
    const podeDesfazer =
      p.status === "executed" && p.agent_type in DESFAZER && !resultado(p).desfeito_em;
    return (
      <li key={p.id} className="flex items-center justify-between gap-3 py-2">
        <div className="min-w-0 space-y-0.5">
          <p className="break-words text-sm text-ink">{descrever(p)}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <time dateTime={p.created_at} className="tabular-nums">
              {formatDateTimeCurto(p.created_at, completo ? new Date(p.created_at) : undefined)}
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
  };

  if (!completo) return <ul className="divide-y divide-border">{data.map(linha)}</ul>;

  const dias = new Map<string, typeof data>();
  for (const p of data) {
    const chave = dia(p.created_at);
    dias.set(chave, [...(dias.get(chave) ?? []), p]);
  }
  return (
    <div className="space-y-3">
      {[...dias].map(([nome, pedidos]) => (
        <section key={nome} className="space-y-1.5">
          <h4 className="text-xs text-muted-foreground">{nome}</h4>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">{pedidos.map(linha)}</ul>
        </section>
      ))}
      {data.length === limite && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" onClick={() => setLimite(limite + PAGINA)}>
            Ver mais
          </Button>
        </div>
      )}
    </div>
  );
}
