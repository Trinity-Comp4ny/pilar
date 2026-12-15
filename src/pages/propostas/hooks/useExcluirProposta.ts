import { toast } from "sonner";
import { useDeleteProposta, useRestoreProposta } from "@/hooks/usePropostas";

/** Exclusão com desfazer, igual na lista e na página. */
export function useExcluirProposta() {
  const excluir = useDeleteProposta();
  const restaurar = useRestoreProposta();

  return (id: string, titulo: string, depois: () => void) =>
    excluir.mutate(id, {
      onSuccess: () => {
        toast.success("Proposta removida", {
          description: `"${titulo}" saiu da lista.`,
          action: {
            label: "Desfazer",
            onClick: () =>
              restaurar.mutate(id, {
                onSuccess: () => toast.success("Proposta restaurada"),
                onError: () => toast.error("Erro ao restaurar"),
              }),
          },
        });
        depois();
      },
      onError: () => toast.error("Erro ao remover"),
    });
}
