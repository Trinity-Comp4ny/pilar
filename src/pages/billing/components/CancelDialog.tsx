import { ConfirmDialog } from "@/components/ConfirmDialog";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useSubscriptionManage } from "../hooks/useSubscriptionManage";
import type { MySubscription } from "../hooks/useMySubscription";
import { estaNoPrazoDeArrependimento } from "@/lib/cobranca";

interface CancelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: MySubscription;
}

export function CancelDialog({ open, onOpenChange, current }: CancelDialogProps) {
  const manage = useSubscriptionManage();

  const periodEnd = current.current_period_end
    ? new Date(current.current_period_end).toLocaleDateString("pt-BR")
    : null;
  // Arrependimento (SPEC 098): até 7 dias da primeira cobrança o valor volta
  // inteiro e o acesso termina na hora. Quem decide de fato é o servidor.
  const dentroDoArrependimento = estaNoPrazoDeArrependimento(current.current_period_start);

  const handleConfirm = () => {
    manage.mutate(
      { action: "cancel" },
      {
        onSuccess: (data) => {
          if (data.refunded) {
            toast.success("Assinatura cancelada e valor estornado", {
              description: "O prazo para o valor aparecer depende da forma de pagamento.",
            });
          } else {
            toast.success("Assinatura cancelada", {
              description: periodEnd
                ? `Acesso mantido até ${periodEnd}.`
                : "Acesso mantido até o fim do período atual.",
            });
          }
          onOpenChange(false);
        },
        onError: (err) => {
          toast.error("Não foi possível cancelar a assinatura", {
            description: getSafeErrorMessage(err, "Tente de novo em instantes."),
          });
        },
      }
    );
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      onConfirm={handleConfirm}
      title="Cancelar assinatura?"
      itemName={current.plan?.nome ? `Pilar ${current.plan.nome}` : undefined}
      description={
        <>
          A assinatura será encerrada. Nenhuma nova cobrança será gerada.
          {dentroDoArrependimento ? (
            <>
              {" "}
              Como a primeira cobrança foi há menos de 7 dias, o valor é <strong>estornado integralmente</strong> e o
              acesso termina agora.
            </>
          ) : (
            periodEnd && (
              <>
                {" "}
                A Pilar verifica se a primeira cobrança é elegível ao <strong>estorno integral</strong>. Se o estorno
                for confirmado, o acesso termina agora.
              </>
            )
          )}
        </>
      }
      confirmText="Cancelar assinatura"
      cancelText="Manter assinatura"
      loading={manage.isPending}
    />
  );
}
