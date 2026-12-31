import { useState } from "react";
import { History, Lock, Pencil, Trash2 } from "lucide-react";
import { RowActions } from "@/components/data/RowActions";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useMetaHistorico } from "@/hooks/useMetas";
import { formatCurrency } from "@/lib/format";
import {
  INDICADOR_POR_CHAVE,
  STATUS_LABEL,
  areaDaMeta,
  formatarValor,
  percentual,
  periodoDaMeta,
  rotuloDaMeta,
  rotuloJanela,
  type MetaView,
  type RotuloUnidade,
} from "@/lib/metas";
import { cn } from "@/lib/utils";

interface MetaCardProps {
  view: MetaView;
  /** Nome de quem responde pela meta; null quando é da empresa toda. */
  pessoa: string | null;
  onEdit: () => void;
  onDelete: () => void;
}

/** "R$ 180 mil": o formato compacto sempre traz uma casa, que aqui só atrapalha quando é zero. */
const dinheiroCurto = (v: number): string => formatCurrency(v, { compact: true }).replace(/,0(?!\d)/, "");

/** "8 de 10 projetos", "R$ 180 mil de R$ 250 mil", "85% de 90%". */
const andamento = ({ meta, atual }: MetaView): string => {
  const valor = (v: number, rotulo?: RotuloUnidade | null) =>
    meta.unidade === "currency" ? dinheiroCurto(v) : formatarValor(v, meta.unidade, rotulo);
  return `${valor(atual ?? 0)} de ${valor(meta.alvo, rotuloDaMeta(meta))}`;
};

export function MetaCard({ view, pessoa, onEdit, onDelete }: MetaCardProps) {
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const { meta, restrito, percent, status } = view;
  const def = meta.indicador ? INDICADOR_POR_CHAVE[meta.indicador] : undefined;
  const temHistorico = !!def && !def.pontual && meta.recorrencia !== "nenhuma";
  const area = areaDaMeta(meta);
  const contexto = [pessoa, periodoDaMeta(view)].filter(Boolean).join(" · ");
  const alvoExato = formatarValor(meta.alvo, meta.unidade, rotuloDaMeta(meta));

  return (
    <article className="rounded-lg border border-border bg-card p-4" aria-label={meta.nome}>
      <div className="mb-3 flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink line-clamp-2">{meta.nome}</h2>
        {area && (
          <Badge variant="neutral" className="shrink-0">
            {area}
          </Badge>
        )}
        <div className="-my-1.5 -mr-2 shrink-0">
          <RowActions
            label={meta.nome}
            actions={[
              { label: "Editar", icon: Pencil, onClick: onEdit },
              {
                label: historicoAberto ? "Ocultar histórico" : "Ver histórico",
                icon: History,
                onClick: () => setHistoricoAberto((v) => !v),
                hidden: !temHistorico,
              },
              { label: "Excluir", icon: Trash2, onClick: onDelete, destructive: true },
            ]}
          />
        </div>
      </div>

      <Progress
        value={restrito ? 0 : percent}
        aria-label={`Progresso de ${meta.nome}`}
        className="h-1.5 bg-muted"
        indicatorClassName={status === "atrasada" ? "bg-danger-mid" : "bg-positive"}
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
        {restrito ? (
          <span className="flex items-center gap-1">
            <Lock className="h-3 w-3" aria-hidden />
            Sem acesso ao valor
          </span>
        ) : (
          <span
            className="tabular-nums"
            title={
              meta.unidade === "currency" ? `${formatarValor(view.atual ?? 0, "currency")} de ${alvoExato}` : undefined
            }
          >
            {andamento(view)}
          </span>
        )}
        <span>
          {contexto}
          {status !== "em_andamento" && (
            <span className={cn("font-medium", status === "atrasada" ? "text-danger-strong" : "text-positive-strong")}>
              {contexto && " · "}
              {STATUS_LABEL[status]}
            </span>
          )}
        </span>
      </div>

      {temHistorico && historicoAberto && <Historico view={view} />}
    </article>
  );
}

function Historico({ view: { meta } }: { view: MetaView }) {
  const { data, isLoading, isError } = useMetaHistorico(meta.id, true);
  const rotulo = rotuloDaMeta(meta);

  return (
    <div className="mt-3 space-y-2 border-t pt-3 text-xs">
      {isLoading && <p className="text-muted-foreground">Carregando histórico...</p>}
      {isError && <p className="text-danger-strong">Não foi possível carregar o histórico.</p>}
      {(data ?? []).map((p) => {
        const janela = rotuloJanela(meta.recorrencia, p.janela_inicio, p.janela_fim);
        const pct = percentual(p.atual, meta.alvo);
        return (
          <div key={p.janela_inicio} className="space-y-1">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{janela}</span>
              <span className="tabular-nums">
                {p.restrito ? "Sem acesso" : `${formatarValor(p.atual ?? 0, meta.unidade, rotulo)} (${pct}%)`}
              </span>
            </div>
            <Progress
              value={p.restrito ? 0 : pct}
              aria-label={`Progresso em ${janela}`}
              className="h-1 bg-muted"
              indicatorClassName="bg-positive"
            />
          </div>
        );
      })}
    </div>
  );
}
