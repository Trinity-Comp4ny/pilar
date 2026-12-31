import { ProjetoIndicadoresOperacionais, type IndicadoresProjetoProps } from "./ProjetoIndicadoresOperacionais";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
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
import { GitBranch } from "lucide-react";
import { PageTabs } from "@/components/PageSlots";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { PainelProjeto } from "./PainelProjeto";
import { SectionTabs } from "@/components/SectionTabs";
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
import { useProjetoDisciplinaChecklistCounts } from "@/pages/projetos/hooks/useProjetoDisciplinaChecklist";
import { useProjetoDisciplinaRevisoesCounts } from "@/pages/projetos/hooks/useDisciplinaRevisoes";
import { useFluxosDisciplinas } from "@/hooks/useFluxosDisciplinas";
import { EmptyState } from "@/components/EmptyState";
import { AplicarFluxoDialog } from "./AplicarFluxoDialog";
import { LinhaDoTempoProjeto } from "./LinhaDoTempoProjeto";
import { CustoDoProjeto } from "./CustoDoProjeto";
import { ProjetoArquivosTab } from "./ProjetoArquivosTab";
import { SolicitacoesDoCliente } from "@/components/portal/SolicitacoesDoCliente";
import {
  abaDoEndereco,
  DISCIPLINA_VISOES,
  HASH_DRIVE,
  PROJETO_TABS,
  type DisciplinaView,
} from "@/pages/projetos/lib/abasDoProjeto";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { cn } from "@/lib/utils";

const DocumentosTab = lazy(() => import("./documentos/DocumentosTab").then((m) => ({ default: m.DocumentosTab })));
const CoordenacaoTab = lazy(() => import("./coordenacao/CoordenacaoTab").then((m) => ({ default: m.CoordenacaoTab })));

// Os gráficos (recharts, ~430 KB) só descem quando a aba Visão geral abre.
const ProjetoVisaoGeralTab = lazy(() =>
  import("./ProjetoVisaoGeralTab").then((m) => ({ default: m.ProjetoVisaoGeralTab }))
);

const VISOES_DOCUMENTOS: ViewOption<"lista" | "drive">[] = [
  { value: "lista", label: "Controle de versões" },
  { value: "drive", label: "Google Drive" },
];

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
  // Google Drive é opt-in por empresa: ver feature `projeto_arquivos`.
  const driveLiberado = can("projeto_arquivos", "view");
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

  const queryClient = useQueryClient();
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
    // Aguarda a releitura já disparada pelo salvamento (sem refazê-la): a barra do
    // Gantt só solta a posição nova quando os dados chegam.
    await queryClient.invalidateQueries({ queryKey: ["projeto-disciplinas", projeto.id] }, { cancelRefetch: false });
  };

  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(() => abaDoEndereco(location.hash, driveLiberado));
  const noDrive = driveLiberado && location.hash === HASH_DRIVE;
  // "gantt" era uma visão daqui; hoje é a aba Cronograma.
  const [disciplinaView, setDisciplinaView] = useState<DisciplinaView>(() =>
    localStorage.getItem("pilar-disc-view") === "fluxo" ? "fluxo" : "tabela"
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
    setActiveTab(abaDoEndereco(location.hash, driveLiberado));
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

  const abrirAditivos = (id?: string) => {
    setAditivoDestacado(id);
    handleTabChange("escopo");
  };

  const { data: evidencias } = useEvidencias(
    projeto.id,
    activeTab === "cronograma" || (activeTab === "disciplinas" && disciplinaView === "fluxo")
  );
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
          secaoAtiva={activeTab}
          contadores={{
            disciplinas: dbDisciplinas.length,
            coordenacao: apontamentos?.filter(estaAberto).length || undefined,
            tarefas: tarefas?.filter((tarefa) => tarefa.status !== "concluida").length,
          }}
          onAbrir={() => setApenasAtrasadas(false)}
        />
        {!secoesNoMenu && (
          <PageTabs>
            {/* O seletor de visão das disciplinas fica na linha das abas para não gastar outra. */}
            <div className="flex items-center">
              <SectionTabs
                tabs={PROJETO_TABS}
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

          <TabsContent value="cronograma">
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

          <TabsContent value="documentos">
            {activeTab === "documentos" && (
              <div className="space-y-4">
                {driveLiberado && (
                  <ViewSwitcher
                    options={VISOES_DOCUMENTOS}
                    value={noDrive ? "drive" : "lista"}
                    onChange={(v) => navigate(v === "drive" ? HASH_DRIVE : "#documentos", { replace: true })}
                    ariaLabel="Documentos do projeto"
                  />
                )}
                {noDrive ? (
                  <ProjetoArquivosTab projetoId={projeto.id} canEdit={canEdit} />
                ) : (
                  <Suspense fallback={<Esqueleto forma="tabela" />}>
                    <DocumentosTab
                      projetoId={projeto.id}
                      disciplinas={dbDisciplinas}
                      pessoas={pessoas}
                      canEdit={canEdit}
                    />
                  </Suspense>
                )}
              </div>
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

          <TabsContent value="atividade">
            {activeTab === "atividade" && (
              <LinhaDoTempoProjeto
                projetoId={projeto.id}
                pessoas={pessoas}
                autorNome={autorNome}
                comentarioDestacado={disciplinaDoLink ? null : comentarioDoLink}
                canEdit={canEdit}
                podeCriarAditivo={canEdit && can("financeiro")}
                disciplinas={dbDisciplinas.map(({ id, nome }) => ({ id, nome }))}
                abrirAditivos={abrirAditivos}
              />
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

          <TabsContent value="financeiro">
            <div className={cn("grid items-start gap-4", financeiro && "xl:grid-cols-[minmax(0,1fr)_20rem]")}>
              <PagamentosTab projetoId={projeto.id} canEdit={canEdit} />
              {financeiro && <CustoDoProjeto projetoId={projeto.id} meta={financeiro.meta} />}
            </div>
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
