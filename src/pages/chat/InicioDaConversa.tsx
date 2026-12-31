import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgentePendencias } from "@/hooks/useAgentePendencias";
import { analytics } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { AgenteIcone } from "./AgenteIcone";
import { sugestoes } from "./sugestoes";
import { TIME, agenteDe } from "./time";

type Props = {
  agente: string | null;
  onAgente: (id: string | null) => void;
  onPerguntar: (pergunta: string) => void;
};

/** Tela vazia: o time à vista e o que dá para pedir. Sem agente escolhido, mostra o que está aberto no escritório. */
export function InicioDaConversa({ agente, onAgente, onPerguntar }: Props) {
  const { data, isLoading } = useAgentePendencias();
  const lista = agente
    ? agenteDe(agente).perguntas.map((pergunta) => ({ texto: pergunta, pergunta }))
    : sugestoes(data ?? []);

  return (
    <div className="w-full">
      <h2 className="text-center text-[26px] font-medium leading-tight tracking-tight text-ink md:text-3xl">
        O que você precisa hoje?
      </h2>
      <p className="mt-2 text-center text-[15px] text-muted-foreground">
        Pergunte direto ou escolha quem do time ajuda.
      </p>

      <div role="group" aria-label="Time de agentes" className="chega-cascata mt-7 flex justify-center gap-1 md:gap-2">
        {TIME.map((a) => {
          const ativo = a.id === agente;
          return (
            <button
              key={a.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => onAgente(ativo ? null : a.id)}
              className={cn(
                "group flex min-w-0 flex-1 flex-col items-center gap-2 rounded-control border px-1 py-3 text-xs transition-colors md:w-28 md:flex-none md:text-[13px]",
                ativo ? "border-ink bg-card text-ink" : "border-transparent text-ink-soft hover:bg-muted hover:text-ink"
              )}
            >
              <AgenteIcone
                id={a.id}
                className="h-10 w-10 rounded-lg transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transform-none md:h-11 md:w-11"
              />
              <span className="max-w-full truncate">{a.nome}</span>
            </button>
          );
        })}
      </div>

      {isLoading && !agente ? (
        <div className="mt-6 space-y-3" aria-hidden="true">
          {["w-3/5", "w-4/5", "w-1/2"].map((w) => (
            <Skeleton key={w} className={cn("h-6", w)} />
          ))}
        </div>
      ) : (
        <ul key={agente ?? "todos"} className="chega-cascata mt-6 divide-y divide-border">
          {lista.map((s) => (
            <li key={s.pergunta}>
              <button
                type="button"
                onClick={() => {
                  analytics.track("ia_sugestao_usada", { do_escritorio: s.texto !== s.pergunta });
                  onPerguntar(s.pergunta);
                }}
                className="group flex min-h-12 w-full items-center justify-between gap-3 px-1 text-left text-[15px] text-ink-soft transition-colors hover:text-ink"
              >
                {s.texto}
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-ink" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
