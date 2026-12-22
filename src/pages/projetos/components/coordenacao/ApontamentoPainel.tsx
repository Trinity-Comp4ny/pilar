import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatDateTime } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import { useDocumentos } from "@/pages/projetos/hooks/useDocumentos";
import { useApontamentoEventos, useApontamentoMutations } from "@/pages/projetos/hooks/useApontamentos";
import {
  ACAO_LABEL,
  acoesPossiveis,
  categoriaLabel,
  codigo,
  estaAberto,
  estaVencido,
  eventoTexto,
  PEDE_MOTIVO,
  prioridadeDef,
  SITUACAO,
  type Acao,
  type Apontamento,
} from "@/pages/projetos/lib/apontamentos";

interface Props {
  projetoId: string;
  apontamento: Apontamento;
  hoje: string;
  canEdit: boolean;
  coordena: boolean;
  nomeDisciplina: (id: string) => string;
  nomePessoa: (id: string | null) => string;
  onEditar: () => void;
  onAbrirEscopo: () => void;
  onFechar: () => void;
}

/** Um apontamento aberto: a parte de cada disciplina, o histórico e a próxima ação (SPEC 186). */
export function ApontamentoPainel({
  projetoId,
  apontamento: a,
  hoje,
  canEdit,
  coordena,
  nomeDisciplina,
  nomePessoa,
  onEditar,
  onAbrirEscopo,
  onFechar,
}: Props) {
  const eventos = useApontamentoEventos(projetoId, a.id);
  const documento = useDocumentos(projetoId).data?.find((d) =>
    d.documento_versoes.some((v) => v.id === a.documento_versao_id)
  );
  const versao = documento?.documento_versoes.find((v) => v.id === a.documento_versao_id);
  const { mover } = useApontamentoMutations(projetoId);
  const [comentario, setComentario] = useState("");
  const [faltaMotivo, setFaltaMotivo] = useState(false);
  const acoes = canEdit ? acoesPossiveis(a.situacao, coordena) : [];
  const partes = a.apontamento_disciplinas;
  const respondePorParte = canEdit && a.situacao === "em_correcao" && partes.length > 1;

  const agir = async (acao: Acao, disciplina?: string) => {
    const texto = comentario.trim();
    if (PEDE_MOTIVO.includes(acao) && !texto) return setFaltaMotivo(true);
    try {
      await mover.mutateAsync({ id: a.id, acao, comentario: texto, disciplina });
      setComentario("");
      setFaltaMotivo(false);
    } catch (e) {
      toast.error("Nada mudou", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
  };

  const parte = (respondida: string | null) =>
    a.situacao === "resolvido" ? (
      <PontoStatus tom="positive">Validada</PontoStatus>
    ) : respondida ? (
      <PontoStatus tom="highlight">Respondida</PontoStatus>
    ) : (
      <PontoStatus tom="neutral">Pendente</PontoStatus>
    );

  return (
    <Sheet open onOpenChange={(aberto) => !aberto && onFechar()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <SheetHeader className="space-y-2 border-b p-5 pr-12 text-left">
          <SheetDescription>
            {codigo(a.numero)} · {categoriaLabel(a.categoria)}
          </SheetDescription>
          <SheetTitle>{a.titulo}</SheetTitle>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <PontoStatus tom={SITUACAO[a.situacao].tom}>{SITUACAO[a.situacao].label}</PontoStatus>
            <PontoStatus tom={prioridadeDef(a.prioridade).tom}>
              {`Prioridade ${prioridadeDef(a.prioridade).label.toLowerCase()}`}
            </PontoStatus>
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-6 p-5">
          {a.descricao && <p className="whitespace-pre-line text-sm text-ink-soft">{a.descricao}</p>}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <Dado rotulo="Responsável">{nomePessoa(a.responsavel_id)}</Dado>
            <Dado rotulo="Prazo">
              {a.prazo ? formatDate(a.prazo) : "Sem prazo"}
              {estaVencido(a, hoje) && <span className="text-danger-strong"> · vencido</span>}
            </Dado>
            {a.local && <Dado rotulo="Local">{a.local}</Dado>}
            {documento && versao && (
              <Dado rotulo="Documento">
                <a href={versao.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {`${documento.codigo} ${versao.revisao}`}
                </a>
                {versao.situacao === "substituida" && <span className="text-muted-foreground"> · já substituída</span>}
              </Dado>
            )}
            {a.evidencia && <Dado rotulo="Evidência">{a.evidencia}</Dado>}
          </dl>

          <section aria-label="Situação por disciplina" className="space-y-1">
            <h3 className="text-sm font-medium">Situação por disciplina</h3>
            <ul className="divide-y">
              {partes.map((p) => (
                <li key={p.disciplina_id} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm">
                  <span>{nomeDisciplina(p.disciplina_id)}</span>
                  {respondePorParte && !p.respondida_em ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={mover.isPending}
                      onClick={() => void agir("responder", p.disciplina_id)}
                    >
                      Marcar como respondida
                    </Button>
                  ) : (
                    parte(p.respondida_em)
                  )}
                </li>
              ))}
            </ul>
          </section>

          {a.categoria === "pedido_cliente" && estaAberto(a) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="min-w-0 flex-1">Pedido do cliente pode mudar o contrato. Confira se cabe um aditivo.</p>
              <Button variant="outline" size="sm" onClick={onAbrirEscopo}>
                Abrir escopo
              </Button>
            </div>
          )}

          <section aria-label="Histórico" className="space-y-2">
            <h3 className="text-sm font-medium">Histórico</h3>
            {eventos.isPending ? (
              <Esqueleto forma="lista" linhas={3} />
            ) : eventos.isError ? (
              <p className="text-sm text-muted-foreground">Não foi possível carregar o histórico.</p>
            ) : (
              <ol className="space-y-3">
                {eventos.data.map((e) => (
                  <li key={e.id} className="text-sm">
                    <p>
                      {e.autor_nome ?? "Alguém da equipe"} {eventoTexto(e)}
                    </p>
                    {e.comentario && <p className="whitespace-pre-line text-ink-soft">{e.comentario}</p>}
                    <p className="text-xs text-muted-foreground">{formatDateTime(e.criado_em)}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {canEdit && (
          <div className="sticky bottom-0 space-y-3 border-t bg-background p-5">
            <div className="space-y-1.5">
              <Label htmlFor="apontamento-comentario">Comentário interno</Label>
              <Textarea
                id="apontamento-comentario"
                rows={2}
                maxLength={2000}
                value={comentario}
                placeholder="O cliente não vê"
                aria-invalid={faltaMotivo}
                aria-describedby={faltaMotivo ? "apontamento-motivo" : undefined}
                onChange={(e) => {
                  setComentario(e.target.value);
                  setFaltaMotivo(false);
                }}
              />
              {faltaMotivo && (
                <p id="apontamento-motivo" role="alert" className="text-xs text-danger-strong">
                  Escreva o motivo antes de continuar.
                </p>
              )}
            </div>
            {!coordena && (a.situacao === "aguardando_validacao" || !estaAberto(a)) && (
              <p className="text-xs text-muted-foreground">
                Só a coordenação {estaAberto(a) ? "valida e resolve" : "reabre"}.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {acoes.map((acao, i) => (
                <Button
                  key={acao}
                  size="sm"
                  variant={i === 0 ? "brand" : "outline"}
                  disabled={mover.isPending}
                  onClick={() => void agir(acao)}
                >
                  {ACAO_LABEL[acao as Exclude<Acao, "comentar">]}
                </Button>
              ))}
              <Button size="sm" variant="outline" disabled={mover.isPending} onClick={() => void agir("comentar")}>
                Só comentar
              </Button>
              {estaAberto(a) && (
                <Button size="sm" variant="ghost" onClick={onEditar}>
                  Editar
                </Button>
              )}
              {estaAberto(a) && coordena && (
                <Button size="sm" variant="ghost" disabled={mover.isPending} onClick={() => void agir("cancelar")}>
                  Cancelar apontamento
                </Button>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}
