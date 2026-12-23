import { useState } from "react";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { valorDaTaxa } from "@/lib/maquininha";
import { calcularPagamento, type ValoresPagamento } from "@/lib/pagamento";

const AJUSTES = [
  { campo: "juros", rotulo: "Juros" },
  { campo: "multa", rotulo: "Multa" },
  { campo: "desconto", rotulo: "Desconto" },
] as const;

/** Quanto está sendo pago agora: o saldo todo por padrão, ou parte dele, com juros, multa e desconto. */
export function CamposPagamento({
  saldo,
  receita,
  taxaPct = 0,
  value,
  onChange,
}: {
  saldo: number;
  receita: boolean;
  /** Venda no cartão: a taxa sai do que cai na conta (SPEC 212). */
  taxaPct?: number;
  value: ValoresPagamento;
  onChange: (v: ValoresPagamento) => void;
}) {
  const dinheiro = useMoneyMask();
  const [ajustes, setAjustes] = useState(false);
  const conta = calcularPagamento(saldo, value);
  const taxa = valorDaTaxa(conta.movido, taxaPct);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="valor-pagamento">{receita ? "Valor recebido" : "Valor pago"}</Label>
        <MoneyInput
          id="valor-pagamento"
          value={value.valor}
          onChange={(valor) => onChange({ ...value, valor })}
          aria-invalid={!!conta.erro}
          aria-describedby="resumo-pagamento"
        />
      </div>
      {ajustes ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {AJUSTES.map(({ campo, rotulo }) => (
            <div key={campo} className="space-y-1.5">
              <Label htmlFor={`${campo}-pagamento`}>{rotulo}</Label>
              <MoneyInput
                id={`${campo}-pagamento`}
                value={value[campo]}
                onChange={(v) => onChange({ ...value, [campo]: v })}
              />
            </div>
          ))}
        </div>
      ) : (
        <Button type="button" variant="ghost" size="sm" className="-ml-3" onClick={() => setAjustes(true)}>
          Juros, multa ou desconto
        </Button>
      )}
      <div id="resumo-pagamento" aria-live="polite" className="text-sm">
        {conta.erro ? (
          <p className="text-danger-mid">{conta.erro}</p>
        ) : (
          <>
            {(conta.movido !== conta.principal || taxa > 0) && (
              <p className="text-muted-foreground">
                {receita ? "Entra na conta" : "Sai da conta"}{" "}
                <span className="font-medium tabular-nums text-foreground">{dinheiro(conta.movido - taxa)}</span>
                {taxa > 0 && `, sem a taxa de ${dinheiro(taxa)} do cartão`}
              </p>
            )}
            {conta.resta > 0 && (
              <p className="text-muted-foreground">
                Fica em aberto <span className="font-medium tabular-nums text-foreground">{dinheiro(conta.resta)}</span>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
