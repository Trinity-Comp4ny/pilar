import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { FilterSelect } from "@/components/filters/FilterBar";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { formatDateTimeCurto } from "@/lib/format";
import { useAgentesHistorico } from "@/hooks/useAgentesServicos";
import { frasesDaEvidencia, ORDEM_SERVICOS, rotuloEvento, SERVICOS, type ServicoId } from "@/lib/servicosAgentes";

const OPCOES = [
  { value: "todos", label: "Todos os serviços" },
  ...ORDEM_SERVICOS.map((s) => ({ value: s, label: SERVICOS[s].nome })),
];

/** Aba "Histórico" de /agentes (SPEC 177): o que foi feito, com a evidência e quem decidiu. */
export function HistoricoTab() {
  const [servico, setServico] = useState<string>("todos");
  const [soFalhas, setSoFalhas] = useState(false);
  const historico = useAgentesHistorico({ servico: servico === "todos" ? null : (servico as ServicoId), soFalhas });

  const linhas = historico.data?.pages.flat() ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Serviço" value={servico} onChange={setServico} options={OPCOES} emptyValue="todos" />
        <Button
          variant={soFalhas ? "secondary" : "outline"}
          size="sm"
          aria-pressed={soFalhas}
          onClick={() => setSoFalhas((v) => !v)}
        >
          Só falhas
        </Button>
      </div>

      {historico.isPending ? (
        <Esqueleto forma="lista" linhas={8} label="Buscando o histórico" />
      ) : historico.isError ? (
        <EmptyState
          title="Não foi possível carregar o histórico"
          action={{ label: "Tentar de novo", onClick: () => historico.refetch(), variant: "outline" }}
          className="py-16"
        />
      ) : linhas.length === 0 ? (
        <EmptyState
          compact
          title={soFalhas ? "Nenhuma falha registrada." : "Nada registrado ainda para este filtro."}
        />
      ) : (
        <ol className="divide-y divide-border/60 rounded-xl border border-border/60 bg-surface-card">
          {linhas.map((l) => {
            const evidencia = frasesDaEvidencia(l.evento, l.evidencia);
            return (
              <li key={l.id} className="flex items-start gap-4 px-4 py-3">
                <time dateTime={l.quando} className="w-24 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
                  {formatDateTimeCurto(l.quando)}
                </time>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">
                    <span className="text-muted-foreground">{rotuloEvento(l.evento)}:</span> {l.titulo}
                  </p>
                  {evidencia && <p className="mt-0.5 text-xs text-ink-soft">{evidencia}</p>}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {SERVICOS[l.servico].nome}
                    {l.autor && ` · ${l.autor}`}
                  </p>
                </div>
                {l.falha && <PontoStatus tom="danger">Falha</PontoStatus>}
                {l.link && (
                  <Link
                    to={l.link}
                    aria-label={`Abrir ${l.titulo}`}
                    className="shrink-0 rounded-control p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {historico.hasNextPage && (
        <Button
          variant="outline"
          className="w-full"
          loading={historico.isFetchingNextPage}
          onClick={() => historico.fetchNextPage()}
        >
          Mostrar mais antigos
        </Button>
      )}
    </div>
  );
}
