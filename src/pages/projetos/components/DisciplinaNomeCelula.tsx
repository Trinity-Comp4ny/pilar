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
            className="h-7 text-xs border-0 bg-transparent hover:bg-muted px-2 -ml-2 font-medium"
            aria-label="Disciplina"
          >
            <SelectValue className={onOpen ? "sr-only" : undefined} />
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
