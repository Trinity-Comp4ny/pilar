import { useContext, useEffect, useRef, useState } from "react";
import { ArrowDown, Coins, Menu, SquarePen } from "lucide-react";
import { toast } from "sonner";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useSidebar } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { PageHeader } from "@/components/PageHeader";
import { PainelDaPagina } from "@/components/menu/PainelDaPagina";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { supabase } from "@/integrations/supabase/client";
import { useAreaVisivel } from "@/hooks/useAreaVisivel";
import { useBarraVisivel } from "@/hooks/useBarraVisivel";
import { useMcpFinanceiroCount } from "@/hooks/useMcpFinanceiroCount";
import { usePendenciasAgentes } from "@/hooks/useEscopos";
import { formatCreditos } from "@/lib/creditos";
import { getSafeErrorMessage } from "@/lib/safeError";
import { sidebarOffset } from "@/lib/shellLayout";
import { cn } from "@/lib/utils";
import { Caixa } from "./Caixa";
import { HistoricoTab } from "./HistoricoTab";
import { InicioDaConversa } from "./InicioDaConversa";
import { MensagemDoAgente, MensagemDoUsuario } from "./Mensagem";
import { type Aba, PainelConversas } from "./PainelConversas";
import { PendenciasTab } from "./PendenciasTab";
import { Pensando } from "./Pensando";
import { RascunhoCard } from "./RascunhoCard";
import { ServicosTab } from "./ServicosTab";
import { useArquivos } from "./useArquivos";
import { useChat } from "./useChat";
import { useConversas } from "./useConversas";
import { useSoltarArquivo } from "./useSoltarArquivo";

/** Espaço da barra flutuante do celular (BottomNav), que fica por cima desta tela fixa. */
const FOLGA_DA_BARRA = "max-md:pb-[calc(5.25rem+env(safe-area-inset-bottom))]";

const TITULO_DA_ABA: Record<Exclude<Aba, "conversar">, string> = {
  servicos: "Serviços",
  pendencias: "Pendências",
  historico: "Registro do que foi feito",
};

