import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PreferenciasCategorias } from "@/pages/notificacoes/PreferenciasCategorias";

interface PreferenciasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Preferências de notificação por categoria (spec 029, Fase 4), aberto pelo
 * sino. A mesma grade mora no painel Notificações de Configurações, junto com
 * a ativação da notificação do sistema neste aparelho.
 */
export function PreferenciasDialog({ open, onOpenChange }: PreferenciasDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Preferências de notificação</DialogTitle>
          <DialogDescription>
            Escolha o que aparece no sino, o que chega por e-mail e o que aparece no seu aparelho. Vale só para
            você.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2">
          <PreferenciasCategorias />
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Por e-mail, alerta urgente sai em minutos se você não viu no app. O resto vai num resumo toda segunda-feira.
          No aparelho, o aviso chega na hora, se a notificação do sistema estiver ativa em Configurações.
        </p>
      </DialogContent>
    </Dialog>
  );
}
