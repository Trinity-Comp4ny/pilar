import { useLeadAtividadeLink } from "./hooks/useLeadAtividadeLink";
import { useState, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CalendarClock, LayoutGrid, List, Plus, TrendingUp, Search, AlertCircle } from "lucide-react";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { FilterBar, FilterClear, FilterSelect } from "@/components/filters/FilterBar";
import { FiltrosAgrupados } from "@/components/filters/FiltrosAgrupados";
import { EmptyState } from "@/components/EmptyState";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { parseCurrencyString, formatCurrency } from "@/lib/currencyUtils";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import { PilarPage } from "@/components/PilarPage";
import { CollapsibleKpiSection } from "@/components/CollapsibleKpiSection";
import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useRegistrarPagina } from "@/hooks/useRecentes";
import { LeadsKPIs, LeadsKPIsResumo } from "./LeadsKPIs";
import { LeadPagina } from "./components/LeadPagina";
import { useAbrirCard, useAcomodar } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { LeadFormDialog, EMPTY_LEAD_FORM, type LeadFormData } from "./components/LeadFormDialog";
import { LeadsMobile } from "./components/LeadsMobile";
import { QuadroLeads } from "./components/QuadroLeads";
import { ListaLeads } from "./components/ListaLeads";
import { LeadMotivoPerdasDialog } from "./components/LeadActionDialogs";
import { LeadCnpjConvertDialog, type ConvertEnrichment } from "./components/LeadCnpjConvertDialog";
import { useFeatureAccess } from "@/hooks/useFeatureAccess";
import { useNivelConfianca } from "@/hooks/useNivelConfianca";
import { DesbloqueioNivel } from "@/components/trial/DesbloqueioNivel";
import { parseCapacidadeError, type CapacidadeErro } from "@/lib/capacidade";
import { analytics } from "@/lib/analytics";
import { usePermissions } from "@/hooks/usePermissions";
import { useAbrirCriacaoPelaUrl } from "@/hooks/useAbrirCriacaoPelaUrl";
import { useLeadEtapas, type LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";
import { useEtapasDoFunil } from "@/pages/leads/hooks/useEtapasDoFunil";
import { KanbanSkeleton } from "./components/KanbanSkeleton";
import { EtapaDialogs } from "./components/EtapaDialogs";
import { KanbanSortControl } from "@/components/kanban/KanbanSortControl";
import { useKanbanSort } from "@/hooks/useKanbanSort";
import { useOrdemQuadro } from "@/hooks/useOrdemQuadro";
import {
  ORDEM_DO_QUADRO,
  ordenarKanban,
  type KanbanSort,
  type KanbanSortAccessors,
  type KanbanSortKey,
} from "@/lib/kanbanSort";
import {
  useLeads,
  useCreateLead,
  useUpdateLeadStatus,
  useConvertLeadToClient,
  useDeleteLead,
  useCreatePropostaFromLead,
  useUpdateLead,
  useLeadMembers,
  type Lead,
} from "@/hooks/useLeads";
import { usePropostas, useConverterProposta } from "@/hooks/usePropostas";
import { propostaPrimaria, propostasPorLead } from "@/pages/leads/lib/comercial";
import { situacaoDoLead } from "@/pages/leads/lib/proximoPasso";
import { useUltimoRegistro } from "@/pages/leads/hooks/useUltimoRegistro";
import {
  acaoDoDrop,
  agruparPorEtapa,
  corDaEtapaLead,
  etapaDoLead,
  primeiraEtapaDoBucket,
} from "@/pages/leads/lib/etapas";
import { CONTAINER_TELA_DADOS } from "@/lib/shellLayout";

type PeriodoFilter = "todos" | "prox7" | "atrasados" | "mes";
const PERIODO_OPTIONS: { value: PeriodoFilter; label: string }[] = [
  { value: "todos", label: "Qualquer fechamento" },
  { value: "prox7", label: "Fecham em 7 dias" },
  { value: "atrasados", label: "Fechamento vencido" },
  { value: "mes", label: "Fecham este mês" },
];

const LEADS_SORT_PADRAO: KanbanSort = ORDEM_DO_QUADRO;
/** Lead que ninguém arrastou entra com os mais recentes primeiro; a lista usa o mesmo. */
const LEADS_SORT_DA_ORDEM: KanbanSort = { key: "created", dir: "desc" };
const idDoLead = (l: Lead) => l.id;

const VISAO_OPCOES: ViewOption<"quadro" | "lista">[] = [
  { value: "quadro", label: "Quadro", icon: LayoutGrid },
  { value: "lista", label: "Lista", icon: List },
];

const SEM_RESPONSAVEL = "__sem__";

export default function Leads() {
  usePageTitle("Leads");
  useRegistrarPagina("pagina", "/leads", "Leads");
  const { data: leads = [], isLoading, isError, refetch } = useLeads();
  const { data: etapas = [], isLoading: etapasLoading, isError: etapasError, refetch: refetchEtapas } = useLeadEtapas();
  const { data: propostas = [] } = usePropostas();
  const createLead = useCreateLead();
  const updateStatus = useUpdateLeadStatus();
  const convertToClient = useConvertLeadToClient();
  const converterProposta = useConverterProposta();
  const deleteLead = useDeleteLead();
  const createProposta = useCreatePropostaFromLead();
  const updateLead = useUpdateLead();
  const { data: members = [] } = useLeadMembers();
  const { data: ultimas } = useUltimoRegistro();
  const { canEdit } = useFeatureAccess("leads");
  const { can } = usePermissions();
  const podeVerValor = can("financeiro");
  // Com a estimativa ligada na empresa, o lead oferece "Estimar obra" (SPEC 136, BEZ-24).
  const podeEstimar = can("estimativa_obra", "create");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const viewMode: "quadro" | "lista" = searchParams.get("v") === "lista" ? "lista" : "quadro";
  const setViewMode = (v: "quadro" | "lista") => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === "lista") next.set("v", "lista");
        else next.delete("v");
        return next;
      },
      { replace: true }
    );
  };

  // Casa cada lead com suas propostas (só as ligadas a lead; recompra sem lead
  // fica em /documentos nesta v1). A primária enriquece card, KPI e detalhe.
  const propostasByLead = useMemo(() => propostasPorLead(propostas), [propostas]);
  const primariaDoLead = (leadId: string) => propostaPrimaria(propostasByLead.get(leadId) ?? []);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  // "Novo lead" da busca rápida (⌘K) chega com ?new=1. Mesmo gate do botão.
  useAbrirCriacaoPelaUrl(can("leads", "edit"), () => setIsDialogOpen(true));
  // Faixa de leads ativos do plano (DECISOES.md 2026-11-06): o trigger recusa o
  // lead novo e aqui abre o mesmo diálogo de limite de projetos e obras.
  const [capacidadeErro, setCapacidadeErro] = useState<CapacidadeErro | null>(null);
  const { isAdmin } = useNivelConfianca();
  // /gestao/leads/:id é a página do lead; sem id, é o quadro.
  const { id: paginaId } = useParams();
  const abrirCard = useAbrirCard();
  useAcomodar(!paginaId && !isLoading && !etapasLoading);
  const selectedLead = leads.find((l) => l.id === paginaId) ?? null;
  const comentarioDestacado = useLeadAtividadeLink();
  const [isEditOpen, setIsEditOpen] = useState(false);
  // Lead em edição, separado do selectedLead (detalhe): o "Editar" do menu do
  // card abre o formulário sem passar pelo detalhe.
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [formData, setFormData] = useState<LeadFormData>(EMPTY_LEAD_FORM);
  const [editFormData, setEditFormData] = useState<LeadFormData>(EMPTY_LEAD_FORM);
  const [pendingDrop, setPendingDrop] = useState<{ leadId: string; etapa: LeadEtapa } | null>(null);
  const [isMotivoPerdasOpen, setIsMotivoPerdasOpen] = useState(false);
  const [isAutoConvertOpen, setIsAutoConvertOpen] = useState(false);
  const [isConvertProjetoOpen, setIsConvertProjetoOpen] = useState(false);
  const [leadToDelete, setLeadToDelete] = useState<{ id: string; nome: string } | null>(null);
  // Ganho e Perdido começam minimizadas; o que a pessoa abrir ou fechar vale por cima.
  const [alternadas, setAlternadas] = useState<Set<string>>(new Set());
  const [filtros, mudarFiltros] = useFiltrosNaUrl<{ q: string; origem: string; resp: string; fecha: PeriodoFilter }>(
    { q: "", origem: "", resp: "", fecha: "todos" },
    { validos: { fecha: PERIODO_OPTIONS.map((o) => o.value) }, ativo: !paginaId }
  );
  const { q: searchQuery, origem: origemFilter, resp: responsavelFilter, fecha: periodo } = filtros;
  const setPeriodo = (fecha: PeriodoFilter) => mudarFiltros({ fecha });
  const setOrigemFilter = (origem: string) => mudarFiltros({ origem });
  const setResponsavelFilter = (resp: string) => mudarFiltros({ resp });
  const sortKeys: KanbanSortKey[] = podeVerValor
    ? ["manual", "dueDate", "value", "name", "created"]
    : ["manual", "dueDate", "name", "created"];
  const [sort, setSort] = useKanbanSort("leads", LEADS_SORT_PADRAO, ["manual", "dueDate", "value", "name", "created"]);

  const leadNome = (lead: Lead) => (lead.sobrenome ? `${lead.nome} ${lead.sobrenome}` : lead.nome);
  const leadSortAccessors: KanbanSortAccessors<Lead> = {
    dueDate: (l) => l.previsao_fechamento,
    value: (l) => l.valor_estimado,
    name: leadNome,
  };

  const responsavelNome = (id?: string | null) => {
    if (!id) return null;
    const m = members.find((mem) => mem.id === id);
    return m ? `${m.first_name} ${m.last_name}`.trim() : null;
  };

  const toggleColumn = (etapaId: string) => {
    setAlternadas((prev) => {
      const next = new Set(prev);
      if (next.has(etapaId)) next.delete(etapaId);
      else next.add(etapaId);
      return next;
    });
  };

  const origemOptions = Array.from(
    new Set(leads.map((l) => l.origem).filter((o): o is string => !!o && o.trim() !== ""))
  ).sort((a, b) => a.localeCompare(b, "pt-BR"));

  const matchesPeriodo = (lead: Lead) => {
    if (periodo === "todos") return true;
    if (!lead.previsao_fechamento) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const d = new Date(lead.previsao_fechamento + "T00:00:00");
    if (periodo === "prox7") {
      const in7 = new Date(today);
      in7.setDate(in7.getDate() + 7);
      return d >= today && d <= in7;
    }
    if (periodo === "atrasados") return d < today;
    // "mes": mesmo mês/ano do dia atual.
    return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
  };

  const { ordenar: ordenarEtapa, soltar } = useOrdemQuadro<Lead>({
    quadro: "leads",
    sort,
    setSort,
    padrao: LEADS_SORT_DA_ORDEM,
    acessores: leadSortAccessors,
    idDe: idDoLead,
  });
  const sortLeads = (items: Lead[]) =>
    ordenarKanban(items, sort.key === "manual" ? LEADS_SORT_DA_ORDEM : sort, leadSortAccessors);

  const matchesFilters = (lead: Lead) => {
    const q = searchQuery.trim().toLowerCase();
    if (origemFilter && (lead.origem ?? "") !== origemFilter) return false;
    if (responsavelFilter) {
      if (responsavelFilter === SEM_RESPONSAVEL) {
        if (lead.responsavel_id) return false;
      } else if (lead.responsavel_id !== responsavelFilter) {
        return false;
      }
    }
    if (!matchesPeriodo(lead)) return false;
    if (!q) return true;
    const fullName = leadNome(lead).toLowerCase();
    return (
      fullName.includes(q) ||
      (lead.empresa_lead ?? "").toLowerCase().includes(q) ||
      (lead.email ?? "").toLowerCase().includes(q)
    );
  };

  const filtrados = leads.filter(matchesFilters);
  const leadsPorEtapa = agruparPorEtapa(filtrados, etapas);
  const getLeadsByEtapa = (etapaId: string) => ordenarEtapa(etapaId, leadsPorEtapa.get(etapaId) ?? []);

  const getAllFilteredLeads = () => sortLeads(leads.filter(matchesFilters));

  const etapaDe = (lead: Lead) => {
    const e = etapaDoLead(lead, etapas);
    return e ? { nome: e.nome, cor: corDaEtapaLead(e.cor, e.bucket) } : null;
  };

  const sortAtivo = sort.key !== LEADS_SORT_PADRAO.key || sort.dir !== LEADS_SORT_PADRAO.dir;
  const filtrosAtivos =
    (searchQuery.trim() ? 1 : 0) +
    (origemFilter ? 1 : 0) +
    (responsavelFilter ? 1 : 0) +
    (periodo !== "todos" ? 1 : 0) +
    (sortAtivo ? 1 : 0);

  const handleCardClick = (lead: Lead) => {
    abrirCard(`/gestao/leads/${lead.id}`, lead.id, leadNome(lead));
  };

  const handleSubmit = () => {
    if (formData.email) {
      const emailLower = formData.email.toLowerCase();
      const duplicate = leads.find((l) => (l.email ?? "").toLowerCase() === emailLower);
      if (duplicate) {
        toast.error("Email duplicado", { description: "Já existe um lead com este email." });
        return;
      }
    }
    createLead.mutate(
      {
        nome: formData.nome,
        sobrenome: formData.sobrenome || undefined,
        email: formData.email,
        contato: formData.contato,
        origem: formData.origem,
        valor_estimado: formData.valor_estimado ? parseCurrencyString(formData.valor_estimado) : undefined,
        empresa_lead: formData.empresa_lead || undefined,
        cnpj: formData.cnpj || undefined,
        previsao_fechamento: formData.previsao_fechamento || undefined,
        responsavel_id: formData.responsavel_id || undefined,
        notas: formData.notas || undefined,
      },
      {
        onSuccess: () => {
          setFormData(EMPTY_LEAD_FORM);
          setIsDialogOpen(false);
        },
        onError: (err) => {
          const capacidade = parseCapacidadeError(err);
          if (!capacidade) return;
          analytics.track("trial_limite_atingido", { recurso: capacidade.recurso, limite: capacidade.limite });
          setCapacidadeErro(capacidade);
        },
      }
    );
  };

  const handleEditSubmit = () => {
    if (!editingLead) {
      toast.error("Não foi possível salvar", { description: "Feche o formulário e abra o lead de novo." });
      return;
    }
    if (editFormData.email) {
      const emailLower = editFormData.email.toLowerCase();
      const duplicate = leads.find((l) => (l.email ?? "").toLowerCase() === emailLower && l.id !== editingLead.id);
      if (duplicate) {
        toast.error("Email duplicado", { description: "Já existe um lead com este email." });
        return;
      }
    }
    const payload = {
      nome: editFormData.nome,
      sobrenome: editFormData.sobrenome || null,
      email: editFormData.email,
      contato: editFormData.contato,
      origem: editFormData.origem,
      // Vazio fica de fora (não null): quem não vê valores recebe o campo em
      // branco (leads_safe) e não pode apagar o valor real ao salvar.
      valor_estimado: editFormData.valor_estimado ? parseCurrencyString(editFormData.valor_estimado) : undefined,
      empresa_lead: editFormData.empresa_lead || null,
      cnpj: editFormData.cnpj || null,
      previsao_fechamento: editFormData.previsao_fechamento || null,
      responsavel_id: editFormData.responsavel_id || null,
      notas: editFormData.notas || null,
    };
    const leadId = editingLead.id;
    updateLead.mutate(
      { id: leadId, data: payload },
      {
        onSuccess: () => {
          setEditingLead(null);
          setIsEditOpen(false);
        },
      }
    );
  };

  const handleOpenEdit = (lead: Lead) => {
    setEditingLead(lead);
    setEditFormData({
      nome: lead.nome,
      sobrenome: lead.sobrenome ?? "",
      email: lead.email ?? "",
      contato: lead.contato ?? "",
      origem: lead.origem ?? "",
      valor_estimado: lead.valor_estimado ? formatCurrency(lead.valor_estimado) : "",
      empresa_lead: lead.empresa_lead ?? "",
      cnpj: lead.cnpj ?? "",
      previsao_fechamento: lead.previsao_fechamento ?? "",
      responsavel_id: lead.responsavel_id ?? "",
      notas: lead.notas ?? "",
    });
    setIsEditOpen(true);
  };

  // Mover pelo quadro ou pelo menu do card: o bucket da coluna decide o fluxo
  // (Perdido pede o motivo, Ganho abre a conversão em cliente).
  const moverLead = (leadId: string, destino: LeadEtapa) => {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    const acao = acaoDoDrop(destino, lead);
    if (acao === "motivo-perda") {
      setPendingDrop({ leadId, etapa: destino });
      setIsMotivoPerdasOpen(true);
      return;
    }
    if (acao === "converter") {
      setPendingDrop({ leadId, etapa: destino });
      setIsAutoConvertOpen(true);
      return;
    }
    updateStatus.mutate({ leadId, etapa: destino });
  };

  // Soltou num ponto do quadro: guarda o lugar e, se mudou de coluna, move.
  const soltarLead = (leadId: string, etapaId: string, antesDe: string | null) => {
    const destino = etapas.find((e) => e.id === etapaId);
    if (!destino || !canEdit) return;
    const origem = etapas.find((e) => leadsPorEtapa.get(e.id)?.some((l) => l.id === leadId));
    soltar(etapaId, leadId, antesDe, agruparPorEtapa(leads, etapas).get(etapaId) ?? []);
    if (origem?.id !== etapaId) moverLead(leadId, destino);
  };

  const onDragEnd = (result: DropResult) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;
    const outros = getLeadsByEtapa(destination.droppableId)
      .map(idDoLead)
      .filter((id) => id !== draggableId);
    soltarLead(draggableId, destination.droppableId, outros[destination.index] ?? null);
  };

  const handleConfirmMotivoPerdas = (motivo: string) => {
    if (!pendingDrop) return;
    updateStatus.mutate(
      { leadId: pendingDrop.leadId, etapa: pendingDrop.etapa, extraFields: { motivo_perda: motivo } },
      {
        onSuccess: () => {
          setIsMotivoPerdasOpen(false);
          setPendingDrop(null);
        },
      }
    );
  };

  const handleAutoConvert = (enrichment: ConvertEnrichment | null) => {
    if (!pendingDrop) return;
    convertToClient.mutate(
      { leadId: pendingDrop.leadId, enrichment, etapaId: pendingDrop.etapa.id },
      {
        onSuccess: () => {
          setIsAutoConvertOpen(false);
          setPendingDrop(null);
        },
      }
    );
  };

  const handleSkipConvert = () => {
    if (!pendingDrop) return;
    updateStatus.mutate(
      { leadId: pendingDrop.leadId, etapa: pendingDrop.etapa },
      {
        onSuccess: () => {
          setIsAutoConvertOpen(false);
          setPendingDrop(null);
        },
      }
    );
  };

  // Conversão a partir do detalhe usa o mesmo fluxo do arrastar para "Ganho"
  // (dialog de CNPJ com enriquecimento), em vez de um caminho separado sem CNPJ.
  const handleOpenConvert = () => {
    if (!selectedLead) return;
    if (selectedLead.cliente_id) {
      toast.error("Já convertido", { description: "Este lead já foi convertido em cliente." });
      return;
    }
    // Mantém a coluna de Ganho em que o lead já está; senão a primeira de Ganho.
    const atual = etapaDoLead(selectedLead, etapas);
    const destino = atual?.bucket === "Ganho" ? atual : primeiraEtapaDoBucket(etapas, "Ganho");
    if (!destino) {
      toast.error("Funil sem coluna de Ganho", {
        description: "Crie uma coluna que conta como Ganho e tente de novo.",
      });
      return;
    }
    setPendingDrop({ leadId: selectedLead.id, etapa: destino });
    setIsAutoConvertOpen(true);
  };

  const handleDelete = (id: string) => {
    const lead = leads.find((l) => l.id === id);
    setLeadToDelete({ id, nome: lead ? leadNome(lead) : "Lead" });
  };

  const handleDeleteConfirm = () => {
    if (!leadToDelete) return;
    deleteLead.mutate(leadToDelete.id, {
      onSuccess: () => {
        setLeadToDelete(null);
        if (paginaId) navigate("/gestao/leads");
      },
    });
  };

  const handleCriarProposta = (lead: Lead) => {
    createProposta.mutate(lead, {
      onSuccess: (proposta) => {
        navigate(`/gestao/propostas/${proposta.id}?passo=2`);
      },
    });
  };

  // Converter em projeto é uma ação explícita (nunca efeito de arrastar): usa a
  // proposta primária do lead e a RPC que cria cliente + projeto + disciplinas.
  const handleConfirmConvertProjeto = () => {
    if (!selectedLead) return;
    const primaria = primariaDoLead(selectedLead.id);
    if (!primaria) {
      toast.error("Sem proposta", { description: "Este lead não tem uma proposta para converter." });
      return;
    }
    converterProposta.mutate(primaria.id, {
      onSuccess: (projetoId) => {
        queryClient.invalidateQueries({ queryKey: ["leads"] });
        setIsConvertProjetoOpen(false);
        toast.success("Projeto criado", { description: "Projeto gerado a partir da proposta." });
        navigate(`/projetos/${projetoId}`);
      },
      onError: (err: unknown) => {
        toast.error("Erro ao converter", {
          description: err instanceof Error ? err.message : "Não foi possível criar o projeto.",
        });
      },
    });
  };

  // Colunas do funil editáveis como nos outros quadros (SPEC 120).
  const gestao = useEtapasDoFunil(etapas, (etapaId) => leadsPorEtapa.get(etapaId)?.length ?? 0);

  const hasNoLeads = leads.length === 0;
  const visibleCount = etapas.reduce((sum, e) => sum + getLeadsByEtapa(e.id).length, 0);
  const hasNoResults = !hasNoLeads && visibleCount === 0;

  const limparGrupo = () => {
    setOrigemFilter("");
    setResponsavelFilter("");
    setPeriodo("todos");
  };

  const handleClearFilters = () => {
    mudarFiltros({ q: "" });
    limparGrupo();
    setSort(LEADS_SORT_PADRAO);
  };

  const responsavelOptions = [
    { value: "todos", label: "Todos os responsáveis" },
    { value: SEM_RESPONSAVEL, label: "Sem responsável" },
    ...members.map((m) => ({ value: m.id, label: `${m.first_name} ${m.last_name}` })),
  ];

  // Toolbar (SPEC 124): visão, filtros e ordenação. Busca de texto fica no header.
  const toolbar = (
    <FilterBar end={<KanbanSortControl sort={sort} onChange={setSort} keys={sortKeys} />}>
      <ViewSwitcher
        options={VISAO_OPCOES}
        value={viewMode}
        onChange={setViewMode}
        iconOnlyOnMobile
        className="hidden md:inline-flex"
      />
      <FiltrosAgrupados
        onLimparTudo={limparGrupo}
        resultados={filtrados.length}
        filtros={[
          {
            id: "origem",
            ativo: origemFilter && `Origem: ${origemFilter}`,
            onLimpar: () => setOrigemFilter(""),
            controle: (
              <FilterSelect
                label="Origem"
                value={origemFilter || "todas"}
                emptyValue="todas"
                onChange={(v) => setOrigemFilter(v === "todas" ? "" : v)}
                options={[
                  { value: "todas", label: "Todas as origens" },
                  ...origemOptions.map((o) => ({ value: o, label: o })),
                ]}
              />
            ),
          },
          {
            id: "responsavel",
            ativo:
              responsavelFilter &&
              `Responsável: ${responsavelOptions.find((o) => o.value === responsavelFilter)?.label ?? "outro"}`,
            onLimpar: () => setResponsavelFilter(""),
            controle: (
              <FilterSelect
                label="Responsável"
                value={responsavelFilter || "todos"}
                emptyValue="todos"
                onChange={(v) => setResponsavelFilter(v === "todos" ? "" : v)}
                options={responsavelOptions}
              />
            ),
          },
          {
            id: "fechamento",
            ativo: periodo !== "todos" && `Fechamento: ${PERIODO_OPTIONS.find((o) => o.value === periodo)?.label}`,
            onLimpar: () => setPeriodo("todos"),
            controle: (
              <FilterSelect
                label="Fechamento"
                icon={CalendarClock}
                value={periodo}
                emptyValue="todos"
                onChange={(v) => setPeriodo(v as PeriodoFilter)}
                options={PERIODO_OPTIONS}
              />
            ),
          },
        ]}
      />
      <FilterClear count={filtrosAtivos} onClick={handleClearFilters} />
    </FilterBar>
  );

  const dialogos = (
    <>
      {capacidadeErro && (
        <DesbloqueioNivel
          open
          onOpenChange={(o) => !o && setCapacidadeErro(null)}
          recurso={capacidadeErro.recurso}
          limite={capacidadeErro.limite}
          isAdmin={isAdmin}
        />
      )}

      <LeadFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        mode="create"
        formData={formData}
        onFormChange={setFormData}
        onSubmit={handleSubmit}
        isPending={createLead.isPending}
        members={members}
      />

      <LeadFormDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        mode="edit"
        formData={editFormData}
        onFormChange={setEditFormData}
        onSubmit={handleEditSubmit}
        isPending={updateLead.isPending}
        members={members}
      />

      <LeadMotivoPerdasDialog
        // Uma instância por movimento: o motivo escolhido antes não vaza para o próximo lead.
        key={pendingDrop?.leadId ?? "nenhum"}
        open={isMotivoPerdasOpen}
        onOpenChange={(open) => {
          if (!open) setPendingDrop(null);
          setIsMotivoPerdasOpen(open);
        }}
        isPending={updateStatus.isPending}
        onConfirm={handleConfirmMotivoPerdas}
      />

      <LeadCnpjConvertDialog
        open={isAutoConvertOpen}
        onOpenChange={(open) => {
          if (!open && pendingDrop) {
            queryClient.invalidateQueries({ queryKey: ["leads"] });
            setPendingDrop(null);
          }
          setIsAutoConvertOpen(open);
        }}
        isPending={convertToClient.isPending}
        onConvert={handleAutoConvert}
        onSkip={handleSkipConvert}
      />

      <ConfirmDialog
        open={!!leadToDelete}
        onOpenChange={(open) => !open && setLeadToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Excluir lead"
        itemName={leadToDelete?.nome}
        description="O lead sai do pipeline. Você pode desfazer logo após excluir."
        confirmText="Excluir"
        cancelText="Cancelar"
      />

      <ConfirmDialog
        open={isConvertProjetoOpen}
        onOpenChange={setIsConvertProjetoOpen}
        onConfirm={handleConfirmConvertProjeto}
        title="Converter em projeto"
        description="Cria o projeto a partir da proposta, promove o lead a cliente e copia as disciplinas. Não dá para desfazer."
        confirmText="Converter"
        cancelText="Cancelar"
      />

      <EtapaDialogs
        editando={gestao.editandoEtapa}
        onFecharEdicao={() => gestao.setEditandoEtapa(null)}
        onSalvar={gestao.salvarEtapa}
        salvando={gestao.salvando}
        aExcluir={gestao.aEtapaExcluir}
        onFecharExclusao={() => gestao.setAEtapaExcluir(null)}
        onExcluir={gestao.confirmarExcluirEtapa}
        excluindo={gestao.excluindo}
      />
    </>
  );

  if (paginaId) {
    return (
      <>
        {!selectedLead ? (
          <PilarPage title="Lead" breadcrumbs={[{ label: "Leads", to: "/gestao/leads" }]}>
            {isLoading ? (
              <Esqueleto forma="detalhe" linhas={5} label="Carregando o lead" />
            ) : (
              <p className="text-sm">Lead não encontrado.</p>
            )}
          </PilarPage>
        ) : (
          <LeadPagina
            lead={selectedLead}
            etapas={etapas}
            onMoverEtapa={(etapa) => moverLead(selectedLead.id, etapa)}
            comentarioDestacado={comentarioDestacado}
            canEdit={canEdit}
            members={members}
            onEdit={handleOpenEdit}
            onDelete={handleDelete}
            salvandoPasso={updateLead.isPending}
            onSalvarPasso={(dados) => updateLead.mutate({ id: selectedLead.id, data: dados })}
            onPerder={() => {
              const destino = primeiraEtapaDoBucket(etapas, "Perdido");
              if (destino) moverLead(selectedLead.id, destino);
            }}
            onCreateProposta={() => handleCriarProposta(selectedLead)}
            onConvert={handleOpenConvert}
            createPropostaPending={createProposta.isPending}
            proposta={primariaDoLead(selectedLead.id)}
            onOpenProposta={(id) => navigate(`/gestao/propostas/${id}`)}
            onConvertProjeto={() => setIsConvertProjetoOpen(true)}
            convertProjetoPending={converterProposta.isPending}
            onEstimar={podeEstimar ? () => navigate(`/obras/estimativas/nova?lead=${selectedLead.id}`) : undefined}
          />
        )}
        {dialogos}
      </>
    );
  }

  return (
    <PilarPage
      title="Leads"
      search={{
        value: searchQuery,
        onChange: (q) => mudarFiltros({ q }),
        placeholder: "Buscar por nome, empresa ou email",
      }}
      primaryAction={{ label: "Novo lead", onClick: () => setIsDialogOpen(true), icon: Plus, feature: "leads" }}
      toolbar={toolbar}
      className="md:overflow-y-hidden"
      containerClassName={CONTAINER_TELA_DADOS}
      density="compact"
    >
      <CollapsibleKpiSection
        storageKey="leads"
        comecaRecolhida
        resumo={isLoading ? undefined : <LeadsKPIsResumo leads={leads} propostasByLead={propostasByLead} />}
      >
        <LeadsKPIs
          loading={isLoading}
          leads={leads}
          propostasByLead={propostasByLead}
          onFilterProximos={() => setPeriodo(periodo === "prox7" ? "todos" : "prox7")}
          proximosAtivo={periodo === "prox7"}
        />
      </CollapsibleKpiSection>

      {isLoading || etapasLoading ? (
        <KanbanSkeleton />
      ) : isError || etapasError || etapas.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <EmptyState
            icon={AlertCircle}
            title="Não foi possível carregar os leads"
            description="Verifique sua conexão e tente novamente."
            action={{
              label: "Tentar de novo",
              onClick: () => {
                refetch();
                refetchEtapas();
              },
              variant: "outline",
            }}
          />
        </div>
      ) : hasNoLeads ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <EmptyState
            icon={TrendingUp}
            title="Nenhum lead cadastrado"
            description="Comece capturando seu primeiro lead para acompanhar oportunidades no pipeline."
            action={canEdit ? { label: "Criar primeiro lead", onClick: () => setIsDialogOpen(true) } : undefined}
          />
        </div>
      ) : hasNoResults ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <EmptyState
            icon={Search}
            title="Nenhum resultado para esses filtros"
            description="Tente ajustar ou limpar os filtros aplicados para ver seus leads."
            action={{ label: "Limpar filtros", onClick: handleClearFilters, variant: "outline" }}
          />
        </div>
      ) : (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="chega flex-1 min-h-0 overflow-y-auto md:overflow-visible">
            {/* Desktop: lista (toggle) ou kanban */}
            {viewMode === "lista" ? (
              <ListaLeads
                leads={getAllFilteredLeads()}
                leadNome={leadNome}
                responsavelNome={responsavelNome}
                primariaDoLead={primariaDoLead}
                etapaDe={etapaDe}
                onRowClick={handleCardClick}
              />
            ) : (
              <QuadroLeads
                etapas={etapas}
                leadsDaEtapa={getLeadsByEtapa}
                alternadas={alternadas}
                onAlternar={toggleColumn}
                gestao={gestao}
                canEdit={canEdit}
                podeVerValor={podeVerValor}
                leadNome={leadNome}
                proposta={primariaDoLead}
                responsavelNome={responsavelNome}
                situacao={(lead) => situacaoDoLead(lead, ultimas?.get(lead.id))}
                onAbrir={handleCardClick}
                onEdit={handleOpenEdit}
                onDelete={handleDelete}
                onNovo={() => setIsDialogOpen(true)}
              />
            )}

            {/* Quadro do celular (colunas lado a lado, independe do toggle Quadro/Lista) */}
            <LeadsMobile
              etapas={etapas}
              leadsDaEtapa={getLeadsByEtapa}
              leadNome={leadNome}
              canEdit={canEdit}
              podeVerValor={podeVerValor}
              proposta={primariaDoLead}
              responsavelNome={responsavelNome}
              situacao={(lead) => situacaoDoLead(lead, ultimas?.get(lead.id))}
              onAbrir={handleCardClick}
              onEdit={handleOpenEdit}
              onDelete={handleDelete}
              onMover={moverLead}
              onSoltar={soltarLead}
            />
          </div>
        </DragDropContext>
      )}

      {dialogos}
    </PilarPage>
  );
}
