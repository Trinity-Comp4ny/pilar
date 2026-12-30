import { cn } from "@/lib/utils";

export const NIVEIS = ["Sem acesso", "Consultar", "Editar"] as const;

type Props = {
  nome: string;
  /** Índice em NIVEIS; null quando nenhum vale (ou não deu para ler). */
  nivel: number | null;
  /** Área sem leitura própria no conector: não oferece "Consultar". */
  semConsulta?: boolean;
  bloqueados: boolean[];
  onMudar: (nivel: number) => void;
};

export function NivelSeletor({ nome, nivel, semConsulta, bloqueados, onMudar }: Props) {
  return (
    <div role="radiogroup" aria-label={`Acesso: ${nome}`} className="flex gap-0.5 rounded-lg bg-muted p-0.5">
      {NIVEIS.map((rotulo, n) =>
        semConsulta && n === 1 ? null : (
          <button
            key={rotulo}
            type="button"
            role="radio"
            aria-checked={nivel === n}
            disabled={bloqueados[n]}
            onClick={() => nivel !== n && onMudar(n)}
            className={cn(
              "min-h-9 flex-1 whitespace-nowrap rounded-md px-3 text-sm transition-colors disabled:opacity-50 sm:flex-none",
              nivel !== n && "text-muted-foreground hover:text-ink",
              nivel === n && (n === 2 ? "bg-brand font-medium text-ink" : "bg-card font-medium text-ink shadow-sm")
            )}
          >
            {rotulo}
          </button>
        )
      )}
    </div>
  );
}
