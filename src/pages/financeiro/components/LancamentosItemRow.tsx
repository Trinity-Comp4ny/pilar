import { Check, Paperclip, Pencil, Trash2 } from "lucide-react";
import { PontoStatus } from "@/components/StatusBadge";
import { RowActions } from "@/components/data/RowActions";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDateDisplay } from "@/lib/dateUtils";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { liquidoDaVenda, parteJaPaga, situacaoDoLancamento } from "./lancamentosRows";

interface Props {
  l: Lancamento;
  isChild: boolean;
  isSel: boolean;
  comAnexo: boolean;
  canEdit: boolean;
  cellPad: string;
  cellTextSize: string;
  measureRef: (el: Element | null) => void;
  dataIndex: number;
  isOverdue: (l: Lancamento) => boolean;
  getDisplayDate: (
    efetivacao: string | null | undefined,
    vencimento: string | null | undefined,
    status: string
  ) => string | null | undefined;
  rowKey: (l: Lancamento) => string;
  onToggleRow: (l: Lancamento) => void;
  onRowClick: (l: Lancamento) => void;
  onEdit: (l: Lancamento) => void;
  onDelete: (l: Lancamento) => void;
  onStatusChange: (l: Lancamento, s: string) => void;
}

function Situacao({ l, canEdit, onChange }: { l: Lancamento; canEdit: boolean; onChange: (s: string) => void }) {
  const isReceita = l.tipo === "receita";
  const isTransf = l.tipo === "transferencia";
  const { rotulo, tom } = situacaoDoLancamento(l);

  const options: { value: string; label: string }[] = isTransf
    ? [
        { value: "Concluída", label: "Concluída" },
        { value: "Pendente", label: "Pendente" },
      ]
    : isReceita
      ? [
          { value: "Pendente", label: "Pendente" },
          { value: "Recebido", label: "Recebido" },
        ]
      : [
          { value: "Pendente", label: "Pendente" },
          { value: "Pago", label: "Pago" },
        ];

  const ponto = <PontoStatus tom={tom}>{rotulo}</PontoStatus>;

  // Pagamento parcial não muda de situação: volta atrás quem o exclui.
  // A taxa do cartão é paga quando a venda é recebida.
  if (!canEdit || l.baixa_de_id || l.taxa_de_receita_id) return ponto;

  return (
    <DropdownMenu>
      {/* O ponto é só texto: o gatilho precisa ser um botão de verdade para o aria-expanded
          do menu ser válido e o status ser alcançável pelo teclado. */}
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Status: ${rotulo}. Alterar`}
          className="rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {ponto}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="text-xs">
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => onChange(o.value)} className="text-xs">
            <Check className={cn("h-3 w-3 mr-1.5", l.status === o.value ? "opacity-100" : "opacity-0")} />
            {o.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled className="text-xs text-muted-foreground">
          Clique para alterar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LancamentosItemRow({
  l,
  isChild,
  isSel,
  comAnexo,
  canEdit,
  cellPad,
  cellTextSize,
  measureRef,
  dataIndex,
  isOverdue,
  getDisplayDate,
  rowKey,
  onToggleRow,
  onRowClick,
  onEdit,
  onDelete,
  onStatusChange,
}: Props) {
  const formatCurrency = useMoneyMask();
  const isReceita = l.tipo === "receita";
  const isTransf = l.tipo === "transferencia";
  const dataExibir = getDisplayDate(l.data_efetivacao, l.data_vencimento, l.status);
  const overdue = isOverdue(l);
  const k = rowKey(l);
  const parcela =
    !isTransf && l.parcela_numero && l.parcela_total && l.parcela_total > 1
      ? `parcela ${l.parcela_numero} de ${l.parcela_total}`
      : null;
  const conta = isTransf ? ["Transferência", l.conta_nome] : [];
  const apoio = [...conta, l.contraparte_nome, parcela, l.baixa_de_id && "pagamento parcial"]
    .filter(Boolean)
    .join(" · ");
  const jaPaga = parteJaPaga(l);
  const liquido = liquidoDaVenda(l);

  return (
    <tr
      key={k}
      data-index={dataIndex}
      ref={measureRef}
      className={cn(
        "border-b border-black/5 hover:bg-muted cursor-pointer transition-colors",
        isSel && "bg-brand/5",
        isTransf && "bg-info-soft/30",
        isChild && "bg-white"
      )}
      onClick={() => onRowClick(l)}
    >
      {canEdit && (
        <td className={cellPad} onClick={(e) => e.stopPropagation()}>
          <Checkbox checked={isSel} onCheckedChange={() => onToggleRow(l)} aria-label="Selecionar linha" />
        </td>
      )}
      <td
        className={cn(
          cellPad,
          cellTextSize,
          "whitespace-nowrap",
          isChild && "pl-8",
          overdue && "text-danger-mid font-medium"
        )}
      >
        {formatDateDisplay(dataExibir)}
      </td>
      {/* Quem paga ou recebe e a parcela ficam embaixo da descrição: três colunas a menos. */}
      <td className={cn(cellPad, "max-w-[260px] 2xl:max-w-[380px]", cellTextSize)}>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium" title={l.descricao}>
            {l.descricao}
          </span>
          {comAnexo && <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Tem anexo" />}
        </span>
        {apoio && (
          <span className="block truncate text-xs text-muted-foreground" title={apoio}>
            {apoio}
          </span>
        )}
      </td>
      {/* Categoria e projeto cortam com reticências (nome inteiro no title): sem limite, um
          nome longo empurrava Valor e Status para fora da tela num notebook 13". */}
      <td
        className={cn(cellPad, "max-w-[130px] truncate 2xl:max-w-[200px]", cellTextSize)}
        title={isTransf ? undefined : (l.categoria_nome ?? undefined)}
      >
        {isTransf ? "-" : l.categoria_nome || "-"}
      </td>
      <td
        className={cn(cellPad, "max-w-[130px] truncate 2xl:max-w-[200px]", cellTextSize)}
        title={isTransf ? undefined : (l.projeto_nome ?? undefined)}
      >
        {isTransf ? "-" : l.projeto_nome || "-"}
      </td>
      <td
        className={cn(
          cellPad,
          "whitespace-nowrap text-right font-semibold tabular-nums",
          cellTextSize,
          // Cor só pelo sentido (SPEC 150): entrada verde, saída neutra, vermelho só no vencido.
          isTransf ? "text-ink" : isReceita ? "text-positive-strong" : "text-negative-strong"
        )}
      >
        {isTransf ? "⇄" : isReceita ? "+" : "−"} {formatCurrency(l.valor)}
        {jaPaga && (
          <span className="block text-xs font-normal text-muted-foreground">
            resta de {formatCurrency(jaPaga.total)}
          </span>
        )}
        {liquido !== null && (
          <span className="block text-xs font-normal text-muted-foreground">sem a taxa {formatCurrency(liquido)}</span>
        )}
      </td>
      <td className={cellPad} onClick={(e) => e.stopPropagation()}>
        <Situacao l={l} canEdit={canEdit} onChange={(s) => onStatusChange(l, s)} />
      </td>
      <td className={cellPad} onClick={(e) => e.stopPropagation()}>
        {canEdit && !l.taxa_de_receita_id && (
          <RowActions
            label={l.descricao}
            actions={[
              ...(l.baixa_de_id ? [] : [{ label: "Editar", icon: Pencil, onClick: () => onEdit(l) }]),
              { label: "Excluir", icon: Trash2, destructive: true, onClick: () => onDelete(l) },
            ]}
          />
        )}
      </td>
    </tr>
  );
}
