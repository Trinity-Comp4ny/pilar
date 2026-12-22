import { useEffect, type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { analytics } from "@/lib/analytics";
import { EmptyStateIllustration } from "@/components/EmptyStateIllustration";

interface EmptyStateProps {
  icon?: LucideIcon;
  /** `brand`: círculo verde da marca com ícone preto (primeira ação, ex.: "+"). Padrão `muted`. */
  iconTone?: "muted" | "brand";
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
    variant?: "default" | "outline" | "secondary" | "brand";
  };
  children?: ReactNode;
  className?: string;
  /** Uma linha de texto centralizada, para lista ou card vazio (sem ícone, título em destaque nem ação). */
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  iconTone = "muted",
  title,
  description,
  action,
  children,
  className = "",
  compact = false,
}: EmptyStateProps) {
  useEffect(() => {
    if (!compact) analytics.track("estado_vazio_visto", { rotulo: title });
  }, [compact, title]);

  if (compact) {
    return (
      <p className={`py-6 text-center text-sm text-muted-foreground ${className}`} role="status">
        {title}
      </p>
    );
  }
  return (
    <div className={`flex flex-col items-center justify-center text-center py-12 px-6 ${className}`} role="status">
      {Icon && <EmptyStateIllustration icon={Icon} tone={iconTone} />}
      <h3 className="text-base font-semibold text-foreground mb-1">{title}</h3>
      {description && <p className="text-sm text-muted-foreground max-w-md mb-4">{description}</p>}
      {action && (
        // Ação de vazio é ação primária: verde da marca por padrão, como o botão do cabeçalho.
        // Antes era preta (`default`) em metade das telas e verde na outra (auditoria, 2026-11).
        <Button onClick={action.onClick} variant={action.variant ?? "brand"} size="sm">
          {action.label}
        </Button>
      )}
      {children}
    </div>
  );
}
