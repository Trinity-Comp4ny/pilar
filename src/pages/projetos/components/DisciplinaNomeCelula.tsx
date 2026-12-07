import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface DisciplinaNomeCelulaProps {
  nome: string;
  canEdit: boolean;
  disciplinasCatalog: { id: string; nome: string }[];
  onOpen?: () => void;
  onRename: (nome: string) => void;
}

export function DisciplinaNomeCelula({
  nome,
  canEdit,
  disciplinasCatalog,
  onOpen,
  onRename,
}: DisciplinaNomeCelulaProps) {
  return (
    <>
      {onOpen && (
        <button
          type="button"
          className="rounded text-left text-sm font-medium hover:underline focus-visible:outline-ring"
          onClick={onOpen}
        >
          {nome}
        </button>
      )}
      {canEdit ? (
        <Select value={nome} onValueChange={onRename}>
          <SelectTrigger
            className={
              onOpen
                ? "h-7 w-7 shrink-0 justify-center border-0 bg-transparent p-0 hover:bg-muted [&>[data-radix-select-value]]:hidden"
                : "h-7 border-0 bg-transparent px-2 -ml-2 text-xs font-medium hover:bg-muted"
            }
            title={onOpen ? "Alterar disciplina" : undefined}
            aria-label="Disciplina"
          >
            {onOpen ? null : <SelectValue />}
          </SelectTrigger>
          <SelectContent>
            {nome && !disciplinasCatalog.some((d) => d.nome === nome) && (
              <SelectItem value={nome} className="text-xs">
                {nome}
              </SelectItem>
            )}
            {disciplinasCatalog.map((d) => (
              <SelectItem key={d.id} value={d.nome} className="text-xs">
                {d.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : !onOpen ? (
        <span className="text-sm font-medium">{nome}</span>
      ) : null}
    </>
  );
}
