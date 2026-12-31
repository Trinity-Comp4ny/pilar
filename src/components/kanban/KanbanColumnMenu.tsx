import { ChevronLeft, ChevronRight, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type KanbanColumnActions = {
  primeira: boolean;
  ultima: boolean;
  onEditar: () => void;
  onMover: (dir: -1 | 1) => void;
  /** Ausente quando a coluna não pode sair (ex.: âncora de status). */
  onExcluir?: () => void;
};

/** Menu da coluna, o mesmo no computador e no celular. */
export function KanbanColumnMenu({ primeira, ultima, onEditar, onMover, onExcluir }: KanbanColumnActions) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" aria-label="Ações da coluna">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEditar}>
          <Pencil className="mr-2 h-4 w-4" /> Editar
        </DropdownMenuItem>
        <DropdownMenuItem disabled={primeira} onClick={() => onMover(-1)}>
          <ChevronLeft className="mr-2 h-4 w-4" /> Mover para esquerda
        </DropdownMenuItem>
        <DropdownMenuItem disabled={ultima} onClick={() => onMover(1)}>
          <ChevronRight className="mr-2 h-4 w-4" /> Mover para direita
        </DropdownMenuItem>
        {onExcluir && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onExcluir}>
              <Trash2 className="mr-2 h-4 w-4" /> Excluir coluna
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
