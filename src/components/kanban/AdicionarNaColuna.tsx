import { Plus } from "lucide-react";

/** "Adicionar X" no pé de uma coluna. */
export function AdicionarNaColuna({
  rotulo,
  coluna,
  onClick,
}: {
  rotulo: string;
  coluna: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-8 w-full items-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground transition-colors hover:bg-background hover:text-foreground max-md:h-10"
      aria-label={`${rotulo} em ${coluna}`}
    >
      <Plus className="h-3.5 w-3.5" /> {rotulo}
    </button>
  );
}
