import { ProjetoIndicadoresOperacionais, type IndicadoresProjetoProps } from "./ProjetoIndicadoresOperacionais";
import { Button } from "@/components/ui/button";
import { useEvidencias } from "@/hooks/useConfirmacoes";
import { useApontamentos } from "../hooks/useApontamentos";
import { estaAberto } from "../lib/apontamentos";
import { useTarefas } from "@/hooks/tarefas/useTarefas";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateLocal } from "@/lib/businessDays";
import { ProjetoTarefasTab, type NovaTarefaProjeto } from "./ProjetoTarefasTab";
import { tarefaAtrasada } from "../lib/tarefaAtrasada";
import { atribuicaoDisciplina } from "../lib/atribuicaoDisciplina";
import { useIsMobile } from "@/hooks/use-mobile";
import { lazy, Suspense, useContext, useState, useEffect, useMemo, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  Layers,
  ListTodo,
  LayoutDashboard,
  DollarSign,
  ScrollText,
  Table as TableIcon,
  GanttChart,
  GitBranch,
  History,
  MessageSquare,
  MessageSquareWarning,
  FolderOpen,
  Send,
} from "lucide-react";
import { PageTabs } from "@/components/PageSlots";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { PainelProjeto } from "./PainelProjeto";
import { SectionTabs, type SectionTab } from "@/components/SectionTabs";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import {
  type Projeto,
  type DisciplinaResponsavel,
  type ProjetoDisciplinaDB,
  type DisciplinaComentario,
} from "@/types/projetos";
import { type LinkItem } from "@/components/LinksEditor";
import { useAuth } from "@/contexts/AuthContext";
import { CronogramaTab } from "./CronogramaTab";
import { PrevisaoInformada } from "./PrevisaoInformada";
import { PagamentosTab } from "./PagamentosTab";
import { AtualizacaoAoCliente } from "./AtualizacaoAoCliente";
import { EscopoTab } from "./EscopoTab";
import { DisciplinasTableView } from "./DisciplinasTableView";
import { DisciplinaDetailDialog } from "./DisciplinaDetailDialog";
import { FluxoPipeline } from "./FluxoPipeline";
import { ProjetoHistoricoTab } from "./ProjetoHistoricoTab";
import { useProjetoDisciplinaChecklistCounts } from "@/pages/projetos/hooks/useProjetoDisciplinaChecklist";
import { useProjetoDisciplinaRevisoesCounts } from "@/pages/projetos/hooks/useDisciplinaRevisoes";
import { useFluxosDisciplinas } from "@/hooks/useFluxosDisciplinas";
import { EmptyState } from "@/components/EmptyState";
import { AplicarFluxoDialog } from "./AplicarFluxoDialog";
import { ProjetoAtividadesPanel } from "./ProjetoAtividadesPanel";
import { ProjetoArquivosTab } from "./ProjetoArquivosTab";
import { SolicitacoesDoCliente } from "@/components/portal/SolicitacoesDoCliente";
import { Esqueleto } from "@/components/motion/Esqueleto";

const CoordenacaoTab = lazy(() => import("./coordenacao/CoordenacaoTab").then((m) => ({ default: m.CoordenacaoTab })));

// Os gráficos (recharts, ~430 KB) só descem quando a aba Visão geral abre.
const ProjetoVisaoGeralTab = lazy(() =>
  import("./ProjetoVisaoGeralTab").then((m) => ({ default: m.ProjetoVisaoGeralTab }))
);

interface ProjetoDetailTabsProps {
  projeto: Projeto;
  /** Progresso (0-100) e indicadores do projeto: só a aba Visão geral os mostra. */
  progresso: number;
  indicadores?: ReactNode;
  detalhes?: ReactNode;
  financeiro?: IndicadoresProjetoProps["financeiro"];
  canEdit: boolean;
  disciplinasLegacy: DisciplinaResponsavel[];
  dbDisciplinas: ProjetoDisciplinaDB[];
  disciplinasCatalog: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  getDbDisc: (idx: number) => ProjetoDisciplinaDB | undefined;
  applyDiscStatusChange: (
    idx: number,
    newStatus: string,
    justificativa?: string,
    dataFimRealOverride?: string
  ) => Promise<void>;
  handleRemoveDisc: (idx: number) => Promise<void>;
  handleAddDisc: (newDisc: { disciplina: string; responsavel_id: string }) => Promise<void>;
  handleSaveDiscChanges: (editingDiscLocal: ProjetoDisciplinaDB) => Promise<void>;
  handleAddResponsavel: (discIdx: number, responsavelId: string) => Promise<void>;
  handleRemoveResponsavel: (discIdx: number, respIdx: number) => Promise<void>;
}

