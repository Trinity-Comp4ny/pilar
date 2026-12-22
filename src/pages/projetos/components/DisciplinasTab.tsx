import { rotuloStatusDisciplina } from "@/lib/disciplinaStatus";
import { createPortal } from "react-dom";
import { FilterSelect } from "@/components/filters/FilterBar";
import { useState, useMemo } from "react";
import { useEvidencias } from "@/hooks/useConfirmacoes";
import { DisciplinasAgrupadas } from "./DisciplinasAgrupadas";
import {
  agruparDisciplinas,
  noRecorte,
  type AgrupamentoDisciplina,
  type RecorteDisciplina,
} from "@/pages/projetos/lib/agruparDisciplinas";
import { DisciplinasKPIs } from "./DisciplinasKPIs";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Search,
  Layers,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  FolderKanban,
  User,
} from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { type DisciplinaResponsavel, type Projeto, getDiscDeadlineStatus } from "@/types/projetos";
import { cn } from "@/lib/utils";

import { Esqueleto } from "@/components/motion/Esqueleto";
import { DisciplinaProjetoLinha } from "@/pages/projetos/components/DisciplinaProjetoLinha";
import { DisciplinaGrupoAcoes } from "@/pages/projetos/components/DisciplinaGrupoAcoes";
import type { CatalogoLinha } from "@/pages/projetos/lib/disciplinaEmLote";
import { Recolhivel } from "@/components/motion/Recolhivel";

const STATUS_OPCOES = [
  { value: "todos", label: "Todos os status" },
  { value: "Não Iniciado", label: "Aguardando" },
  { value: "Em Andamento", label: "Em andamento" },
  { value: "Concluído", label: "Concluída" },
  { value: "Pendente", label: "Pendente" },
];

interface DisciplinaAgrupada {
  nome: string;
  projetos: {
    projeto: Projeto;
    disciplina: DisciplinaResponsavel;
  }[];
  totalConcluido: number;
  totalEmAndamento: number;
  totalPendente: number;
  totalNaoIniciado: number;
  progresso: number;
}

/** Mini stacked bar showing status distribution */
function StatusDistributionBar({ grupo }: { grupo: DisciplinaAgrupada }) {
  const total = grupo.projetos.length;
  if (total === 0) return null;

  const segments = [
    { count: grupo.totalConcluido, color: "bg-brand", label: rotuloStatusDisciplina("Concluído") },
    { count: grupo.totalEmAndamento, color: "bg-status-progress", label: rotuloStatusDisciplina("Em Andamento") },
    { count: grupo.totalPendente, color: "bg-status-planning", label: "Pendente" },
    { count: grupo.totalNaoIniciado, color: "bg-gray-300", label: rotuloStatusDisciplina("Não Iniciado") },
  ].filter((s) => s.count > 0);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex h-2 w-28 rounded-full overflow-hidden bg-muted cursor-default">
          {segments.map((seg) => (
            <div
              key={seg.label}
              className={cn("h-full transition-all", seg.color)}
              style={{ width: `${(seg.count / total) * 100}%` }}
            />
          ))}
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center gap-2">
            <span className={cn("h-2 w-2 rounded-full", seg.color)} />
            {seg.label}: {seg.count}
          </div>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

interface DisciplinasTabProps {
  projetos: Projeto[];
  /** Todos os projetos, sem filtro da tela (renomear e excluir valem para todos). */
  projetosTodos?: Projeto[];
  catalogo?: CatalogoLinha[];
  canEdit?: boolean;
  onChanged?: () => void;
  isLoading?: boolean;
  /** Onde pôr os filtros (barra da página). Sem isto, ficam numa linha acima da lista. */
  toolbarSlot?: HTMLElement | null;
}

type Visao = AgrupamentoDisciplina | "disciplina";
const VISAO_OPCOES: ViewOption<Visao>[] = [
  { value: "responsavel", label: "Responsável", icon: User },
  { value: "projeto", label: "Projeto", icon: FolderKanban },
  { value: "prazo", label: "Prazo", icon: CalendarDays },
  { value: "disciplina", label: "Disciplina", icon: Layers },
];

const RECORTES: { value: RecorteDisciplina; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "atrasadas", label: "Atrasadas" },
  { value: "arquivo_novo", label: "Com arquivo novo" },
  { value: "sem_confirmacao", label: "Sem confirmação" },
];

