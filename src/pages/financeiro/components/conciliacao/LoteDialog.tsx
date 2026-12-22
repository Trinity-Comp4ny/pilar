import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { useConciliar } from "../../hooks/useConciliacao";
import { motivoDoPar, totaisDoLote, type LinhaConciliacao } from "../../lib/conciliacao";

/** Limite da gravação em uma transação só. */
const MAXIMO = 200;

/** Os pares sem dúvida, para conferir e aprovar de uma vez. Ou entram todos, ou nenhum. */
export function LoteDialog({ linhas, onFechar }: { linhas: LinhaConciliacao[]; onFechar: () => void }) {
  const dinheiro = useMoneyMask();
  const conciliar = useConciliar();
  const lote = linhas.slice(0, MAXIMO);
  const [fora, setFora] = useState<ReadonlySet<string>>(new Set());
  const marcadas = lote.filter((l) => !fora.has(l.id));
  const { entra, sai } = totaisDoLote(marcadas);

  const alternar = (id: string) =>
    setFora((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });

  const aprovar = () =>
    conciliar.mutate(
      marcadas.flatMap((l) => (l.par ? [{ movimento: l.id, tipo: l.par.tipo, alvo: l.par.id }] : [])),
      {
        onSuccess: () => {
          toast.success(
            marcadas.length === 1 ? "1 movimentação conciliada" : `${marcadas.length} movimentações conciliadas`
          );
          onFechar();
        },
      }
    );

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      size="lg"
      title="Revisar em lote"
      description="Cada baixa entra num lançamento que já existe e pode ser desfeita depois, uma a uma."
      submitLabel={marcadas.length === 1 ? "Aprovar 1" : `Aprovar ${marcadas.length}`}
      submitDisabled={marcadas.length === 0}
      isPending={conciliar.isPending}
      onSubmit={aprovar}
    >
      <ul className="max-h-[50vh] divide-y divide-border/60 overflow-y-auto rounded-xl border border-border/60">
        {lote.map((l) => (
          <li key={l.id}>
            <label className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-muted/30">
              <Checkbox
                checked={!fora.has(l.id)}
                onCheckedChange={() => alternar(l.id)}
                aria-label={`Incluir ${l.descricao}`}
                className="mt-0.5"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-foreground">{l.descricao}</span>
                {l.par && (
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {l.par.descricao} · {motivoDoPar(l.par, l.data)}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-sm tabular-nums text-foreground">{dinheiro(l.valor)}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-soft">
        {[entra > 0 && `Entram ${dinheiro(entra)}`, sai > 0 && `Saem ${dinheiro(sai)}`].filter(Boolean).join(" · ")}
      </p>
    </FormDialog>
  );
}
