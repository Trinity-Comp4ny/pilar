import { ChevronRight } from "lucide-react";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDateDisplay } from "@/lib/dateUtils";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { frasesDoAjuste } from "@/lib/pagamento";

/** O que já foi pago de um título, um pagamento por linha. O toque abre o pagamento, onde ele pode ser excluído. */
export function PagamentosDoTitulo({
  parciais,
  receita,
  onSelect,
}: {
  parciais: Lancamento[];
  receita: boolean;
  onSelect?: (l: Lancamento) => void;
}) {
  const dinheiro = useMoneyMask();
  if (parciais.length === 0) return null;
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold text-muted-foreground">
        {receita ? "Recebimentos parciais" : "Pagamentos parciais"}
      </h3>
      <ul className="divide-y rounded-xl border">
        {parciais.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              disabled={!onSelect}
              onClick={() => onSelect?.(p)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted/40"
            >
              <span className="min-w-0 flex-1">
                <span className="block tabular-nums">{formatDateDisplay(p.data_efetivacao)}</span>
                <span className="block text-xs text-muted-foreground">
                  {[p.conta_nome, frasesDoAjuste(p, dinheiro)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="font-medium tabular-nums">{dinheiro(p.valor)}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
