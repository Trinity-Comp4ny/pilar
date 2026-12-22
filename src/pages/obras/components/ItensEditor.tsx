import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { linhaVazia, type ItemDraft } from "@/pages/obras/lib/itensProposta";

/** Tabela editável de itens de uma cesta (descrição, qtd, unidade, preço unit., total). */
export function ItensEditor({
  itens,
  setItens,
}: {
  itens: ItemDraft[];
  setItens: React.Dispatch<React.SetStateAction<ItemDraft[]>>;
}) {
  const formatCurrency = useMoneyMask();
  const total = itens.reduce((s, it) => s + (Number(it.valor_total) || 0), 0);
  const setItem = (idx: number, patch: Partial<ItemDraft>) => {
    setItens((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        // Recalcula o total da linha quando quantidade e preço unitário estão presentes.
        if (
          ("quantidade" in patch || "preco_unitario" in patch) &&
          next.quantidade !== "" &&
          next.preco_unitario !== ""
        ) {
          const t = (Number(next.quantidade) || 0) * (Number(next.preco_unitario) || 0);
          next.valor_total = t ? String(Number(t.toFixed(2))) : next.valor_total;
        }
        return next;
      })
    );
  };
  return (
    <>
      {itens.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-1 font-normal">Descrição</th>
                <th className="pb-1 text-right font-normal">Qtd</th>
                <th className="pb-1 font-normal">Un</th>
                <th className="pb-1 text-right font-normal">Unit.</th>
                <th className="pb-1 text-right font-normal">Total</th>
                <th className="pb-1" />
              </tr>
            </thead>
            <tbody>
              {itens.map((it, idx) => (
                <tr key={idx}>
                  <td className="py-0.5 pr-1">
                    <Input
                      value={it.descricao}
                      onChange={(e) => setItem(idx, { descricao: e.target.value })}
                      className="h-8"
                      placeholder="Material"
                    />
                  </td>
                  <td className="py-0.5 pr-1">
                    <Input
                      type="number"
                      min="0"
                      step="0.001"
                      value={it.quantidade}
                      onChange={(e) => setItem(idx, { quantidade: e.target.value })}
                      className="h-8 w-16 text-right"
                    />
                  </td>
                  <td className="py-0.5 pr-1">
                    <Input
                      value={it.unidade}
                      onChange={(e) => setItem(idx, { unidade: e.target.value })}
                      className="h-8 w-14"
                      placeholder="un"
                    />
                  </td>
                  <td className="py-0.5 pr-1">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={it.preco_unitario}
                      onChange={(e) => setItem(idx, { preco_unitario: e.target.value })}
                      className="h-8 w-24 text-right"
                    />
                  </td>
                  <td className="py-0.5 pr-1">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={it.valor_total}
                      onChange={(e) => setItem(idx, { valor_total: e.target.value })}
                      className="h-8 w-28 text-right"
                    />
                  </td>
                  <td className="py-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label={`Remover ${it.descricao || "item"}`}
                      onClick={() => setItens((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="px-2"
          onClick={() => setItens((prev) => [...prev, linhaVazia()])}
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Adicionar item
        </Button>
        {itens.length > 0 && (
          <span className="text-sm">
            Total: <span className="font-semibold text-ink">{formatCurrency(total)}</span>
          </span>
        )}
      </div>
    </>
  );
}
