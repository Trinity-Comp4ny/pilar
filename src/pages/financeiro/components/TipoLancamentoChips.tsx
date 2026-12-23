import { EscolhaChips } from "@/components/forms/EscolhaChips";

export type NovoLancamentoEscolha = "receita" | "despesa" | "transferencia";

const OPCOES = [
  { value: "despesa", label: "Despesa", corAtiva: "danger" },
  { value: "receita", label: "Receita" },
  { value: "transferencia", label: "Transferência" },
] as const;

interface Props {
  value: NovoLancamentoEscolha;
  onChange: (tipo: NovoLancamentoEscolha) => void;
}

/**
 * Tipo do novo lançamento, dentro do próprio painel: trocar de tipo é um toque,
 * sem passar por uma tela de escolha antes do formulário.
 */
export function TipoLancamentoChips({ value, onChange }: Props) {
  return (
    <EscolhaChips
      ariaLabel="Tipo de lançamento"
      opcoes={OPCOES}
      value={value}
      onChange={(v) => onChange(v as NovoLancamentoEscolha)}
    />
  );
}
