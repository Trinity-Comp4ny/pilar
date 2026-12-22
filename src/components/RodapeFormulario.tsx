import { Button } from "@/components/ui/button";
import { BusyMark } from "@/components/motion/BusyMark";

type Props = {
  onCancelar: () => void;
  onSalvar: () => void;
  salvando: boolean;
  /** Texto do botão de salvar parado ("Salvar", "Atualizar"). */
  rotulo: string;
};

/**
 * Rodapé de janela com layout próprio (`DialogContent` com `p-0`): botões à direita, Cancelar
 * antes de Salvar. Formulário comum usa `FormDialog`, que já traz o rodapé.
 */
export function RodapeFormulario({ onCancelar, onSalvar, salvando, rotulo }: Props) {
  return (
    <div className="flex items-center justify-end gap-2 border-t px-6 py-4">
      <Button type="button" variant="ghost" onClick={onCancelar} disabled={salvando}>
        Cancelar
      </Button>
      <Button type="button" onClick={onSalvar} variant="brand" disabled={salvando}>
        {salvando ? (
          <>
            <BusyMark className="mr-2 h-4 w-4" /> Salvando...
          </>
        ) : (
          rotulo
        )}
      </Button>
    </div>
  );
}
