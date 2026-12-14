import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, Lock } from "lucide-react";
import { toast } from "sonner";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  urlAnexoChamado,
  useAtualizarAtendimento,
  useMensagensChamado,
  useResponderChamado,
} from "@/pages/ultra-admin/useChamados";
import type { MensagemChamado, MudancaAtendimento } from "@/pages/ultra-admin/useChamados";
import { getSafeErrorMessage } from "@/lib/safeError";
import { formatDateTime } from "@/lib/format";
import { statusLabel } from "@/lib/status";
import { cn } from "@/lib/utils";
import { ATENDIMENTOS, CATEGORIAS, PRIORIDADES, rotuloDe } from "../chamadoLib";
import type { FeedbackItem, FeedbackStatus } from "../hooks";

export type ChamadoDetalhe = FeedbackItem & { autor: string | null; empresaNome: string | null };

const SEM_RESPONSAVEL = "nenhum";

/** SPEC 145: a linha no commit que fecha este feedback sozinho (planejado no staging, resolvido no release). */
const linhaDoCommit = (id: string) => `Feedback: ${id}`;

export function DetalheChamado({
  item,
  responsaveis,
  statusDev,
  onStatusDev,
}: {
  item: ChamadoDetalhe;
  responsaveis: { id: string; nome: string }[];
  statusDev: FeedbackStatus[];
  onStatusDev: (s: FeedbackStatus) => void;
}) {
  const mensagens = useMensagensChamado(item.id);
  const atualizar = useAtualizarAtendimento();
  const mudar = (mudanca: MudancaAtendimento) =>
    atualizar.mutate(
      { id: item.id, mudanca },
      { onError: (e) => toast.error("Não foi possível salvar", { description: getSafeErrorMessage(e) }) }
    );

  return (
    <div className="space-y-5">
      <SheetHeader className="space-y-1 text-left">
        <p className="text-xs font-medium text-ink-muted">
          <span className="tabular-nums">{item.protocolo}</span> · {rotuloDe(CATEGORIAS, item.categoria)} ·{" "}
          {formatDateTime(item.createdAt)}
        </p>
        <SheetTitle className="text-lg">{item.titulo ?? "Problema relatado"}</SheetTitle>
        <SheetDescription>
          {item.autor ?? "Autor desconhecido"}
          {item.empresaId && item.empresaNome && (
            <>
              {" · "}
              <Link to={`/ultra-admin/empresas/${item.empresaId}`} className="font-medium text-ink hover:underline">
                {item.empresaNome}
              </Link>
            </>
          )}
        </SheetDescription>
      </SheetHeader>

      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Atendimento" valor={item.atendimento} onChange={(v) => mudar({ status_atendimento: v })}>
          {ATENDIMENTOS.map((s) => ({ value: s, label: statusLabel("atendimento", s) }))}
        </Campo>
        <Campo rotulo="Prioridade" valor={item.prioridade} onChange={(v) => mudar({ prioridade: v })}>
          {PRIORIDADES}
        </Campo>
        <Campo
          rotulo="Responsável"
          valor={item.responsavelId ?? SEM_RESPONSAVEL}
          onChange={(v) => mudar({ responsavel_id: v === SEM_RESPONSAVEL ? null : v })}
        >
          {[{ value: SEM_RESPONSAVEL, label: "Ninguém" }, ...responsaveis.map((r) => ({ value: r.id, label: r.nome }))]}
        </Campo>
      </div>

      <section aria-label="Conversa" className="space-y-3">
        <Balao autor={item.autor ?? "Cliente"} quando={item.createdAt}>
          <p className="whitespace-pre-line">{item.descricao}</p>
          {item.printPath && <Anexo path={item.printPath} alt={`Print enviado por ${item.autor ?? "usuário"}`} />}
        </Balao>
        {mensagens.isLoading && <Skeleton className="h-16 w-full" />}
        {mensagens.isError && <p className="text-sm text-ink-muted">Não deu pra carregar a conversa.</p>}
        {mensagens.data?.map((m) => (
          <Mensagem key={m.id} m={m} autorCliente={item.autor} />
        ))}
      </section>

      <Resposta chamadoId={item.id} />

      <section aria-label="Desenvolvimento" className="space-y-3 border-t border-black/10 pt-4">
        <p className="text-xs font-medium text-ink-muted">Desenvolvimento</p>
        <EscolhaChips
          ariaLabel="Status de desenvolvimento"
          opcoes={statusDev.map((s) => ({ value: s, label: statusLabel("feedback", s) }))}
          value={item.status}
          onChange={(v) => v !== item.status && onStatusDev(v as FeedbackStatus)}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            navigator.clipboard.writeText(linhaDoCommit(item.id)).then(
              () =>
                toast.success("Linha copiada", {
                  description: "Cole na mensagem do commit que corrige este feedback.",
                }),
              () => toast.error("Não foi possível copiar")
            )
          }
        >
          <Copy size={14} aria-hidden /> Copiar linha do commit
        </Button>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg bg-muted/60 p-4 text-sm">
          <dt className="text-ink-muted">Tela</dt>
          <dd className="break-all font-mono text-xs text-ink">{item.rota ?? "-"}</dd>
          <dt className="text-ink-muted">Navegador</dt>
          <dd className="text-ink">{item.navegador ?? "-"}</dd>
          <dt className="text-ink-muted">Janela</dt>
          <dd className="text-ink">{item.janela ?? "-"}</dd>
          {item.sentryEventId && (
            <>
              <dt className="text-ink-muted">Sentry</dt>
              <dd className="break-all font-mono text-xs text-ink">{item.sentryEventId}</dd>
            </>
          )}
        </dl>
      </section>
    </div>
  );
}

