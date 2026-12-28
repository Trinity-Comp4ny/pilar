import { Activity, Eye, FilePlus2, MapPin, RefreshCw, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProjetoTimelineEvento, ProjetoTimelineTipo } from "../hooks/useProjetoTimeline";
import { grupoDoTipo, TIPO_LABEL } from "../lib/linhaDoTempo";

const ICONE: Record<ReturnType<typeof grupoDoTipo>, LucideIcon> = {
  revisoes: RefreshCw,
  visitas: MapPin,
  cliente: Eye,
  aditivos: FilePlus2,
  andamento: Activity,
};

const TOM: Partial<Record<ProjetoTimelineTipo, string>> = {
  portal_proposta_aprovada: "bg-positive/15 text-positive-strong",
  portal_entrega_aprovada: "bg-positive/15 text-positive-strong",
  portal_entrega_revisao_solicitada: "bg-warning-soft text-warning-strong",
  pausa_iniciada: "bg-warning-soft text-warning-strong",
  projeto_pausado: "bg-warning-soft text-warning-strong",
};

interface Props {
  evento: ProjetoTimelineEvento;
  /** Aditivos que nasceram desta visita ou deste suporte. */
  aditivos?: { id: string | null; titulo: string }[];
  abrirAditivos?: (id?: string) => void;
  onCriarAditivo?: () => void;
}

/** Um registro da linha do tempo do projeto (mudança de status, revisão, visita, resposta do cliente). */
export function EventoDoProjeto({ evento, aditivos = [], abrirAditivos, onCriarAditivo }: Props) {
  const Icone = ICONE[grupoDoTipo(evento.tipo)];
  const cobrar = (evento.dados as { avaliar_cobranca?: boolean } | undefined)?.avaliar_cobranca;
  return (
    <div className="flex gap-3 py-3 text-sm">
      <span
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70",
          TOM[evento.tipo]
        )}
      >
        <Icone className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium">{TIPO_LABEL[evento.tipo]}</p>
        {evento.detalhe && <p className="break-words text-ink/90">{evento.detalhe}</p>}
        <DetalhesRegistro evento={evento} abrirAditivos={abrirAditivos} />
        {aditivos.map((a) => (
          <p key={a.id ?? a.titulo} className="text-xs">
            Aditivo · {a.titulo}
          </p>
        ))}
        <p className="text-xs text-muted-foreground">
          {[evento.autorNome, evento.disciplinaNome, formatDateTime(evento.ocorridoEm)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {onCriarAditivo && (
        <Button variant="ghost" size="sm" className="shrink-0" onClick={onCriarAditivo}>
          {cobrar ? "Avaliar e criar aditivo" : "Criar aditivo"}
        </Button>
      )}
    </div>
  );
}

function DetalhesRegistro({
  evento,
  abrirAditivos,
}: {
  evento: ProjetoTimelineEvento;
  abrirAditivos?: (id?: string) => void;
}) {
  const dados = evento.dados as
    | {
        versao?: number;
        drive_url?: string;
        resposta?: string;
        resultado?: string;
        responsavel?: string;
        fornecedor?: string;
        local_canal?: string;
        proximo_passo?: string;
        anexo?: string;
        duracao?: number;
        avaliar_cobranca?: boolean;
        comprovante?: string;
        aditivo?: number;
        contrato?: number;
        linhas?: { id?: string; vencimento: string; anterior: number; novo: number }[];
      }
    | undefined;
  if (!dados) return null;
  const link = dados.drive_url ?? dados.anexo;
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      {dados.versao != null && <p>Versão R{String(dados.versao).padStart(2, "0")}</p>}
      {dados.resposta && <p>Resposta do cliente · {dados.resposta}</p>}
      {dados.resultado && <p>Resultado · {dados.resultado}</p>}
      {dados.responsavel && <p>Responsável · {dados.responsavel}</p>}
      {dados.fornecedor && <p>Fornecedor · {dados.fornecedor}</p>}
      {dados.local_canal && (
        <p>
          {evento.tipo === "visita" ? "Local" : "Canal"} · {dados.local_canal}
        </p>
      )}
      {dados.duracao && <p>Duração · {dados.duracao} min</p>}
      {dados.proximo_passo && <p>Próximo passo · {dados.proximo_passo}</p>}
      {dados.avaliar_cobranca && <p>Avaliar cobrança</p>}
      {link?.startsWith("https://") && (
        <a href={link} target="_blank" rel="noreferrer" className="underline">
          Abrir {dados.drive_url ? "arquivo da entrega" : "anexo"}
        </a>
      )}
      {dados.comprovante && <p className="break-words">Comprovante · {dados.comprovante}</p>}
      {dados.aditivo != null && dados.contrato != null && (
        <details>
          <summary className="cursor-pointer">Ver cobrança de {formatCurrency(dados.aditivo)}</summary>
          <p>
            Contrato · {formatCurrency(dados.contrato)} → {formatCurrency(dados.contrato + dados.aditivo)}
          </p>
          <ul>
            {dados.linhas?.map((linha, i) => (
              <li key={linha.id ?? i}>
                {formatDate(linha.vencimento)} · {linha.id && `${formatCurrency(linha.anterior)} → `}
                {formatCurrency(linha.novo)}
              </li>
            ))}
          </ul>
        </details>
      )}
      {abrirAditivos && evento.tipo.startsWith("aditivo_") && (
        <Button variant="link" size="sm" onClick={() => abrirAditivos(evento.origemId)}>
          Ver aditivos
        </Button>
      )}
    </div>
  );
}
