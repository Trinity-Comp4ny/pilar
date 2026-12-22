import { Check, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { PontoStatus } from "@/components/StatusBadge";
import { RowActions } from "@/components/data/RowActions";
import { Checkbox } from "@/components/ui/checkbox";
import type { StatusTone } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDateDisplay } from "@/lib/dateUtils";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import type { GrupoParcelaResumo } from "../hooks/useGruposParcelaResumo";

interface Props {
  groupId: string;
  items: Lancamento[];
  /** Resumo do PLANO inteiro (independe do período). Ausente enquanto carrega. */
  resumo?: GrupoParcelaResumo;
  isExpanded: boolean;
  canEdit: boolean;
  selected: Set<string>;
  cellPad: string;
  cellTextSize: string;
  measureRef: (el: Element | null) => void;
  dataIndex: number;
  isPaidStatus: (l: Lancamento) => boolean;
  rowKey: (l: Lancamento) => string;
  stripParcelaSuffix: (desc: string) => string;
  onToggle: () => void;
  onToggleSelection: (items: Lancamento[]) => void;
  onMarkPaid: (items: Lancamento[]) => void;
  onDeleteGroup: (items: Lancamento[]) => void;
}

const STATUS_LABEL: Record<GrupoParcelaResumo["status"], string> = {
  aberto: "Em aberto",
  parcial: "Parcial",
  quitado: "Quitado",
};

const TOM: Record<GrupoParcelaResumo["status"], StatusTone> = {
  aberto: "info",
  parcial: "warning",
  quitado: "positive",
};

export function LancamentosGroupRow({
  groupId,
  items,
  resumo,
  isExpanded,
  canEdit,
  selected,
  cellPad,
  cellTextSize,
  measureRef,
  dataIndex,
  isPaidStatus,
  rowKey,
  stripParcelaSuffix,
  onToggle,
  onToggleSelection,
  onMarkPaid,
  onDeleteGroup,
}: Props) {
  const formatCurrency = useMoneyMask();
  const first = items[0];
  const isReceita = first.tipo === "receita";
  const groupDesc = stripParcelaSuffix(first.descricao);
  const groupAllSelected = items.every((i) => selected.has(rowKey(i)));
  const groupSomeSelected = items.some((i) => selected.has(rowKey(i)));

  // Fonte da verdade = resumo do plano (RPC). Fallback para o visível enquanto carrega.
  const totalPlano = resumo?.totalOriginal ?? items.reduce((s, i) => s + i.valor, 0);
  const saldo = resumo?.saldo ?? items.filter((i) => !isPaidStatus(i)).reduce((s, i) => s + i.valor, 0);
  const pagas = resumo?.pagas ?? items.filter(isPaidStatus).length;
  const totalParcelas = resumo?.totalParcelas ?? first.parcela_total ?? items.length;
  const status = resumo?.status ?? (pagas === 0 ? "aberto" : pagas < totalParcelas ? "parcial" : "quitado");

  const parcelaLabel = `${pagas} de ${totalParcelas} pagas`;
  const proximaLabel =
    status === "quitado" ? "quitado" : resumo?.proximaVenc ? `vence ${formatDateDisplay(resumo.proximaVenc)}` : "—";

  return (
    <tr
      key={`group-${groupId}`}
      data-index={dataIndex}
      ref={measureRef}
      className="border-b border-black/5 hover:bg-muted cursor-pointer transition-colors bg-muted/50"
      onClick={onToggle}
    >
      {canEdit && (
        <td className={cellPad} onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={groupAllSelected ? true : groupSomeSelected ? "indeterminate" : false}
            onCheckedChange={() => onToggleSelection(items)}
            aria-label="Selecionar grupo"
          />
        </td>
      )}
      <td className={cn(cellPad, cellTextSize, "text-muted-foreground whitespace-nowrap")}>{proximaLabel}</td>
      <td className={cn(cellPad, "max-w-[260px] 2xl:max-w-[380px]", cellTextSize)}>
        <span className="flex items-center gap-1.5">
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className="min-w-0">
            <span className="block truncate font-medium">{groupDesc}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {[first.contraparte_nome, parcelaLabel].filter(Boolean).join(" · ")}
            </span>
          </span>
        </span>
      </td>
      <td
        className={cn(cellPad, "max-w-[130px] truncate 2xl:max-w-[200px]", cellTextSize)}
        title={first.categoria_nome ?? undefined}
      >
        {first.categoria_nome || "-"}
      </td>
      <td
        className={cn(cellPad, "max-w-[130px] truncate 2xl:max-w-[200px]", cellTextSize)}
        title={first.projeto_nome ?? undefined}
      >
        {first.projeto_nome || "-"}
      </td>
      <td className={cn(cellPad, "whitespace-nowrap text-right tabular-nums", cellTextSize)}>
        <div className={cn("font-semibold", isReceita ? "text-positive-strong" : "text-negative-strong")}>
          {isReceita ? "+" : "−"} {formatCurrency(totalPlano)}
        </div>
        {status !== "quitado" && saldo > 0 && (
          <div className="text-xs text-muted-foreground">falta {formatCurrency(saldo)}</div>
        )}
      </td>
      <td className={cellPad}>
        <PontoStatus tom={TOM[status]}>{STATUS_LABEL[status]}</PontoStatus>
      </td>
      <td className={cellPad} onClick={(e) => e.stopPropagation()}>
        {canEdit && (
          <RowActions
            label={groupDesc}
            actions={[
              { label: "Marcar todas como pagas", icon: Check, onClick: () => onMarkPaid(items) },
              { label: "Excluir grupo inteiro", icon: Trash2, destructive: true, onClick: () => onDeleteGroup(items) },
            ]}
          />
        )}
      </td>
    </tr>
  );
}
