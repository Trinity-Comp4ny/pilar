import { useEffect, useMemo, useState } from "react";
import { LayoutGrid, List, Plus } from "lucide-react";
import { toast } from "sonner";
import { DragDropContext } from "@hello-pangea/dnd";
import { PageLayout } from "@/components/PageLayout";
import { PageHeader } from "@/components/PageHeader";
import { Can } from "@/components/Can";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/safeError";
import { usePermissions } from "@/hooks/usePermissions";
import { useAbrirCriacaoPelaUrl } from "@/hooks/useAbrirCriacaoPelaUrl";
import { useEvidencias } from "@/hooks/useConfirmacoes";
import { useMinhaPessoa } from "@/hooks/useMinhaPessoa";
import { PROJECT_PRIORITY_CONFIG, type ProjectPriority } from "@/constants";
import { type Projeto, getDeadlineStatus } from "@/types/projetos";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ProjetoFormDialog } from "@/pages/projetos/components/ProjetoFormDialog";
import { AcoesDeProjetos } from "@/pages/projetos/components/AcoesDeProjetos";
import { ImportarProjetosDialog } from "@/pages/projetos/components/ImportarProjetosDialog";
import { ManageDisciplinasDialog } from "@/pages/projetos/components/ManageDisciplinasDialog";
import { DisciplinasTab } from "@/pages/projetos/components/DisciplinasTab";
import { CronogramaProjetosTab } from "@/pages/projetos/components/CronogramaProjetosTab";
import {
  ProjetosFilterBar,
  EMPTY_FILTERS,
  type DeadlineFilter,
  type RecorteProjetos,
} from "@/pages/projetos/components/ProjetosFilterBar";
import { ProjetosKPIs, ProjetosKPIsResumo } from "@/pages/projetos/components/ProjetosKPIs";
import { CollapsibleKpiSection } from "@/components/CollapsibleKpiSection";
import { ProjetosEmptyState } from "@/pages/projetos/components/ProjetosEmptyState";
import { KanbanBoard } from "@/pages/projetos/components/KanbanBoard";
import { useAbrirCard, useAcomodar, useAdiantarDetalhe } from "@/components/motion/cardVoador";
import { ListaProjetos } from "@/pages/projetos/components/ListaProjetos";
import { MapaTab } from "@/pages/projetos/components/MapaTab";
import { ProjetosMobileList } from "@/pages/projetos/components/ProjetosMobileList";
import { KanbanSortControl } from "@/components/kanban/KanbanSortControl";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { FilterBar } from "@/components/filters/FilterBar";
import { ordenarKanban, type KanbanSortAccessors, type KanbanSortKey } from "@/lib/kanbanSort";
import { ReopenProjetoDialog } from "@/pages/projetos/components/ProjetoStatusDialogs";
import { useProjetosData } from "@/pages/projetos/hooks/useProjetosData";
import {
  projetoAtendeDisciplinas,
  recortarDisciplinas,
  type CriteriosDisciplina,
} from "@/pages/projetos/lib/filtroDisciplina";
import { projetoTemDisciplinaDaPessoa } from "@/pages/projetos/lib/ordemPrioridade";
import { pedeAtencao, resumirEvidencias, semFonteVinculada } from "@/pages/projetos/lib/situacaoProjeto";
import { useProjetosUrlState } from "@/pages/projetos/hooks/useProjetosUrlState";
import { useProjetoStatusMove } from "@/pages/projetos/hooks/useProjetoStatusMove";
import { PausarProjetoDialog } from "@/pages/projetos/components/PausarProjetoDialog";
import { RetomarProjetoDialog } from "@/pages/projetos/components/RetomarProjetoDialog";
import {
  CORES_ETAPA_PROJETO,
  corDaEtapaProjeto,
  useProjetoEtapas,
  useProjetoEtapaMutations,
  type ProjetoEtapa,
} from "@/pages/projetos/hooks/useProjetoEtapas";
import { EditColumnDialog, type ColunaEditavel } from "@/components/kanban/EditColumnDialog";
import { type ProjectStatus } from "@/constants";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useQueryClient } from "@tanstack/react-query";

