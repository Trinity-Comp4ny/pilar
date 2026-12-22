import type { ReactElement } from "react";
import type { LucideIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface OpcaoDaAcao {
  label: string;
  descricao?: string;
  icon: LucideIcon;
  onClick: () => void;
}

/** Botão de criar com mais de um caminho: a pergunta "como?" mora no menu do botão, nunca num modal. */
export function MenuDaAcao({
  opcoes,
  children,
  aberto,
  onAberto,
}: {
  opcoes: OpcaoDaAcao[];
  children: ReactElement;
  /** Controle de fora (atalho N). Sem ele, o menu abre só pelo botão. */
  aberto?: boolean;
  onAberto?: (aberto: boolean) => void;
}) {
  return (
    <DropdownMenu open={aberto} onOpenChange={onAberto}>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {opcoes.map(({ label, descricao, icon: Icon, onClick }) => (
          <DropdownMenuItem key={label} onSelect={onClick} className="items-start gap-2.5 py-2.5">
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{label}</span>
              {descricao && <span className="block text-xs text-muted-foreground">{descricao}</span>}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