// Hash "cronograma" mantido como alias retrocompat → abre Disciplinas com view Gantt
const TAB_ARQUIVOS: SectionTab = { id: "arquivos", label: "Arquivos", icon: FolderOpen };

const PROJETO_TABS: SectionTab[] = [
  { id: "visao-geral", label: "Visão geral", icon: LayoutDashboard },
  { id: "disciplinas", label: "Disciplinas", icon: Layers },
  { id: "coordenacao", label: "Coordenação", icon: MessageSquareWarning },
  { id: "tarefas", label: "Tarefas", icon: ListTodo },
  { id: "atividades", label: "Atividades", icon: MessageSquare },
  { id: "cliente", label: "Cliente", icon: Send },
  { id: "pagamentos", label: "Pagamentos", icon: DollarSign },
  { id: "escopo", label: "Escopo e aditivos", icon: ScrollText },
  { id: "historico", label: "Histórico", icon: History },
];

type DisciplinaView = "tabela" | "gantt" | "fluxo";

const DISCIPLINA_VISOES: ViewOption<DisciplinaView>[] = [
  { value: "tabela", label: "Tabela", icon: TableIcon },
  { value: "gantt", label: "Gantt", icon: GanttChart },
  { value: "fluxo", label: "Fluxo", icon: GitBranch },
];

