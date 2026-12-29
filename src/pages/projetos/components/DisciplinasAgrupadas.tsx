import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ChevronDown, FolderOpen } from "lucide-react";
import { useAcoesDeConfirmacao } from "@/pages/projetos/components/useAcoesDeConfirmacao";
import { EvidenciaArquivo, UltimaConfirmacao } from "@/pages/projetos/components/EvidenciaDisciplina";
import { RowActions } from "@/components/data/RowActions";
import { Recolhivel } from "@/components/motion/Recolhivel";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { Evidencia } from "@/hooks/useConfirmacoes";
import { cn } from "@/lib/utils";
import { DisciplinaStatusBadge } from "@/pages/projetos/components/DisciplinaStatusBadge";
import {
  estaConcluida,
  type AgrupamentoDisciplina,
  type GrupoDisciplinas,
  type LinhaDisciplina,
} from "@/pages/projetos/lib/agruparDisciplinas";
import { formatDateShort, getDiscDeadlineStatus, getResponsaveisList } from "@/types/projetos";

function Prazo({ disciplina }: LinhaDisciplina) {
  const prazo = getDiscDeadlineStatus(disciplina);
  if (!disciplina.data_previsao) return <span className="text-muted-foreground">Sem prazo</span>;
  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        prazo?.status_data === "em_atraso" && "font-medium text-danger-strong",
        prazo?.status_data === "atencao" && "font-medium text-warning-strong"
      )}
    >
      {formatDateShort(disciplina.data_previsao)}
      {prazo?.status_data === "em_atraso" && prazo.days > 0 && ` · ${prazo.days}d`}
    </span>
  );
}

const nomesDe = (l: LinhaDisciplina) =>
  getResponsaveisList(l.disciplina)
    .map((r) => r.responsavel_nome)
    .filter(Boolean)
    .join(", ") || "Sem responsável";

interface Props {
  grupos: GrupoDisciplinas[];
  por: AgrupamentoDisciplina;
  evidencias: Map<string, Evidencia> | undefined;
  canEdit: boolean;
  abertos: Set<string>;
  onAlternar: (id: string) => void;
  /** Ações do grupo (renomear e excluir a disciplina, na visão por disciplina). */
  acoesDoGrupo?: (grupo: GrupoDisciplinas) => ReactNode;
}

/**
 * Um desenho só para as quatro visões (responsável, projeto, prazo e disciplina): grupos
 * recolhidos com o andamento à vista e, abertos, uma linha curta por disciplina (SPEC 177).
 * Evidência e confirmação só aparecem quando existem. Nada aqui conclui disciplina.
 */
export function DisciplinasAgrupadas({ grupos, por, evidencias, canEdit, abertos, onAlternar, acoesDoGrupo }: Props) {
  const navigate = useNavigate();
  const confirmacao = useAcoesDeConfirmacao();

  const linha = (l: LinhaDisciplina) => {
    const { id, disciplina } = l.disciplina;
    const concluida = estaConcluida(l.disciplina);
    const e = id ? evidencias?.get(id) : undefined;
    const projeto = (
      <Link
        to={`/projetos/${l.projeto.id}#disciplinas`}
        className="underline-offset-4 hover:text-foreground hover:underline"
      >
        {l.projeto.nome}
      </Link>
    );
    const comEvidencia = !concluida && !!e?.fonte;
    const comConfirmacao = !!(e?.pedido_id || e?.confirmado_em || e?.sem_confirmacao);
    return (
      <li
        key={`${l.projeto.id}-${id ?? disciplina}`}
        className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-x-3 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_2rem]"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{por === "disciplina" ? projeto : disciplina}</p>
          <p className="truncate text-xs text-muted-foreground">
            {por === "projeto" || por === "disciplina" ? nomesDe(l) : projeto}
            {por === "prazo" && ` · ${nomesDe(l)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-0.5 text-xs sm:contents">
          <span className="sm:text-sm">
            <Prazo {...l} />
          </span>
          <DisciplinaStatusBadge status={l.disciplina.status} />
        </div>
        <RowActions
          label={`${disciplina}, ${l.projeto.nome}`}
          actions={[
            ...(canEdit && id && !concluida
              ? confirmacao.acoes({ disciplinaId: id, disciplina, projeto: l.projeto.nome }, e)
              : []),
            {
              label: "Abrir arquivos do projeto",
              icon: FolderOpen,
              onClick: () => navigate(`/projetos/${l.projeto.id}#arquivos`),
            },
          ]}
        />
        {(comEvidencia || comConfirmacao) && (
          <div className="col-span-full mt-1 flex flex-wrap gap-x-6 gap-y-1">
            {comEvidencia && <EvidenciaArquivo e={e} />}
            {comConfirmacao && <UltimaConfirmacao e={e} />}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-2">
      {grupos.map((g) => {
        const aberto = abertos.has(g.id);
        const total = g.linhas.length;
        return (
          <Card key={g.id} role="region" aria-label={g.titulo} className="overflow-hidden">
            <div className="flex items-center">
              <button
                type="button"
                aria-expanded={aberto}
                onClick={() => onAlternar(g.id)}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/30"
              >
                <ChevronDown
                  className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", !aberto && "-rotate-90")}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">{g.titulo}</span>
                  <span className="block text-xs text-muted-foreground">
                    {g.concluidas} de {total} {total === 1 ? "concluída" : "concluídas"}
                  </span>
                </span>
                {g.atrasadas > 0 && (
                  <span className="flex shrink-0 items-center gap-1 rounded-tag bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger-strong">
                    <AlertTriangle className="h-3 w-3" />
                    {g.atrasadas} {g.atrasadas === 1 ? "atrasada" : "atrasadas"}
                  </span>
                )}
                {/* O texto "x de y concluídas" já diz isso ao leitor de tela. */}
                <Progress
                  aria-hidden
                  value={(g.concluidas / total) * 100}
                  className="hidden h-1.5 w-32 shrink-0 sm:block"
                  indicatorClassName="bg-brand"
                />
              </button>
              {acoesDoGrupo && <div className="pr-3">{acoesDoGrupo(g)}</div>}
            </div>
            <Recolhivel aberto={aberto} className="border-t">
              <ul className="divide-y">{g.linhas.map(linha)}</ul>
            </Recolhivel>
          </Card>
        );
      })}
      {confirmacao.dialogo}
    </div>
  );
}
