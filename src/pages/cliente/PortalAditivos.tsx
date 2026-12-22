import { useState } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate, formatDateTime } from "@/lib/format";
import { emPrevia } from "@/lib/previaPortal";
import { getRpcErrorMessage } from "@/lib/safeError";
import { aguardaResposta, usePortalAditivos, useResponderAditivo, type AditivoPortal } from "./usePortalAditivos";

const prazo = (dias: number) => (dias > 0 ? `+${dias} ${dias === 1 ? "dia" : "dias"}` : "Não muda");

function situacao(a: AditivoPortal): string {
  if (a.resposta === "aceito") return `Aceito por ${a.respondido_por} em ${formatDateTime(a.respondido_em)}`;
  if (a.resposta === "recusado") return `Recusado por ${a.respondido_por} em ${formatDateTime(a.respondido_em)}`;
  return a.status === "rejeitado" ? "Cancelado pelo escritório" : "Encerrado pelo escritório";
}

interface AditivoCardProps {
  aditivo: AditivoPortal;
  mostrarOrigem?: boolean;
  /** Começa fechado: nome, valor e prazo. Motivo e resposta aparecem em "Ver e responder". */
  resumido?: boolean;
}

function AditivoCard({ aditivo, mostrarOrigem, resumido }: AditivoCardProps) {
  const [aberto, setAberto] = useState(!resumido);
  const formatCurrency = useMoneyMask();
  const responder = useResponderAditivo();
  const [nome, setNome] = useState("");
  const [comentario, setComentario] = useState("");
  const [confirmar, setConfirmar] = useState<"aceito" | "recusado" | null>(null);
  const pendente = aguardaResposta(aditivo);
  const nomeValido = nome.trim().length >= 3;

  async function enviar() {
    if (!confirmar) return;
    try {
      await responder.mutateAsync({ aditivo, resposta: confirmar, nome, comentario });
      toast.success(confirmar === "aceito" ? "Aditivo aceito" : "Recusa enviada ao escritório");
    } catch (error) {
      toast.error(getRpcErrorMessage(error, "Não foi possível enviar a resposta."));
    }
    setConfirmar(null);
  }

  if (!aberto) {
    return (
      <Card className="border-brand/40">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-sm font-semibold">{aditivo.descricao}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {[
                mostrarOrigem && aditivo.projeto_nome,
                formatCurrency(aditivo.valor),
                aditivo.impacto_prazo_dias > 0 && prazo(aditivo.impacto_prazo_dias),
                `responder até ${formatDate(aditivo.responder_ate)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <Button variant="brand" size="sm" onClick={() => setAberto(true)}>
            Ver e responder
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={pendente ? "border-brand/40" : undefined}>
      <CardContent className="space-y-3 p-4">
        <div>
          <p className="text-xs text-muted-foreground">
            {pendente ? "Aditivo para você responder" : "Aditivo"}
            {mostrarOrigem && ` · ${aditivo.projeto_nome}`}
          </p>
          <p className="text-sm font-semibold">{aditivo.descricao}</p>
        </div>
        <p className="whitespace-pre-line text-sm text-muted-foreground">{aditivo.motivo}</p>
        <dl className="grid grid-cols-2 gap-3 rounded-md border p-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Valor adicional</dt>
            <dd className="text-sm font-semibold">{formatCurrency(aditivo.valor)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Prazo</dt>
            <dd className="text-sm font-semibold">{prazo(aditivo.impacto_prazo_dias)}</dd>
          </div>
          {pendente && (
            <div>
              <dt className="text-xs text-muted-foreground">Responder até</dt>
              <dd className="text-sm font-semibold">{formatDate(aditivo.responder_ate)}</dd>
            </div>
          )}
        </dl>

        {!pendente ? (
          <div className="text-xs text-muted-foreground">
            <p>{situacao(aditivo)}</p>
            {aditivo.comentario && <p>“{aditivo.comentario}”</p>}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`nome-${aditivo.id}`}>Seu nome completo</Label>
              <Input
                id={`nome-${aditivo.id}`}
                value={nome}
                maxLength={120}
                autoComplete="name"
                onChange={(e) => setNome(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`comentario-${aditivo.id}`}>Comentário (obrigatório para recusar)</Label>
              <Textarea
                id={`comentario-${aditivo.id}`}
                value={comentario}
                maxLength={2000}
                rows={2}
                onChange={(e) => setComentario(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={emPrevia() || !nomeValido || !comentario.trim()}
                onClick={() => setConfirmar("recusado")}
              >
                Recusar
              </Button>
              <Button variant="brand" disabled={emPrevia() || !nomeValido} onClick={() => setConfirmar("aceito")}>
                Aceitar
              </Button>
            </div>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={!!confirmar}
        onOpenChange={(open) => !open && setConfirmar(null)}
        onConfirm={enviar}
        variant="default"
        title={confirmar === "recusado" ? "Recusar este aditivo?" : "Aceitar este aditivo?"}
        itemName={aditivo.descricao}
        description={
          confirmar === "recusado"
            ? "O escritório recebe a recusa com o seu comentário. Depois de enviar, a resposta não muda por aqui."
            : `Você concorda com ${formatCurrency(aditivo.valor)} a mais e com o prazo informado. Depois de enviar, a resposta não muda por aqui.`
        }
        confirmText={confirmar === "recusado" ? "Confirmar recusa" : "Confirmar aceite"}
        cancelText="Voltar"
      />
    </Card>
  );
}

/** Aditivos enviados pelo escritório: os que aguardam resposta primeiro. */
export function PortalAditivos({
  projetoId,
  mostrar,
  resumido,
}: {
  projetoId?: string;
  mostrar?: "pendentes" | "respondidos";
  resumido?: boolean;
}) {
  const { data = [] } = usePortalAditivos(projetoId);
  const lista = mostrar ? data.filter((a) => aguardaResposta(a) === (mostrar === "pendentes")) : data;
  if (!lista.length) return null;
  return (
    <div className="space-y-3">
      {[...lista.filter(aguardaResposta), ...lista.filter((a) => !aguardaResposta(a))].map((a) => (
        <AditivoCard key={a.id} aditivo={a} mostrarOrigem={!projetoId} resumido={resumido && aguardaResposta(a)} />
      ))}
    </div>
  );
}