const PROJETOS_SORT_ACESSORES: KanbanSortAccessors<Projeto> = {
  priority: (p) => PROJECT_PRIORITY_CONFIG[p.prioridade as ProjectPriority]?.sortWeight ?? 1,
  dueDate: (p) => p.data_previsao,
  value: (p) => p.valor_contrato,
  name: (p) => p.nome,
};

const VISAO_OPCOES: ViewOption<"quadro" | "lista">[] = [
  { value: "quadro", label: "Quadro", icon: LayoutGrid },
  { value: "lista", label: "Lista", icon: List },
];

const RECORTE_OPCOES: ViewOption<RecorteProjetos>[] = [
  { value: "todos", label: "Todos" },
  { value: "atencao", label: "Pedem atenção" },
  { value: "sem_confirmacao", label: "Sem confirmação" },
  { value: "sem_fonte", label: "Sem fonte" },
  { value: "meus", label: "Meus" },
];

const carregarDetalhe = () => import("@/pages/projetos/ProjetoDetail");

export default function ProjetosKanban() {
  const abrirCard = useAbrirCard();
  usePageTitle("Projetos");
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const canEdit = can("projetos", "create");
  const canViewMapa = can("mapa", "view");
  // Baixa o código do mapa (Leaflet) em segundo plano: ao abrir a aba ele já está pronto.
  useEffect(() => {
    if (canViewMapa) void import("@/pages/mapa/MapCanvas");
  }, [canViewMapa]);
  // Sem acesso a financeiro o valor do contrato vem mascarado: não oferece ordenar por ele.
  const sortKeys: KanbanSortKey[] = can("financeiro")
    ? ["priority", "dueDate", "value", "name", "created"]
    : ["priority", "dueDate", "name", "created"];
  // Disciplina é um nome: mudar o catálogo muda os projetos, então recarrega os dois.
  const refreshDisciplinas = () => {
    queryClient.invalidateQueries({ queryKey: ["disciplinas"] });
    queryClient.invalidateQueries({ queryKey: ["projetos"] });
  };

  const {
    templatesData,
    fluxosData,
    rentabilidadeMap,
    currentUser,
    projetos,
    loadingProjetos,
    projetosError,
    refetchProjetos,
    clientes,
    pessoas,
    disciplinas,
  } = useProjetosData();

  const { filters, setFilters, sort, setSort, collapsedColumns, toggleColumn, activeTab, viewMode, setViewMode } =
    useProjetosUrlState(canViewMapa);
  const isColecao = activeTab === "quadro" || activeTab === "lista";

  const { data: etapas = [], isLoading: loadingEtapas } = useProjetoEtapas();
  const etapaMut = useProjetoEtapaMutations();

  const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
  const [editingProjeto, setEditingProjeto] = useState<Projeto | null>(null);
  const [importando, setImportando] = useState(false);
  const [isDisciplinasOpen, setIsDisciplinasOpen] = useState(false);
  const [projetoToDelete, setProjetoToDelete] = useState<{ id: string; nome: string } | null>(null);
  const [editandoEtapa, setEditandoEtapa] = useState<ColunaEditavel | null>(null);
  const [aEtapaExcluir, setAEtapaExcluir] = useState<ProjetoEtapa | null>(null);

  const {
    pendingPausa,
    setPendingPausa,
    pendingRetomada,
    setPendingRetomada,
    pendingReopen,
    setPendingReopen,
    applyStatusMove,
    handleMoveStatus,
    moverParaEtapa,
    onDragEnd,
  } = useProjetoStatusMove(projetos, canEdit, etapas);

  useAdiantarDetalhe(carregarDetalhe);
  useAcomodar(!loadingProjetos && !loadingEtapas);

  const handleCardClick = (projeto: Projeto) => {
    abrirCard(`/projetos/${projeto.id}`, projeto.id, projeto.nome);
  };

  const handleEditClick = (projeto: Projeto) => {
    setEditingProjeto(projeto);
    setIsFormDialogOpen(true);
  };

  const handleNewProjeto = () => {
    setEditingProjeto(null);
    setIsFormDialogOpen(true);
  };

  // "Novo projeto" da busca rápida (⌘K) chega com ?new=1; o onboarding, com ?new=importar. Mesmo gate do botão.
  useAbrirCriacaoPelaUrl(canEdit, (valor) => (valor === "importar" ? setImportando(true) : handleNewProjeto()));

  const handleDelete = (id: string) => {
    const projeto = projetos.find((p) => p.id === id);
    setProjetoToDelete({ id, nome: projeto?.nome ?? "Projeto" });
  };

  // Arraste da barra no Cronograma grava início/previsão direto na tabela (RLS por empresa).
  const handleCronogramaProjetoDates = async (
    projetoId: string,
    updates: { data_inicio: string; data_previsao: string }
  ) => {
    const { error } = await supabase.from("projetos").update(updates).eq("id", projetoId);
    if (error) {
      toast.error("Não deu para atualizar as datas", {
        description: getSafeErrorMessage(error, "Tente novamente em instantes."),
      });
      throw error;
    }
    // Aguarda a releitura: a barra do Gantt só solta a posição nova quando os dados chegam.
    await queryClient.invalidateQueries({ queryKey: ["projetos"] });
  };

  const handleDeleteConfirm = async () => {
    if (!projetoToDelete) return;
    const id = projetoToDelete.id;
    const nome = projetoToDelete.nome;
    // Soft delete (deleted_at some das listagens), com "Desfazer" no toast — o delete é recuperável.
    // Via RPC: um UPDATE direto de deleted_at viola RLS, porque a policy de SELECT
    // esconde deletados e o Postgres re-checa a linha nova contra ela (42501).
    // Otimista: o card some na hora e volta se a exclusão falhar (a releitura segue em segundo plano).
    const anterior = queryClient.getQueryData<Projeto[]>(["projetos"]);
    queryClient.setQueryData<Projeto[]>(["projetos"], (atual) => atual?.filter((p) => p.id !== id));
    setProjetoToDelete(null);
    const { error } = await supabase.rpc("rpc_excluir_projeto", { p_id: id });
    if (error) queryClient.setQueryData<Projeto[]>(["projetos"], anterior);
    if (!error) {
      toast.success(`Projeto "${nome}" excluído`, {
        action: {
          label: "Desfazer",
          onClick: async () => {
            const { error: restoreError } = await supabase.rpc("rpc_restaurar_projeto", { p_id: id });
            if (restoreError) {
              toast.error("Não foi possível restaurar o projeto", {
                description: getSafeErrorMessage(restoreError, "Tente novamente em instantes."),
              });
            } else {
              toast.success("Projeto restaurado");
              queryClient.invalidateQueries({ queryKey: ["projetos"] });
            }
          },
        },
      });
      queryClient.invalidateQueries({ queryKey: ["projetos"] });
    } else {
      toast.error("Não foi possível excluir o projeto", {
        description: getSafeErrorMessage(error, "Tente novamente em instantes."),
      });
    }
    setProjetoToDelete(null);
  };

  // ---------- Filtros ----------
  const disciplinaNomesSelected = useMemo(() => {
    const map = new Map(disciplinas.map((d) => [d.id, d.nome.toLowerCase()]));
    return new Set(filters.disciplinaIds.map((id) => map.get(id)).filter(Boolean) as string[]);
  }, [disciplinas, filters.disciplinaIds]);

  const criteriosDisciplina = useMemo<CriteriosDisciplina>(
    () => ({
      prioridades: filters.prioridades,
      pessoaIds: filters.pessoaIds,
      disciplinaNomes: disciplinaNomesSelected,
    }),
    [filters.prioridades, filters.pessoaIds, disciplinaNomesSelected]
  );

  const { data: minhaPessoa } = useMinhaPessoa();
  const { data: evidencias } = useEvidencias();
  const resumos = useMemo(() => resumirEvidencias(evidencias), [evidencias]);
  // Quem não ligou nenhuma pasta não precisa de um recorte que traria todos os projetos.
  const usaFontes = useMemo(() => [...resumos.values()].some((r) => r.comFonte), [resumos]);

  const matchesFilters = (projeto: Projeto): boolean => {
    // O recorte só existe no quadro e na lista; Gantt, mapa e disciplinas têm os seus.
    if (isColecao && filters.recorte === "atencao" && !pedeAtencao(projeto, resumos.get(projeto.id))) return false;
    if (isColecao && filters.recorte === "sem_confirmacao" && !resumos.get(projeto.id)?.semConfirmacao) return false;
    if (isColecao && filters.recorte === "sem_fonte" && !semFonteVinculada(resumos.get(projeto.id))) return false;
    if (isColecao && filters.recorte === "meus") {
      if (!minhaPessoa || !projetoTemDisciplinaDaPessoa(projeto, minhaPessoa.id)) return false;
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      const haystack = `${projeto.nome} ${projeto.cliente_nome || ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (filters.clienteIds.length > 0 && !filters.clienteIds.includes(projeto.cliente_id)) {
      return false;
    }
    // Prioridade, pessoa e disciplina valem por disciplina, juntos (a prioridade
    // da disciplina manda; sem ela, vale a do projeto).
    if (!projetoAtendeDisciplinas(projeto, criteriosDisciplina)) return false;
    if (filters.deadlineStatus.length > 0) {
      const ds = getDeadlineStatus(projeto);
      const key = ds?.status_data;
      if (!key || !filters.deadlineStatus.includes(key as DeadlineFilter)) return false;
    }
    if (filters.dataInicio || filters.dataFim) {
      const val =
        filters.dataCampo === "inicio"
          ? projeto.data_inicio
          : filters.dataCampo === "final"
            ? projeto.data_final
            : projeto.data_previsao;
      // Não descarta projetos sem a data escolhida: só aplica o intervalo aos
      // que a possuem, evitando esconder projetos por falta de uma data.
      if (val) {
        if (filters.dataInicio && val < filters.dataInicio) return false;
        if (filters.dataFim && val > filters.dataFim) return false;
      }
    }
    return true;
  };

  const sortProjetos = (lista: Projeto[]): Projeto[] => ordenarKanban(lista, sort, PROJETOS_SORT_ACESSORES);

  const filteredProjetos = useMemo(
    () => projetos.filter(matchesFilters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projetos, filters, disciplinaNomesSelected, resumos, minhaPessoa, isColecao]
  );

  // No cronograma geral, busca, cliente e pessoa valem também para as obras (SPEC 190).
  const filtroObras = useMemo(
    () => ({
      busca: filters.search,
      clienteIds: filters.clienteIds,
      pessoaIds: filters.pessoaIds,
      soProjeto:
        filters.prioridades.length + filters.disciplinaIds.length + filters.deadlineStatus.length > 0 ||
        !!filters.dataInicio ||
        !!filters.dataFim,
    }),
    [filters]
  );

  // Na aba Disciplinas o filtro desce até a linha: só as disciplinas que atendem.
  const disciplinasFiltradas = useMemo(
    () => recortarDisciplinas(filteredProjetos, criteriosDisciplina),
    [filteredProjetos, criteriosDisciplina]
  );

  // Agrupa e ordena por etapa (coluna) uma única vez por render, em vez de rodar
  // filter().sort() para cada coluna. Projetos sem etapa correspondente caem em
  // `orfaos` (status legado sem coluna) para não sumirem da vista.
  const etapaIds = useMemo(() => new Set(etapas.map((e) => e.id)), [etapas]);
  const { projetosByEtapa, orfaos } = useMemo(() => {
    const groups: Record<string, Projeto[]> = {};
    const semColuna: Projeto[] = [];
    for (const p of filteredProjetos) {
      if (p.etapa_id && etapaIds.has(p.etapa_id)) (groups[p.etapa_id] ||= []).push(p);
      else semColuna.push(p);
    }
    const ordenados: Record<string, Projeto[]> = {};
    for (const key of Object.keys(groups)) ordenados[key] = sortProjetos(groups[key]);
    return { projetosByEtapa: ordenados, orfaos: sortProjetos(semColuna) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredProjetos, sort, etapaIds]);

  const getProjetosByEtapa = (etapaId: string) => projetosByEtapa[etapaId] || [];

  // Mobile agrupa pelos 6 status canônicos (o status deriva do bucket da etapa).
  const projetosByStatus = useMemo(() => {
    const groups: Record<string, Projeto[]> = {};
    for (const p of filteredProjetos) (groups[p.status] ||= []).push(p);
    for (const key of Object.keys(groups)) groups[key] = sortProjetos(groups[key]);
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredProjetos, sort]);
  const getProjetosByStatus = (status: string) => projetosByStatus[status] || [];

  // ---------- Colunas (etapas) personalizáveis ----------
  const criarEtapa = async (nome: string, cor: string, bucket: ProjectStatus): Promise<boolean> => {
    const limpo = nome.trim();
    if (!limpo) return false;
    const ordem = etapas.reduce((m, e) => Math.max(m, e.ordem), -1) + 1;
    try {
      await etapaMut.criar.mutateAsync({ nome: limpo, ordem, cor, bucket });
      return true;
    } catch {
      toast.error("Não deu para criar a coluna");
      return false;
    }
  };

  const salvarEtapa = async ({ id, nome, cor }: ColunaEditavel): Promise<boolean> => {
    try {
      await etapaMut.editar.mutateAsync({ id, nome, cor });
      return true;
    } catch {
      toast.error("Não deu para salvar a coluna");
      return false;
    }
  };

  const reordenarEtapa = async (id: string, dir: -1 | 1) => {
    const lista = [...etapas].sort((a, b) => a.ordem - b.ordem);
    const i = lista.findIndex((e) => e.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return;
    try {
      await etapaMut.reordenar.mutateAsync([
        { id: lista[i].id, ordem: lista[j].ordem },
        { id: lista[j].id, ordem: lista[i].ordem },
      ]);
    } catch {
      toast.error("Não deu para reordenar as colunas");
    }
  };

  // Excluir coluna: bloqueia se houver projeto dentro (o ON DELETE RESTRICT do
  // banco recusaria de qualquer forma; aqui damos a orientação antes).
  const pedirExcluirEtapa = (etapa: ProjetoEtapa) => {
    // Checa contra TODOS os projetos (não os filtrados): com um filtro ativo a
    // coluna pode parecer vazia mas ainda ter projetos, e o ON DELETE RESTRICT
    // do banco barraria com uma mensagem genérica.
    if (projetos.some((p) => p.etapa_id === etapa.id)) {
      toast.error("Mova os projetos desta coluna antes de excluí-la");
      return;
    }
    setAEtapaExcluir(etapa);
  };

  const confirmarExcluirEtapa = async () => {
    if (!aEtapaExcluir) return;
    try {
      await etapaMut.excluir.mutateAsync(aEtapaExcluir.id);
      toast.success("Coluna excluída");
    } catch {
      toast.error("Não deu para excluir a coluna");
    } finally {
      setAEtapaExcluir(null);
    }
  };

  const noProjetos = !loadingProjetos && !projetosError && projetos.length === 0;
  const noResults = !loadingProjetos && !projetosError && projetos.length > 0 && filteredProjetos.length === 0;

  const preencheAltura = activeTab === "quadro" || activeTab === "cronograma" || activeTab === "mapa";
  const [slotDaAba, setSlotDaAba] = useState<HTMLDivElement | null>(null);

  const toolbar = (
    <FilterBar
      end={
        isColecao ? (
          <KanbanSortControl sort={sort} onChange={setSort} keys={sortKeys} />
        ) : activeTab === "cronograma" || activeTab === "mapa" || activeTab === "disciplinas" ? (
          // Os controles do Gantt e do mapa (Meus, status, zoom, legenda) entram aqui, na mesma linha.
          <div ref={setSlotDaAba} className="flex items-center" />
        ) : undefined
      }
    >
      {isColecao && <ViewSwitcher options={VISAO_OPCOES} value={viewMode} onChange={setViewMode} iconOnlyOnMobile />}
      {isColecao && (
        <ViewSwitcher
          options={RECORTE_OPCOES.filter((o) => o.value !== "sem_fonte" || usaFontes)}
          value={filters.recorte}
          onChange={(recorte) => setFilters((f) => ({ ...f, recorte }))}
          ariaLabel="Quais projetos mostrar"
          className="max-md:order-last"
        />
      )}
      <ProjetosFilterBar
        pessoas={pessoas}
        clientes={clientes}
        disciplinas={disciplinas}
        filters={filters}
        onChange={setFilters}
        resultados={filteredProjetos.length}
      />
    </FilterBar>
  );

  return (
    <PageLayout
      toolbar={toolbar}
      // Quadro e Cronograma cabem na altura da tela e rolam por dentro (colunas, linhas do Gantt).
      className={preencheAltura ? "md:overflow-y-hidden" : undefined}
      containerClassName={cn("flex flex-col", preencheAltura && "md:h-full md:min-h-0")}
      density="compact"
      header={
        <PageHeader
          title="Projetos"
          search={{
            value: filters.search,
            onChange: (v) => setFilters((f) => ({ ...f, search: v })),
            placeholder: "Buscar projetos",
          }}
          primaryAction={{
            label: "Novo projeto",
            onClick: handleNewProjeto,
            icon: Plus,
            feature: "projetos",
            dataTour: "onb-novo-projeto",
          }}
        >
          <Can feature="projetos" action="edit">
            <AcoesDeProjetos
              onDisciplinas={() => setIsDisciplinasOpen(true)}
              onImportar={canEdit ? () => setImportando(true) : undefined}
            />
          </Can>
        </PageHeader>
      }
    >
      {/* KPIs (a navegação entre recortes vive na sidebar; só entram quando há dado
          pra mostrar). Visão, filtros e ordenação ficam na toolbar (SPEC 124). */}
      {isColecao && (
        <CollapsibleKpiSection
          storageKey="projetos"
          comecaRecolhida
          resumo={!loadingProjetos && projetos.length > 0 ? <ProjetosKPIsResumo projetos={projetos} /> : undefined}
        >
          {(loadingProjetos || projetos.length > 0) && (
            <ProjetosKPIs
              loading={loadingProjetos}
              projetos={projetos}
              onFilterAtraso={() => setFilters((f) => ({ ...f, deadlineStatus: ["em_atraso"] }))}
              onFilterProximos={() => {
                const today = new Date().toISOString().slice(0, 10);
                const in7 = new Date();
                in7.setDate(in7.getDate() + 7);
                setFilters((f) => ({
                  ...f,
                  dataInicio: today,
                  dataFim: in7.toISOString().slice(0, 10),
                }));
              }}
            />
          )}
        </CollapsibleKpiSection>
      )}

      {/* Erro de carregamento: estado distinto do empty, com opção de tentar de novo */}
      {projetosError && <ProjetosEmptyState variant="error" onRetry={() => refetchProjetos()} />}

      {/* Empty states globais */}
      {!projetosError && noProjetos && isColecao && (
        <ProjetosEmptyState
          variant="no-projetos"
          onCreate={canEdit ? handleNewProjeto : undefined}
          onImportar={canEdit ? () => setImportando(true) : undefined}
        />
      )}

      {projetosError ? null : isColecao && !noProjetos ? (
        noResults ? (
          <ProjetosEmptyState variant="no-results" onClearFilters={() => setFilters(EMPTY_FILTERS)} />
        ) : viewMode === "lista" ? (
          <div className="flex-1 min-h-0">
            <ListaProjetos
              projetos={filteredProjetos}
              etapas={etapas}
              canEdit={canEdit}
              margens={rentabilidadeMap}
              onCardClick={handleCardClick}
              onEditClick={handleEditClick}
              onDelete={handleDelete}
              onMoverEtapa={moverParaEtapa}
            />
          </div>
        ) : (
          <DragDropContext onDragEnd={onDragEnd}>
            <div className="flex-1 min-h-0">
              <KanbanBoard
                etapas={etapas}
                collapsedColumns={collapsedColumns}
                loadingProjetos={loadingProjetos}
                loadingEtapas={loadingEtapas}
                canEdit={canEdit}
                clientes={clientes}
                rentabilidadeMap={rentabilidadeMap}
                getProjetosByEtapa={getProjetosByEtapa}
                orfaos={orfaos}
                onToggleColumn={toggleColumn}
                onCriarEtapa={criarEtapa}
                criandoEtapa={etapaMut.criar.isPending}
                onEditarEtapa={(e) => setEditandoEtapa({ id: e.id, nome: e.nome, cor: corDaEtapaProjeto(e.cor) })}
                onReordenarEtapa={reordenarEtapa}
                onExcluirEtapa={pedirExcluirEtapa}
                onCardClick={handleCardClick}
                onEditClick={handleEditClick}
                onDelete={handleDelete}
                onQuickAddCreated={() => queryClient.invalidateQueries({ queryKey: ["projetos"] })}
              />

              <ProjetosMobileList
                canEdit={canEdit}
                rentabilidadeMap={rentabilidadeMap}
                getProjetosByStatus={getProjetosByStatus}
                onCardClick={handleCardClick}
                onEditClick={handleEditClick}
                onDelete={handleDelete}
                onMoveStatus={handleMoveStatus}
              />
            </div>
          </DragDropContext>
        )
      ) : activeTab === "disciplinas" ? (
        <div>
          <DisciplinasTab
            projetos={disciplinasFiltradas}
            projetosTodos={projetos}
            catalogo={disciplinas}
            canEdit={canEdit}
            onChanged={refreshDisciplinas}
            toolbarSlot={slotDaAba}
          />
        </div>
      ) : activeTab === "cronograma" ? (
        <div className="md:flex md:min-h-0 md:flex-1 md:flex-col">
          <CronogramaProjetosTab
            projetos={filteredProjetos}
            onDatesChange={canEdit ? handleCronogramaProjetoDates : undefined}
            canReorder={canEdit}
            toolbarSlot={slotDaAba}
            filtroObras={filtroObras}
          />
        </div>
      ) : activeTab === "mapa" ? (
        <MapaTab toolbarSlot={slotDaAba} />
      ) : null}

      <ProjetoFormDialog
        open={isFormDialogOpen}
        onOpenChange={setIsFormDialogOpen}
        editProjeto={editingProjeto}
        clientes={clientes}
        pessoas={pessoas}
        disciplinas={disciplinas}
        templatesData={templatesData}
        fluxosData={fluxosData}
        currentUser={currentUser}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["projetos"] })}
      />

      <ImportarProjetosDialog
        open={importando}
        onOpenChange={setImportando}
        existentes={projetos.map((p) => p.nome)}
        fluxos={fluxosData.map((f) => f.disciplinas)}
      />

      <ManageDisciplinasDialog
        open={isDisciplinasOpen}
        onOpenChange={setIsDisciplinasOpen}
        disciplinas={disciplinas}
        projetos={projetos}
        onDisciplinasChanged={refreshDisciplinas}
      />

      <PausarProjetoDialog
        projetoId={pendingPausa?.projetoId}
        projetoNome={pendingPausa?.projetoNome ?? ""}
        open={pendingPausa !== null}
        onOpenChange={(open) => !open && setPendingPausa(null)}
      />

      <RetomarProjetoDialog
        projetoId={pendingRetomada?.projetoId}
        dataPrevisao={pendingRetomada?.dataPrevisao}
        etapaDestinoId={pendingRetomada?.etapaId}
        open={pendingRetomada !== null}
        onOpenChange={(open) => !open && setPendingRetomada(null)}
      />

      <ReopenProjetoDialog
        pending={pendingReopen}
        onOpenChange={(open) => !open && setPendingReopen(null)}
        onConfirm={async () => {
          if (!pendingReopen) return;
          const { projetoId, newStatus, etapaId } = pendingReopen;
          setPendingReopen(null);
          await applyStatusMove(projetoId, newStatus, true, etapaId);
        }}
      />

      <ConfirmDialog
        open={!!projetoToDelete}
        onOpenChange={(open) => !open && setProjetoToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Excluir projeto"
        itemName={projetoToDelete?.nome}
        description="O projeto sai das listagens e o histórico é preservado. A exclusão é bloqueada se houver lançamentos financeiros vinculados."
        confirmText="Excluir"
        cancelText="Cancelar"
      />

      <EditColumnDialog
        coluna={editandoEtapa}
        onClose={() => setEditandoEtapa(null)}
        colors={CORES_ETAPA_PROJETO}
        onSave={salvarEtapa}
        isPending={etapaMut.editar.isPending}
        placeholder="Em revisão, Aguardando cliente, Aprovado..."
      />

      <ConfirmDialog
        open={!!aEtapaExcluir}
        onOpenChange={(open) => !open && setAEtapaExcluir(null)}
        onConfirm={confirmarExcluirEtapa}
        title="Excluir coluna"
        description="A coluna só pode ser excluída quando não tem projetos."
        itemName={aEtapaExcluir?.nome}
        confirmText="Excluir"
        cancelText="Cancelar"
        loading={etapaMut.excluir.isPending}
      />
    </PageLayout>
  );
}
