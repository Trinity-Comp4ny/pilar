import { useState, useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { IconeCopiar } from "@/components/motion/IconeCopiar";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/format";

import { BusyMark } from "@/components/motion/BusyMark";

interface PixPaymentProps {
  encodedImage: string;
  payload: string;
  expirationDate: string;
  value: number;
  isPolling: boolean;
  /** Pix Automático: o pagamento deste QR também autoriza os débitos dos meses seguintes. */
  recorrente?: boolean;
}

function useCountdown(expirationDate: string) {
  const getSecondsLeft = () => Math.max(0, Math.floor((new Date(expirationDate).getTime() - Date.now()) / 1000));
  const [secondsLeft, setSecondsLeft] = useState(getSecondsLeft);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setInterval(() => {
      const s = getSecondsLeft();
      setSecondsLeft(s);
      if (s <= 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [expirationDate]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  return { secondsLeft, display: `${mm}:${ss}` };
}

export function PixPayment({
  encodedImage,
  payload,
  expirationDate,
  value,
  isPolling,
  recorrente = false,
}: PixPaymentProps) {
  const [copied, setCopied] = useState(false);
  const { secondsLeft, display } = useCountdown(expirationDate);
  const expired = secondsLeft <= 0;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      toast.success("Código PIX copiado");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  if (expired) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-warning-soft">
          <AlertTriangle className="w-7 h-7 text-warning-mid" />
        </div>
        <h2 className="text-xl font-medium text-ink">PIX expirado</h2>
        <p className="text-sm text-ink-muted max-w-xs">
          O QR Code expirou após 30 minutos. Volte à página inicial e gere um novo pagamento.
        </p>
        <Button variant="outline" onClick={() => window.location.reload()} className="mt-2">
          Tentar novamente
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="text-center">
        <h2 className="text-3xl font-medium tracking-tight text-ink">
          {recorrente ? "Autorize o Pix Automático" : "Pague com PIX"}
        </h2>
        <p className="text-sm text-ink-muted mt-1">Abra o app do banco, escolha Pix e leia o código.</p>
        <p className="text-sm text-ink-muted mt-1">Valor: {formatCurrency(value)}</p>
        {recorrente && (
          <p className="text-sm text-ink-muted mt-1">
            Ao pagar, você autoriza o débito mensal no app do banco. Você pode cancelar quando quiser.
          </p>
        )}
      </header>

      <div className="bg-white border border-border rounded-2xl p-6 flex flex-col items-center">
        <img
          src={`data:image/png;base64,${encodedImage}`}
          alt="QR Code PIX"
          className="w-56 h-56 rounded-lg"
          style={{ opacity: secondsLeft < 120 ? 0.6 : 1 }}
        />
        <div
          className={`mt-4 flex items-center gap-1.5 text-sm font-mono font-semibold ${secondsLeft < 120 ? "text-danger-mid" : "text-ink-muted"}`}
        >
          {secondsLeft < 120 && <AlertTriangle className="w-4 h-4" />}
          {display}
        </div>
      </div>

      <div className="space-y-3">
        {/* min-w-0 e truncate: o código Pix é longo e não pode esticar o diálogo da compra de tokens. */}
        <p className="min-w-0 truncate rounded-control border border-border bg-muted px-5 py-3 font-mono text-xs text-ink-soft">
          {payload}
        </p>
        <Button type="button" variant="brand" onClick={handleCopy} className="h-12 w-full font-semibold">
          <IconeCopiar copiado={copied} className="mr-2" />
          Copiar código
        </Button>
      </div>

      <div className="rounded-2xl border border-border bg-paper p-4 text-center">
        <p className="flex items-center justify-center gap-2 text-sm font-medium text-ink">
          {isPolling ? (
            <>
              <BusyMark className="w-4 h-4" /> Aguardando pagamento...
            </>
          ) : (
            <span>Verificando pagamento...</span>
          )}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Esta tela muda sozinha quando o Pix cair. Pode deixar aberta.
        </p>
      </div>
    </div>
  );
}
