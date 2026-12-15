import type { UseFormReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import type { FormData, FormInput } from "../lib/lancamentoFormSchema";

/** Despesa recorrente + periodicidade (só despesas; quem decide se aparece é o form). */
export function CampoRecorrencia({ form }: { form: UseFormReturn<FormInput, unknown, FormData> }) {
  return (
    <div className="space-y-1.5 md:col-span-2">
      <Label className="text-xs">Recorrência</Label>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <Checkbox
            checked={form.watch("recorrente")}
            onCheckedChange={(checked) => form.setValue("recorrente", checked === true)}
          />
          Despesa recorrente
        </label>
        {form.watch("recorrente") && (
          <EscolhaChips
            ariaLabel="Periodicidade"
            opcoes={[
              { value: "mensal", label: "Mensal" },
              { value: "trimestral", label: "Trimestral" },
              { value: "semestral", label: "Semestral" },
              { value: "anual", label: "Anual" },
            ]}
            value={form.watch("periodicidade") ?? null}
            onChange={(v) => form.setValue("periodicidade", v)}
          />
        )}
      </div>
    </div>
  );
}
