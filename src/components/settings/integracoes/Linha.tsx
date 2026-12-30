import type { LucideIcon } from "lucide-react";
import { MoreHorizontal } from "lucide-react";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { StatusTone } from "@/lib/status";

type Props = {
  icone: LucideIcon;
  /** Marca do serviço (arquivo oficial em assets/marcas). Sem ela, vai o ícone. */
  logo?: string;
  nome: string;
  tom: StatusTone;
  estado: string;
  /** Toque na linha: abre os detalhes. */
  onAbrir?: () => void;
  acao?: React.ReactNode;
  menu?: { rotulo: string; onSelecionar: () => void }[];
};

/** Uma integração por linha: estado à vista, o resto nos três pontinhos. */
export function Linha({ icone: Icone, logo, nome, tom, estado, onAbrir, acao, menu }: Props) {
  const texto = (
    <>
      <span className="block text-sm font-medium text-ink">{nome}</span>
      <PontoStatus tom={tom} className="max-w-full">
        {estado}
      </PontoStatus>
    </>
  );
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-paper-alt">
        {logo ? (
          <img src={logo} alt="" className="h-5 w-5 object-contain" />
        ) : (
          <Icone className="h-4 w-4 text-ink-soft" aria-hidden />
        )}
      </span>
      {onAbrir ? (
        <button type="button" onClick={onAbrir} className="min-h-11 min-w-0 flex-1 text-left">
          {texto}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{texto}</div>
      )}
      {acao}
      {menu && menu.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Opções de ${nome}`}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {menu.map((item) => (
              <DropdownMenuItem key={item.rotulo} onSelect={item.onSelecionar}>
                {item.rotulo}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}
