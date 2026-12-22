import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Proposta } from "@/hooks/usePropostas";
import { formatDate } from "@/lib/format";
import { useRetornosDaProposta, useRetornosDasPropostas } from "../hooks/useRetornos";
import { fraseDoRetorno, nomeDoCanal, type TipoRetorno } from "../lib/retorno";
import { RetornoDialog } from "./RetornoDialog";

type Props = { proposta: Proposta; hoje: string; canEdit: boolean; abrirContato?: boolean };

/** Depois do envio (SPEC 180): quando retomar, o que já foi feito e o que o cliente respondeu. */
export function RetornoDoCliente({ proposta, hoje, canEdit, abrirContato = false }: Props) {
  const { data: mapa } = useRetornosDasPropostas();
  const { data: registros = [] } = useRetornosDaProposta(proposta.id);
  const [aberto, setAberto] = useState<TipoRetorno | null>(abrirContato && canEdit ? "contato" : null);
  const retorno = mapa?.get(proposta.id);
  if (!retorno) return null;

  const chegou = !!retorno.retorno_em && retorno.retorno_em <= hoje;

  return (
    <Card className="rounded-xl p-4 shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Retorno do cliente</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{fraseDoRetorno(retorno, hoje)}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setAberto("resposta")}>
              Registrar resposta
            </Button>
            {!retorno.respondida_em && (
              <Button variant={chegou ? "brand" : "outline"} size="sm" onClick={() => setAberto("contato")}>
                Retomar contato
              </Button>
            )}
          </div>
        )}
      </div>
      {registros.length > 0 && (
        <ul className="mt-3 divide-y divide-border/60 border-t border-border/60">
          {registros.map((r) => (
            <li key={r.id} className="py-2.5 text-sm">
              <p className="text-xs text-muted-foreground">
                {r.tipo === "resposta" ? "Cliente respondeu" : "Contato feito"}, {nomeDoCanal(r.canal)},{" "}
                {formatDate(r.created_at)}
              </p>
              {r.texto && <p className="mt-0.5 line-clamp-3 whitespace-pre-line">{r.texto}</p>}
            </li>
          ))}
        </ul>
      )}
      {!retorno.respondida_em && (
        <p className="mt-3 text-xs text-muted-foreground">
          Sem retorno registrado não quer dizer sem resposta: o que chega por WhatsApp ou telefone só aparece aqui se
          alguém anotar.
        </p>
      )}
      {aberto && <RetornoDialog proposta={proposta} retorno={retorno} tipo={aberto} onFechar={() => setAberto(null)} />}
    </Card>
  );
}
