import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { cn } from "@/lib/utils";
import { calcularAvanco } from "@/lib/obras";
import { useResumoCustoObras } from "@/pages/obras/hooks/useResumoCustoObras";
import { lerCusto } from "@/pages/obras/lib/semaforoCusto";
import { useCustoPorServico } from "@/pages/obras/hooks/useCustoPorServico";
import { situacaoPrazo } from "@/pages/obras/lib/resumoExecutivo";

interface Props {
  obraId: string;
  fimPrevisto: string | null;
  tarefas: ReadonlyArray<{ status: string }>;
  /** Custo é dinheiro: só com acesso ao financeiro (ADR 0046). */
  comCusto: boolean;
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-1 rounded-xl border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      {children}
    </div>
  );
}

const COR_SEMAFORO = { verde: "text-positive-strong", amarelo: "text-warning-strong", vermelho: "text-danger-strong" };
const BARRA_SEMAFORO = {
  verde: "",
  amarelo: "[&>div]:bg-warning-mid",
  vermelho: "[&>div]:bg-negative",
};

const RITMO = 5;

/** Quanto o gasto anda na frente (ou atrás) da obra, em pontos percentuais. */
function fraseDoRitmo(desvio: number): string {
  if (desvio > RITMO) return `Gastou ${desvio} pontos à frente do físico.`;
  if (desvio < -RITMO) return `Gasto ${-desvio} pontos atrás do físico.`;
  return "Gasto no ritmo da obra.";
}

function Barra({ rotulo, pct, cor, corDaBarra }: { rotulo: string; pct: number; cor?: string; corDaBarra?: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-ink-soft">{rotulo}</span>
        <span className={cn("text-lg font-semibold tabular-nums text-ink", cor)}>{pct}%</span>
      </div>
      <Progress value={Math.min(100, pct)} aria-label={`${rotulo}: ${pct}%`} className={cn("h-2", corDaBarra)} />
    </div>
  );
}

/** Cabeçalho executivo da Visão geral: avanço, prazo, orçado × realizado e custo final projetado. */
export function ObraResumoExecutivo({ obraId, fimPrevisto, tarefas, comCusto }: Props) {
  const fmt = useMoneyMask();
  const { data: custos } = useResumoCustoObras();
  const avanco = calcularAvanco(tarefas);
  const prazo = situacaoPrazo(fimPrevisto, avanco, new Date());
  const resumo = comCusto ? custos?.get(obraId) : undefined;
  const leitura = lerCusto(resumo, avanco);
  const concluidas = tarefas.filter((t) => t.status === "concluida").length;
  // Mesma conta do cartão Custo por serviço, no Financeiro da obra.
  const { data: custo, isError: custoFalhou } = useCustoPorServico(comCusto ? obraId : undefined);
  const projecao = custo?.projecao;

  return (
    <section aria-label="Resumo executivo" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="col-span-2 space-y-3 rounded-xl border border-border bg-card p-3">
        <Barra rotulo="Avanço físico" pct={avanco} />
        {resumo && leitura && (
          <Barra
            rotulo="Gasto do orçamento"
            pct={leitura.gastoPct}
            cor={COR_SEMAFORO[leitura.semaforo]}
            corDaBarra={BARRA_SEMAFORO[leitura.semaforo]}
          />
        )}
        <p className="text-xs text-muted-foreground">
          {resumo && leitura && (
            <>
              <span className={cn("font-medium", COR_SEMAFORO[leitura.semaforo])}>
                {fraseDoRitmo(leitura.desvioPontos)}
              </span>{" "}
              {fmt(resumo.realizado)} de {fmt(resumo.previsto)}.{" "}
            </>
          )}
          {concluidas} de {tarefas.length} {tarefas.length === 1 ? "tarefa concluída" : "tarefas concluídas"}
        </p>
      </div>

      <Bloco titulo="Prazo">
        {prazo ? (
          <p className={cn("text-lg font-semibold", prazo.atrasada ? "text-danger-strong" : "text-ink")}>
            {prazo.dias >= 0
              ? `${prazo.dias} ${prazo.dias === 1 ? "dia" : "dias"}`
              : `${-prazo.dias} ${prazo.dias === -1 ? "dia" : "dias"} de atraso`}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Sem data de fim</p>
        )}
        {prazo && prazo.dias >= 0 && <p className="text-xs text-muted-foreground">até o fim previsto</p>}
      </Bloco>

      {comCusto && (
        <Bloco titulo="Custo final projetado">
          {!custo && !custoFalhou ? (
            <Skeleton className="h-7 w-28" />
          ) : custoFalhou ? (
            <p className="text-sm text-muted-foreground">Não foi possível calcular</p>
          ) : projecao ? (
            <>
              <p
                data-testid="custo-projetado"
                className={cn("text-lg font-semibold", projecao.desvio > 0 ? "text-danger-strong" : "text-ink")}
              >
                {fmt(projecao.projetado)}
              </p>
              <p className="text-xs text-muted-foreground">
                {projecao.desvio > 0
                  ? `${fmt(projecao.desvio)} acima do orçado`
                  : !projecao.extrapolada
                    ? "Sem ritmo para projetar: igual ao orçado"
                    : projecao.desvio < 0
                      ? `${fmt(-projecao.desvio)} abaixo do orçado`
                      : "No orçado"}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Sem orçamento definido</p>
          )}
        </Bloco>
      )}
    </section>
  );
}
