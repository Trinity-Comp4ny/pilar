import { FileUp, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";

/** Ações ao lado de "Novo projeto": trazer projetos de um arquivo e o catálogo de disciplinas. */
export function AcoesDeProjetos({ onDisciplinas, onImportar }: { onDisciplinas: () => void; onImportar?: () => void }) {
  const isMobile = useIsMobile();
  const acoes = [
    { rotulo: "Importar", Icone: FileUp, onClick: onImportar },
    { rotulo: "Disciplinas", Icone: Settings2, onClick: onDisciplinas },
  ];
  return (
    <>
      {acoes.map(
        ({ rotulo, Icone, onClick }) =>
          onClick &&
          (isMobile ? (
            <Button key={rotulo} variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={onClick}>
              <Icone className="h-4 w-4" />
              <span className="sr-only">{rotulo}</span>
            </Button>
          ) : (
            <Button key={rotulo} variant="outline" className="h-9 text-sm" onClick={onClick}>
              <Icone className="mr-2 h-4 w-4" />
              {rotulo}
            </Button>
          ))
      )}
    </>
  );
}
