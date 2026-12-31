import { lazy, Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AcoesDaResposta, Copiar } from "./AcoesDaMensagem";
import { AcaoCard } from "./AcaoCard";
import { AgenteIcone } from "./AgenteIcone";
import { ArquivoChip } from "./ArquivoChip";
import { CadastroCard } from "./CadastroCard";
import { CompletarCadastro } from "./CompletarCadastro";
import { MarkdownResposta } from "./MarkdownResposta";
import { SugerirRecurso } from "./SugerirRecurso";
import { semPreenchidos } from "./completar";
import { agenteDe } from "./time";
import type { ArquivoDaMensagem, ChatMessage, useChat } from "./useChat";

const OpcoesDoArquivo = lazy(() => import("./OpcoesDoArquivo").then((m) => ({ default: m.OpcoesDoArquivo })));

export function MensagemDoUsuario({ texto, arquivo }: { texto: string; arquivo?: ArquivoDaMensagem }) {
  return (
    <div className="flex flex-col items-end">
      {arquivo && (
        <div className="mb-1.5 flex max-w-[86%] md:max-w-[78%]">
          <ArquivoChip arquivo={arquivo} />
        </div>
      )}
      <p className="max-w-[86%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-muted px-4 py-2.5 text-base leading-relaxed text-ink md:max-w-[78%] md:text-[15px]">
        {texto}
      </p>
      <Copiar texto={texto} />
    </div>
  );
}

type Props = {
  m: ChatMessage;
  indice: number;
  pergunta: string;
  ocupado: boolean;
  /** O texto ainda está chegando: a barra de ações espera o fim. */
  chegando: boolean;
  /** Card do rascunho, já montado pela página. */
  rascunho?: ReactNode;
  chat: Pick<ReturnType<typeof useChat>, "patchMensagem" | "executarAcao" | "cancelarAcao" | "responderLocal">;
  onRefazer: () => void;
  onResponderDeNovo?: () => void;
};

/** Resposta do time: quem respondeu, o texto sem balão e as ações embaixo. */
export function MensagemDoAgente({
  m,
  indice,
  pergunta,
  ocupado,
  chegando,
  rascunho,
  chat,
  onRefazer,
  onResponderDeNovo,
}: Props) {
  const meta = m.agentes?.[0];
  const nome = meta && (meta.agente === "geral" ? agenteDe().nome : agenteDe(meta.agente).nome);
  const card =
    rascunho ??
    (m.cadastroRunId ? (
      <CadastroCard runId={m.cadastroRunId} />
    ) : m.acao ? (
      <AcaoCard index={indice} acao={m.acao} onExecutar={chat.executarAcao} onCancelar={chat.cancelarAcao} />
    ) : null);

  return (
    <div className="chega min-w-0">
      {nome && (
        <div className="mb-2 flex items-center gap-2.5">
          <AgenteIcone id={meta.agente} />
          <span className="text-sm font-semibold text-ink">{nome}</span>
        </div>
      )}
      {card && m.content && (
        <div className="mb-3">
          <MarkdownResposta>{m.content}</MarkdownResposta>
        </div>
      )}
      {card ?? (
        <>
          <div
            className={cn(
              m.erro && "rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive"
            )}
            role={m.erro ? "alert" : undefined}
          >
            <MarkdownResposta>{m.content}</MarkdownResposta>
          </div>
          {m.leitura && (
            <Suspense fallback={null}>
              <OpcoesDoArquivo
                leitura={m.leitura}
                onFeito={(feito) => chat.patchMensagem(m.id, (atual) => ({ leitura: { ...atual.leitura!, feito } }))}
                onResponder={chat.responderLocal}
              />
            </Suspense>
          )}
          {m.sugerir && <SugerirRecurso pedido={m.sugerir} />}
          {(m.completar?.length || m.preencheu) && (
            <CompletarCadastro
              itens={m.completar ?? []}
              preencheu={!!m.preencheu}
              ocupado={ocupado}
              onPreenchidos={(item, ids) =>
                chat.patchMensagem(m.id, (atual) => ({
                  preencheu: true,
                  completar: semPreenchidos(atual.completar, item, ids),
                }))
              }
              onRefazer={onRefazer}
            />
          )}
          {!chegando && !m.erro && m.agentes?.length && !m.sugerir ? (
            <div className="mt-1.5">
              <AcoesDaResposta
                pergunta={pergunta}
                resposta={m.content}
                mensagemId={m.mensagemId}
                avaliacao={m.avaliacao}
                onAvaliar={(avaliacao) => chat.patchMensagem(m.id, () => ({ avaliacao }))}
                onResponderDeNovo={onResponderDeNovo}
                fontes={meta?.fontes}
                lidoDe={m.lidoDe}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
