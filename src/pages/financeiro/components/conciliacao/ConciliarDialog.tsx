import { useState } from "react";
import { FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useConciliar } from "../../hooks/useConciliacao";
import { motivoDoPar, type LinhaConciliacao } from "../../lib/conciliacao";

/** A movimentação do banco ao lado do lançamento: confirma o par ou escolhe entre iguais. */
export function ConciliarDialog({
  linha,
  onNenhum,
  onFechar,
}: {
  linha: LinhaConciliacao;
  /** Nenhum dos sugeridos serve: procurar outros, lançar ou deixar de fora. */
  onNenhum: () => void;
  onFechar: () => void;
}) {
  const dinheiro = useMoneyMask();
  const conciliar = useConciliar();
  const [escolhido, setEscolhido] = useState(linha.par?.id ?? "");
  const alvo = linha.candidatos.find((c) => c.id === escolhido);
  const varios = linha.candidatos.length > 1;

  const confirmar = () => {
    if (!alvo) return;
    conciliar.mutate([{ movimento: linha.id, tipo: alvo.tipo, alvo: alvo.id }], { onSuccess: onFechar });
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      title={varios ? "Qual lançamento corresponde?" : "Conferir o par"}
      description={
        varios
          ? "O valor é o mesmo, então a escolha é sua. Fica registrado quem escolheu."
          : "A baixa entra no lançamento que já existe. Nada novo é criado."
      }
      submitLabel="Conciliar"
      submitDisabled={!alvo}
      isPending={conciliar.isPending}
      onSubmit={confirmar}
    >
      <div className="rounded-xl bg-muted/50 px-4 py-3">
        <p className="text-xs text-muted-foreground">No extrato, {formatDate(linha.data)}</p>
        <div className="mt-1 flex items-baseline justify-between gap-4">
          <p className="min-w-0 break-words text-sm font-medium text-foreground">{linha.descricao}</p>
          <p className="shrink-0 text-sm font-medium tabular-nums text-foreground">{dinheiro(linha.valor)}</p>
        </div>
      </div>

      <RadioGroup
        value={escolhido}
        onValueChange={setEscolhido}
        aria-label="Lançamentos de mesmo valor"
        className="gap-2"
      >
        {linha.candidatos.map((c) => (
          <Label
            key={c.id}
            htmlFor={`par-${c.id}`}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 font-normal",
              c.id === escolhido ? "border-foreground/30 bg-muted/40" : "border-border/60 hover:bg-muted/30"
            )}
          >
            <RadioGroupItem id={`par-${c.id}`} value={c.id} className="mt-0.5" />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">{c.descricao}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{motivoDoPar(c, linha.data)}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      <Button type="button" variant="ghost" size="sm" className="-ml-3" onClick={onNenhum}>
        {varios ? "Nenhum destes" : "Não é este"}
      </Button>
    </FormDialog>
  );
}
