import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { cn } from "@/lib/utils";
import { Bloco, LINHA, LISTA, Nada } from "./Bloco";
import { ASSUNTOS, FILA, type Assunto, type useParaResolver } from "./useParaResolver";

const LIMITE = 5;
const PONTO = { pronto: "bg-chart-success", urgente: "bg-danger-strong", atencao: "bg-chart-warning" } as const;

/** A lista do dia, filtrada por assunto. A linha inteira abre a tela onde a decisão acontece. */
export function ParaResolver({ fila }: { fila: ReturnType<typeof useParaResolver> }) {
  const dinheiro = useMoneyMask();
  const [escolhido, setEscolhido] = useState<Assunto | "tudo">("tudo");
  const { itens, isPending, isError, refetch } = fila;

  const chips = ASSUNTOS.map((a) => ({ ...a, total: itens.filter((i) => i.assunto === a.id).length })).filter(
    (a) => a.total > 0
  );
  // O assunto escolhido pode esvaziar depois de uma ação: volta para tudo.
  const assunto = chips.some((c) => c.id === escolhido) ? escolhido : "tudo";
  const lista = assunto === "tudo" ? itens : itens.filter((i) => i.assunto === assunto);

  return (
    <Bloco titulo="Para resolver">
      {chips.length > 1 && !isPending && !isError && (
        <div
          role="group"
          aria-label="Filtrar por assunto"
          className="flex gap-2 overflow-x-auto px-4 py-2 scrollbar-none"
        >
          {[{ id: "tudo" as const, rotulo: "Tudo", total: itens.length }, ...chips].map((c) => (
            <Button
              key={c.id}
              size="sm"
              variant={assunto === c.id ? "default" : "outline"}
              aria-pressed={assunto === c.id}
              className="shrink-0 gap-2"
              onClick={() => setEscolhido(c.id)}
            >
              {c.rotulo}
              <span className="font-normal tabular-nums opacity-70">{c.total}</span>
            </Button>
          ))}
        </div>
      )}
      {isPending ? (
        <div className="px-4 pb-4">
          <Esqueleto forma="lista" linhas={3} label="Buscando o que precisa ser resolvido" />
        </div>
      ) : isError ? (
        <div className="flex flex-wrap items-center gap-3 px-4 pb-4 pt-1 text-sm text-ink-soft">
          Não foi possível buscar as pendências.
          <Button variant="outline" size="sm" onClick={refetch}>
            Tentar de novo
          </Button>
        </div>
      ) : lista.length === 0 ? (
        <Nada>Nada esperando você agora.</Nada>
      ) : (
        <>
          <ul className={cn(LISTA, "border-t border-border/60")}>
            {lista.slice(0, LIMITE).map((i) => (
              <li key={i.id}>
                <Link to={i.para} className={cn(LINHA, "min-h-14")}>
                  <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", PONTO[i.tom])} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm text-foreground sm:line-clamp-1">{i.titulo}</span>
                    <span className="block truncate text-xs text-muted-foreground">{i.motivo}</span>
                  </span>
                  {i.valor !== null && (
                    <span className="shrink-0 text-sm tabular-nums text-foreground">{dinheiro(i.valor)}</span>
                  )}
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
          {lista.length > LIMITE && (
            <Link
              to={assunto === "obras" ? "/obras" : FILA}
              className="block border-t border-border/60 px-4 py-3 text-xs font-medium text-foreground hover:underline"
            >
              {assunto === "obras" ? "Ver as obras" : `Ver os ${lista.length}`}
            </Link>
          )}
        </>
      )}
    </Bloco>
  );
}
