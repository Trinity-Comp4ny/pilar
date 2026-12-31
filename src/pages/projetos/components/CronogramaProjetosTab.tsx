import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Layers, AlertTriangle, Lock } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { cn } from "@/lib/utils";
import { type Projeto, getDeadlineStatus, isDiscAtrasada } from "@/types/projetos";
import { PROJECT_STATUS, PROJECT_STATUS_CONFIG, type ProjectStatus } from "@/constants";
import {
  addDays,
  diffDays,
  endOfMonth,
  generateColumns,
  parseDate,
  startOfMonth,
  textoSobreBarra,
  toIso,
  type GanttDragType,
  type ZoomLevel,
} from "@/lib/cronograma";
import { GANTT_GUIDE_LINE, GANTT_GUIDE_CHIP, GANTT_DRAG_TIP } from "@/components/gantt/ganttStyle";
import { useGanttDrag } from "@/components/gantt/useGanttDrag";
import { DisciplinaTimelineRows } from "./CronogramaDisciplinaRows";
import { CronogramaColunaProjetos } from "./CronogramaColunaProjetos";
import { useFiltroMeusProjetos } from "./CronogramaMeusToggle";
import { CronogramaControles, type VisaoCronograma } from "./CronogramaControles";
import { CronogramaCalendario } from "./CronogramaCalendario";
import { FaixaSecao, ObrasLeftRows, ObrasTimelineRows } from "./CronogramaObras";
import { useObrasCronograma } from "@/pages/projetos/hooks/useObrasCronograma";
import {
  SEM_FILTRO_OBRAS,
  filtrarObras,
  periodoDaObra,
  type FiltroObras,
  type RecorteCronograma,
} from "@/pages/projetos/lib/obrasNoCronograma";
import { useMinhaPessoa } from "@/hooks/useMinhaPessoa";
import { useReordenarProjetos } from "@/pages/projetos/hooks/useReordenarProjetos";
import {
  compararPorPrioridade,
  idsParaGravar,
  moverNaLista,
  projetoTemDisciplinaDaPessoa,
} from "@/pages/projetos/lib/ordemPrioridade";

interface CronogramaProjetosTabProps {
  projetos: Projeto[];
  /** Grava a nova data ao arrastar a barra. Sem isto, as barras não arrastam. */
  onDatesChange?: (projetoId: string, updates: { data_inicio: string; data_previsao: string }) => Promise<void>;
  /** Quem edita projetos arrasta a alça para mudar a ordem de prioridade (SPEC 143). */
  canReorder?: boolean;
  /** Os filtros da página esconderam algum projeto: a ordem trava. */
  listaFiltrada?: boolean;
  /** Onde pôr os controles (barra de filtros da página). Sem isto, ficam numa linha acima do Gantt. */
  toolbarSlot?: HTMLElement | null;
  /** Filtros da página que também valem para as obras. */
  filtroObras?: FiltroObras;
}

const STATUS_BAR_COLORS: Record<string, string> = {
  [PROJECT_STATUS.PLANEJAMENTO]: "bg-status-planning",
  [PROJECT_STATUS.EM_ANDAMENTO]: "bg-status-progress",
  [PROJECT_STATUS.REVISAO]: "bg-status-review",
  [PROJECT_STATUS.PARALISADO]: "bg-status-paused",
  [PROJECT_STATUS.CONCLUIDO]: "bg-brand",
  [PROJECT_STATUS.CANCELADO]: "bg-status-cancelled",
};

function formatDateBR(d: string | undefined | Date): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d + "T00:00:00") : d;
  return date.toLocaleDateString("pt-BR");
}