export function DisciplinasTab({
  projetos,
  projetosTodos = projetos,
  catalogo = [],
  canEdit = false,
  onChanged,
  isLoading,
  toolbarSlot,
}: DisciplinasTabProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const [projetoFilter, setProjetoFilter] = useState<string>("todos");
  const [viewMode, setViewMode] = useState<Visao>("responsavel");
  const [recorte, setRecorte] = useState<RecorteDisciplina>("todas");
  const evidencias = useEvidencias();
  const [expandedDisciplinas, setExpandedDisciplinas] = useState<Set<string>>(new Set());

  const disciplinasAgrupadas = useMemo((): DisciplinaAgrupada[] => {
    const map = new Map<string, DisciplinaAgrupada>();

    for (const projeto of projetos) {
      for (const disc of projeto.disciplinas) {
        const nome = disc.disciplina;
        if (!map.has(nome)) {
          map.set(nome, {
            nome,
            projetos: [],
            totalConcluido: 0,
            totalEmAndamento: 0,
            totalPendente: 0,
            totalNaoIniciado: 0,
            progresso: 0,
          });
        }
        const grupo = map.get(nome)!;
        grupo.projetos.push({ projeto, disciplina: disc });

        const status = disc.status || "Não Iniciado";
        if (status === "Concluído") grupo.totalConcluido++;
        else if (status === "Em Andamento") grupo.totalEmAndamento++;
        else if (status === "Pendente") grupo.totalPendente++;
        else grupo.totalNaoIniciado++;
      }
    }

    for (const grupo of map.values()) {
      const total = grupo.projetos.length;
      grupo.progresso = total > 0 ? Math.round((grupo.totalConcluido / total) * 100) : 0;
    }

    return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [projetos]);

  const filtered = useMemo(() => {
    return disciplinasAgrupadas
      .map((grupo) => {
        let projetosFiltrados = grupo.projetos;

        if (projetoFilter !== "todos") {
          projetosFiltrados = projetosFiltrados.filter((p) => p.projeto.id === projetoFilter);
        }

        if (statusFilter !== "todos") {
          projetosFiltrados = projetosFiltrados.filter((p) => (p.disciplina.status || "Não Iniciado") === statusFilter);
        }

        projetosFiltrados = projetosFiltrados.filter(({ disciplina: d }) =>
          noRecorte(d, recorte, d.id ? evidencias.data?.get(d.id) : undefined)
        );

        if (projetosFiltrados.length === 0) return null;

        const totalConcluido = projetosFiltrados.filter((p) => p.disciplina.status === "Concluído").length;
        const totalEmAndamento = projetosFiltrados.filter((p) => p.disciplina.status === "Em Andamento").length;
        const totalPendente = projetosFiltrados.filter((p) => p.disciplina.status === "Pendente").length;
        const totalNaoIniciado = projetosFiltrados.filter(
          (p) => (p.disciplina.status || "Não Iniciado") === "Não Iniciado"
        ).length;
        const total = projetosFiltrados.length;

        return {
          ...grupo,
          projetos: projetosFiltrados,
          totalConcluido,
          totalEmAndamento,
          totalPendente,
          totalNaoIniciado,
          progresso: total > 0 ? Math.round((totalConcluido / total) * 100) : 0,
        };
      })
      .filter((g): g is DisciplinaAgrupada => {
        if (!g) return false;
        if (!searchTerm) return true;
        return g.nome.toLowerCase().includes(searchTerm.toLowerCase());
      });
  }, [disciplinasAgrupadas, searchTerm, statusFilter, projetoFilter, recorte, evidencias.data]);

  const metrics = useMemo(() => {
    const allDiscs = projetos.flatMap((p) => p.disciplinas);
    const concluidas = allDiscs.filter((d) => d.status === "Concluído").length;
    const emAndamento = allDiscs.filter((d) => d.status === "Em Andamento").length;
    const statuses = allDiscs.map((d) => getDiscDeadlineStatus(d));
    const atrasadas = statuses.filter((s) => s?.status_data === "em_atraso").length;
    const emAtencao = statuses.filter((s) => s?.status_data === "atencao").length;
    return {
      total: allDiscs.length,
      concluidas,
      emAndamento,
      atrasadas,
      emAtencao,
      disciplinasUnicas: disciplinasAgrupadas.length,
      progressoPct: allDiscs.length > 0 ? Math.round((concluidas / allDiscs.length) * 100) : 0,
    };
  }, [projetos, disciplinasAgrupadas]);

  const toggleExpanded = (nome: string) => {
    setExpandedDisciplinas((prev) => {
      const next = new Set(prev);
      if (next.has(nome)) next.delete(nome);
      else next.add(nome);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedDisciplinas(new Set(filtered.map((g) => g.nome)));
  };

  const collapseAll = () => {
    setExpandedDisciplinas(new Set());
  };

  const projetosUnicos = useMemo(() => {
    return projetos.filter((p) => p.disciplinas.length > 0).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [projetos]);

  if (isLoading) {
    return <Esqueleto forma="detalhe" linhas={6} label="Carregando as disciplinas" />;
  }

  const linhasVisiveis = filtered.flatMap((g) => g.projetos);
  const filtrando = !!searchTerm || statusFilter !== "todos" || projetoFilter !== "todos" || recorte !== "todas";

  const filtros = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-[180px] shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar disciplina..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="h-9 rounded-md pl-9"
        />
      </div>

      <FilterSelect
        label="Status"
        value={statusFilter}
        emptyValue="todos"
        onChange={setStatusFilter}
        options={STATUS_OPCOES}
      />
      <FilterSelect
        label="Projeto"
        value={projetoFilter}
        emptyValue="todos"
        onChange={setProjetoFilter}
        options={[
          { value: "todos", label: "Todos os projetos" },
          ...projetosUnicos.map((p) => ({ value: p.id, label: p.nome })),
        ]}
      />

      <FilterSelect
        label="Atenção"
        value={recorte}
        emptyValue="todas"
        onChange={(v) => setRecorte(v as RecorteDisciplina)}
        options={RECORTES}
      />

      <div className="flex items-center gap-1">
        {viewMode === "disciplina" && (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs"
            onClick={expandedDisciplinas.size > 0 ? collapseAll : expandAll}
          >
            {expandedDisciplinas.size > 0 ? "Recolher" : "Expandir"} tudo
          </Button>
        )}
        <ViewSwitcher
          options={VISAO_OPCOES}
          value={viewMode}
          onChange={setViewMode}
          ariaLabel="Agrupar disciplinas por"
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <DisciplinasKPIs metrics={metrics} />

      {/* Filtros: na barra da página quando há onde pôr (auditoria de espaço, 2026-11). */}
      {toolbarSlot ? createPortal(filtros, toolbarSlot) : filtros}

      {/* Conteúdo */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Nenhuma disciplina encontrada"
          description={
            filtrando
              ? "Ajuste ou limpe os filtros para ver as disciplinas."
              : "As disciplinas dos projetos aparecem aqui conforme forem definidas."
          }
          action={
            filtrando
              ? {
                  label: "Limpar filtros",
                  variant: "outline",
                  onClick: () => {
                    setSearchTerm("");
                    setStatusFilter("todos");
                    setProjetoFilter("todos");
                    setRecorte("todas");
                  },
                }
              : undefined
          }
        />
      ) : viewMode === "disciplina" ? (
        <div className="space-y-3">
          {filtered.map((grupo) => {
            const isExpanded = expandedDisciplinas.has(grupo.nome);
            const hasAtrasadas = grupo.projetos.some(({ disciplina }) => {
              const s = getDiscDeadlineStatus(disciplina);
              return s?.status_data === "em_atraso";
            });

            return (
              <Card key={grupo.nome} className={cn("overflow-hidden transition-all", isExpanded && "shadow-sm")}>
                {/* Group header */}
                <div className="flex items-center">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left p-4 hover:bg-muted/30 transition-colors"
                    onClick={() => toggleExpanded(grupo.nome)}
                  >
                    <div className="flex items-center gap-3">
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 text-muted-foreground shrink-0 transition-transform",
                          !isExpanded && "-rotate-90"
                        )}
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-sm">{grupo.nome}</h3>
                          <Badge variant="secondary" className="text-xs font-normal">
                            {grupo.projetos.length} projeto
                            {grupo.projetos.length !== 1 ? "s" : ""}
                          </Badge>
                          {hasAtrasadas && (
                            <span className="text-xs px-2 py-0.5 rounded-tag font-semibold bg-danger-soft text-danger-strong flex items-center gap-1">
                              <AlertTriangle size={10} /> Atraso
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 mt-2">
                          <div className="flex-1 max-w-[200px]">
                            <Progress value={grupo.progresso} className="h-1.5" indicatorClassName="bg-brand" />
                          </div>
                          <span className="text-xs font-medium text-muted-foreground">
                            {grupo.totalConcluido} de {grupo.projetos.length} concluída
                            {grupo.totalConcluido !== 1 ? "s" : ""} ({grupo.progresso}%)
                          </span>
                        </div>
                      </div>

                      {/* Status distribution bar + counts */}
                      <div className="hidden sm:flex items-center gap-3 shrink-0">
                        <StatusDistributionBar grupo={grupo} />
                        <div className="flex items-center gap-1.5">
                          {grupo.totalConcluido > 0 && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="flex items-center gap-0.5 text-xs text-positive-strong bg-positive/10 rounded-tag px-2 py-0.5">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {grupo.totalConcluido}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>Concluídas</TooltipContent>
                            </Tooltip>
                          )}
                          {grupo.totalEmAndamento > 0 && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="flex items-center gap-0.5 text-xs text-info-strong bg-info-soft rounded-tag px-2 py-0.5">
                                  <Clock className="h-3 w-3" />
                                  {grupo.totalEmAndamento}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>Em andamento</TooltipContent>
                            </Tooltip>
                          )}
                          {grupo.totalPendente > 0 && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="flex items-center gap-0.5 text-xs text-warning-strong bg-warning-soft rounded-tag px-2 py-0.5">
                                  <AlertTriangle className="h-3 w-3" />
                                  {grupo.totalPendente}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>Pendentes</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                  {canEdit && onChanged && (
                    <div className="pr-3">
                      <DisciplinaGrupoAcoes
                        nome={grupo.nome}
                        projetos={projetosTodos}
                        catalogo={catalogo}
                        onChanged={onChanged}
                      />
                    </div>
                  )}
                </div>

                {/* Expanded: uma linha por projeto, com cabeçalho de colunas para não misturar os dois status */}
                <Recolhivel aberto={isExpanded} className="border-t bg-muted/10">
                  <div className="hidden sm:grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.3fr)] gap-4 px-4 py-2 pl-11 text-xs font-semibold text-muted-foreground">
                    <span>Projeto</span>
                    <span>Responsável</span>
                    <span>Prazo da disciplina</span>
                    <span>Status da disciplina</span>
                  </div>
                  <div className="divide-y border-t">
                    {grupo.projetos.map(({ projeto, disciplina }) => (
                      <DisciplinaProjetoLinha key={projeto.id} projeto={projeto} disciplina={disciplina} />
                    ))}
                  </div>
                </Recolhivel>
              </Card>
            );
          })}
        </div>
      ) : (
        <DisciplinasAgrupadas
          grupos={agruparDisciplinas(linhasVisiveis, viewMode)}
          por={viewMode}
          evidencias={evidencias.data}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}
