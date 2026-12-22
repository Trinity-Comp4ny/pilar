import { ContadorPendencias } from "@/components/ContadorPendencias";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, ArrowUp, ExternalLink, Globe, MapPin } from "lucide-react";
import { AvatarStack } from "@/components/AvatarStack";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { useAbrirCard } from "@/components/motion/cardVoador";
import { KanbanCard } from "@/components/kanban/KanbanCard";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import { lerCusto, type ResumoCusto, type SemaforoCusto } from "@/pages/obras/lib/semaforoCusto";

export const STATUS_OBRA = [
  { status: "planejada", titulo: "Planejada" },
  { status: "em_andamento", titulo: "Em andamento" },
  { status: "paralisada", titulo: "Paralisada" },
  { status: "concluida", titulo: "Concluída" },
] as const;

/** Dias até o fim previsto (negativo = atrasada). Obra concluída não cobra prazo. */
export function prazoDaObra(obra: ObraResumo): { dias: number; atrasada: boolean } | null {
  if (!obra.data_fim_prevista || obra.status === "concluida") return null;
  const fim = new Date(`${obra.data_fim_prevista}T00:00:00`);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const dias = Math.round((fim.getTime() - hoje.getTime()) / 86400000);
  return { dias: Math.abs(dias), atrasada: dias < 0 };
}

const COR_SEMAFORO: Record<SemaforoCusto, { barra: string; texto: string; rotulo: string }> = {
  verde: { barra: "bg-positive", texto: "text-positive-strong", rotulo: "Custo no ritmo" },
  amarelo: { barra: "bg-warning-mid", texto: "text-warning-strong", rotulo: "Custo acima do ritmo" },
  vermelho: { barra: "bg-danger", texto: "text-danger-strong", rotulo: "Custo muito acima do ritmo" },
};

/** Card de obra no quadro: mesma peça (`KanbanCard`) do card de projeto, com os dados da obra. */
export function ObraCard({
  obra,
  isDragging = false,
  canEdit = false,
  onMoveStatus,
  custo,
  pendencias = 0,
}: {
  obra: ObraResumo;
  isDragging?: boolean;
  canEdit?: boolean;
  onMoveStatus?: (obra: ObraResumo, status: string) => void;
  /** Previsto e realizado da obra; sem previsto, o card não mostra a linha de custo. */
  custo?: ResumoCusto;
  /** Arquivos do projeto que esperam a pessoa (SPEC 174). */
  pendencias?: number;
}) {
  const navigate = useNavigate();
  const abrirCard = useAbrirCard();
  const mascarar = useMoneyMask();
  const prazo = prazoDaObra(obra);
  const leitura = lerCusto(custo, obra.avanco);

  return (
    <KanbanCard
      onClick={() => abrirCard(`/obras/${obra.id}`, obra.id, obra.nome)}
      isDragging={isDragging}
      eyebrow={
        <>
          <ContadorPendencias total={pendencias} />
          {obra.cidade && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{obra.cidade}</span>
            </span>
          )}
          {obra.visivel_portal && obra.cliente_id && (
            <span
              className="inline-flex shrink-0 items-center gap-0.5 text-positive-strong"
              title="Cliente acompanha esta obra no portal"
            >
              <Globe className="h-3 w-3" aria-hidden="true" />
              Portal
            </span>
          )}
        </>
      }
      menu={
        <>
          <DropdownMenuItem onClick={() => navigate(`/obras/${obra.id}`)}>
            <ExternalLink className="mr-2 h-3.5 w-3.5" /> Abrir obra
          </DropdownMenuItem>
          {canEdit && onMoveStatus && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <ArrowRight className="mr-2 h-3.5 w-3.5" /> Mover para
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {STATUS_OBRA.filter((s) => s.status !== obra.status).map((s) => (
                    <DropdownMenuItem key={s.status} onClick={() => onMoveStatus(obra, s.status)}>
                      {s.titulo}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </>
          )}
        </>
      }
      title={<span data-voa={obra.id}>{obra.nome}</span>}
      subtitle={obra.projeto?.nome ?? "Sem projeto"}
      meta={
        <div className="flex w-full flex-col gap-1">
          <div className="flex w-full items-center gap-2">
            <Progress value={obra.avanco} className="h-1 flex-1" aria-label="Avanço da obra" />
            <span className="w-12 text-right text-xs tabular-nums">{obra.avanco}%</span>
          </div>
          {leitura && custo && (
            <div
              className="flex w-full items-center gap-2"
              title={`${COR_SEMAFORO[leitura.semaforo].rotulo}: ${mascarar(custo.realizado)} de ${mascarar(custo.previsto)}`}
              data-testid="obra-custo"
              data-semaforo={leitura.semaforo}
            >
              <Progress
                value={Math.min(leitura.gastoPct, 100)}
                className="h-1 flex-1"
                indicatorClassName={COR_SEMAFORO[leitura.semaforo].barra}
                aria-label="Custo realizado sobre o orçado"
              />
              <span
                className={cn(
                  "flex w-12 items-center justify-end gap-0.5 text-xs tabular-nums",
                  COR_SEMAFORO[leitura.semaforo].texto
                )}
              >
                {/* Ícone além da cor: âmbar e vermelho se confundem (daltonismo). */}
                {leitura.semaforo !== "verde" && (
                  <>
                    {leitura.semaforo === "vermelho" ? (
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    <span className="sr-only">{COR_SEMAFORO[leitura.semaforo].rotulo}</span>
                  </>
                )}
                {leitura.gastoPct}%
              </span>
            </div>
          )}
        </div>
      }
      footer={
        <>
          <span className="tabular-nums">
            {obra.data_fim_prevista ? `Fim ${formatDate(obra.data_fim_prevista)}` : "Sem prazo"}
          </span>
          <div className="flex items-center gap-2">
            {/* R31: preço visível no card — o orçado (previsto) da obra, em
                compacto; o exato (previsto/realizado) está no tooltip e no
                detalhe. Sem custo previsto, nada aparece (sem inventar dado). */}
            {custo && custo.previsto > 0 && (
              <span
                className="font-medium tabular-nums text-foreground/80"
                title={`Orçado ${mascarar(custo.previsto)} · Realizado ${mascarar(custo.realizado)}`}
              >
                Orçado {mascarar(custo.previsto, { compact: true })}
              </span>
            )}
            {obra.responsavel?.nome && <AvatarStack pessoas={[obra.responsavel.nome]} max={1} size="xs" />}
            {prazo && (
              <Badge
                className={cn(
                  "inline-flex items-center gap-0.5 px-1.5 py-0 text-xs font-normal",
                  prazo.atrasada ? "bg-danger-soft text-danger-strong" : "bg-muted text-muted-foreground"
                )}
                title={prazo.atrasada ? `Atrasada há ${prazo.dias} dia(s)` : `Faltam ${prazo.dias} dia(s)`}
              >
                {prazo.atrasada && <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />}
                {prazo.atrasada ? `-${prazo.dias}d` : `${prazo.dias}d`}
              </Badge>
            )}
          </div>
        </>
      }
    />
  );
}
