import { ArrowUpRight } from "lucide-react";
import { useAgentePendencias } from "@/hooks/useAgentePendencias";
import { Skeleton } from "@/components/ui/skeleton";
import { analytics } from "@/lib/analytics";
import { sugestoes } from "./sugestoes";

/** Começo de conversa com o que está aberto no escritório agora (SPEC 214). */
export function PerguntasSugeridas({ onPerguntar }: { onPerguntar: (pergunta: string) => void }) {
  const { data, isLoading } = useAgentePendencias();

  if (isLoading) {
    return (
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center" aria-hidden="true">
        {["w-48", "w-56", "w-44"].map((w) => (
          <Skeleton key={w} className={`h-9 rounded-control max-sm:w-full ${w}`} />
        ))}
      </div>
    );
  }

  return (
    <ul className="chega-cascata mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
      {sugestoes(data ?? []).map((s) => (
        <li key={s.pergunta}>
          <button
            type="button"
            onClick={() => {
              analytics.track("ia_sugestao_usada", { do_escritorio: s.texto !== s.pergunta });
              onPerguntar(s.pergunta);
            }}
            className="toque flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-border bg-card px-3.5 text-left text-[13px] text-ink-soft transition-colors hover:bg-muted hover:text-ink sm:min-h-9"
          >
            {s.texto}
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}
