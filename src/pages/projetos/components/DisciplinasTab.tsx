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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Layers, CalendarDays, FolderKanban, User } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { type Projeto, getDiscDeadlineStatus } from "@/types/projetos";

import { Esqueleto } from "@/components/motion/Esqueleto";
import { DisciplinaGrupoAcoes } from "@/pages/projetos/components/DisciplinaGrupoAcoes";
import type { CatalogoLinha } from "@/pages/projetos/lib/disciplinaEmLote";

const STATUS_OPCOES = [
  { value: "todos", label: "Todos os status" },
  { value: "Não Iniciado", label: "Aguardando" },
  { value: "Em Andamento", label: "Em andamento" },
  { value: "Concluído", label: "Concluída" },
  { value: "Pendente", label: "Pendente" },
];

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

type Visao = AgrupamentoDisciplina;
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
  const [abertos, setAbertos] = useState<Set<string>>(new Set());

  const linhas = useMemo(
    () => projetos.flatMap((projeto) => projeto.disciplinas.map((disciplina) => ({ projeto, disciplina }))),
    [projetos]
  );

  const linhasVisiveis = useMemo(() => {
    const busca = searchTerm.toLowerCase();
    return linhas.filter(
      ({ projeto, disciplina: d }) =>
        (projetoFilter === "todos" || projeto.id === projetoFilter) &&
        (statusFilter === "todos" || (d.status || "Não Iniciado") === statusFilter) &&
        noRecorte(d, recorte, d.id ? evidencias.data?.get(d.id) : undefined) &&
        d.disciplina.toLowerCase().includes(busca)
    );
  }, [linhas, searchTerm, statusFilter, projetoFilter, recorte, evidencias.data]);

  const grupos = useMemo(() => agruparDisciplinas(linhasVisiveis, viewMode), [linhasVisiveis, viewMode]);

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
      progressoPct: allDiscs.length > 0 ? Math.round((concluidas / allDiscs.length) * 100) : 0,
    };
  }, [projetos]);

  const alternar = (id: string) => {
    setAbertos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const projetosUnicos = useMemo(() => {
    return projetos.filter((p) => p.disciplinas.length > 0).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [projetos]);

  if (isLoading) {
    return <Esqueleto forma="detalhe" linhas={6} label="Carregando as disciplinas" />;
  }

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
        <Button
          variant="ghost"
          size="sm"
          className="text-xs"
          onClick={() => setAbertos(new Set(abertos.size > 0 ? [] : grupos.map((g) => g.id)))}
        >
          {abertos.size > 0 ? "Recolher" : "Expandir"} tudo
        </Button>
        <ViewSwitcher
          options={VISAO_OPCOES}
          value={viewMode}
          onChange={(v) => {
            setViewMode(v);
            setAbertos(new Set());
          }}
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
      {linhasVisiveis.length === 0 ? (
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
      ) : (
        <DisciplinasAgrupadas
          grupos={grupos}
          por={viewMode}
          evidencias={evidencias.data}
          canEdit={canEdit}
          abertos={abertos}
          onAlternar={alternar}
          acoesDoGrupo={
            viewMode === "disciplina" && canEdit && onChanged
              ? (g) => (
                  <DisciplinaGrupoAcoes
                    nome={g.titulo}
                    projetos={projetosTodos}
                    catalogo={catalogo}
                    onChanged={onChanged}
                  />
                )
              : undefined
          }
        />
      )}
    </div>
  );
}
