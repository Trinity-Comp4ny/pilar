import { useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { filterTriggerClass } from "./filterStyles";

interface FilterTriggerProps {
  active: boolean;
  label: string;
  accessibleName?: string;
  onClear?: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * Gatilho com limpeza independente. Dois botões irmãos evitam controles
 * interativos aninhados e deixam Enter/Espaço a cargo do botão nativo.
 * Mantém a régua e a cor de estado da ADR 0059.
 */
export function FilterTrigger({
  active,
  label,
  accessibleName,
  onClear,
  className,
  children,
}: FilterTriggerProps) {
  const canClear = active && !!onClear;
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="relative shrink-0">
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          aria-label={accessibleName ?? label}
          className={filterTriggerClass(active, cn(canClear && "pr-9", className))}
        >
          {children}
        </Button>
      </PopoverTrigger>
      {canClear && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Limpar filtro ${label}`}
          onClick={() => {
            onClear?.();
            triggerRef.current?.focus();
          }}
          className="absolute right-0.5 top-1/2 -translate-y-1/2 rounded-full hover:bg-brand/20"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </Button>
      )}
    </div>
  );
}
