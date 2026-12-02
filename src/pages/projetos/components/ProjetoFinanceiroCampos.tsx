import { DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { MarcosCobrancaEditor } from "./MarcosCobrancaEditor";
import type { useProjetoForm } from "./useProjetoForm";

interface Props {
  form: ReturnType<typeof useProjetoForm>;
  porEtapa: boolean;
}

/** Campos do passo Financeiro: valor, parcelas ou etapas de cobrança. */
export function ProjetoFinanceiroCampos({ form, porEtapa }: Props) {
  return (
    <div className="space-y-3">
      <Label className="text-3xs uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
        <DollarSign size={12} /> Financeiro
      </Label>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="valorTotal" className="text-xs">
            Valor (R$)
          </Label>
          <MoneyInput
            id="valorTotal"
            value={form.formData.valor_contrato}
            onChange={(v) => form.handleInputChange("valor_contrato", v)}
          />
        </div>
        {!porEtapa && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="parcelas" className="text-xs">
                Parcelas
              </Label>
              <Input
                id="parcelas"
                type="number"
                min="1"
                value={form.formData.parcelas}
                onChange={(e) => form.handleInputChange("parcelas", e.target.value)}
                placeholder="1"
              />
            </div>
          </>
        )}
      </div>
      {!form.isEditMode && (
        <div className="grid grid-cols-2 gap-3" role="group" aria-label="Como cobrar">
          <Button
            type="button"
            variant={form.tipoCobranca === "parcelas" ? "brand" : "outline"}
            aria-pressed={form.tipoCobranca === "parcelas"}
            onClick={() => form.setTipoCobranca("parcelas")}
          >
            Por parcelas
          </Button>
          <Button
            type="button"
            variant={form.tipoCobranca === "etapas" ? "brand" : "outline"}
            aria-pressed={form.tipoCobranca === "etapas"}
            onClick={() => form.setTipoCobranca("etapas")}
          >
            Por etapa (percentual)
          </Button>
        </div>
      )}
      {porEtapa && (
        <MarcosCobrancaEditor
          marcos={form.marcos}
          onChange={form.setMarcos}
          contrato={parseCurrencyString(form.formData.valor_contrato) || 0}
        />
      )}
      {!form.isEditMode && !porEtapa && (
        <div className="space-y-1.5">
          <Label htmlFor="diaPagamento" className="text-xs">
            Dia fixo de pagamento (opcional)
          </Label>
          <Input
            id="diaPagamento"
            type="number"
            min="1"
            max="31"
            value={form.formData.dia_pagamento}
            onChange={(e) => form.handleInputChange("dia_pagamento", e.target.value)}
            placeholder="Ex: 25"
          />
          <p className="text-3xs text-muted-foreground">
            Gera parcelas automáticas vencendo neste dia de cada mês. Pula fim de semana.
          </p>
        </div>
      )}
    </div>
  );
}