export function ProjetoDetailTabs({
  projeto,
  progresso,
  indicadores,
  detalhes,
  financeiro,
  canEdit,
  disciplinasLegacy,
  dbDisciplinas,
  disciplinasCatalog,
  pessoas,
  getDbDisc,
  applyDiscStatusChange,
  handleRemoveDisc,
  handleAddDisc,
  handleSaveDiscChanges,
  handleAddResponsavel,
  handleRemoveResponsavel,
}: ProjetoDetailTabsProps) {
  const { profile } = useAuth();
  const { can } = usePermissions();
  // Aba Arquivos (Google Drive) é opt-in por empresa: ver feature `projeto_arquivos`.
  const arquivosLiberado = can("projeto_arquivos", "view");
  const abas = useMemo(
    () => (arquivosLiberado ? [...PROJETO_TABS.slice(0, 5), TAB_ARQUIVOS, ...PROJETO_TABS.slice(5)] : PROJETO_TABS),
    [arquivosLiberado]
  );
  const tarefasProjeto = useTarefas(null, projeto.id);
  const [aditivoDestacado, setAditivoDestacado] = useState<string>();
  const [novaTarefa, setNovaTarefa] = useState<NovaTarefaProjeto | null>(null);
  const [apenasAtrasadas, setApenasAtrasadas] = useState(false);
  const { data: apontamentos } = useApontamentos(projeto.id);
  const { data: checklistCounts } = useProjetoDisciplinaChecklistCounts(projeto.id);
  const { data: revisoesCounts } = useProjetoDisciplinaRevisoesCounts(projeto.id);
  const { data: fluxos = [] } = useFluxosDisciplinas();
  const [aplicarFluxoOpen, setAplicarFluxoOpen] = useState(false);
  // Spec 101: aplicar fluxo só enquanto o projeto não segue nenhum (trocar fluxo está fora de escopo).
  const segueFluxo = dbDisciplinas.some((d) => d.ordem_etapa != null);
  const podeAplicarFluxo = canEdit && fluxos.length > 0 && !segueFluxo;

  const handleCronogramaDatesChange = async (
    discIdx: number,
    updates: { data_inicio?: string; data_previsao?: string }
  ) => {
    const dbDisc = getDbDisc(discIdx);
    if (!dbDisc) return;
    await handleSaveDiscChanges({
      ...dbDisc,
      ...(updates.data_inicio !== undefined && { data_inicio: updates.data_inicio }),
      ...(updates.data_previsao !== undefined && { data_fim: updates.data_previsao }),
    });
  };

  const location = useLocation();
  const navigate = useNavigate();

  const resolveFromHash = (hash: string): { tab: string; view: DisciplinaView | null } => {
    const h = hash.replace("#", "");
    if (h === "cronograma") return { tab: "disciplinas", view: "gantt" };
    if (h === "disciplinas") return { tab: "disciplinas", view: null };
    if (["coordenacao", "tarefas", "pagamentos", "escopo", "historico", "atividades"].includes(h)) {
      return { tab: h, view: null };
    }
    if (h === "arquivos" && arquivosLiberado) return { tab: "arquivos", view: null };
    if (h === "cliente" || h === "solicitacoes") return { tab: "cliente", view: null };
    return { tab: "visao-geral", view: null };
  };

  const initial = resolveFromHash(location.hash);
  const [activeTab, setActiveTab] = useState(initial.tab);
  const [disciplinaView, setDisciplinaView] = useState<DisciplinaView>(
    initial.view ?? (localStorage.getItem("pilar-disc-view") as DisciplinaView) ?? "tabela"
  );

  const handleViewChange = (v: DisciplinaView) => {
    setDisciplinaView(v);
    localStorage.setItem("pilar-disc-view", v);
  };

  const [selectedDisc, setSelectedDisc] = useState<DisciplinaResponsavel | null>(null);
  const [discDialogOpen, setDiscDialogOpen] = useState(false);
  const [newObservation, setNewObservation] = useState("");

  const handleDiscClick = (disc: DisciplinaResponsavel) => {
    setSelectedDisc(disc);
    setDiscDialogOpen(true);
  };

  // Link de notificação (spec 103): ?disciplina=<id> abre a disciplina e
  // ?comentario=<id> destaca o comentário (na disciplina ou nas Atividades).
  const [searchParams, setSearchParams] = useSearchParams();
  const disciplinaDoLink = searchParams.get("disciplina");
  const comentarioDoLink = searchParams.get("comentario");

  useEffect(() => {
    if (!disciplinaDoLink) return;
    const disc = disciplinasLegacy.find((d) => d.id === disciplinaDoLink);
    if (!disc) return;
    setSelectedDisc(disc);
    setDiscDialogOpen(true);
  }, [disciplinaDoLink, disciplinasLegacy]);

  const handleDiscDialogOpenChange = (open: boolean) => {
    setDiscDialogOpen(open);
    if (open || !disciplinaDoLink) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("disciplina");
        next.delete("comentario");
        return next;
      },
      { replace: true }
    );
  };

  const handleDiscUpdateField = async (field: keyof DisciplinaResponsavel, value: string) => {
    if (!selectedDisc) return;
    const discIdx = disciplinasLegacy.findIndex((d) => d.disciplina === selectedDisc.disciplina);
    if (discIdx < 0) return;
    const dbDisc = getDbDisc(discIdx);
    if (!dbDisc) return;
    const fieldMap: Partial<Record<keyof DisciplinaResponsavel, keyof ProjetoDisciplinaDB>> = {
      observacoes: "observacoes",
      data_inicio: "data_inicio",
      data_previsao: "data_fim",
      data_final: "data_fim_real",
      status: "status",
      justificativa_atraso: "justificativa_atraso",
    };
    const dbField = fieldMap[field] ?? (field as keyof ProjetoDisciplinaDB);
    await handleSaveDiscChanges({ ...dbDisc, [dbField]: value });
    setSelectedDisc((prev) => prev && { ...prev, [field]: value });
  };

  const handleDiscUpdateResponsaveis = async (ids: string[]) => {
    if (!selectedDisc) return;
    const discIdx = disciplinasLegacy.findIndex((d) => d.disciplina === selectedDisc.disciplina);
    if (discIdx < 0) return;
    const dbDisc = getDbDisc(discIdx);
    if (!dbDisc) return;
    const updatedResps = ids.map((id) => ({ id, nome: pessoas.find((p) => p.id === id)?.nome || "" }));
    await handleSaveDiscChanges({ ...dbDisc, responsaveis: updatedResps });
    setSelectedDisc(
      (prev) =>
        prev && {
          ...prev,
          responsavel_id: updatedResps[0]?.id || "",
          responsavel_nome: updatedResps[0]?.nome || "",
          responsaveis: updatedResps.map((r) => ({ responsavel_id: r.id, responsavel_nome: r.nome })),
        }
    );
  };

  const handleAddObservation = async () => {
    if (!selectedDisc || !newObservation.trim()) return;
    const obs = selectedDisc.observacoes
      ? `${selectedDisc.observacoes}\n${newObservation.trim()}`
      : newObservation.trim();
    await handleDiscUpdateField("observacoes", obs);
    setNewObservation("");
  };

  // Campos que não são string simples (arrays, números, descrição): handlers
  // dedicados, porque onUpdateField só trafega string (spec 013).
  const saveDiscPatch = async (
    patch: Partial<
      Pick<
        ProjetoDisciplinaDB,
        | "labels"
        | "links"
        | "comentarios"
        | "descricao"
        | "horas_estimadas"
        | "horas_realizadas"
        | "tipo_execucao"
        | "prestador_nome"
        | "responsaveis"
      >
    >
  ) => {
    if (!selectedDisc) return;
    const discIdx = disciplinasLegacy.findIndex((d) => d.disciplina === selectedDisc.disciplina);
    if (discIdx < 0) return;
    const dbDisc = getDbDisc(discIdx);
    if (!dbDisc) return;
    await handleSaveDiscChanges({ ...dbDisc, ...patch });
    // patch usa chaves de ProjetoDisciplinaDB (descricao pode ser null); no shape
    // legacy é string|undefined e nunca gravamos null aqui — cast seguro.
    setSelectedDisc((prev) =>
      prev
        ? ({
            ...prev,
            ...patch,
            ...(patch.responsaveis
              ? { responsaveis: patch.responsaveis.map((r) => ({ responsavel_id: r.id, responsavel_nome: r.nome })) }
              : {}),
          } as DisciplinaResponsavel)
        : prev
    );
  };

  const handleDiscUpdateLabels = (next: string[]) => saveDiscPatch({ labels: next });
  const handleDiscUpdateLinks = (next: LinkItem[]) => saveDiscPatch({ links: next });
  const handleDiscUpdateComentarios = (next: DisciplinaComentario[]) => saveDiscPatch({ comentarios: next });
  const handleDiscUpdateDescricao = (next: string) => saveDiscPatch({ descricao: next });
  const handleDiscUpdateHorasEstimadas = (n: number) => saveDiscPatch({ horas_estimadas: n });
  const handleDiscUpdateHorasRealizadas = (n: number) => saveDiscPatch({ horas_realizadas: n });

  const autorNome =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim() || profile?.email || "Usuário";

  useEffect(() => {
    const { tab, view } = resolveFromHash(location.hash);
    if (tab !== activeTab) setActiveTab(tab);
    if (view) setDisciplinaView(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.hash]);

  const isMobile = useIsMobile();
  // Com o menu lateral fixo, as seções moram nele e a linha de abas sai da página.
  const { fixo: secoesNoMenu } = useContext(PainelDaPaginaContext);
  const seletorNoConteudo = isMobile || secoesNoMenu;

  const handleTabChange = (v: string) => {
    setActiveTab(v);
    navigate(`#${v}`, { replace: true });
  };

  // No menu lateral, Cronograma e Disciplinas são itens separados da mesma seção.
  const abrirPeloMenu = (id: string) => {
    setApenasAtrasadas(false);
    if (id === "cronograma") handleViewChange("gantt");
    if (id === "disciplinas" && disciplinaView === "gantt") handleViewChange("tabela");
  };

  const abrirAditivos = (id?: string) => {
    setAditivoDestacado(id);
    handleTabChange("escopo");
  };

  const { data: evidencias } = useEvidencias(projeto.id, activeTab === "disciplinas" && disciplinaView !== "tabela");
  const previsoesPendentes = useMemo(
    () =>
      new Map(
        [...(evidencias?.values() ?? [])].flatMap((e) =>
          e.previsao && !e.previsao_aplicada ? [[e.disciplina_id, e.previsao] as const] : []
        )
      ),
    [evidencias]
  );
  const previsaoInformada = (
    <PrevisaoInformada
      disciplinas={disciplinasLegacy}
      evidencias={evidencias}
      contrato={projeto.data_previsao}
      canEdit={canEdit}
      onAbrirEscopo={() => abrirAditivos()}
    />
  );

  const hoje = formatDateLocal(new Date());
  const tarefas = tarefasProjeto.data;
  const atrasadas = tarefas?.filter((tarefa) => tarefaAtrasada(tarefa, hoje)).length;
  const concluidas = tarefas?.filter((tarefa) => tarefa.status === "concluida").length;
  const internasAbertas = Object.values(revisoesCounts ?? {}).reduce((total, item) => total + item.abertas, 0);
  const abrirIndicador: IndicadoresProjetoProps["abrir"] = (destino) => {
    if (destino === "cronograma") {
      navigate("#cronograma", { replace: true });
      return;
    }
    setApenasAtrasadas(destino === "atrasadas");
    handleTabChange(destino === "atrasadas" ? "tarefas" : destino);
  };

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange}>
      <div className="flex flex-col md:flex-row gap-4 md:items-start">
        <PainelProjeto
          nome={projeto.nome}
          cliente={projeto.cliente_nome}
          progresso={progresso}
          secaoAtiva={activeTab === "disciplinas" && disciplinaView === "gantt" ? "cronograma" : activeTab}
          oculta={(id) => id === "arquivos" && !arquivosLiberado}
          contadores={{
            disciplinas: dbDisciplinas.length,
            coordenacao: apontamentos?.filter(estaAberto).length || undefined,
            tarefas: tarefas?.filter((tarefa) => tarefa.status !== "concluida").length,
          }}
          onAbrir={abrirPeloMenu}
        />
        {!secoesNoMenu && (
          <PageTabs>
            {/* O seletor de visão das disciplinas fica na linha das abas para não gastar outra. */}
            <div className="flex items-center">
              <SectionTabs
                tabs={abas}
                value={activeTab}
                onValueChange={handleTabChange}
                ariaLabel="Seções do projeto"
                className="min-w-0 flex-1"
              />
              {activeTab === "disciplinas" && !isMobile && (
                <div className="shrink-0 pr-6">
                  <ViewSwitcher
                    options={DISCIPLINA_VISOES}
                    value={disciplinaView}
                    onChange={handleViewChange}
                    ariaLabel="Visualização das disciplinas"
                  />
                </div>
              )}
            </div>
          </PageTabs>
        )}
        <div className="flex-1 min-w-0">
          <TabsContent value="visao-geral">
            {activeTab === "visao-geral" && (
              <Suspense fallback={<Esqueleto forma="detalhe" linhas={4} label="Carregando a visão geral" />}>
                <ProjetoVisaoGeralTab
                  projetoId={projeto.id}
                  disciplinas={disciplinasLegacy}
                  progresso={progresso}
                  detalhes={detalhes}
                  proximasAcoes={
                    tarefas && (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold">Próximas ações</p>
                        {tarefas
                          .filter((t) => tarefaAtrasada(t, hoje))
                          .slice(0, 3)
                          .map((t) => (
                            <p key={t.id} className="text-sm text-muted-foreground">
                              {t.titulo}
                            </p>
                          ))}
                        <Button size="sm" variant="outline" onClick={() => abrirIndicador("tarefas")}>
                          Tarefas concluídas · {concluidas}/{tarefas.length}
                        </Button>
                      </div>
                    )
                  }
                  indicadores={
                    <>
                      {indicadores}
                      <ProjetoIndicadoresOperacionais
                        projetoId={projeto.id}
                        hoje={hoje}
                        tarefas={tarefas}
                        atrasadas={atrasadas}
                        internas={internasAbertas}
                        disciplinas={dbDisciplinas}
                        financeiro={financeiro}
                        abrir={abrirIndicador}
                      />
                    </>
                  }
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="disciplinas">
            <div className="space-y-3">
              {/* Sem a linha de abas (celular ou menu lateral fixo), o seletor de visão fica aqui. */}
              {seletorNoConteudo && (
                <div className="flex items-center justify-end">
                  <ViewSwitcher
                    options={DISCIPLINA_VISOES}
                    value={disciplinaView}
                    onChange={handleViewChange}
                    ariaLabel="Visualização das disciplinas"
                  />
                </div>
              )}

              {disciplinaView === "tabela" ? (
                <Card>
                  <CardContent className="p-4">
                    <DisciplinasTableView
                      canEdit={canEdit}
                      onOpenDisciplina={handleDiscClick}
                      disciplinasLegacy={disciplinasLegacy}
                      dbDisciplinas={dbDisciplinas}
                      disciplinasCatalog={disciplinasCatalog}
                      pessoas={pessoas}
                      checklistCounts={checklistCounts}
                      revisoesCounts={revisoesCounts}
                      applyDiscStatusChange={applyDiscStatusChange}
                      handleRemoveDisc={handleRemoveDisc}
                      handleAddDisc={handleAddDisc}
                      handleSaveDiscChanges={handleSaveDiscChanges}
                      handleAddResponsavel={handleAddResponsavel}
                      handleRemoveResponsavel={handleRemoveResponsavel}
                      onAplicarFluxo={podeAplicarFluxo ? () => setAplicarFluxoOpen(true) : undefined}
                      projetoDataInicio={projeto.data_inicio}
                      projetoDataPrevisao={projeto.data_previsao}
                    />
                  </CardContent>
                </Card>
              ) : disciplinaView === "gantt" ? (
                <div className="space-y-4">
                  {previsaoInformada}
                  <CronogramaTab
                    previsoes={previsoesPendentes}
                    disciplinas={disciplinasLegacy}
                    projetoDataInicio={projeto.data_inicio}
                    projetoDataPrevisao={projeto.data_previsao}
                    onDatesChange={canEdit ? handleCronogramaDatesChange : undefined}
                    onDisciplinaClick={handleDiscClick}
                  />
                </div>
              ) : segueFluxo ? (
                <div className="space-y-4">
                  {previsaoInformada}
                  <FluxoPipeline
                    disciplinas={disciplinasLegacy}
                    onOpenDisciplina={handleDiscClick}
                    checklistCounts={checklistCounts}
                    projetoDataPrevisao={projeto.data_previsao}
                  />
                </div>
              ) : (
                <Card>
                  <EmptyState
                    icon={GitBranch}
                    title="Este projeto ainda não segue um fluxo"
                    description={
                      podeAplicarFluxo
                        ? "Aplique um fluxo para organizar as disciplinas em colunas, com prazos em cascata e checklist. As que já existem mantêm o andamento."
                        : canEdit
                          ? "Monte um fluxo na tela Fluxos para aplicar aqui."
                          : "Quem edita o projeto pode aplicar um fluxo de disciplinas."
                    }
                    action={
                      podeAplicarFluxo
                        ? { label: "Aplicar fluxo", onClick: () => setAplicarFluxoOpen(true), variant: "brand" }
                        : undefined
                    }
                  />
                </Card>
              )}
            </div>
          </TabsContent>

          <TabsContent value="coordenacao">
            {activeTab === "coordenacao" && (
              <Suspense fallback={<Esqueleto forma="tabela" />}>
                <CoordenacaoTab
                  projetoId={projeto.id}
                  disciplinas={dbDisciplinas}
                  pessoas={pessoas}
                  canEdit={canEdit}
                  onAbrirEscopo={() => abrirAditivos()}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="tarefas">
            {activeTab === "tarefas" && (
              <ProjetoTarefasTab
                projeto={projeto}
                disciplinas={dbDisciplinas}
                tarefas={tarefas}
                novaExterna={novaTarefa}
                fecharNovaExterna={() => setNovaTarefa(null)}
                apenasAtrasadas={apenasAtrasadas}
                setApenasAtrasadas={setApenasAtrasadas}
                onRetry={tarefasProjeto.isError ? () => void tarefasProjeto.refetch() : undefined}
              />
            )}
          </TabsContent>

          <TabsContent value="atividades">
            <Card className="flex h-[calc(100dvh-13rem)] min-h-[420px] flex-col p-4">
              <ProjetoAtividadesPanel
                projetoId={projeto.id}
                pessoas={pessoas}
                autorNome={autorNome}
                comentarioDestacado={disciplinaDoLink ? null : comentarioDoLink}
                canEdit={canEdit}
                podeCriarAditivo={canEdit && can("financeiro")}
                disciplinas={dbDisciplinas.map(({ id, nome }) => ({ id, nome }))}
              />
            </Card>
          </TabsContent>

          <TabsContent value="arquivos">
            {activeTab === "arquivos" && arquivosLiberado && (
              <ProjetoArquivosTab projetoId={projeto.id} canEdit={canEdit} />
            )}
          </TabsContent>

          <TabsContent value="cliente">
            {activeTab === "cliente" && (
              <div className="space-y-6">
                <AtualizacaoAoCliente projetoId={projeto.id} disciplinas={dbDisciplinas} />
                <SolicitacoesDoCliente projetoId={projeto.id} />
              </div>
            )}
          </TabsContent>

          <TabsContent value="pagamentos">
            <PagamentosTab projetoId={projeto.id} canEdit={canEdit} />
          </TabsContent>

          <TabsContent value="escopo">
            <EscopoTab
              projetoId={projeto.id}
              canEdit={canEdit}
              disciplinas={Array.from(new Set(dbDisciplinas.map((d) => d.nome)))}
              opcoesDisciplina={dbDisciplinas.map(({ id, nome }) => ({ id, nome }))}
              dbDisciplinas={dbDisciplinas}
              podeVerFinanceiro={can("financeiro")}
              aditivoDestacado={aditivoDestacado}
            />
          </TabsContent>

          <TabsContent value="historico">
            <ProjetoHistoricoTab
              projetoId={projeto.id}
              abrirAditivos={abrirAditivos}
              disciplinas={dbDisciplinas.map((d) => ({ id: d.id, nome: d.nome }))}
            />
          </TabsContent>
        </div>
      </div>

      <DisciplinaDetailDialog
        painelLateral
        open={discDialogOpen}
        onOpenChange={handleDiscDialogOpenChange}
        disciplina={selectedDisc}
        disciplinas={disciplinasCatalog}
        pessoas={pessoas}
        onUpdateField={handleDiscUpdateField}
        onUpdateResponsaveis={handleDiscUpdateResponsaveis}
        onUpdateExecucao={
          canEdit
            ? (tipo, prestador, ids) => saveDiscPatch(atribuicaoDisciplina(tipo, prestador, ids, pessoas))
            : undefined
        }
        onUpdateLabels={handleDiscUpdateLabels}
        onUpdateLinks={handleDiscUpdateLinks}
        onUpdateComentarios={handleDiscUpdateComentarios}
        onUpdateDescricao={handleDiscUpdateDescricao}
        onUpdateHorasEstimadas={handleDiscUpdateHorasEstimadas}
        onUpdateHorasRealizadas={handleDiscUpdateHorasRealizadas}
        autorNome={autorNome}
        comentarioDestacado={disciplinaDoLink ? comentarioDoLink : null}
        newObservation={newObservation}
        onNewObservationChange={setNewObservation}
        onAddObservation={handleAddObservation}
        projetoDataInicio={projeto.data_inicio}
        projetoDataPrevisao={projeto.data_previsao}
        onDelete={
          canEdit && selectedDisc
            ? async () => {
                const idx = disciplinasLegacy.findIndex((d) => d.disciplina === selectedDisc.disciplina);
                handleDiscDialogOpenChange(false);
                if (idx >= 0) await handleRemoveDisc(idx);
              }
            : undefined
        }
      />

      {podeAplicarFluxo && aplicarFluxoOpen && (
        <AplicarFluxoDialog
          open={aplicarFluxoOpen}
          onOpenChange={setAplicarFluxoOpen}
          projetoId={projeto.id}
          projetoDataInicio={projeto.data_inicio}
          dbDisciplinas={dbDisciplinas}
          fluxos={fluxos}
        />
      )}
    </Tabs>
  );
}
