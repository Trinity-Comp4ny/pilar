import { Label } from "@/components/ui/label";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { PRIORITY_OPTIONS, PROJECT_PRIORITY_CONFIG } from "@/constants";

interface Props {
  value: string;
  onChange: (value: string) => void;
}

/** Seletor de prioridade do projeto (S3/R14): 3 níveis à vista, em chips.
  A bolinha de cor de cada nível existia só no dropdown — os chips mostram
  só o texto do nível, que é o que decide. Usado só pelo ProjetoFormDialog. */
export function PrioridadeSelect({ value, onChange }: Props) {
  return (
    <div className="space-y-2">
      <Label>Qual a prioridade?</Label>
      <EscolhaChips
        ariaLabel="Prioridade"
        opcoes={PRIORITY_OPTIONS.map((p) => ({ value: p, label: PROJECT_PRIORITY_CONFIG[p].label }))}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
