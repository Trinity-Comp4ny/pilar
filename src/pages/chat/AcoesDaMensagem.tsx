import { useEffect, useRef, useState, type ReactNode } from "react";
import { RotateCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { CopiarButton } from "@/components/CopiarButton";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { analytics } from "@/lib/analytics";
import { reportInvokeError } from "@/lib/monitoring";
import { cn } from "@/lib/utils";
import { gravarVoto } from "./conversas";

const LIMITE_RESPOSTA = 1200;
const MOTIVOS = ["Número errado", "Não era isso", "Faltou informação"];
const BOTAO =
  "toque grid h-8 w-8 place-items-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-ink max-md:h-10 max-md:w-10";

/** Copiar, discreto, logo abaixo da mensagem. */
export function Copiar({ texto }: { texto: string }) {
  return (
    <CopiarButton
      texto={texto}
      rotulo="Copiar mensagem"
      somenteIcone
      variant="ghost"
      className="h-8 w-8 text-muted-foreground hover:bg-muted hover:text-ink max-md:h-10 max-md:w-10"
    />
  );
}

type Voto = "sim" | "nao";
type Props = {
  pergunta: string;
  resposta: string;
  mensagemId?: string;
  avaliacao?: Voto;
  onAvaliar: (a: Voto | undefined) => void;
  /** Só na última resposta: as anteriores já têm conversa depois delas. */
  onResponderDeNovo?: () => void;
  /** De onde saíram os números. */
  fontes?: string[];
  /** Resposta tirada de um arquivo: "do PDF". */
  lidoDe?: string;
};

/** Barra da resposta: copiar, joinhas e responder de novo. O voto fica guardado com a mensagem. */
export function AcoesDaResposta({
  pergunta,
  resposta,
  mensagemId,
  avaliacao,
  onAvaliar,
  onResponderDeNovo,
  fontes,
  lidoDe,
}: Props) {
  const [perguntando, setPerguntando] = useState(false);
  const [agradeceu, setAgradeceu] = useState(false);
  const [chamado, setChamado] = useState(false);
  const motivosRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (perguntando) motivosRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [perguntando]);

  const guardar = (voto: { avaliacao: Voto | null; motivo_voto?: string }) => {
    if (mensagemId) gravarVoto(mensagemId, voto).catch((e) => reportInvokeError(e, "chat-voto"));
  };
  const votar = (a: Voto) => {
    const tirar = a === avaliacao;
    onAvaliar(tirar ? undefined : a);
    guardar({ avaliacao: tirar ? null : a });
    if (!tirar) analytics.track("ia_resposta_avaliada", { util: a === "sim" });
    setAgradeceu(false);
    setPerguntando(!tirar && a === "nao");
  };
  const dizerMotivo = (motivo: string) => {
    guardar({ avaliacao: "nao", motivo_voto: motivo });
    analytics.track("ia_resposta_avaliada", { util: false, motivo });
    setPerguntando(false);
    setAgradeceu(true);
  };

  const joinha = (a: Voto, rotulo: string, Icone: typeof ThumbsUp): ReactNode => (
    <button type="button" aria-label={rotulo} aria-pressed={avaliacao === a} onClick={() => votar(a)} className={BOTAO}>
      <Icone
        className={cn(
          "h-4 w-4",
          avaliacao === a && ["fill-current", a === "sim" ? "text-positive-strong" : "text-negative-strong"]
        )}
      />
    </button>
  );

  const origem = lidoDe ? `Lido ${lidoDe}` : fontes?.length ? `Consultou ${fontes.join(", ")}` : null;

  return (
    <div>
      <div className="-ml-2 flex items-center max-md:-ml-3">
        <Copiar texto={resposta} />
        {joinha("sim", "Resposta boa", ThumbsUp)}
        {joinha("nao", "Resposta ruim", ThumbsDown)}
        {onResponderDeNovo && (
          <button type="button" aria-label="Responder de novo" onClick={onResponderDeNovo} className={BOTAO}>
            <RotateCw className="h-4 w-4" />
          </button>
        )}
        {origem && <span className="ml-1.5 min-w-0 truncate text-xs text-muted-foreground">{origem}</span>}
      </div>
      {perguntando && (
        <div ref={motivosRef} className="chega mt-1 flex flex-wrap items-center gap-2 pb-1">
          <span className="mr-1 text-[13px] text-muted-foreground">O que faltou?</span>
          {MOTIVOS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => dizerMotivo(m)}
              className="toque min-h-8 rounded-control border border-border px-3 text-[13px] text-ink-soft transition-colors hover:bg-muted hover:text-ink max-md:min-h-10"
            >
              {m}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setChamado(true)}
            className="min-h-8 px-1 text-[13px] text-ink-soft underline underline-offset-2 hover:text-ink max-md:min-h-10"
          >
            Contar para a Pilar
          </button>
        </div>
      )}
      {agradeceu && (
        <p role="status" className="chega text-[13px] text-muted-foreground">
          Obrigado. Isso ajuda a acertar a próxima.
        </p>
      )}
      <FeedbackDialog
        open={chamado}
        onOpenChange={setChamado}
        tipoInicial="bug"
        mensagemInicial={`O que estava errado: \n\nPergunta: ${pergunta}\n\nResposta do agente: ${resposta.slice(0, LIMITE_RESPOSTA)}`}
      />
    </div>
  );
}
