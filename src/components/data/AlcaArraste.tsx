import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Alça de arraste das listas ordenáveis: segurar e levar (mouse ou dedo), ou espaço e setas.
 * É um div, não um button: o hello-pangea não começa arraste em elemento interativo.
 */
export function AlcaArraste({
  alca,
  rotulo,
  className,
  children,
}: {
  alca: DraggableProvidedDragHandleProps | null;
  rotulo: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      {...alca}
      data-no-ptr
      aria-label={rotulo}
      className={cn(
        "flex shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground select-none hover:bg-muted active:cursor-grabbing",
        className
      )}
    >
      <GripVertical className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {children}
    </div>
  );
}
