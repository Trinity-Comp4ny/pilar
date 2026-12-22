import { ArrowRight, ExternalLink } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AvatarStack } from "@/components/AvatarStack";
import { ContadorPendencias } from "@/components/ContadorPendencias";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { RowActions } from "@/components/data/RowActions";
import { useAbrirCard } from "@/components/motion/cardVoador";
import { PontoStatus, StatusBadge } from "@/components/StatusBadge";
import { useIsMobile } from "@/hooks/use-mobile";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { haQuanto } from "@/lib/confirmacao";
import { formatDate } from "@/lib/format";
import type { StatusTone } from "@/lib/status";
import { cn } from "@/lib/utils";
import { prazoDaObra, STATUS_OBRA } from "@/pages/obras/components/ObraCard";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import type { SituacaoCampo } from "@/pages/obras/hooks/useSituacaoCampo";
import { lerCusto, type ResumoCusto, type SemaforoCusto } from "@/pages/obras/lib/semaforoCusto";
import { fraseDoCusto } from "@/pages/obras/lib/situacaoCampo";

const TOM: Record<SemaforoCusto, StatusTone> = { verde: "done", amarelo: "attention", vermelho: "danger" };
const BARRA: Record<SemaforoCusto, string> = {
  verde: "bg-ink-soft",
  amarelo: "bg-warning-mid",
  vermelho: "bg-danger",
};

function Barra({ rotulo, valor, className }: { rotulo: string; valor: number; className: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-10 text-muted-foreground">{rotulo}</span>
      <div
        role="progressbar"
        aria-label={rotulo}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(valor, 100)}
        className="h-1 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <div className={cn("h-full rounded-full", className)} style={{ width: `${Math.min(valor, 100)}%` }} />
      </div>
      <span className="w-9 text-right tabular-nums text-ink-soft">{valor}%</span>
    </div>
  );
}

interface Props {
  obras: ObraResumo[];
  podeEditar: boolean;
  onMudarStatus: (obra: ObraResumo, status: string) => void;
  custos?: ReadonlyMap<string, ResumoCusto>;
  pendencias?: ReadonlyMap<string, number>;
  campo?: ReadonlyMap<string, SituacaoCampo>;
}

/** Obras em lista: o avanço físico ao lado do gasto, e quando o canteiro deu notícia pela última vez. */
export function ListaObras({ obras, podeEditar, onMudarStatus, custos, pendencias, campo }: Props) {
  const navigate = useNavigate();
  const abrirCard = useAbrirCard();
  const isMobile = useIsMobile();
  const dinheiro = useMoneyMask();

  const fisicoGasto = (o: ObraResumo) => {
    const leitura = lerCusto(custos?.get(o.id), o.avanco);
    return (
      <div className="w-44 max-w-full space-y-1.5">
        <Barra rotulo="físico" valor={o.avanco} className="bg-brand" />
        {leitura && <Barra rotulo="gasto" valor={leitura.gastoPct} className={BARRA[leitura.semaforo]} />}
      </div>
    );
  };
  const custo = (o: ObraResumo) => {
    const resumo = custos?.get(o.id);
    const leitura = lerCusto(resumo, o.avanco);
    return (
      <div className="min-w-0">
        <PontoStatus tom={leitura ? TOM[leitura.semaforo] : "neutral"}>{fraseDoCusto(leitura)}</PontoStatus>
        {leitura && resumo && (
          <p className="pl-4 text-xs tabular-nums text-muted-foreground">
            {dinheiro(resumo.realizado, { compact: true })} de {dinheiro(resumo.previsto, { compact: true })}
          </p>
        )}
      </div>
    );
  };
  const registro = (o: ObraResumo) => {
    const r = campo?.get(o.id)?.registro;
    return r ? (
      <span className="text-[13px] text-ink-soft">
        {haQuanto(r.em)} <span className="text-muted-foreground">· {r.rotulo}</span>
      </span>
    ) : (
      <span className="text-xs text-muted-foreground">Nenhum registro</span>
    );
  };
  const prazo = (o: ObraResumo) => {
    if (!o.data_fim_prevista) return <span className="text-muted-foreground">—</span>;
    const p = prazoDaObra(o);
    return (
      <span
        className={cn("whitespace-nowrap text-[13px] tabular-nums", p?.atrasada && "font-medium text-danger-strong")}
        title={p?.atrasada ? `Atrasada há ${p.dias} ${p.dias === 1 ? "dia" : "dias"}` : undefined}
      >
        {formatDate(o.data_fim_prevista)}
      </span>
    );
  };

  const colunas: ColumnDef<ObraResumo>[] = [
    {
      key: "obra",
      header: "Obra",
      className: "font-medium",
      mobile: "title",
      cell: (o) => (
        <div className="min-w-0">
          <span className="flex items-center gap-2">
            <span data-voa={o.id}>{o.nome}</span>
            <ContadorPendencias total={pendencias?.get(o.id) ?? 0} />
          </span>
          <span className="block truncate text-xs font-normal text-muted-foreground">
            {[o.projeto?.nome, o.cidade].filter(Boolean).join(" · ") || "Sem projeto"}
          </span>
        </div>
      ),
    },
    {
      key: "fase",
      header: "Fase",
      mobile: "badge",
      cell: (o) => (
        <div className="min-w-0">
          {campo?.get(o.id)?.fase && <p className="text-[13px] text-foreground">{campo.get(o.id)!.fase}</p>}
          <StatusBadge domain="obra" status={o.status} />
          {isMobile && (
            <div className="mt-3 space-y-2">
              {fisicoGasto(o)}
              {custo(o)}
              <div className="flex flex-wrap justify-between gap-2">
                {registro(o)}
                {prazo(o)}
              </div>
            </div>
          )}
        </div>
      ),
    },
    { key: "fisico", header: "Físico x gasto do orçado", cell: fisicoGasto },
    { key: "custo", header: "Custo", cell: custo },
    { key: "registro", header: "Último registro do canteiro", cell: registro },
    { key: "prazo", header: "Fim previsto", cell: prazo },
    {
      key: "resp",
      header: "Resp.",
      cell: (o) =>
        o.responsavel?.nome ? (
          <AvatarStack pessoas={[o.responsavel.nome]} max={1} />
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "acoes",
      header: <span className="sr-only">Ações</span>,
      align: "end",
      className: "w-12 px-2",
      mobile: "trailing",
      cell: (o) => (
        <RowActions
          label={o.nome}
          actions={[
            { label: "Abrir obra", icon: ExternalLink, onClick: () => navigate(`/obras/${o.id}`) },
            ...STATUS_OBRA.filter((s) => s.status !== o.status).map((s) => ({
              label: `Mover para ${s.titulo}`,
              icon: ArrowRight,
              hidden: !podeEditar,
              onClick: () => onMudarStatus(o, s.status),
            })),
          ]}
        />
      ),
    },
  ];

  return (
    <div className="md:rounded-lg md:border md:bg-card">
      <DataTable
        columns={colunas}
        data={{ rows: obras, isPending: false, error: null }}
        rowKey={(o) => o.id}
        onRowClick={(o) => abrirCard(`/obras/${o.id}`, o.id, o.nome)}
        density="compact"
      />
    </div>
  );
}