function Campo({
  rotulo,
  valor,
  onChange,
  children,
}: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  children: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-ink-muted">{rotulo}</p>
      <Select value={valor} onValueChange={(v) => v !== valor && onChange(v)}>
        <SelectTrigger aria-label={rotulo} className="h-9 text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {children.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Balao({
  autor,
  quando,
  tom = "cliente",
  children,
}: {
  autor: string;
  quando: string;
  tom?: "cliente" | "pilar" | "interna";
  children: React.ReactNode;
}) {
  return (
    <article
      className={cn(
        "space-y-1.5 rounded-lg p-3 text-sm leading-relaxed text-ink",
        tom === "cliente" && "mr-6 bg-muted/60",
        tom === "pilar" && "ml-6 border border-black/10",
        tom === "interna" && "ml-6 border border-dashed border-black/20 bg-warning-soft"
      )}
    >
      <p className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        {tom === "interna" && <Lock size={12} aria-hidden />}
        {tom === "interna" && "Nota interna · "}
        {autor} · {formatDateTime(quando)}
      </p>
      {children}
    </article>
  );
}

function Mensagem({ m, autorCliente }: { m: MensagemChamado; autorCliente: string | null }) {
  const interna = m.visibilidade === "interna";
  const anexos = (Array.isArray(m.anexos) ? m.anexos : []) as { path: string }[];
  return (
    <Balao
      autor={m.tipo_autor === "pilar" ? "Equipe Pilar" : (autorCliente ?? "Cliente")}
      quando={m.created_at}
      tom={interna ? "interna" : m.tipo_autor === "pilar" ? "pilar" : "cliente"}
    >
      <p className="whitespace-pre-line">{m.conteudo}</p>
      {anexos.map((a) => (
        <Anexo key={a.path} path={a.path} alt="Anexo da mensagem" />
      ))}
    </Balao>
  );
}

/** Bucket privado: a imagem só existe por URL assinada, gerada na hora. */
function Anexo({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    urlAnexoChamado(path).then(
      (u) => vivo && setUrl(u),
      () => vivo && setErro(true)
    );
    return () => {
      vivo = false;
    };
  }, [path]);

  if (erro) return <p className="text-ink-muted">Não deu pra abrir o print. Feche e abra de novo.</p>;
  if (!url) return <Skeleton className="h-40 w-full" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <img src={url} alt={alt} className="w-full rounded-lg border border-black/10 object-contain" />
    </a>
  );
}

function Resposta({ chamadoId }: { chamadoId: string }) {
  const responder = useResponderChamado();
  const [tipo, setTipo] = useState<"publica" | "interna">("publica");
  const [texto, setTexto] = useState("");
  // Uma chave por rascunho: o retry não duplica a mensagem.
  const clientMsgId = useRef(crypto.randomUUID());
  const interna = tipo === "interna";

  const enviar = () =>
    responder.mutate(
      { chamadoId, conteudo: texto.trim(), visibilidade: tipo, clientMsgId: clientMsgId.current },
      {
        onSuccess: () => {
          setTexto("");
          clientMsgId.current = crypto.randomUUID();
          toast.success(interna ? "Nota salva" : "Resposta enviada");
        },
        // O texto fica no campo para tentar de novo.
        onError: (e) => toast.error("Não foi possível enviar", { description: getSafeErrorMessage(e) }),
      }
    );

  return (
    <div className="space-y-2">
      <EscolhaChips
        ariaLabel="Tipo de mensagem"
        opcoes={[
          { value: "publica", label: "Responder ao cliente" },
          { value: "interna", label: "Nota interna" },
        ]}
        value={tipo}
        onChange={(v) => setTipo(v as "publica" | "interna")}
      />
      <Textarea
        aria-label={interna ? "Nota interna" : "Resposta ao cliente"}
        placeholder={interna ? "Só a equipe Pilar vê" : "O cliente vê esta mensagem"}
        value={texto}
        maxLength={5000}
        rows={4}
        onChange={(e) => setTexto(e.target.value)}
        className={cn(interna && "border-dashed bg-warning-soft")}
      />
      <Button variant="brand" size="sm" loading={responder.isPending} disabled={!texto.trim()} onClick={enviar}>
        {interna ? "Salvar nota" : "Enviar resposta"}
      </Button>
    </div>
  );
}
