import { useId, useState } from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import { useDocumentoMutations } from "@/pages/projetos/hooks/useDocumentos";
import {
  liberada,
  origem,
  SITUACAO_VERSAO,
  type AcaoVersao,
  type Documento,
  type VersaoDocumento,
} from "@/pages/projetos/lib/documentos";

interface Props {
  projetoId: string;
  documento: Documento;
  nomeDisciplina: string;
  canEdit: boolean;
  coordena: boolean;
  onEditar: () => void;
  onNovaVersao: () => void;
  onComparar: () => void;
  onFechar: () => void;
}

/** Um documento aberto: versões, decisão da coordenação e o que o cliente vê (SPEC 188). */
export function DocumentoPainel({
  projetoId,
  documento: d,
  nomeDisciplina,
  canEdit,
  coordena,
  onEditar,
  onNovaVersao,
  onComparar,
  onFechar,
}: Props) {
  const id = useId();
  const { mover, mostrar, excluir } = useDocumentoMutations(projetoId);
  const [motivo, setMotivo] = useState("");
  const [faltaMotivo, setFaltaMotivo] = useState(false);
  const [apagando, setApagando] = useState(false);
  const emUso = liberada(d);
  const decide = canEdit && coordena;

  const tentar = async (acao: () => Promise<unknown>, sucesso: string) => {
    try {
      await acao();
      toast.success(sucesso);
      return true;
    } catch (e) {
      toast.error("Nada mudou", { description: getRpcErrorMessage(e, "Tente de novo.") });
      return false;
    }
  };
  const agir = async (v: VersaoDocumento, acao: AcaoVersao, sucesso: string) => {
    if (acao === "reprovar" && !motivo.trim()) return setFaltaMotivo(true);
    if (await tentar(() => mover.mutateAsync({ id: v.id, acao, motivo: motivo.trim() }), sucesso)) {
      setMotivo("");
      setFaltaMotivo(false);
    }
  };

  const decisao = (v: VersaoDocumento) => (
    <div className="space-y-2 pt-1">
      <Label className="block" htmlFor={`${id}${v.id}`}>
        Observação da revisão
      </Label>
      <Textarea
        id={`${id}${v.id}`}
        rows={2}
        maxLength={1000}
        value={motivo}
        aria-invalid={faltaMotivo}
        onChange={(e) => setMotivo(e.target.value)}
      />
      {faltaMotivo && (
        <p role="alert" className="text-xs text-danger-strong">
          Escreva o motivo para quem enviou saber o que corrigir.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="brand"
          size="sm"
          disabled={mover.isPending}
          onClick={() => void agir(v, "liberar", `${d.codigo} ${v.revisao} liberada`)}
        >
          Liberar {v.revisao}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={mover.isPending}
          onClick={() => void agir(v, "reprovar", `${d.codigo} ${v.revisao} reprovada`)}
        >
          Reprovar
        </Button>
      </div>
      {emUso && <p className="text-xs text-muted-foreground">{`Liberar marca a ${emUso.revisao} como substituída.`}</p>}
    </div>
  );

  return (
    <Sheet open onOpenChange={(aberto) => !aberto && onFechar()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <SheetHeader className="space-y-2 border-b p-5 pr-12 text-left">
          <SheetDescription>
            {d.codigo} · {nomeDisciplina}
          </SheetDescription>
          <SheetTitle>{d.titulo}</SheetTitle>
          <PontoStatus tom={emUso ? "positive" : "neutral"}>
            {emUso ? `${emUso.revisao} em uso` : "Nenhuma versão liberada"}
          </PontoStatus>
        </SheetHeader>

        <div className="flex-1 space-y-6 p-5">
          {decide && (
            <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
              <div>
                <Label htmlFor={`${id}cliente`}>Mostrar no portal do cliente</Label>
                <p className="text-xs text-muted-foreground">O cliente vê só a versão liberada.</p>
              </div>
              <Switch
                id={`${id}cliente`}
                checked={d.para_cliente}
                disabled={mostrar.isPending}
                onCheckedChange={(v) =>
                  void tentar(
                    () => mostrar.mutateAsync({ id: d.id, mostrar: v }),
                    v ? "O cliente passa a ver a versão liberada" : "Documento saiu do portal"
                  )
                }
              />
            </div>
          )}

          <section aria-label="Versões" className="space-y-1">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium">Versões</h3>
              <div className="flex gap-2">
                {d.documento_versoes.length > 1 && (
                  <Button variant="outline" size="sm" onClick={onComparar}>
                    Comparar
                  </Button>
                )}
                {canEdit && (
                  <Button variant="outline" size="sm" onClick={onNovaVersao}>
                    Nova versão
                  </Button>
                )}
              </div>
            </div>
            {d.documento_versoes.length === 0 && (
              <p className="py-3 text-sm text-muted-foreground">Nenhuma versão guardada.</p>
            )}
            <ul className="divide-y">
              {d.documento_versoes.map((v) => (
                <li key={v.id} className="space-y-1.5 py-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{v.revisao}</span>
                    <PontoStatus tom={SITUACAO_VERSAO[v.situacao].tom}>{SITUACAO_VERSAO[v.situacao].label}</PontoStatus>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {[v.enviada_por_nome, formatDateTime(v.criada_em)].filter(Boolean).join(" · ")}
                  </p>
                  {v.descricao && <p className="whitespace-pre-line text-ink-soft">{v.descricao}</p>}
                  {v.decidida_em && (
                    <p className="text-xs text-muted-foreground">
                      {`${v.situacao === "reprovada" ? "Reprovada" : "Liberada"} por ${v.decidida_por_nome ?? "coordenação"} em ${formatDateTime(v.decidida_em)}`}
                      {v.motivo && `: ${v.motivo}`}
                    </p>
                  )}
                  <a
                    href={v.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium hover:underline"
                  >
                    Abrir em {origem(v.url)}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                  {v.situacao === "rascunho" && canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={mover.isPending || !d.disciplina_id}
                        onClick={() => void agir(v, "enviar", "A coordenação foi avisada para revisar")}
                      >
                        Enviar para revisão
                      </Button>
                      {!d.disciplina_id && (
                        <p className="text-xs text-muted-foreground">Defina a disciplina antes de enviar.</p>
                      )}
                    </div>
                  )}
                  {v.situacao === "em_revisao" &&
                    (decide ? (
                      decisao(v)
                    ) : (
                      <p className="text-xs text-muted-foreground">Só a coordenação libera ou reprova.</p>
                    ))}
                </li>
              ))}
            </ul>
          </section>
        </div>

        {canEdit && (
          <div className="flex justify-end gap-2 border-t p-4">
            {decide && (
              <Button variant="ghost" onClick={() => setApagando(true)}>
                Apagar
              </Button>
            )}
            <Button variant="outline" onClick={onEditar}>
              Editar dados
            </Button>
          </div>
        )}
        <ConfirmDialog
          open={apagando}
          onOpenChange={setApagando}
          onConfirm={() =>
            void tentar(() => excluir.mutateAsync(d.id), "Documento apagado").then((ok) =>
              ok ? onFechar() : setApagando(false)
            )
          }
          title="Apagar este documento?"
          itemName={`${d.codigo} · ${d.titulo}`}
          description="O histórico de versões sai da Pilar e do portal. Os arquivos continuam na origem."
          confirmText="Apagar"
          variant="destructive"
          loading={excluir.isPending}
        />
      </SheetContent>
    </Sheet>
  );
}
