import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CloudRain, ExternalLink, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { estadoTarefaCronograma, SENSIVEL_CLIMA_OPCOES } from "@/lib/obras";
import type { ObraTarefa } from "@/pages/obras/hooks/useObraTarefas";
import { EtiquetasCell, ResponsavelCell } from "@/pages/meu-trabalho/components/CelulasLista";
import { ESTADO_FILL, ESTADO_LABEL, NIVEL_COR } from "./estado";
import { NomeEditavel, gridDe, recuo } from "./CronogramaListaPartes";
import type { ComExcluir, ListaProps } from "./CronogramaLista";

const SEM_CLIMA = "__nenhum__";

/** Linha de tarefa da lista do cronograma da obra. */
export function TarefaLinha({
  tarefa,
  profundidade,
  canEdit,
  acoes,
  pessoas,
  servicos,
  caminho,
  onExcluir,
  financeiro,
}: ListaProps & ComExcluir & { tarefa: ObraTarefa; profundidade: number }) {
  const navigate = useNavigate();
  const [editando, setEditando] = useState(false);
  const concluida = tarefa.status === "concluida";
  const estado = estadoTarefaCronograma(tarefa);
  const responsaveis = tarefa.responsaveis
    .map((r) => r.pessoa)
    .filter((p): p is { id: string; nome: string } => !!p)
    .map((p) => ({ ...p, avatarUrl: pessoas.find((x) => x.id === p.id)?.avatarUrl ?? null }));

  const salvarInicio = (v: string) => {
    if (v && tarefa.prazo && v > tarefa.prazo) {
      toast.error("O início não pode ser depois do prazo");
      return;
    }
    acoes.atualizarTarefa({ id: tarefa.id, data_inicio: v || null });
  };
  const salvarPrazo = (v: string) => {
    if (v && tarefa.data_inicio && v < tarefa.data_inicio) {
      toast.error("O prazo não pode ser antes do início");
      return;
    }
    acoes.atualizarTarefa({ id: tarefa.id, prazo: v || null });
  };

  return (
    <div
      className={cn(gridDe(!!financeiro), "group flex min-h-10 items-center gap-2 border-b border-l-4 px-3 py-1")}
      style={{ borderLeftColor: NIVEL_COR.tarefa }}
      data-testid={`tarefa-${tarefa.id}`}
    >
      <div
        className="flex min-w-0 flex-1 items-center gap-2"
        style={{ paddingLeft: recuo(profundidade, canEdit ? 28 : 4) }}
      >
        <Checkbox
          checked={concluida}
          disabled={!canEdit}
          onCheckedChange={(v) =>
            acoes.atualizarTarefa({ id: tarefa.id, status: v === true ? "concluida" : "a_fazer" })
          }
          aria-label={concluida ? `Reabrir ${tarefa.titulo}` : `Concluir ${tarefa.titulo}`}
        />
        {editando ? (
          <NomeEditavel
            valor={tarefa.titulo}
            onSalvar={(titulo) => {
              setEditando(false);
              if (titulo !== tarefa.titulo) acoes.atualizarTarefa({ id: tarefa.id, titulo });
            }}
            onCancelar={() => setEditando(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => canEdit && setEditando(true)}
            className={cn(
              "min-w-0 truncate text-left text-[13px]",
              concluida ? "text-muted-foreground line-through" : "text-ink",
              canEdit && "hover:underline"
            )}
            title={canEdit ? "Clique para renomear" : tarefa.titulo}
          >
            {tarefa.titulo}
          </button>
        )}
        {tarefa.sensivel_clima && (
          <CloudRain className="h-3.5 w-3.5 shrink-0 text-info-mid" aria-label="Sensível ao clima" />
        )}
      </div>

      <div className="hidden min-w-0 md:block">
        <ResponsavelCell
          responsaveis={responsaveis}
          pessoas={pessoas}
          editavel={canEdit}
          onChange={(ids) => acoes.definirResponsaveis(tarefa.id, ids)}
        />
      </div>
      <div className="hidden min-w-0 md:block">
        <EtiquetasCell
          labels={tarefa.labels ?? []}
          editavel={canEdit}
          onChange={(labels) => acoes.atualizarTarefa({ id: tarefa.id, labels })}
        />
      </div>
      {financeiro && (
        <>
          <span className="hidden md:block" />
          <span className="hidden md:block" />
        </>
      )}
      <div className="hidden md:block">
        <DatePicker
          value={tarefa.data_inicio ?? ""}
          onChange={salvarInicio}
          placeholder="Início"
          disabled={!canEdit}
          maxDate={tarefa.prazo ?? undefined}
          className="h-7 w-full px-2 text-xs"
        />
      </div>
      <div className="w-[128px] shrink-0 md:w-auto">
        <DatePicker
          value={tarefa.prazo ?? ""}
          onChange={salvarPrazo}
          placeholder="Prazo"
          disabled={!canEdit}
          minDate={tarefa.data_inicio ?? undefined}
          className={cn("h-7 w-full px-2 text-xs", estado === "atrasada" && "font-medium text-negative-strong")}
        />
      </div>
      <div className="hidden min-w-0 items-center gap-1.5 md:flex">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", ESTADO_FILL[estado])} aria-hidden />
        <span className="truncate text-xs text-muted-foreground">{ESTADO_LABEL[estado]}</span>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label={`Ações de ${tarefa.titulo}`}>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => navigate(`/gestao/tarefas?tarefa=${tarefa.id}`)}>
            <ExternalLink className="mr-2 h-4 w-4" />
            Abrir na gestão de tarefas
          </DropdownMenuItem>
          {canEdit && (
            <>
              <DropdownMenuItem onClick={() => setEditando(true)}>
                <Pencil className="mr-2 h-4 w-4" />
                Renomear
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <CloudRain className="mr-2 h-4 w-4" />
                  Sensível ao clima
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={tarefa.sensivel_clima ?? SEM_CLIMA}
                    onValueChange={(v) =>
                      acoes.atualizarTarefa({ id: tarefa.id, sensivel_clima: v === SEM_CLIMA ? null : v })
                    }
                  >
                    <DropdownMenuRadioItem value={SEM_CLIMA}>Não sensível</DropdownMenuRadioItem>
                    {SENSIVEL_CLIMA_OPCOES.map((o) => (
                      <DropdownMenuRadioItem key={o.value} value={o.value}>
                        {o.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {servicos.length > 0 && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>Mover para serviço</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                    {servicos.map((s) => (
                      <DropdownMenuItem
                        key={s.id}
                        disabled={s.id === tarefa.obra_frente_id}
                        onClick={() => acoes.atualizarTarefa({ id: tarefa.id, obra_frente_id: s.id })}
                      >
                        {caminho(s.id)}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onExcluir({ tipo: "tarefa", tarefa })}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Excluir tarefa
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
