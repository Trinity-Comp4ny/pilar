import { AreaDeSoltar } from "@/components/arquivo/AreaDeSoltar";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Anexo, Balao, EventoLinha } from "@/components/chamados/Conversa";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import {
  enviarAnexoChamado,
  MAX_ANEXOS_RESPOSTA,
  useEventosChamado,
  useMensagensChamado,
  useResponderChamado,
  type Chamado,
} from "@/hooks/useChamados";
import { useMarcarLidasPorLink } from "@/hooks/useNotificacoes";
import { CATEGORIAS, rotuloDe, intercalar } from "@/lib/chamado";
import { whatsappDoChamado } from "@/lib/contatosPilar";
import { formatDateTime } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { statusLabel } from "@/lib/status";

export function ConversaChamado({ chamado }: { chamado: Chamado }) {
  const mensagens = useMensagensChamado(chamado.id);
  // Abrir o chamado, pelo aviso ou pela lista, já lê os avisos dele no sino.
  const { mutate: marcarAvisosLidos } = useMarcarLidasPorLink();
  useEffect(() => {
    marcarAvisosLidos(`/meus-chamados?chamado=${chamado.id}`);
  }, [chamado.id, marcarAvisosLidos]);
  // O RLS já esconde a nota interna do cliente. O filtro cobre o ultra admin, que vê tudo.
  const publicas = (mensagens.data ?? []).filter((m) => m.visibilidade === "publica");
  // O RLS só entrega ao autor as mudanças de status.
  const eventos = useEventosChamado(chamado.id);
  const linhaDoTempo = intercalar(publicas, eventos.data ?? []);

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
        {linhaDoTempo.map((e) =>
          e.tipo === "evento" ? (
            <EventoLinha key={e.item.id} evento={e.item} rotulo={(st) => statusLabel("atendimentoCliente", st)} />
          ) : (
            <Balao
              key={e.item.id}
              autor={e.item.tipo_autor === "pilar" ? "Equipe Pilar" : "Você"}
              quando={e.item.created_at}
              tom={e.item.tipo_autor === "pilar" ? "pilar" : "cliente"}
            >
              <p className="whitespace-pre-line">{e.item.conteudo}</p>
              {((Array.isArray(e.item.anexos) ? e.item.anexos : []) as { path: string }[]).map((a) => (
                <Anexo key={a.path} path={a.path} alt="Anexo da mensagem" />
              ))}
            </Balao>
          )
        )}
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
  const { user } = useAuth();
  const responder = useResponderChamado();
  const [texto, setTexto] = useState("");
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const seletor = useRef<HTMLInputElement>(null);
  // Uma chave por rascunho: o retry não duplica a mensagem.
  const clientMsgId = useRef(crypto.randomUUID());

  const escolher = (lista: FileList | File[] | null) => {
    const novos = Array.from(lista ?? []);
    if (seletor.current) seletor.current.value = "";
    if (!novos.length) return;
    if (arquivos.length + novos.length > MAX_ANEXOS_RESPOSTA) {
      toast.error(`No máximo ${MAX_ANEXOS_RESPOSTA} imagens por resposta`);
      return;
    }
    setArquivos((atual) => [...atual, ...novos]);
  };

  const enviar = async () => {
    if (!user) {
      toast.error("Sua sessão expirou", { description: "Entre de novo e reenvie a resposta." });
      return;
    }
    setEnviando(true);
    try {
      const anexos = await Promise.all(arquivos.map((a) => enviarAnexoChamado(user.id, a)));
      await responder.mutateAsync({ chamadoId, conteudo: texto.trim(), clientMsgId: clientMsgId.current, anexos });
      setTexto("");
      setArquivos([]);
      clientMsgId.current = crypto.randomUUID();
      toast.success("Resposta enviada");
    } catch (e) {
      // O texto e as imagens ficam no campo para tentar de novo.
      toast.error("Não foi possível enviar", { description: getSafeErrorMessage(e) });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AreaDeSoltar
      accept="image/png,image/jpeg,image/webp"
      multiple
      disabled={enviando}
      aviso="Solte a imagem para anexar"
      onArquivos={escolher}
      className="space-y-2"
    >
      <Textarea
        aria-label="Sua resposta"
        placeholder="Escreva sua resposta"
        value={texto}
        maxLength={5000}
        rows={4}
        onChange={(e) => setTexto(e.target.value)}
      />
      {arquivos.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Imagens anexadas">
          {arquivos.map((a, i) => (
            <li
              key={`${a.name}-${i}`}
              className="flex items-center gap-1 rounded-tag border border-black/10 py-1 pl-3 pr-1 text-xs text-ink"
            >
              <span className="max-w-40 truncate">{a.name}</span>
              <button
                type="button"
                aria-label={`Remover ${a.name}`}
                className="rounded-control p-1 hover:bg-muted"
                onClick={() => setArquivos((atual) => atual.filter((_, j) => j !== i))}
              >
                <X size={12} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <Button variant="brand" size="sm" loading={enviando} disabled={!texto.trim()} onClick={() => void enviar()}>
          Enviar resposta
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={enviando || arquivos.length >= MAX_ANEXOS_RESPOSTA}
          onClick={() => seletor.current?.click()}
        >
          <ImagePlus size={14} strokeWidth={1.5} aria-hidden /> Anexar imagem
        </Button>
        <input
          ref={seletor}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          aria-label="Anexar imagem"
          onChange={(e) => escolher(e.target.files)}
        />
      </div>
    </AreaDeSoltar>
  );
}