export default function ChatPage() {
  const { state, isMobile } = useSidebar();
  const { fixo } = useContext(PainelDaPaginaContext);
  const chat = useChat();
  const { messages, loading, etapa, abrindo, saldo, sessionId } = chat;
  const { data: conversas } = useConversas();
  const arquivos = useArquivos(chat);
  const { arrastando, eventos } = useSoltarArquivo(arquivos.anexar);

  const [searchParams, setSearchParams] = useSearchParams();
  const pedida = searchParams.get("aba");
  const aba: Aba = pedida && pedida in TITULO_DA_ABA ? (pedida as Aba) : "conversar";
  const setAba = (id: Aba) => setSearchParams(id === "conversar" ? {} : { aba: id }, { replace: true });
  const pendencias = usePendenciasAgentes();
  const numPendencias = (pendencias.data?.length ?? 0) + useMcpFinanceiroCount();

  const [input, setInput] = useState("");
  const [agente, setAgente] = useState<string | null>(null);
  const [gaveta, setGaveta] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Projeto em foco (spec 007): escopa a conversa a um projeto real do escritório.
  const [projetoAtivo, setProjetoAtivo] = useState<string | null>(null);
  const { data: projetos = [] } = useQuery({
    queryKey: ["chat-projetos-lista"],
    queryFn: async () => {
      const { data } = await supabase
        .from("projetos")
        .select("id, nome")
        .order("created_at", { ascending: false })
        .limit(100);
      return (data ?? []).map((p) => ({
        id: p.id as string,
        label: p.nome as string,
      }));
    },
  });
  const contexto = { projetoId: projetoAtivo ?? undefined, agente: agente ?? undefined };

  // Hero do Início (spec 001): chega com a pergunta em location.state.prompt e envia
  // uma vez. O state é limpo em seguida para refresh/back não reenviarem.
  const location = useLocation();
  const navigate = useNavigate();
  const promptInicialEnviado = useRef(false);
  useEffect(() => {
    const prompt = (location.state as { prompt?: string } | null)?.prompt?.trim();
    if (!prompt || promptInicialEnviado.current) return;
    promptInicialEnviado.current = true;
    chat.send(prompt);
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Celular com teclado: a tela ocupa só o que sobrou à vista, e a caixa encosta no teclado.
  const area = useAreaVisivel();
  const comTeclado = !useBarraVisivel() && isMobile && area !== null;
  const folga = comTeclado ? "" : FOLGA_DA_BARRA;

  // Só auto-rola quando a pessoa já está perto do fim; senão, mostra o botão "descer".
  const pertoDoFimRef = useRef(true);
  const [mostrarDescer, setMostrarDescer] = useState(false);

  const topoRef = useRef(0);

  const aoRolar = () => {
    const el = scrollRef.current;
    if (!el) return;
    const perto = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    // Só subir solta do fim: a descida automática passa por aqui no caminho, antes de chegar.
    if (perto) pertoDoFimRef.current = true;
    else if (el.scrollTop < topoRef.current) pertoDoFimRef.current = false;
    topoRef.current = el.scrollTop;
    setMostrarDescer(!perto && !pertoDoFimRef.current);
  };

  const descer = (behavior: ScrollBehavior = "smooth") => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior });
    pertoDoFimRef.current = true;
    setMostrarDescer(false);
  };

  useEffect(() => {
    if (pertoDoFimRef.current) descer();
  }, [messages, loading]);

  // Teclado abrindo encolhe a conversa, e card que carrega depois a faz crescer: quem estava no fim continua no fim.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observador = new ResizeObserver(() => {
      if (pertoDoFimRef.current) el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
    });
    observador.observe(el);
    if (el.firstElementChild) observador.observe(el.firstElementChild);
    return () => observador.disconnect();
  }, [aba]);
  // Trocar de conversa cai direto no fim, sem percorrer a conversa inteira.
  useEffect(() => descer("instant"), [sessionId, abrindo]);

  const enviar = (texto: string) => {
    if (!texto.trim() || loading) return;
    pertoDoFimRef.current = true;
    void chat.send(texto, contexto);
  };
  /** Quem tocou numa opção do arquivo quer ver a ficha que ela abre. */
  const chatDaTela = {
    ...chat,
    responderLocal: (resposta: Parameters<typeof chat.responderLocal>[0]) => {
      pertoDoFimRef.current = true;
      chat.responderLocal(resposta);
    },
  };
  const enviarCaixa = () => {
    if (loading || !(input.trim() || arquivos.anexo)) return;
    pertoDoFimRef.current = true;
    if (arquivos.anexo) arquivos.enviar(input, contexto);
    else if (!arquivos.reusar(input)) enviar(input);
    setInput("");
  };

  const irParaConversa = () => {
    setGaveta(false);
    if (aba !== "conversar") setAba("conversar");
  };
  const nova = () => {
    chat.reset();
    arquivos.tirar();
    setAgente(null);
    irParaConversa();
  };
  const abrir = (id: string) => {
    irParaConversa();
    setAgente(null);
    chat
      .abrirConversa(id)
      .catch((e) => toast.error("Não foi possível abrir a conversa", { description: getSafeErrorMessage(e) }));
  };

  const vazio = messages.length === 0 && !abrindo;
  /** A pergunta que originou a resposta na posição `i`. */
  const perguntaDe = (i: number) =>
    messages
      .slice(0, i)
      .filter((m) => m.role === "user")
      .at(-1)?.content ?? "";
  const ultima = messages.at(-1);
  const textoChegando = loading && ultima?.role === "assistant";

  const tituloDaConversa = conversas?.find((c) => c.id === sessionId)?.titulo;
  const titulo = aba !== "conversar" ? TITULO_DA_ABA[aba] : (!vazio && tituloDaConversa) || "Agentes";

  const painel = (
    <PainelConversas
      aba={aba}
      onAba={(id) => {
        setAba(id);
        setGaveta(false);
      }}
      numPendencias={numPendencias}
      atual={sessionId}
      onAbrir={abrir}
      onNova={nova}
      onApagada={(id) => id === sessionId && chat.reset()}
    />
  );

  const caixa = (
    <Caixa
      value={input}
      onChange={setInput}
      onSend={enviarCaixa}
      onStop={chat.stop}
      loading={loading}
      // No celular, focar sozinho abriria o teclado por cima do time e das sugestões.
      // No computador vale também na troca do centro para o rodapé: a segunda pergunta já sai digitando.
      autoFocus={!isMobile}
      projetos={projetos}
      projetoAtivo={projetoAtivo}
      onProjeto={setProjetoAtivo}
      anexo={arquivos.anexo && { nome: arquivos.anexo.arquivo.name, ...arquivos.anexo }}
      onAnexo={arquivos.anexar}
      onTirarAnexo={arquivos.tirar}
      podeSoltar={!isMobile}
    />
  );

  const abrirGaveta = (
    <button
      type="button"
      onClick={() => setGaveta(true)}
      aria-label={numPendencias > 0 ? `Abrir conversas, ${numPendencias} pendências` : "Abrir conversas"}
      className="toque relative grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink-soft transition-colors hover:bg-black/5"
    >
      <Menu className="h-5 w-5" />
      {numPendencias > 0 && (
        <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-ink ring-2 ring-background" />
      )}
    </button>
  );

  return (
    <div
      className="fixed bottom-0 right-0 z-40 flex flex-col bg-background transition-[left] duration-300 ease-in-out"
      // Desce pela altura das faixas de aviso do topo (Layout), como o PageLayout.
      style={{
        left: sidebarOffset(state, isMobile),
        ...(comTeclado ? { top: area.top, height: area.height, bottom: "auto" } : { top: "var(--faixas-h, 0px)" }),
      }}
      {...(aba === "conversar" && eventos)}
    >
      <PainelDaPagina>{painel}</PainelDaPagina>
      {arrastando && aba === "conversar" && (
        <div className="pointer-events-none absolute inset-3 z-10 grid place-items-center rounded-lg border-2 border-dashed border-ink/40 bg-background/90">
          <p className="text-base font-medium text-ink">Solte o arquivo aqui</p>
        </div>
      )}

      {isMobile ? (
        <header className="flex h-14 shrink-0 items-center gap-1 px-1.5">
          {abrirGaveta}
          <h1 className="min-w-0 flex-1 truncate text-center text-[15px] font-medium text-ink">{titulo}</h1>
          <button
            type="button"
            onClick={nova}
            aria-label="Nova conversa"
            className="toque grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink-soft transition-colors hover:bg-black/5"
          >
            <SquarePen className="h-5 w-5" />
          </button>
        </header>
      ) : (
        <div className={cn("flex shrink-0 items-center", !fixo && "pl-2")}>
          {!fixo && abrirGaveta}
          <div className="min-w-0 flex-1">
            <PageHeader title={titulo}>
              {saldo && (
                <span
                  className="flex items-center gap-1.5 text-[13px] text-muted-foreground"
                  title={`Créditos de IA: ${formatCreditos(saldo.tokens_plano)} do plano + ${formatCreditos(saldo.tokens_comprado)} avulsos`}
                >
                  <Coins className="h-4 w-4" />
                  {formatCreditos(saldo.tokens_restantes)}
                </span>
              )}
              {!fixo && (
                <Button onClick={nova} variant="outline" className="h-9 text-sm">
                  <SquarePen className="mr-1.5 h-3.5 w-3.5" />
                  Nova conversa
                </Button>
              )}
            </PageHeader>
          </div>
        </div>
      )}

      {aba !== "conversar" ? (
        <div className={cn("flex-1 overflow-y-auto", FOLGA_DA_BARRA)}>
          {aba === "servicos" ? <ServicosTab /> : aba === "historico" ? <HistoricoTab /> : <PendenciasTab />}
        </div>
      ) : (
        <>
          <div
            ref={scrollRef}
            onScroll={aoRolar}
            data-barra-fixa
            className={cn(
              "flex-1 overflow-y-auto overscroll-contain px-4",
              vazio ? "flex flex-col md:justify-center" : "py-4 md:py-6"
            )}
          >
            {vazio ? (
              <div className="mx-auto my-auto w-full max-w-[720px] py-6 md:my-0">
                <InicioDaConversa agente={agente} onAgente={setAgente} onPerguntar={enviar} />
                {!isMobile && <div className="mt-8">{caixa}</div>}
              </div>
            ) : abrindo ? (
              <div className="mx-auto max-w-[720px] space-y-6" role="status" aria-label="Abrindo a conversa">
                <Skeleton className="ml-auto h-11 w-3/5 rounded-lg" />
                <div className="space-y-3">
                  {["w-1/3", "w-11/12", "w-4/5", "w-2/3"].map((w) => (
                    <Skeleton key={w} className={cn("h-4", w)} />
                  ))}
                </div>
              </div>
            ) : (
              <div
                className="mx-auto flex max-w-[720px] flex-col gap-4 md:gap-6"
                role="log"
                aria-live="polite"
                aria-relevant="additions text"
              >
                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <MensagemDoUsuario key={m.id} texto={m.content} arquivo={m.arquivo} />
                  ) : (
                    <MensagemDoAgente
                      key={m.id}
                      m={m}
                      indice={i}
                      pergunta={perguntaDe(i)}
                      ocupado={loading}
                      chegando={textoChegando && m === ultima}
                      rascunho={m.draft && <RascunhoCard indice={i} draft={m.draft} chat={chatDaTela} />}
                      chat={chatDaTela}
                      onRefazer={() => enviar(perguntaDe(i))}
                      onResponderDeNovo={
                        // Resposta da própria tela (opções do arquivo) não tem o que refazer.
                        m === ultima && !loading && !m.lidoDe && !m.leitura
                          ? () => void chat.responderDeNovo(contexto)
                          : undefined
                      }
                    />
                  )
                )}
                {loading && !textoChegando && <Pensando etapa={etapa} />}
              </div>
            )}
          </div>

          {(isMobile || !vazio) && (
            <div className={cn("shrink-0 px-3 pb-3 pt-1 md:px-4", folga)}>
              <div className="relative mx-auto max-w-[720px]">
                {mostrarDescer && !vazio && (
                  <button
                    type="button"
                    onClick={() => descer()}
                    className="chega absolute -top-14 left-1/2 -ml-5 grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-muted-foreground shadow-elegant transition-colors hover:bg-muted"
                    aria-label="Descer para a mensagem mais recente"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                )}
                {caixa}
                {!isMobile && (
                  <p className="mt-2 text-center text-xs text-muted-foreground">
                    Nada é gravado sem a sua confirmação. Confira os valores antes de aprovar.
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}

      <Sheet open={gaveta} onOpenChange={setGaveta}>
        <SheetContent
          side="left"
          // Esc no meio de um renomear desiste do nome, sem fechar a gaveta junto.
          onEscapeKeyDown={(e) => {
            if (document.activeElement?.hasAttribute("data-renomeando")) e.preventDefault();
          }}
          className="flex w-[318px] max-w-[88vw] flex-col gap-0 overflow-y-auto bg-surface-sidebar p-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <SheetTitle className="flex h-10 shrink-0 items-center px-2.5 text-base font-medium">Agentes</SheetTitle>
          <SheetDescription className="sr-only">Suas conversas com os agentes</SheetDescription>
          {painel}
        </SheetContent>
      </Sheet>
    </div>
  );
}
