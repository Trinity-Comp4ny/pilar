import { useId, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from "lucide-react";
import { RowActions } from "@/components/data/RowActions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { duracaoEfetiva, responsaveisEfetivos } from "@/lib/fluxoCascata";
import { cn } from "@/lib/utils";
import { DisciplinaResponsaveis } from "@/pages/projetos/components/DisciplinaResponsaveis";
import { TarefasEditor } from "@/pages/projetos/components/TarefasEditor";
import type { FluxoChecklistItemTemplate, FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";
import type { OpcaoDepoisDe } from "./colunas";

/** Colunas da linha no computador. No celular os campos empilham, cada um com seu rótulo. */
export const GRADE_DO_FLUXO = "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_6.5rem_minmax(0,1.1fr)_2.25rem] lg:gap-3";

interface Props {
  disciplina: FluxoDisciplinaTemplate;
  dependencia: { opcoes: OpcaoDepoisDe[]; atual: number };
  pessoas: { id: string; nome: string }[];
  primeira: boolean;
  ultima: boolean;
  onDepoisDe: (valor: number) => void;
  onDuracao: (texto: string) => void;
  onResponsaveis: (ids: string[], externa: boolean) => void;
  onTarefas: (tarefas: FluxoChecklistItemTemplate[]) => void;
  onMover: (passo: -1 | 1) => void;
  onTirar: () => void;
}

/** Uma disciplina do fluxo, editada na própria linha. As tarefas abrem embaixo. */
export function LinhaDoFluxo({
  disciplina: d,
  dependencia,
  pessoas,
  primeira,
  ultima,
  onDepoisDe,
  onDuracao,
  onResponsaveis,
  onTarefas,
  onMover,
  onTirar,
}: Props) {
  const id = useId();
  const [aberta, setAberta] = useState(false);
  const tarefas = d.checklist_padrao ?? [];
  // Tarefa com dias ou responsável manda na disciplina: o campo da linha vira resultado.
  const duracaoDasTarefas = tarefas.some((t) => (t.duracao_dias_uteis ?? 0) > 0);
  const pessoasDasTarefas = tarefas.some((t) => (t.responsaveis_ids ?? []).length > 0);
  const rotulo = "text-xs text-muted-foreground lg:sr-only";

  return (
    <li className="py-3">
      <div className={cn("grid grid-cols-2 items-center gap-x-3 gap-y-2 px-1", GRADE_DO_FLUXO)}>
        <div className="order-1 min-w-0">
          <p className="text-sm font-medium lg:truncate" title={d.nome}>
            {d.nome}
          </p>
          <Button
            variant="ghost"
            size="xs"
            className="-ml-2 text-muted-foreground"
            aria-expanded={aberta}
            aria-controls={`${id}tarefas`}
            aria-label={`Tarefas de ${d.nome}`}
            onClick={() => setAberta((v) => !v)}
          >
            {tarefas.length === 0 ? "Tarefas" : tarefas.length === 1 ? "1 tarefa" : `${tarefas.length} tarefas`}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", aberta && "rotate-180")} aria-hidden />
          </Button>
        </div>
        <div className="order-3 col-span-2 min-w-0 space-y-1 lg:order-2 lg:col-span-1">
          <span className={rotulo}>Depois de</span>
          <Select value={String(dependencia.atual)} onValueChange={(v) => onDepoisDe(Number(v))}>
            <SelectTrigger className="h-9 text-left" aria-label={`${d.nome} começa depois de`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {dependencia.opcoes.map((o) => (
                <SelectItem key={o.valor} value={String(o.valor)}>
                  {o.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="order-4 space-y-1 lg:order-3">
          <label htmlFor={`${id}dias`} className={rotulo}>
            Dias úteis<span className="sr-only"> de {d.nome}</span>
          </label>
          <div className="relative">
            <Input
              id={`${id}dias`}
              type="number"
              min={1}
              inputMode="numeric"
              disabled={duracaoDasTarefas}
              title={duracaoDasTarefas ? "Soma dos dias das tarefas" : undefined}
              value={(duracaoDasTarefas ? duracaoEfetiva(d) : d.duracao_dias_uteis) ?? ""}
              onChange={(e) => onDuracao(e.target.value)}
              className="h-9 pr-11 tabular-nums"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground"
            >
              dias
            </span>
          </div>
        </div>
        <div className="order-5 min-w-0 space-y-1 lg:order-4">
          <span className={rotulo}>Quem faz</span>
          <DisciplinaResponsaveis
            value={pessoasDasTarefas ? responsaveisEfetivos(d).ids : (d.responsaveis_ids ?? [])}
            pessoas={pessoas}
            terceirizada={d.tipo_execucao === "terceirizada"}
            disabledPeople={pessoasDasTarefas}
            onChange={onResponsaveis}
          />
        </div>
        <div className="order-2 lg:order-5">
          <RowActions
            label={d.nome}
            actions={[
              { label: "Antecipar a etapa", icon: ArrowUp, disabled: primeira, onClick: () => onMover(-1) },
              { label: "Adiar a etapa", icon: ArrowDown, disabled: ultima, onClick: () => onMover(1) },
              { label: "Tirar do fluxo", icon: Trash2, destructive: true, onClick: onTirar },
            ]}
          />
        </div>
      </div>
      {aberta && (
        <div id={`${id}tarefas`} className="mt-2 rounded-lg bg-muted/40 p-3">
          <p className="pb-2 text-xs text-muted-foreground">
            Dias e responsáveis das tarefas somam na disciplina. Deixe em branco para usar os da linha.
          </p>
          <TarefasEditor value={tarefas} onChange={onTarefas} pessoas={pessoas} />
        </div>
      )}
    </li>
  );
}
