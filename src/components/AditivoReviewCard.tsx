import { useState } from "react";
import { Check, Circle, Sparkles, User } from "lucide-react";
import { EnviarAditivoCliente } from "@/components/AditivoProjetoDialogs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EscopoRow } from "@/hooks/useEscopos";

/** Enviar não é vender: o contrato só muda na aprovação do escritório (SPEC 183). */
function Marcos({ escopo }: { escopo: EscopoRow }) {
  if (escopo.status === "rejeitado") return null;
  // O escritório pode aprovar sem envio nem aceite pelo portal: cada marco só acende com o seu registro.
  const etapas = [
    { nome: "Rascunho", feito: true },
    { nome: "Enviado ao cliente", feito: !!escopo.enviado_cliente_em },
    { nome: "Aceite do cliente", feito: escopo.resposta_cliente === "aceito" },
    { nome: "No contrato", feito: escopo.status === "aprovado" },
  ];
  return (
    <ol aria-label="Andamento do aditivo" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {etapas.map((e) => (
        <li key={e.nome} className={cn("flex items-center gap-1.5", e.feito ? "text-ink" : "text-muted-foreground")}>
          {e.feito ? <Check className="h-3 w-3" aria-hidden /> : <Circle className="h-3 w-3" aria-hidden />}
          {e.nome}
          <span className="sr-only">{e.feito ? "concluído" : "falta"}</span>
        </li>
      ))}
    </ol>
  );
}

const STATUS_ATIVOS = ["rascunho", "pendente_aprovacao"];

interface AditivoReviewCardProps {
  escopo: EscopoRow;
  canEdit: boolean;
  onAprovar: () => void;
  onRejeitar: () => void;
  /** Nome do projeto (spec 084): só usado na visão cross-projeto de Pendências, ausente na aba Escopo (já dentro do projeto). */
  projetoNome?: string;
}

/**
 * Card de revisão de um aditivo (spec 081/083/084). Compartilhado entre a aba Escopo
 * de um projeto (onde `projetoNome` não faz sentido, já está óbvio pelo contexto) e a
 * aba Pendências de /agentes (cross-projeto, onde o nome do projeto é a única forma
 * de saber do que se trata sem clicar).
 */
export function AditivoReviewCard({ escopo, canEdit, onAprovar, onRejeitar, projetoNome }: AditivoReviewCardProps) {
  const isPendente = STATUS_ATIVOS.includes(escopo.status ?? "");
  const origemAgente = escopo.created_by === null;
  const [enviando, setEnviando] = useState(false);
  const enviado = !!escopo.enviado_cliente_em;
  const resposta = escopo.resposta_cliente;
  const dias = escopo.impacto_prazo_dias ?? 0;

  return (
    <Card data-testid="aditivo-card">
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            {projetoNome && <p className="text-xs font-medium text-muted-foreground">{projetoNome}</p>}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="text-sm font-medium text-foreground">{escopo.descricao}</p>
              <StatusBadge domain="escopo" status={escopo.status ?? "rascunho"} />
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {origemAgente ? (
                <>
                  <Sparkles className="h-3 w-3" /> Sugerido pelo agente
                </>
              ) : (
                <>
                  <User className="h-3 w-3" /> Criado manualmente
                </>
              )}
              {" · "}
              {formatDateTime(escopo.created_at ?? undefined)}
            </p>
          </div>
          {/* Valor nulo = sem acesso ao financeiro (escopos_safe, ADR 0046), não aditivo de R$ 0. */}
          {escopo.pode_ver_valor && (
            <p className="whitespace-nowrap text-sm font-medium text-foreground">
              {formatCurrency(escopo.valor_aditivo ?? 0)}
            </p>
          )}
        </div>

        <Marcos escopo={escopo} />

        {escopo.justificativa && <p className="text-sm text-muted-foreground">{escopo.justificativa}</p>}

        {enviado && (
          <div
            className={cn(
              "space-y-1 rounded-lg border px-3 py-2 text-sm",
              resposta === "aceito" && "border-success-soft-border bg-success-soft",
              resposta === "recusado" && "border-danger-soft-border bg-danger-soft",
              !resposta && "border-border bg-muted/40"
            )}
          >
            <p className="font-medium text-foreground">
              {resposta === "aceito" && `Aceito por ${escopo.resposta_cliente_nome}`}
              {resposta === "recusado" && `Recusado por ${escopo.resposta_cliente_nome}`}
              {!resposta && (isPendente ? "Aguardando resposta do cliente" : "Enviado ao cliente")}
            </p>
            {resposta && <p className="text-xs text-muted-foreground">{formatDateTime(escopo.resposta_cliente_em)}</p>}
            {escopo.resposta_cliente_comentario && <p>{escopo.resposta_cliente_comentario}</p>}
            <p className="text-xs text-muted-foreground">
              {dias > 0 ? `+${dias} ${dias === 1 ? "dia" : "dias"} no prazo` : "Sem mudança de prazo"}
              {!resposta && ` · Responder até ${formatDate(escopo.responder_ate)}`}
            </p>
          </div>
        )}

        {escopo.escopo_itens.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {escopo.escopo_itens.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span>
                  {item.descricao}
                  {item.disciplina ? ` (${item.disciplina})` : ""}
                </span>
                {escopo.pode_ver_valor && <span className="whitespace-nowrap">{formatCurrency(item.custo ?? 0)}</span>}
              </li>
            ))}
          </ul>
        )}

        {isPendente && canEdit && !escopo.pode_ver_valor && (
          <p className="border-t border-border pt-3 text-xs text-muted-foreground">
            A aprovação fica com quem tem acesso ao financeiro do escritório.
          </p>
        )}

        {isPendente && canEdit && escopo.pode_ver_valor && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
            <Button variant="ghost" size="sm" onClick={onRejeitar}>
              Rejeitar
            </Button>
            {(escopo.valor_aditivo ?? 0) > 0 && (
              <Button
                variant={!enviado || resposta === "recusado" ? "brand" : "outline"}
                size="sm"
                onClick={() => setEnviando(true)}
              >
                {enviado ? "Enviar de novo" : "Enviar ao cliente"}
              </Button>
            )}
            <Button variant={resposta === "aceito" ? "brand" : "outline"} size="sm" onClick={onAprovar}>
              Aprovar
            </Button>
          </div>
        )}
        {enviando && <EnviarAditivoCliente escopo={escopo} fechar={() => setEnviando(false)} />}
      </CardContent>
    </Card>
  );
}
