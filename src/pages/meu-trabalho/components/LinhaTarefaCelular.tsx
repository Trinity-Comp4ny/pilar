import { Check, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SwipeRow } from "@/components/mobile/SwipeRow";
import { formatDiaMesCurto } from "@/lib/format";
import { PRIORIDADE_DOT_CLASS, PRIORIDADE_LABEL, corDaEtapa } from "@/lib/tarefas/status";
import { cn } from "@/lib/utils";
import type { Etapa } from "@/hooks/tarefas/useEtapas";
import type { ItemTrabalho } from "../useItensTrabalho";

type Props = {
  item: ItemTrabalho;
  /** Só quando os grupos não são as etapas. */
  etapa?: Etapa;
  podeAlterar: boolean;
  arrastavel: boolean;
  onAbrir: (item: ItemTrabalho) => void;
  onConcluir: (item: ItemTrabalho) => void;
  onExcluir: (item: ItemTrabalho) => void;
};

/**
 * Linha da lista de Tarefas no celular: cabe na largura da tela (a tabela rolava para o lado)
 * e desliza para concluir ou excluir. Os mesmos atalhos ficam no menu; o resto se edita ao abrir.
 */
export function LinhaTarefaCelular({ item, etapa, podeAlterar, arrastavel, onAbrir, onConcluir, onExcluir }: Props) {
  const concluida = item.status === "concluida";
  const podeConcluir = podeAlterar && !concluida;
  const prazo = item.prazo ? new Date(`${item.prazo}T00:00:00`) : null;
  const atrasada = !!prazo && !concluida && prazo < new Date(new Date().setHours(0, 0, 0, 0));
  const contexto = item.obraCaminho ?? item.projetoNome;
  const responsaveis = item.responsaveis.map((r) => r.nome).join(", ");

  return (
    <SwipeRow
      className="border-b last:border-b-0"
      segurarArrasta={arrastavel}
      acaoEsquerda={podeConcluir ? { tipo: "concluir", onAcionar: () => onConcluir(item) } : undefined}
      acaoDireita={podeAlterar ? { tipo: "excluir", onAcionar: () => onExcluir(item) } : undefined}
    >
      <div onClick={() => onAbrir(item)} className="flex min-h-[56px] cursor-pointer items-center gap-2 py-2 pl-4 pr-2">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="truncate text-sm text-foreground">{item.titulo}</p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            {prazo && !Number.isNaN(prazo.getTime()) && (
              <span className={cn("shrink-0", atrasada && "font-semibold text-danger-strong")}>
                {formatDiaMesCurto(prazo)}
              </span>
            )}
            <span className="flex shrink-0 items-center gap-1">
              <span className={cn("h-2 w-2 rounded-full", PRIORIDADE_DOT_CLASS[item.prioridade])} />
              {PRIORIDADE_LABEL[item.prioridade]}
            </span>
            {etapa && (
              <span className="flex shrink-0 items-center gap-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: corDaEtapa(etapa.cor ?? null, etapa.bucket ?? null) }}
                />
                {etapa.nome}
              </span>
            )}
            {item.tipo === "disciplina" && <span className="shrink-0">Disciplina</span>}
            <span className="truncate">{[responsaveis, contexto].filter(Boolean).join(" · ")}</span>
          </p>
        </div>
        {item.tipo === "tarefa" && (
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Ações da tarefa">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onAbrir(item)}>
                  <Pencil className="mr-2 h-4 w-4" /> Editar
                </DropdownMenuItem>
                {podeConcluir && (
                  <DropdownMenuItem onClick={() => onConcluir(item)}>
                    <Check className="mr-2 h-4 w-4" /> Concluir
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onExcluir(item)}>
                  <Trash2 className="mr-2 h-4 w-4" /> Excluir
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </SwipeRow>
  );
}
