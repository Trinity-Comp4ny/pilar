import { useEffect, useState } from "react";
import { PilarMark } from "@/components/motion/PilarMark";
import { AgenteIcone } from "./AgenteIcone";
import type { Etapa } from "./useChat";

/** Antes de o servidor contar o primeiro passo (e nos pedidos que não têm passos). */
const ESPERA = ["Entendendo o pedido", "Escolhendo quem responde", "Preparando a resposta"];
const TROCA_MS = 2600;

/** O que está acontecendo enquanto a resposta não chega: quem assumiu e o passo de agora. */
export function Pensando({ etapa }: { etapa: Etapa | null }) {
  const [i, setI] = useState(0);
  const parado = etapa !== null || i >= ESPERA.length - 1;
  useEffect(() => {
    if (parado) return;
    const t = setTimeout(() => setI((n) => n + 1), TROCA_MS);
    return () => clearTimeout(t);
  }, [i, parado]);

  const texto = etapa?.texto ?? ESPERA[i];
  return (
    <div role="status" aria-live="polite" className="chega flex items-center gap-3">
      {etapa?.agente ? (
        <span key={etapa.agente} className="agente-assume relative h-8 w-8 shrink-0">
          <AgenteIcone id={etapa.agente} className="agente-pulsa absolute inset-0 h-8 w-8" />
          <AgenteIcone id={etapa.agente} className="relative h-8 w-8" />
        </span>
      ) : (
        <span className="grid h-8 w-8 shrink-0 place-items-center text-ink">
          <PilarMark variant="build" weight={2.2} className="h-5 w-6" />
        </span>
      )}
      <span className="overflow-hidden py-0.5 text-[15px] text-ink-soft">
        <span key={texto} className="etapa-sobe block">
          <span className="etapa-brilha block">{texto}</span>
        </span>
      </span>
    </div>
  );
}