export function CronogramaProjetosTab({
  projetos,
  onDatesChange,
  canReorder = false,
  listaFiltrada = false,
  toolbarSlot,
  filtroObras = SEM_FILTRO_OBRAS,
}: CronogramaProjetosTabProps) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [zoom, setZoom] = useState<ZoomLevel>("months");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "all">("all");
  const [recorte, setRecorte] = useState<RecorteCronograma>("tudo");
  const [params, setParams] = useSearchParams();
  const visao: VisaoCronograma = params.get("visao") === "calendario" ? "calendario" : "linha";
  const setVisao = (v: VisaoCronograma) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === "calendario") next.set("visao", v);
        else next.delete("visao");
        return next;
      },
      { replace: true }
    );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [outrasAbertas, setOutrasAbertas] = useState<Set<string>>(new Set());
  const [meus, setMeus] = useFiltroMeusProjetos();
  const { data: minhaPessoa, isPending: carregandoPessoa } = useMinhaPessoa();
  const { data: obras = [], podeVer: temObras, isError: erroObras } = useObrasCronograma();
  const reordenarMut = useReordenarProjetos();
  const scrollRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const visibleProjetos = useMemo(() => {
    if (recorte === "obras") return [];
    return projetos
      .filter((p) => {
        if (statusFilter !== "all" && p.status !== statusFilter) return false;
        if (meus && !(minhaPessoa && projetoTemDisciplinaDaPessoa(p, minhaPessoa.id))) return false;
        return parseDate(p.data_inicio) && parseDate(p.data_previsao);
      })
      .sort(compararPorPrioridade);
  }, [projetos, recorte, statusFilter, meus, minhaPessoa]);

  // Status aqui é o do projeto: com ele ligado as obras saem. "Meus" vale para quem responde pela obra.
  const obrasDoRecorte = useMemo(
    () =>
      recorte === "projetos" || (statusFilter !== "all" && recorte === "tudo")
        ? []
        : filtrarObras(obras, filtroObras).filter((o) => !meus || o.responsavel_id === minhaPessoa?.id),
    [obras, recorte, statusFilter, filtroObras, meus, minhaPessoa]
  );
  const obrasVisiveis = useMemo(() => obrasDoRecorte.filter((o) => periodoDaObra(o)), [obrasDoRecorte]);

  // A alça só aparece sem filtro ativo: reordenar uma lista filtrada renumeraria só uma parte dos projetos.
  const filtrosAtivos = [
    listaFiltrada && "os filtros da página",
    statusFilter !== "all" && "o filtro de status",
    meus && "“Meus projetos”",
  ].filter((f): f is string => !!f);
  const podeReordenar = canReorder && filtrosAtivos.length === 0;
  const reordenar = (de: number, para: number) => {
    const novaOrdem = moverNaLista(visibleProjetos, de, para);
    if (novaOrdem !== visibleProjetos) reordenarMut.mutate(idsParaGravar(novaOrdem, projetos));
  };

  const pessoaDoFiltro = meus ? minhaPessoa?.id : undefined;

  const { timelineStart, timelineEnd, columns, rows } = useMemo(() => {
    if (visibleProjetos.length === 0 && obrasVisiveis.length === 0) {
      return { timelineStart: new Date(), timelineEnd: new Date(), columns: [], rows: [] };
    }

    let minDate: Date | null = null;
    let maxDate: Date | null = null;
    for (const p of visibleProjetos) {
      const start = parseDate(p.data_inicio);
      const end = parseDate(p.data_final) || parseDate(p.data_previsao);
      if (start && (!minDate || start < minDate)) minDate = start;
      if (end && (!maxDate || end > maxDate)) maxDate = end;
    }

    for (const o of obrasVisiveis) {
      const { inicio, fim } = periodoDaObra(o)!;
      if (!minDate || inicio < minDate) minDate = inicio;
      if (!maxDate || fim > maxDate) maxDate = fim;
    }

    const tlStart = startOfMonth(minDate || new Date());
    const tlEnd = endOfMonth(addDays(maxDate || addDays(tlStart, 180), 14));
    const cols = generateColumns(tlStart, tlEnd, zoom);
    const totalDays = diffDays(tlStart, tlEnd);

    const rowData = visibleProjetos.map((p) => {
      const start = parseDate(p.data_inicio)!;
      const end = parseDate(p.data_final) || parseDate(p.data_previsao)!;
      const ds = getDeadlineStatus(p);
      const atrasado = ds?.status_data === "em_atraso";
      const barClass = STATUS_BAR_COLORS[p.status] || "bg-status-unknown";
      const totalDiscs = (p.disciplinas || []).length;
      const discAtrasadas = (p.disciplinas || []).filter((d) => isDiscAtrasada(d)).length;

      let leftPct = 0;
      let widthPct = 0;
      if (totalDays > 0) {
        leftPct = Math.max(0, (diffDays(tlStart, start) / totalDays) * 100);
        widthPct = Math.max(1, (diffDays(start, end) / totalDays) * 100);
      }
      if (leftPct + widthPct > 100) widthPct = 100 - leftPct;

      return {
        projeto: p,
        start,
        end,
        atrasado,
        deadlineStatus: ds,
        barClass,
        leftPct,
        widthPct,
        totalDiscs,
        discAtrasadas,
      };
    });

    return { timelineStart: tlStart, timelineEnd: tlEnd, columns: cols, rows: rowData };
  }, [visibleProjetos, obrasVisiveis, zoom]);

  const todayPct = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = diffDays(timelineStart, timelineEnd);
    if (totalDays <= 0) return -1;
    const pct = (diffDays(timelineStart, today) / totalDays) * 100;
    return pct >= 0 && pct <= 100 ? pct : -1;
  }, [timelineStart, timelineEnd]);

  // Em "Meus projetos" as disciplinas da pessoa já vêm abertas; o clique no chevron recolhe.
  const estaExpandido = (projetoId: string) => (meus ? !expandedIds.has(projetoId) : expandedIds.has(projetoId));
  const toggleOutras = (projetoId: string) =>
    setOutrasAbertas((prev) => {
      const next = new Set(prev);
      if (next.has(projetoId)) next.delete(projetoId);
      else next.add(projetoId);
      return next;
    });

  const toggleExpandDisciplinas = (projetoId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(projetoId)) {
        next.delete(projetoId);
      } else {
        next.add(projetoId);
      }
      return next;
    });
  };

  const scrollToToday = useCallback(() => {
    if (!scrollRef.current || todayPct < 0) return;
    const container = scrollRef.current;
    const target = (todayPct / 100) * container.scrollWidth - container.clientWidth / 2;
    container.scrollTo({ left: target, behavior: "smooth" });
  }, [todayPct]);

  useEffect(() => {
    scrollToToday();
  }, [scrollToToday]);

  // ── Arraste das barras (edita data do projeto) ───────────────────────────────

  const {
    override: dragOverride,
    guideX,
    isSaving,
    isDragging,
    startDrag,
    getBarGeometry,
    guideDateLabel,
    shouldSuppressClick,
  } = useGanttDrag<string>({
    timelineStart,
    timelineEnd,
    zoom,
    enabled: !!onDatesChange,
    timelineRef,
    scrollRef,
    onCommit: async (projetoId, { start, end }) => {
      if (!onDatesChange) return;
      await onDatesChange(projetoId, { data_inicio: toIso(start), data_previsao: toIso(end) });
    },
  });

  const getDragLabel = (geo: { start: Date; end: Date }, type: GanttDragType): string => {
    const durLabel = `${diffDays(geo.start, geo.end)}d`;
    if (type === "left") return `Início: ${formatDateBR(geo.start)} · ${durLabel}`;
    if (type === "right") return `Previsão: ${formatDateBR(geo.end)} · ${durLabel}`;
    return `${formatDateBR(geo.start)} → ${formatDateBR(geo.end)} · ${durLabel}`;
  };

  const statusOptions: Array<{ value: ProjectStatus | "all"; label: string }> = [
    { value: "all", label: "Todos os status" },
    ...Object.values(PROJECT_STATUS).map((s) => ({ value: s, label: PROJECT_STATUS_CONFIG[s].label })),
  ];

  if (projetos.length === 0 && obras.length === 0) {
    return (
      <Card>
        <CardContent className="p-0">
          <EmptyState
            icon={Layers}
            title="Nenhum projeto cadastrado"
            description="Os projetos aparecem no cronograma assim que forem criados."
          />
        </CardContent>
      </Card>
    );
  }

  const semDatas = [
    ...(recorte === "obras" ? [] : projetos.filter((p) => !parseDate(p.data_inicio) || !parseDate(p.data_previsao))),
    ...obrasDoRecorte.filter((o) => !periodoDaObra(o)),
  ];
  const comSecoes = visibleProjetos.length > 0 && obrasVisiveis.length > 0;
  const abrirObra = (id: string) => navigate(`/obras/${id}?tab=cronograma`);
  const vazio = visibleProjetos.length === 0 && obrasVisiveis.length === 0;

  const controles = (
    <CronogramaControles
      meus={meus}
      onMeus={setMeus}
      status={statusFilter}
      onStatus={setStatusFilter}
      statusOptions={statusOptions}
      visao={visao}
      onVisao={setVisao}
      recorte={recorte}
      onRecorte={setRecorte}
      temObras={temObras}
      zoom={zoom}
      onZoom={setZoom}
      onHoje={scrollToToday}
      hojeDesabilitado={todayPct < 0}
      total={visibleProjetos.length + obrasVisiveis.length}
      isSaving={isSaving}
      isDragging={isDragging}
      cores={STATUS_BAR_COLORS}
      podeArrastar={!!onDatesChange}
    />
  );

  return (
    // Desktop: o Gantt ocupa a altura que sobra e rola por dentro (era `100svh - 420px`).
    <div className="flex flex-col gap-4 md:min-h-0" style={{ userSelect: isDragging ? "none" : undefined }}>
      {toolbarSlot ? createPortal(controles, toolbarSlot) : <div className="shrink-0 overflow-x-auto">{controles}</div>}

      {erroObras && (
        <p role="alert" className="shrink-0 text-xs text-danger-strong">
          Não foi possível carregar as obras. O cronograma mostra só os projetos.
        </p>
      )}

      {visao === "linha" && semDatas.length > 0 && (
        <div className="flex shrink-0 items-center gap-2 px-3 py-2 rounded-lg bg-warning-soft border border-warning-mid-border text-warning-strong text-xs">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            {semDatas.length} sem data de início ou previsão:{" "}
            {semDatas
              .slice(0, 3)
              .map((p) => p.nome)
              .join(", ")}
            {semDatas.length > 3 ? ` e mais ${semDatas.length - 3}` : ""}
          </span>
        </div>
      )}

      {visao === "linha" && canReorder && filtrosAtivos.length > 0 && visibleProjetos.length > 0 && (
        <p className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Para arrastar e mudar a prioridade, tire {filtrosAtivos.join(" e ")}: com filtro, só parte dos projetos
          aparece.
        </p>
      )}

      {meus && carregandoPessoa ? (
        <Esqueleto forma="tabela" linhas={7} label="Carregando seus projetos" />
      ) : visao === "calendario" ? (
        <CronogramaCalendario projetos={visibleProjetos} obras={obrasVisiveis} isMobile={isMobile} />
      ) : vazio && meus ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={Layers}
              title="Nenhum projeto com disciplina sua"
              description="Peça ao coordenador para atribuir você a uma disciplina."
              action={{ label: "Ver todos os projetos", variant: "outline", onClick: () => setMeus(false) }}
            />
          </CardContent>
        </Card>
      ) : vazio ? (
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Layers className="h-10 w-10 mb-3 opacity-30" />
              <p className="text-sm font-medium">
                {recorte === "obras" ? "Nenhuma obra com datas para exibir" : "Nenhum projeto com datas para exibir"}
              </p>
              <p className="text-xs mt-1">Ajuste os filtros ou cadastre datas de início e previsão</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="md:flex md:min-h-0 md:flex-col">
          <CardContent className="p-0 md:flex md:min-h-0 md:flex-col">
            <div className="flex items-start max-h-[calc(100svh-420px)] overflow-y-auto md:max-h-none md:min-h-0">
              <CronogramaColunaProjetos
                rows={rows}
                isMobile={isMobile}
                isExpanded={estaExpandido}
                onToggleExpand={toggleExpandDisciplinas}
                onOpen={(id) => navigate(`/projetos/${id}#cronograma`)}
                podeReordenar={podeReordenar}
                salvandoOrdem={reordenarMut.isPending}
                onReordenar={reordenar}
                pessoaId={pessoaDoFiltro}
                outrasAbertas={outrasAbertas}
                onToggleOutras={toggleOutras}
                rotulo={comSecoes ? "Projeto ou obra" : recorte === "obras" ? "Obra" : "Projeto"}
                faixa={comSecoes && <FaixaSecao>Projetos</FaixaSecao>}
              >
                {comSecoes && <FaixaSecao>Obras</FaixaSecao>}
                <ObrasLeftRows
                  obras={obrasVisiveis}
                  isExpanded={(id) => expandedIds.has(id)}
                  onToggleExpand={toggleExpandDisciplinas}
                  onOpen={abrirObra}
                  isMobile={isMobile}
                />
              </CronogramaColunaProjetos>

              {/* Scrollable timeline */}
              <div
                ref={scrollRef}
                className="flex-1 overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Linha do tempo dos projetos e obras (role com as setas do teclado)"
              >
                <div
                  ref={timelineRef}
                  className="relative"
                  style={{
                    minWidth: zoom === "weeks" ? `${columns.length * 80}px` : `${columns.length * 120}px`,
                  }}
                >
                  {/* Header */}
                  <div className="h-10 border-b flex sticky top-0 bg-background z-10 relative">
                    {columns.map((col, i) => (
                      <div key={i} className="flex-1 border-r last:border-r-0 flex items-center justify-center">
                        <span className="text-xs font-medium text-muted-foreground capitalize">{col.label}</span>
                      </div>
                    ))}

                    {/* HOJE chip in sticky header */}
                    {todayPct >= 0 && (
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none"
                        style={{ left: `${todayPct}%` }}
                      >
                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 bg-fill-danger text-fill-danger-foreground text-xs px-1.5 py-0.5 font-bold whitespace-nowrap rounded-t-sm z-10">
                          HOJE
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Rows */}
                  <div className="relative">
                    {/* Grid */}
                    <div className="absolute inset-0 flex pointer-events-none" aria-hidden>
                      {columns.map((_, i) => (
                        <div key={i} className="flex-1 border-r last:border-r-0 border-dashed border-border" />
                      ))}
                    </div>

                    {/* Today line */}
                    {todayPct >= 0 && (
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-20 pointer-events-none"
                        style={{ left: `${todayPct}%` }}
                      />
                    )}

                    {/* Vertical guide line during drag */}
                    {guideX !== null && (
                      <div className={GANTT_GUIDE_LINE} style={{ left: `${guideX}px` }}>
                        <div className={GANTT_GUIDE_CHIP}>{guideDateLabel()}</div>
                      </div>
                    )}

                    <TooltipProvider delayDuration={200}>
                      {comSecoes && <FaixaSecao />}
                      {rows.map((row) => {
                        const cfg = PROJECT_STATUS_CONFIG[row.projeto.status];
                        const base = { start: row.start, end: row.end };
                        const geo = getBarGeometry(row.projeto.id, base);
                        const isThisDragging = dragOverride?.key === row.projeto.id;
                        const canDrag = !!onDatesChange && !!geo;
                        const isExpanded = estaExpandido(row.projeto.id);

                        if (!geo) {
                          return (
                            <div key={row.projeto.id}>
                              <div className="h-11 border-b relative" />
                              {isExpanded && (
                                <DisciplinaTimelineRows
                                  projetoId={row.projeto.id}
                                  timelineStart={timelineStart}
                                  timelineEnd={timelineEnd}
                                  onNavigate={() => navigate(`/projetos/${row.projeto.id}#cronograma`)}
                                  pessoaId={pessoaDoFiltro}
                                  mostrarOutras={outrasAbertas.has(row.projeto.id)}
                                />
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={row.projeto.id}>
                            <div className={cn("h-11 border-b relative", row.atrasado && "bg-danger-soft/20")}>
                              <Tooltip open={isThisDragging ? false : undefined}>
                                <TooltipTrigger asChild>
                                  <div
                                    className={cn(
                                      "absolute top-2 h-7 rounded-md flex items-center overflow-visible shadow-sm border border-black/5 transition-shadow",
                                      row.barClass,
                                      row.atrasado && "ring-2 ring-red-300 ring-offset-1",
                                      isThisDragging && "opacity-90 ring-2 ring-white/60 shadow-md"
                                    )}
                                    style={{
                                      left: `${geo.leftPct}%`,
                                      width: `${geo.widthPct}%`,
                                      minWidth: "32px",
                                    }}
                                  >
                                    {/* Left handle — arrasta o início */}
                                    {canDrag && (
                                      <div
                                        className="absolute left-0 top-0 bottom-0 w-4 cursor-col-resize z-10 flex items-center justify-center group/handle rounded-l-md hover:bg-black/20 transition-colors"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          startDrag(e.clientX, row.projeto.id, "left", base);
                                        }}
                                        onTouchStart={(e) => {
                                          e.stopPropagation();
                                          startDrag(e.touches[0].clientX, row.projeto.id, "left", base);
                                        }}
                                      >
                                        <div className="flex gap-[3px]">
                                          <div className="w-px h-3.5 bg-white/55 rounded group-hover/handle:bg-white transition-colors" />
                                          <div className="w-px h-3.5 bg-white/55 rounded group-hover/handle:bg-white transition-colors" />
                                        </div>
                                      </div>
                                    )}

                                    {/* Body — mover / clicar para abrir */}
                                    <div
                                      className={cn(
                                        "flex-1 flex items-center overflow-hidden",
                                        canDrag ? "mx-4 cursor-grab active:cursor-grabbing" : "mx-2.5 cursor-pointer"
                                      )}
                                      onMouseDown={
                                        canDrag
                                          ? (e) => {
                                              e.preventDefault();
                                              startDrag(e.clientX, row.projeto.id, "move", base);
                                            }
                                          : undefined
                                      }
                                      onTouchStart={
                                        canDrag
                                          ? (e) => startDrag(e.touches[0].clientX, row.projeto.id, "move", base)
                                          : undefined
                                      }
                                      onClick={() => {
                                        if (shouldSuppressClick()) return;
                                        navigate(`/projetos/${row.projeto.id}#cronograma`);
                                      }}
                                    >
                                      <span
                                        className={cn("text-xs font-medium truncate", textoSobreBarra(row.barClass))}
                                      >
                                        {row.projeto.nome}
                                      </span>
                                    </div>

                                    {/* Right handle — arrasta a previsão */}
                                    {canDrag && (
                                      <div
                                        className="absolute right-0 top-0 bottom-0 w-4 cursor-col-resize z-10 flex items-center justify-center group/handle rounded-r-md hover:bg-black/20 transition-colors"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          startDrag(e.clientX, row.projeto.id, "right", base);
                                        }}
                                        onTouchStart={(e) => {
                                          e.stopPropagation();
                                          startDrag(e.touches[0].clientX, row.projeto.id, "right", base);
                                        }}
                                      >
                                        <div className="flex gap-[3px]">
                                          <div className="w-px h-3.5 bg-white/55 rounded group-hover/handle:bg-white transition-colors" />
                                          <div className="w-px h-3.5 bg-white/55 rounded group-hover/handle:bg-white transition-colors" />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="max-w-xs">
                                  <div className="space-y-1.5">
                                    <p className="font-semibold text-sm">{row.projeto.nome}</p>
                                    <div className="flex items-center gap-2">
                                      {cfg && <Badge className={cn("text-xs", cfg.color)}>{cfg.label}</Badge>}
                                      {row.deadlineStatus && (
                                        <Badge className={cn("text-xs", row.deadlineStatus.color)}>
                                          {row.deadlineStatus.label}
                                          {row.deadlineStatus.days > 0 ? ` (${row.deadlineStatus.days}d)` : ""}
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="text-xs text-muted-foreground space-y-0.5">
                                      {row.projeto.cliente_nome && <p>Cliente: {row.projeto.cliente_nome}</p>}
                                      <p>Início: {formatDateBR(geo.start)}</p>
                                      <p>Previsão: {formatDateBR(geo.end)}</p>
                                      {row.projeto.data_final && (
                                        <p>Conclusão: {formatDateBR(row.projeto.data_final)}</p>
                                      )}
                                      <p className="text-muted-foreground/60">
                                        Duração: {diffDays(geo.start, geo.end)} dias
                                      </p>
                                      {row.totalDiscs > 0 && (
                                        <p>
                                          {row.totalDiscs} disciplina{row.totalDiscs === 1 ? "" : "s"}
                                          {row.discAtrasadas > 0 && (
                                            <span className="text-danger-mid ml-1">
                                              · {row.discAtrasadas} atrasada{row.discAtrasadas === 1 ? "" : "s"}
                                            </span>
                                          )}
                                        </p>
                                      )}
                                    </div>
                                    <p className="text-xs text-muted-foreground/60 border-t pt-1 mt-1">
                                      {canDrag
                                        ? "Arraste as bordas para ajustar as datas"
                                        : "Clique para abrir o cronograma"}
                                    </p>
                                  </div>
                                </TooltipContent>
                              </Tooltip>

                              {/* Floating drag label — segue o cursor */}
                              {isThisDragging && guideX !== null && (
                                <div
                                  className="absolute top-1/2 -translate-y-1/2 z-40 pointer-events-none"
                                  style={{ left: `${guideX + 14}px` }}
                                >
                                  <div className={GANTT_DRAG_TIP}>{getDragLabel(geo, dragOverride.type)}</div>
                                </div>
                              )}
                            </div>
                            {isExpanded && (
                              <DisciplinaTimelineRows
                                projetoId={row.projeto.id}
                                timelineStart={timelineStart}
                                timelineEnd={timelineEnd}
                                onNavigate={() => navigate(`/projetos/${row.projeto.id}#cronograma`)}
                                pessoaId={pessoaDoFiltro}
                                mostrarOutras={outrasAbertas.has(row.projeto.id)}
                              />
                            )}
                          </div>
                        );
                      })}
                      {comSecoes && <FaixaSecao />}
                      <ObrasTimelineRows
                        obras={obrasVisiveis}
                        isExpanded={(id) => expandedIds.has(id)}
                        onOpen={abrirObra}
                        timelineStart={timelineStart}
                        timelineEnd={timelineEnd}
                      />
                    </TooltipProvider>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
