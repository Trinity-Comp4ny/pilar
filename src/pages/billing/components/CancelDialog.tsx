import { AlertTriangle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useSubscriptionManage } from "../hooks/useSubscriptionManage";
import type { MySubscription } from "../hooks/useMySubscription";
import { estaNoPrazoDeArrependimento } from "@/lib/cobranca";

import { BusyMark } from "@/components/motion/BusyMark";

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
      },
    );
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-full bg-warning-soft flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-warning-mid" />
            </div>
            <AlertDialogTitle>Cancelar assinatura</AlertDialogTitle>
          </div>
          <AlertDialogDescription>
            A assinatura da Pilar {current.plan?.nome} será encerrada. Nenhuma nova cobrança será gerada.
            {dentroDoArrependimento ? (
              <>
                {" "}
                A Pilar verifica se a primeira cobrança é elegível ao <strong>estorno integral</strong>. Se o estorno
                for confirmado, o acesso termina agora.
              </>
            ) : (
              periodEnd && (
                <>
                  {" "}
                  O acesso continua até <strong>{periodEnd}</strong>, quando o período atual termina.
                </>
              )
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={manage.isPending}>Manter assinatura</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleConfirm();
            }}
            disabled={manage.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {manage.isPending ? (
              <>
                <BusyMark className="w-4 h-4 mr-2" /> Cancelando...
              </>
            ) : (
              "Cancelar assinatura"
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
