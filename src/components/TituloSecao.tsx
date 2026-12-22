import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Título de um grupo de campos dentro de formulário ou janela (Pilar Design System, seção 4).
 * Caixa normal, um degrau acima do rótulo do campo. Não é `Label`: não rotula um campo.
 */
export function TituloSecao({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("flex items-center gap-1.5 text-sm font-medium text-ink", className)} {...props} />;
}
