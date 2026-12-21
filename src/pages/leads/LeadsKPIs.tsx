import { useMemo } from "react";
import { CalendarClock, Layers, TrendingUp, PercentCircle, Handshake } from "lucide-react";
import { KPICard } from "@/components/KPICard";
import { KpiResumo } from "@/components/KpiResumo";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { type Lead } from "@/hooks/useLeads";
import { type Proposta } from "@/hooks/usePropostas";
import { propostaPrimaria, valorNoFunil, taxaFechamentoPropostas } from "@/pages/leads/lib/comercial";

const ATIVOS = new Set(["Novo", "Em contato", "Proposta", "Negociação"]);

interface LeadsKPIsProps {
  leads: Lead[];
  propostasByLead: Map<string, Proposta[]>;
  onFilterProximos?: () => void;
  proximosAtivo?: boolean;
  /** Enquanto carrega, esqueleto no lugar do número: "0" e "R$ 0,00" seriam falsos. */
  loading?: boolean;
}

function useLeadsStats(leads: Lead[], propostasByLead: Map<string, Proposta[]>) {
  return useMemo(() => {
    const ativos = leads.filter((l) => ATIVOS.has(l.status));
    // Valor no funil: proposta real quando existe, senão o estimado. A primária
    // (uma por lead) garante que nenhum lead conta duas vezes no somatório.
    const valorPipeline = ativos.reduce(
      (sum, l) => sum + valorNoFunil(l, propostaPrimaria(propostasByLead.get(l.id) ?? [])),
      0
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const in7 = new Date(today);
    in7.setDate(in7.getDate() + 7);
    const proximos = ativos.filter((l) => {
      if (!l.previsao_fechamento) return false;
      const d = new Date(l.previsao_fechamento + "T00:00:00");
      return d >= today && d <= in7;
    });

    const ganhos = leads.filter((l) => l.status === "Ganho").length;
    const perdidos = leads.filter((l) => l.status === "Perdido").length;
    const fechados = ganhos + perdidos;
    const conversaoLeads = fechados > 0 ? Math.round((ganhos / fechados) * 100) : null;

    // Taxa de fechamento das propostas (aceita ÷ que saíram do rascunho). Só as
    // propostas ligadas a lead — o funil aqui é de negócio novo.
    const propostasDoFunil = Array.from(propostasByLead.values()).flat();
    const fechamentoPropostas = taxaFechamentoPropostas(propostasDoFunil);

    return {
      total: ativos.length,
      valorPipeline,
      proximos: proximos.length,
      conversaoLeads,
      fechamentoPropostas,
    };
  }, [leads, propostasByLead]);
}

/** Os indicadores numa linha, ao lado de "Indicadores" quando a faixa está recolhida. */
export function LeadsKPIsResumo({ leads, propostasByLead }: Pick<LeadsKPIsProps, "leads" | "propostasByLead">) {
  const stats = useLeadsStats(leads, propostasByLead);
  // Mascarado como os cards ("ocultar valores").
  const formatCurrency = useMoneyMask();
  return (
    <KpiResumo
      itens={[
        { texto: `${stats.total} no pipeline` },
        { texto: `${formatCurrency(stats.valorPipeline, { compact: true })} no funil` },
        { texto: `${stats.proximos} fecham em 7 dias` },
        { texto: `conversão ${stats.conversaoLeads ?? 0}%` },
      ]}
    />
  );
}

export function LeadsKPIs({
  leads,
  propostasByLead,
  onFilterProximos,
  proximosAtivo = false,
  loading,
}: LeadsKPIsProps) {
  const stats = useLeadsStats(leads, propostasByLead);

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 shrink-0">
      <KPICard
        loading={loading}
        density="compact"
        icon={Layers}
        label="Pipeline ativo"
        value={stats.total.toString()}
        tone="neutral"
      />
      <KPICard
        loading={loading}
        density="compact"
        icon={TrendingUp}
        label="Valor no funil"
        value={stats.valorPipeline}
        tone="positive"
      />
      <KPICard
        loading={loading}
        density="compact"
        icon={CalendarClock}
        label="Fecham em 7 dias"
        value={stats.proximos.toString()}
        tone="warning"
        onClick={onFilterProximos}
        className={proximosAtivo ? "border-brand ring-1 ring-brand bg-brand/5" : undefined}
      />
      <KPICard
        loading={loading}
        density="compact"
        icon={PercentCircle}
        label="Conversão de leads"
        value={stats.conversaoLeads !== null ? `${stats.conversaoLeads}%` : "0%"}
        tone={
          stats.conversaoLeads !== null && stats.conversaoLeads >= 50
            ? "positive"
            : stats.conversaoLeads === null
              ? "neutral"
              : "warning"
        }
      />
      <KPICard
        loading={loading}
        density="compact"
        icon={Handshake}
        label="Fechamento de propostas"
        value={stats.fechamentoPropostas !== null ? `${stats.fechamentoPropostas}%` : "—"}
        tone={
          stats.fechamentoPropostas !== null && stats.fechamentoPropostas >= 50
            ? "positive"
            : stats.fechamentoPropostas === null
              ? "neutral"
              : "warning"
        }
      />
    </div>
  );
}
