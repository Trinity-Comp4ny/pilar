import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { analytics } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const LIMITE_RESPOSTA = 1200;

type Props = {
  pergunta: string;
  resposta: string;
  avaliacao?: "sim" | "nao";
  onAvaliar: (a: "sim" | "nao") => void;
};

/**
 * "Essa resposta ajudou?" (SPEC 214). O "não" abre o chamado já com a pergunta e a resposta: a
 * pessoa vê o que vai enviar e diz o que estava errado. Nada sai sem ela confirmar.
 */
export function RespostaUtil({ pergunta, resposta, avaliacao, onAvaliar }: Props) {
  const [aberto, setAberto] = useState(false);

  const avaliar = (a: "sim" | "nao") => {
    if (a !== avaliacao) {
      analytics.track("ia_resposta_avaliada", { util: a === "sim" });
      onAvaliar(a);
    }
    if (a === "nao") setAberto(true);
  };

  const botao = (a: "sim" | "nao", rotulo: string, Icone: typeof ThumbsUp) => (
    <button
      type="button"
      aria-label={rotulo}
      aria-pressed={avaliacao === a}
      onClick={() => avaliar(a)}
      className={cn(
        "toque grid h-8 w-8 place-items-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-ink max-md:h-11 max-md:w-11",
        avaliacao === a && "bg-brand-soft text-ink"
      )}
    >
      <Icone className="h-3.5 w-3.5" />
    </button>
  );

  return (
    <div className="mt-2 flex items-center gap-1 border-t border-border pt-1.5 text-xs text-muted-foreground">
      <span className="mr-auto" aria-live="polite">
        {avaliacao === "sim" ? "Obrigado pelo retorno" : "Essa resposta ajudou?"}
      </span>
      {botao("sim", "Ajudou", ThumbsUp)}
      {botao("nao", "Não ajudou", ThumbsDown)}
      <FeedbackDialog
        open={aberto}
        onOpenChange={setAberto}
        tipoInicial="bug"
        mensagemInicial={`O que estava errado: \n\nPergunta: ${pergunta}\n\nResposta do agente: ${resposta.slice(0, LIMITE_RESPOSTA)}`}
      />
    </div>
  );
}
