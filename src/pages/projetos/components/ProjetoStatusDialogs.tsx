import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PROJECT_STATUS_CONFIG } from "@/constants";
import { formatDate } from "@/lib/format";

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
  onConfirm: () => void;
}

// Confirmação de reabertura de projeto concluído (remove a data de conclusão).
export function ReopenProjetoDialog({ pending, onOpenChange, onConfirm }: ReopenProjetoDialogProps) {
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
              em <strong>{formatDate(pending.dataFinal)}</strong>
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
