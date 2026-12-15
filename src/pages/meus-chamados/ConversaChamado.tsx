import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Anexo, Balao } from "@/components/chamados/Conversa";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMensagensChamado, useResponderChamado, type Chamado } from "@/hooks/useChamados";
import { useMarcarLidasPorLink } from "@/hooks/useNotificacoes";
import { CATEGORIAS, rotuloDe } from "@/lib/chamado";
import { whatsappDoChamado } from "@/lib/contatosPilar";
import { formatDateTime } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";

export function ConversaChamado({ chamado }: { chamado: Chamado }) {
  const mensagens = useMensagensChamado(chamado.id);
  // Abrir o chamado, pelo aviso ou pela lista, já lê os avisos dele no sino.
  const { mutate: marcarAvisosLidos } = useMarcarLidasPorLink();
  useEffect(() => {
    marcarAvisosLidos(`/meus-chamados?chamado=${chamado.id}`);
  }, [chamado.id, marcarAvisosLidos]);
  // O RLS já esconde a nota interna do cliente. O filtro cobre o ultra admin, que vê tudo.
  const publicas = (mensagens.data ?? []).filter((m) => m.visibilidade === "publica");

  return (
    <div className="space-y-5">
      <SheetHeader className="space-y-1.5 text-left">
        <p className="text-xs font-medium text-ink-muted">
          <span className="tabular-nums">{chamado.protocolo}</span> · {rotuloDe(CATEGORIAS, chamado.categoria)}
        </p>
        <SheetTitle className="text-lg">{chamado.titulo ?? "Problema relatado"}</SheetTitle>
        <SheetDescription asChild>
          <div>
            <StatusBadge domain="atendimentoCliente" status={chamado.status_atendimento} />
            <span className="ml-2">Aberto em {formatDateTime(chamado.created_at)}</span>
          </div>
        </SheetDescription>
      </SheetHeader>

      <section aria-label="Conversa" className="space-y-3">
        <Balao autor="Você" quando={chamado.created_at}>
          <p className="whitespace-pre-line">{chamado.descricao}</p>
          {chamado.print_path && <Anexo path={chamado.print_path} alt="Print que você enviou" />}
        </Balao>
        {mensagens.isLoading && <Skeleton className="h-16 w-full" />}
        {mensagens.isError && <p className="text-sm text-ink-muted">Não deu pra carregar a conversa.</p>}
        {publicas.map((m) => (
          <Balao
            key={m.id}
            autor={m.tipo_autor === "pilar" ? "Equipe Pilar" : "Você"}
            quando={m.created_at}
            tom={m.tipo_autor === "pilar" ? "pilar" : "cliente"}
          >
            <p className="whitespace-pre-line">{m.conteudo}</p>
            {((Array.isArray(m.anexos) ? m.anexos : []) as { path: string }[]).map((a) => (
              <Anexo key={a.path} path={a.path} alt="Anexo da mensagem" />
            ))}
          </Balao>
        ))}
      </section>

      {chamado.status_atendimento === "encerrado" ? (
        <p className="text-sm text-ink-muted">Este chamado foi encerrado. Se precisar, abra um novo.</p>
      ) : (
        <Resposta chamadoId={chamado.id} />
      )}

      <p className="text-sm text-ink-muted">
        Prefere conversar?{" "}
        <a className="underline" href={whatsappDoChamado(chamado.protocolo)} target="_blank" rel="noopener noreferrer">
          Falar pelo WhatsApp
        </a>
        . A resposta registrada aqui continua sendo o histórico do chamado.
      </p>
    </div>
  );
}

function Resposta({ chamadoId }: { chamadoId: string }) {
  const responder = useResponderChamado();
  const [texto, setTexto] = useState("");
  // Uma chave por rascunho: o retry não duplica a mensagem.
  const clientMsgId = useRef(crypto.randomUUID());

  const enviar = () =>
    responder.mutate(
      { chamadoId, conteudo: texto.trim(), clientMsgId: clientMsgId.current },
      {
        onSuccess: () => {
          setTexto("");
          clientMsgId.current = crypto.randomUUID();
          toast.success("Resposta enviada");
        },
        // O texto fica no campo para tentar de novo.
        onError: (e) => toast.error("Não foi possível enviar", { description: getSafeErrorMessage(e) }),
      }
    );

  return (
    <div className="space-y-2">
      <Textarea
        aria-label="Sua resposta"
        placeholder="Escreva sua resposta"
        value={texto}
        maxLength={5000}
        rows={4}
        onChange={(e) => setTexto(e.target.value)}
      />
      <Button variant="brand" size="sm" loading={responder.isPending} disabled={!texto.trim()} onClick={enviar}>
        Enviar resposta
      </Button>
    </div>
  );
}
