import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Ícone de tela vazia com relevo de argila e flutuação leve (R20). Feito em CSS,
 * sem imagem. Para quem pede menos movimento no sistema, fica parado.
 */
export function EmptyStateIllustration({ icon: Icon, tone }: { icon: LucideIcon; tone: "muted" | "brand" }) {
  const marca = tone === "brand";
  return (
    <div
      className={cn(
        "mb-4 animate-clay-float rounded-[22px] p-4 shadow-clay motion-reduce:animate-none",
        marca ? "bg-brand" : "bg-muted"
      )}
    >
      <Icon
        className={cn("h-8 w-8", marca ? "text-ink" : "text-muted-foreground")}
        strokeWidth={marca ? 2.2 : undefined}
        aria-hidden="true"
      />
    </div>
  );
}
