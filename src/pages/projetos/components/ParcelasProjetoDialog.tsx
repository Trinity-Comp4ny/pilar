import { useState } from "react";
import { addMonths, format } from "date-fns";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";
import { getSafeErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { useGerarParcelas } from "../hooks/usePagamentosProjeto";
import { diferencaDoSaldo, montarParcelas, type ParcelaRascunho } from "../lib/parcelasProjeto";

interface Props {
  projetoId: string;
  projeto: { nome: string; cliente_id: string | null };
  contrato: number;
  jaLancado: number;
  onClose: () => void;
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");

/** Parcelas do contrato: entrada, quantidade e primeiro vencimento montam o plano; cada linha pode mudar. */
export function ParcelasProjetoDialog({ projetoId, projeto, contrato, jaLancado, onClose }: Props) {
  const formatCurrency = useMoneyMask();
  const gerar = useGerarParcelas(projetoId);
  const saldo = Math.round((contrato - jaLancado) * 100) / 100;
  const [plano, setPlano] = useState(() => ({
    entrada: "",
    dataEntrada: iso(new Date()),
    quantidade: "3",
    primeira: iso(addMonths(new Date(), 1)),
  }));
  const montar = (p: typeof plano) =>
    montarParcelas({
      total: saldo,
      entrada: parseCurrencyString(p.entrada),
      dataEntrada: p.dataEntrada,
      quantidade: Math.min(60, Math.max(1, parseInt(p.quantidade) || 1)),
      primeira: p.primeira,
    });
  const [parcelas, setParcelas] = useState<ParcelaRascunho[]>(() => montar(plano));

  // Mexer no plano remonta as linhas; mexer na linha vale só para ela.
  const mudarPlano = (patch: Partial<typeof plano>) => {
    const novo = { ...plano, ...patch };
    setPlano(novo);
    setParcelas(montar(novo));
  };
  const mudarLinha = (i: number, patch: Partial<ParcelaRascunho>) =>
    setParcelas((ps) => ps.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const diferenca = diferencaDoSaldo(parcelas, saldo);
  const invalida = parcelas.length === 0 || parcelas.some((p) => !(p.valor > 0) || !p.data);

  const salvar = () =>
    gerar.mutate(
      { parcelas, nome: projeto.nome, clienteId: projeto.cliente_id },
      {
        onSuccess: () => {
          toast.success(parcelas.length === 1 ? "Parcela lançada" : `${parcelas.length} parcelas lançadas`, {
            description: "Já aparecem no Financeiro, em A receber.",
          });
          onClose();
        },
        onError: (e) =>
          toast.error("Não foi possível gerar as parcelas", {
            description: getSafeErrorMessage(e, "Tente de novo em instantes."),
          }),
      }
    );

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Gerar parcelas"
      description={
        jaLancado > 0
          ? `Contrato de ${formatCurrency(contrato)}, com ${formatCurrency(jaLancado)} já lançados. Faltam ${formatCurrency(saldo)}.`
          : `Contrato de ${formatCurrency(contrato)}. As parcelas entram no Financeiro, em A receber.`
      }
      size="md"
      onSubmit={salvar}
      isPending={gerar.isPending}
      submitDisabled={invalida || diferenca < 0}
      submitLabel="Gerar parcelas"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="parc-entrada">Entrada (opcional)</Label>
            <MoneyInput
              id="parc-entrada"
              value={plano.entrada}
              onChange={(entrada) => mudarPlano({ entrada })}
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Data da entrada</Label>
            <DatePicker
              value={plano.dataEntrada}
              onChange={(v) => v && mudarPlano({ dataEntrada: v })}
              disabled={!(parseCurrencyString(plano.entrada) > 0)}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="parc-qtd">Parcelas</Label>
            <Input
              id="parc-qtd"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={plano.quantidade}
              onChange={(e) => mudarPlano({ quantidade: e.target.value })}
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Primeiro vencimento</Label>
            <DatePicker
              value={plano.primeira}
              onChange={(v) => v && mudarPlano({ primeira: v })}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <ol className="divide-y rounded-lg border">
          {parcelas.map((p, i) => (
            <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)_7.5rem] items-center gap-2 px-3 py-2">
              <span className="text-xs tabular-nums text-muted-foreground">
                {i + 1}/{parcelas.length}
              </span>
              <div className="min-w-0">
                <DatePicker
                  value={p.data}
                  onChange={(v) => v && mudarLinha(i, { data: v })}
                  className="h-9 w-full text-xs"
                />
              </div>
              <MoneyInput
                aria-label={`Valor da parcela ${i + 1}`}
                value={formatValorToInput(p.valor)}
                onChange={(v) => mudarLinha(i, { valor: parseCurrencyString(v) })}
                className="h-9 w-full px-2 text-right tabular-nums"
              />
            </li>
          ))}
        </ol>

        <p className={cn("text-sm", diferenca < 0 ? "text-danger-mid" : "text-muted-foreground")} role="status">
          {diferenca === 0
            ? "As parcelas fecham o valor do contrato."
            : diferenca > 0
              ? `Faltam ${formatCurrency(diferenca)} para fechar o contrato. Dá para lançar depois.`
              : `As parcelas passam ${formatCurrency(-diferenca)} do contrato. Ajuste os valores para gerar.`}
        </p>
      </div>
    </FormDialog>
  );
}
