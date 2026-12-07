import { useState } from "react";
import { Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FeedbackDialog } from "@/components/FeedbackDialog";

/** Quando o agente não faz o que foi pedido: leva o pedido pronto para o feedback. */
export function SugerirRecurso({ pedido }: { pedido: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="mt-2 gap-1.5" onClick={() => setAberto(true)}>
        <Lightbulb className="h-3.5 w-3.5" /> Enviar sugestão
      </Button>
      <FeedbackDialog
        open={aberto}
        onOpenChange={setAberto}
        tipoInicial="sugestao"
        mensagemInicial={`Quero que o agente faça: ${pedido}`}
      />
    </>
  );
}
