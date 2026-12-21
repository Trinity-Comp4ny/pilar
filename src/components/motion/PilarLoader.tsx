import { useEffect, useState } from "react";
import { PilarMark } from "./PilarMark";

/** Espera curta não anima: o loader só aparece depois disso. */
export const LOADER_DELAY_MS = 300;

interface PilarLoaderProps {
  /** Largura da marca em px. */
  size?: number;
  /** Atraso antes de aparecer; 0 mostra na hora (véu). */
  delay?: number;
}

/**
 * A coluna sendo erguida (ADR 0069): o traço verde percorre capitel, ábaco e caneluras
 * sobre a marca apagada. CSS puro, sem quadro pintado por JavaScript. Decorativo: quem
 * anuncia a espera é o `role="status"` de quem usa. Reserva o espaço desde o primeiro
 * render, então a tela não pula quando ele aparece.
 */
export function PilarLoader({ size = 40, delay = LOADER_DELAY_MS }: PilarLoaderProps) {
  const [visible, setVisible] = useState(delay <= 0);

  useEffect(() => {
    if (delay <= 0) return;
    const id = window.setTimeout(() => setVisible(true), delay);
    return () => window.clearTimeout(id);
  }, [delay]);

  const weight = size < 32 ? 2.2 : 1.7;
  return (
    <span
      aria-hidden="true"
      data-testid="pilar-loader"
      data-visible={visible}
      className="pilar-loader"
      style={{ width: size, height: Math.round(size * 0.85) }}
    >
      {visible && (
        <>
          <PilarMark weight={weight} className="pilar-loader__base" />
          <PilarMark variant="build" weight={weight} className="pilar-loader__traco" />
        </>
      )}
    </span>
  );
}
