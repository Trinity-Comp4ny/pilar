import { useState } from "react";
import { Download } from "lucide-react";
import { IconeCopiar } from "@/components/motion/IconeCopiar";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/format";

import { BusyMark } from "@/components/motion/BusyMark";

interface BoletoPaymentProps {
  bankSlipUrl: string | null;
  identificationField: string | null;
  value: number;
  isPolling: boolean;
}

export function BoletoPayment({ bankSlipUrl, identificationField, value, isPolling }: BoletoPaymentProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!identificationField) return;
    try {
      await navigator.clipboard.writeText(identificationField.replace(/\s/g, ""));
      setCopied(true);
      toast.success("Linha digitável copiada");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  return (
    <div className="space-y-6">
      <header className="text-center">
        <h2 className="text-3xl font-medium tracking-tight text-ink">Boleto gerado</h2>
        <p className="text-sm text-ink-muted mt-1">Valor: {formatCurrency(value)}</p>
      </header>

      {identificationField && (
        <div>
          <p className="text-xs text-ink-muted mb-2">Linha digitável:</p>
          <div className="flex gap-2">
            <div className="flex-1 px-3 py-3 bg-muted border border-border rounded-lg text-xs font-mono text-ink-soft break-all">
              {identificationField}
            </div>
            <Button type="button" variant="outline" onClick={handleCopy} className="shrink-0">
              <IconeCopiar copiado={copied} />
            </Button>
          </div>
        </div>
      )}

      {bankSlipUrl && (
        <a
          href={bankSlipUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full h-12 rounded-control bg-ink-soft text-white flex items-center justify-center gap-2 text-sm font-medium hover:bg-black transition-colors"
        >
          <Download className="w-4 h-4" /> Baixar PDF do boleto
        </a>
      )}

      <p className="text-xs text-ink-muted bg-warning-soft border border-warning-mid-border rounded-lg p-3">
        Após o pagamento, o banco leva de 1 a 3 dias úteis pra processar. Assim que cair, enviamos email com o link de
        acesso à Pilar.
      </p>

      <div className="flex items-center justify-center gap-2 text-sm text-ink-muted pt-2">
        {isPolling && (
          <>
            <BusyMark className="w-4 h-4" /> Aguardando pagamento...
          </>
        )}
      </div>
    </div>
  );
}
