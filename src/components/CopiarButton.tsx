import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CopiarButtonProps extends Omit<ButtonProps, "onClick" | "children"> {
  /** O que vai para a área de transferência. */
  texto: string;
  /** Rótulo do botão ("Copiar link"); some no modo só-ícone. */
  rotulo?: string;
  /** Só o ícone (com `rotulo` como aria-label). */
  somenteIcone?: boolean;
}

/**
 * Botão de copiar com retorno no próprio botão: o ícone vira um check verde por ~2s.
 * Substitui o toast "copiado" (Design System: feedback no lugar do clique, sem toast).
 */
export function CopiarButton({
  texto,
  rotulo = "Copiar",
  somenteIcone = false,
  className,
  variant = "outline",
  size = "sm",
  ...props
}: CopiarButtonProps) {
  const [copiado, setCopiado] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      return;
    }
    setCopiado(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiado(false), 2000);
  };

  const Icone = copiado ? Check : Copy;
  return (
    <Button
      type="button"
      variant={variant}
      size={somenteIcone ? "icon" : size}
      className={cn("rounded-full", somenteIcone && "h-8 w-8", className)}
      aria-label={somenteIcone ? (copiado ? "Copiado" : rotulo) : undefined}
      onClick={() => void copiar()}
      {...props}
    >
      <Icone
        key={String(copiado)}
        className={cn(
          "h-3.5 w-3.5 animate-in zoom-in-50 duration-200",
          !somenteIcone && "mr-1.5",
          copiado && "text-positive-strong"
        )}
        aria-hidden
      />
      {!somenteIcone && <span aria-live="polite">{copiado ? "Copiado" : rotulo}</span>}
    </Button>
  );
}
