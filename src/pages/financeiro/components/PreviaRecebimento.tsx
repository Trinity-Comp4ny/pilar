import { format } from "date-fns";
import { formatCurrency } from "@/lib/format";
import type { Recebimento } from "@/lib/maquininha";

/** Quanto a venda no cartão rende de verdade, antes de salvar (SPEC 212). */
export function PreviaRecebimento({ venda }: { venda: Recebimento }) {
  const { partes, parcelas, taxa, liquido } = venda;
  const total = partes.reduce((s, p) => s + p.valor, 0);
  if (total <= 0) return null;
  const dia = (d: Date) => format(d, "dd/MM");
  return (
    <p className="text-center text-sm text-muted-foreground" aria-live="polite">
      Cliente paga {formatCurrency(total)}
      {parcelas > 1 && ` em ${parcelas}x`}, taxa de {formatCurrency(taxa)}, você recebe{" "}
      <span className="font-semibold tabular-nums text-positive-strong">{formatCurrency(liquido)}</span>
      {partes.length > 1
        ? ` em ${partes.length} depósitos, de ${dia(partes[0].data)} a ${dia(partes[partes.length - 1].data)}.`
        : ` em ${dia(partes[0].data)}.`}
    </p>
  );
}
