import { useState } from "react";
import { Rows3 } from "lucide-react";
import { FilterSelect } from "@/components/filters/FilterBar";

export type Agrupamento = "prazo" | "etapa";

/** Agrupamento da lista, lembrado por tela. Na obra o padrão é a etapa; no trabalho do dia, o prazo. */
export function useAgrupamento(naObra: boolean) {
  const chave = naObra ? "pilar:obra-tarefas:agrupar" : "pilar:tarefas:agrupar";
  const [valor, setValor] = useState<Agrupamento>(() => {
    try {
      const v = localStorage.getItem(chave);
      if (v === "prazo" || v === "etapa") return v;
    } catch {
      // Sem armazenamento, vale o padrão.
    }
    return naObra ? "etapa" : "prazo";
  });
  const mudar = (v: Agrupamento) => {
    setValor(v);
    try {
      localStorage.setItem(chave, v);
    } catch {
      // Sem persistência, sem erro.
    }
  };
  return [valor, mudar] as const;
}

export function AgruparTarefas({ value, onChange }: { value: Agrupamento; onChange: (v: Agrupamento) => void }) {
  return (
    <FilterSelect
      label="Agrupar"
      icon={Rows3}
      value={value}
      showValue
      onChange={(v) => onChange(v as Agrupamento)}
      options={[
        { value: "prazo", label: "Agrupar: prazo" },
        { value: "etapa", label: "Agrupar: etapa" },
      ]}
    />
  );
}
