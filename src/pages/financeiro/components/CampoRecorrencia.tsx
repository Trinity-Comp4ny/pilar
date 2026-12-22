import type { UseFormReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import type { FormData, FormInput } from "../lib/lancamentoFormSchema";

/** Repetição + periodicidade. As próximas são criadas 60 dias à frente (SPEC 199); quem decide se aparece é o form. */
export function CampoRecorrencia({
  form,
  rotulo,
}: {
  form: UseFormReturn<FormInput, unknown, FormData>;
  rotulo: "Receita" | "Despesa";
}) {
  return (
    <div className="space-y-1.5 md:col-span-2">
      <Label>Recorrência</Label>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <Checkbox
            checked={form.watch("recorrente")}
            onCheckedChange={(checked) => form.setValue("recorrente", checked === true)}
          />
          {rotulo} recorrente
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
      {form.watch("recorrente") && (
        <p className="text-xs text-muted-foreground">
          Os próximos lançamentos são criados com até 60 dias de antecedência. Para parar, desmarque no último da série.
        </p>
      )}
    </div>
  );
}
