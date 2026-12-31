import { toast } from "sonner";
import { restaurar } from "@/lib/softDelete";
import { getSafeErrorMessage } from "@/lib/safeError";

/**
 * Aviso de exclusão com "Desfazer". Só para tabela com soft delete que a RLS deixa restaurar;
 * exclusão definitiva continua apenas com o ConfirmDialog.
 */
export function avisarExclusao(
  titulo: string,
  tabela: string,
  id: string,
  aoRestaurar: () => unknown,
  descricao?: string
) {
  toast.success(titulo, {
    description: descricao,
    duration: 8000,
    action: {
      label: "Desfazer",
      onClick: async () => {
        const erro = await restaurar(tabela, id);
        if (erro) {
          toast.error("Não foi possível desfazer", { description: getSafeErrorMessage(erro, "Tente de novo.") });
          return;
        }
        await aoRestaurar();
        toast.success("Exclusão desfeita");
      },
    },
  });
}
