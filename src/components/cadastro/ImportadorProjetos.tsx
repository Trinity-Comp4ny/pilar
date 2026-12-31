import { useQuery } from "@tanstack/react-query";
import { useFluxosDisciplinas } from "@/hooks/useFluxosDisciplinas";
import { ImportarProjetosDialog } from "@/pages/projetos/components/ImportarProjetosDialog";
import { nomesDosProjetos } from "./nomesDosProjetos";

type Props = { arquivo: File; onOpenChange: (aberto: boolean) => void; onImportado: () => void };

/** Importador de projetos da tela, com as listas de que ele precisa. */
export function ImportadorProjetos({ arquivo, onOpenChange, onImportado }: Props) {
  const { data: existentes } = useQuery({ queryKey: ["importador-projetos-nomes"], queryFn: nomesDosProjetos });
  const { data: fluxos } = useFluxosDisciplinas();
  // Sem os nomes já cadastrados, um projeto repetido entraria como novo.
  if (!existentes || !fluxos) return null;
  return (
    <ImportarProjetosDialog
      open
      onOpenChange={onOpenChange}
      existentes={existentes}
      fluxos={fluxos.map((f) => f.disciplinas)}
      arquivoInicial={arquivo}
      onImportado={onImportado}
    />
  );
}
