import { useState } from "react";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormDialog } from "@/components/FormDialog";
import { Separator } from "@/components/ui/separator";
import { format, parseISO } from "date-fns";
import { AlertCircle } from "lucide-react";
import { formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";
import { toast } from "sonner";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePagarFatura } from "../hooks/usePagarFatura";
import type { Conta, Fatura } from "../hooks/useFaturas";

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

interface FaturaPagamentoDialogProps {
  fatura: Fatura | null;
  contas: Conta[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaid?: () => void;
}

export function FaturaPagamentoDialog({ fatura, contas, open, onOpenChange, onPaid }: FaturaPagamentoDialogProps) {
  const formatCurrency = useMoneyMask();
  const [contaPagamentoId, setContaPagamentoId] = useState("");
  const [valorPagamento, setValorPagamento] = useState("");
  const [data, setData] = useState("");
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  const pagarMutation = usePagarFatura();

  // Prefill ao abrir: conta padrão do cartão e valor restante da fatura.
  // Ajuste de estado em render (padrão React) em vez de useEffect: reArma no
  // fechamento pra reabrir a mesma fatura sempre partir dos valores atuais.
  if (!open && prefilledFor !== null) {
    setPrefilledFor(null);
  } else if (open && fatura && fatura.id !== prefilledFor) {
    setPrefilledFor(fatura.id);
    setContaPagamentoId(fatura.conta_pagamento_id || "");
    setValorPagamento(formatValorToInput(fatura.valor_total - fatura.valor_pago));
    setData(format(new Date(), "yyyy-MM-dd"));
  }

  const handlePagar = () => {
    if (!fatura || !contaPagamentoId) {
      toast.error("Selecione a conta bancária");
      return;
    }

    const valor = parseCurrencyString(valorPagamento);
    if (valor <= 0) {
      toast.error("Informe um valor de pagamento válido");
      return;
    }
    const restante = fatura.valor_total - fatura.valor_pago;
    // Compara em centavos: 1000,30 − 500,10 em float dá 500,1999…, e o restante
    // pré-preenchido (500,20) era recusado como acima do saldo.
    if (Math.round(valor * 100) > Math.round(restante * 100)) {
      toast.error(`Valor acima do saldo devedor (${formatCurrency(restante)})`);
      return;
    }

    pagarMutation.mutate(
      { faturaId: fatura.id, contaId: contaPagamentoId, valor, dataPagamento: data ? parseISO(data) : new Date() },
      {
        onSuccess: () => {
          toast.success("Fatura paga com sucesso!");
          onOpenChange(false);
          onPaid?.();
        },
        onError: (err) => {
          const msg = err instanceof Error ? err.message : "Erro ao pagar fatura";
          toast.error(msg);
        },
      }
    );
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Pagar fatura"
      description={fatura && `${fatura.cartao_nome} — ${MESES[fatura.mes_referencia - 1]} ${fatura.ano_referencia}`}
      size="md"
      onSubmit={handlePagar}
      isPending={pagarMutation.isPending}
      submitDisabled={!contaPagamentoId}
      submitLabel="Confirmar pagamento"
    >
      {fatura && (
        <div className="space-y-4">
          <div className="p-4 bg-muted/50 rounded-lg">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Valor total da fatura</span>
              <span className="font-bold">{formatCurrency(fatura.valor_total)}</span>
            </div>
            {fatura.valor_pago > 0 && (
              <>
                <div className="flex justify-between text-sm mt-1">
                  <span className="text-muted-foreground">Já pago</span>
                  <span className="text-positive-strong">- {formatCurrency(fatura.valor_pago)}</span>
                </div>
                <Separator className="my-2" />
                <div className="flex justify-between text-sm font-bold">
                  <span>Restante</span>
                  <span>{formatCurrency(fatura.valor_total - fatura.valor_pago)}</span>
                </div>
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Conta bancária para pagamento</Label>
            <Select value={contaPagamentoId} onValueChange={setContaPagamentoId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a conta" />
              </SelectTrigger>
              <SelectContent>
                {contas.map((conta) => (
                  <SelectItem key={conta.id} value={conta.id}>
                    {conta.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Data do pagamento</Label>
            <DatePicker value={data} onChange={setData} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="valor-fatura">Valor do pagamento (R$)</Label>
            <MoneyInput id="valor-fatura" value={valorPagamento} onChange={setValorPagamento} />
            <p className="text-xs text-muted-foreground">
              Deixe o valor total para pagamento integral ou altere para pagamento parcial.
            </p>
          </div>

          {!contaPagamentoId && (
            <div className="flex items-center gap-2 text-sm text-warning-mid bg-warning-soft p-3 rounded-lg">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Selecione a conta bancária de onde o pagamento será debitado.</span>
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
}
