import { Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Ícone de copiar que vira um check desenhado a traço (ADR 0069). Os dois ficam
 * empilhados no mesmo espaço: nada muda de tamanho quando o estado troca.
 */
export function IconeCopiar({ copiado, className }: { copiado: boolean; className?: string }) {
  return (
    <span aria-hidden="true" data-copiado={copiado} className={cn("icone-copiar h-4 w-4", className)}>
      <Copy className="icone-copiar__folhas" />
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="icone-copiar__check"
      >
        <path d="M4 12.5 9.5 18 20 6.5" pathLength={1} />
      </svg>
    </span>
  );
}
