import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PROJECT_STATUS_CONFIG } from "@/constants";

const statusConfig = PROJECT_STATUS_CONFIG;

type PendingReopen = {
  projetoId: string;
  newStatus: string;
  projetoNome: string;
  dataFinal?: string;
} | null;

interface ReopenProjetoDialogProps {
  pending: PendingReopen;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

// Confirmação de reabertura de projeto concluído (remove a data de conclusão).
export function ReopenProjetoDialog({ pending, onOpenChange, onCancel, onConfirm }: ReopenProjetoDialogProps) {
  // onCancel é redundante com onOpenChange(false): o chamador (Projetos.tsx)
  // limpa o pending nos dois. ConfirmDialog só expõe onOpenChange, que já
  // cobre o cancelamento — por isso onCancel não é mais usado aqui.
  void onCancel;
  const novoStatusLabel = pending
    ? (statusConfig[pending.newStatus as keyof typeof statusConfig]?.label ?? pending.newStatus)
    : "";
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={onOpenChange}
      onConfirm={onConfirm}
      title="Reabrir projeto concluído?"
      description={
        <>
          <strong>{pending?.projetoNome}</strong> está marcado como concluído
          {pending?.dataFinal && (
            <>
              {" "}
              em <strong>{new Date(pending.dataFinal + "T00:00:00").toLocaleDateString("pt-BR")}</strong>
            </>
          )}
          . Movê-lo para <strong>{novoStatusLabel}</strong> vai <strong>remover a data de conclusão</strong>.
        </>
      }
      variant="default"
      confirmText="Reabrir e remover data"
    />
  );
}
