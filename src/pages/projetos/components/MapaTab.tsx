import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { usePermissions } from "@/hooks/usePermissions";
import { toast } from "sonner";
import { dataDaPlaca, PLACA_LABEL, PLACA_STATUS, placaStatusDe, type PlacaStatus } from "@/lib/placa";
import { FilterSelect } from "@/components/filters/FilterBar";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { MapaDetalheSheet } from "./MapaDetalheSheet";
import { MapaLista } from "./MapaLista";
import {
  MapPin,
  ExternalLink,
  Search,
  Layers,
  Crosshair,
  Maximize,
  Minimize,
  AlertCircle,
  Building2,
} from "lucide-react";

import type { Map as LeafletMap } from "leaflet";
import {
  OBRA_STATUS_NO_MAPA,
  STATUS_MARKER_COLORS,
  TILE_LAYERS,
  estaNaArea,
  temCoordenadaValida,
  type AreaVisivel,
  type ProjetoMapa,
  type TileLayerKey,
} from "@/pages/mapa/constants";
import { EmptyState } from "@/components/EmptyState";
import { supabase } from "@/integrations/supabase/client";
import { PROJECT_STATUS, type ProjectStatus } from "@/constants";
import { cn } from "@/lib/utils";

import { Skeleton } from "@/components/ui/skeleton";

// Leaflet + react-leaflet + cluster + CSS vivem em MapCanvas, carregado sob
// demanda: só entram no bundle quando a aba do Mapa monta, não no inicial.
const MapCanvas = lazy(() => import("@/pages/mapa/MapCanvas"));

// Linha do mapa antes de saber se tem coordenada válida (latitude/longitude podem vir nulas).
type ProjetoMapaLinha = Omit<ProjetoMapa, "latitude" | "longitude"> & {
  latitude: number | null;
  longitude: number | null;
};

export function MapaTab({ toolbarSlot }: { toolbarSlot?: HTMLElement | null } = {}) {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const [searchParams] = useSearchParams();
  const podeVerProjetos = can("projetos", "view");
  const podeVerObras = can("obras", "view");
  // O botão Mapa de Obras abre este mesmo mapa já em "Obras" (?ver=obras).
  const [ver, setVer] = useState<string>(() => {
    const v = searchParams.get("ver");
    return v === "obras" || v === "projetos" ? v : "ambos";
  });
  const [placaFilter, setPlacaFilter] = useState<string>("todas");
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedProjeto, setSelectedProjeto] = useState<ProjetoMapa | null>(null);
  const [sheetProjeto, setSheetProjeto] = useState<ProjetoMapa | null>(null);
  const [tileKey, setTileKey] = useState<TileLayerKey>("rua");
  const [tileMenuOpen, setTileMenuOpen] = useState(false);
  const [area, setArea] = useState<AreaVisivel | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [semCoordenadasExpanded, setSemCoordenadasExpanded] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      wrapperRef.current?.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }, []);

  const {
    data: projetosDoMapa = [],
    isLoading: carregandoProjetos,
    isError: erroProjetos,
    refetch: refetchProjetos,
  } = useQuery({
    queryKey: ["projetos-mapa"],
    enabled: podeVerProjetos,
    queryFn: async (): Promise<ProjetoMapaLinha[]> => {
      // projetos_safe mascara valor_contrato sem financeiro. View não embeda
      // clientes(nome) via PostgREST (sem FK visível) — resolve à parte.
      const { data, error } = await supabase
        .from("projetos_safe")
        .select(
          "id, nome, codigo_projeto, status, localizacao, latitude, longitude, valor_contrato, area_m2, prioridade, data_inicio, data_previsao, cliente_id, placa_status"
        )
        .limit(1000);

      if (error) throw error;

      const clienteIds = [...new Set((data ?? []).map((p) => p.cliente_id).filter((id): id is string => !!id))];
      const nomeByClienteId = new Map<string, string>();
      if (clienteIds.length > 0) {
        const { data: clientesData } = await supabase.from("clientes").select("id, nome").in("id", clienteIds);
        for (const c of clientesData ?? []) nomeByClienteId.set(c.id, c.nome);
      }

      return (data || []).map((p) => ({
        tipo: "projeto" as const,
        placa_status: placaStatusDe(p.placa_status),
        id: p.id as string,
        nome: p.nome as string,
        codigo_projeto: p.codigo_projeto ?? "—",
        status: p.status as ProjectStatus,
        localizacao: p.localizacao,
        latitude: p.latitude,
        longitude: p.longitude,
        valor_contrato: p.valor_contrato,
        cliente_nome: p.cliente_id ? (nomeByClienteId.get(p.cliente_id) ?? null) : null,
        cliente_id: p.cliente_id,
        data_inicio: p.data_inicio,
        data_previsao: p.data_previsao,
        area_m2: p.area_m2,
        prioridade: p.prioridade,
      }));
    },
    staleTime: 1000 * 60 * 5,
  });

  const {
    data: obrasDoMapa = [],
    isLoading: carregandoObras,
    isError: erroObras,
    refetch: refetchObras,
  } = useQuery({
    queryKey: ["obras-mapa"],
    enabled: podeVerObras,
    queryFn: async (): Promise<ProjetoMapaLinha[]> => {
      const { data, error } = await supabase
        .from("obras")
        .select(
          "id, nome, status, localizacao, latitude, longitude, data_inicio_prevista, data_fim_prevista, cliente_id, placa_status"
        )
        .is("deleted_at", null)
        .limit(1000);
      if (error) throw error;

      const clienteIds = [...new Set((data ?? []).map((o) => o.cliente_id).filter((id): id is string => !!id))];
      const nomeByClienteId = new Map<string, string>();
      if (clienteIds.length > 0) {
        const { data: clientesData } = await supabase.from("clientes").select("id, nome").in("id", clienteIds);
        for (const c of clientesData ?? []) nomeByClienteId.set(c.id, c.nome);
      }

      return (data ?? []).map((o) => ({
        tipo: "obra" as const,
        placa_status: placaStatusDe(o.placa_status),
        id: o.id,
        nome: o.nome,
        codigo_projeto: "—",
        status: OBRA_STATUS_NO_MAPA[o.status] ?? "Planejamento",
        localizacao: o.localizacao,
        latitude: o.latitude as number,
        longitude: o.longitude as number,
        valor_contrato: null,
        cliente_nome: o.cliente_id ? (nomeByClienteId.get(o.cliente_id) ?? null) : null,
        cliente_id: o.cliente_id,
        data_inicio: o.data_inicio_prevista,
        data_previsao: o.data_fim_prevista,
        area_m2: null,
        prioridade: null,
      }));
    },
    staleTime: 1000 * 60 * 5,
  });

  const isLoading = (podeVerProjetos && carregandoProjetos) || (podeVerObras && carregandoObras);
  const isError = (podeVerProjetos && erroProjetos) || (podeVerObras && erroObras);

  // Quem escolhe "Obras" ou "Projetos" vê só aquele tipo; "Ambos" junta os dois.
  const todosOsProjetos = useMemo(
    () => [...(ver === "obras" ? [] : projetosDoMapa), ...(ver === "projetos" ? [] : obrasDoMapa)],
    [ver, projetosDoMapa, obrasDoMapa]
  );

  const { projetos, semCoordenadas } = useMemo(() => {
    const com: ProjetoMapa[] = [];
    const sem: ProjetoMapaLinha[] = [];
    for (const p of todosOsProjetos) {
      if (temCoordenadaValida(p.latitude, p.longitude)) {
        com.push(p as ProjetoMapa);
      } else {
        sem.push(p);
      }
    }
    return { projetos: com, semCoordenadas: sem };
  }, [todosOsProjetos]);

  const filtrados = useMemo(
    () =>
      projetos.filter(
        (p) =>
          (statusFilter === "todos" || p.status === statusFilter) &&
          (placaFilter === "todas" || p.placa_status === placaFilter)
      ),
    [projetos, statusFilter, placaFilter]
  );

  const semPlaca = useMemo(() => filtrados.filter((p) => p.placa_status === "nao_instalada").length, [filtrados]);

  const rotaDe = (p: { tipo: string; id: string }) => (p.tipo === "obra" ? `/obras/${p.id}` : `/projetos/${p.id}`);

  const trocarPlaca = useCallback(
    async (item: ProjetoMapa, status: PlacaStatus) => {
      const { error } = await supabase
        .from(item.tipo === "obra" ? "obras" : "projetos")
        .update({ placa_status: status, placa_data: dataDaPlaca(status) })
        .eq("id", item.id);
      if (error) {
        toast.error("Não foi possível atualizar a placa", { description: "Tente de novo." });
        return;
      }
      setSheetProjeto({ ...item, placa_status: status });
      await Promise.all([refetchProjetos(), refetchObras()]);
    },
    [refetchProjetos, refetchObras]
  );

  const contagemPorStatus = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of filtrados) {
      counts[p.status] = (counts[p.status] || 0) + 1;
    }
    return counts;
  }, [filtrados]);

  const clientesAgrupados = useMemo(() => {
    type ClienteEntry = { id: string | null; nome: string; projetos: ProjetoMapa[] };
    const acc: Record<string, ClienteEntry> = {};
    for (const p of projetos) {
      const key = p.cliente_id ?? "__sem_cliente__";
      if (!acc[key]) acc[key] = { id: p.cliente_id, nome: p.cliente_nome ?? "Sem cliente", projetos: [] };
      acc[key].projetos.push(p);
    }
    return Object.values(acc).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [projetos]);

  const handleLegendClick = useCallback((status: string) => {
    setStatusFilter((prev) => (prev === status ? "todos" : status));
  }, []);

  const handleFitBounds = useCallback(() => {
    if (!mapRef.current || filtrados.length === 0) return;
    const bounds = filtrados.map((p) => [p.latitude, p.longitude] as [number, number]);
    mapRef.current.flyToBounds(bounds, { padding: [40, 40], maxZoom: 14, duration: 0.8 });
  }, [filtrados]);

  const handleSearchSelect = useCallback(
    (projetoId: string) => {
      const projeto = projetos.find((p) => p.id === projetoId);
      if (projeto) {
        setSelectedProjeto(projeto);
        setSearchOpen(false);
      }
    },
    [projetos]
  );

  const handleClienteSelect = useCallback(
    (clienteId: string | null) => {
      const key = clienteId ?? "__sem_cliente__";
      const clienteProjetos = clientesAgrupados.find((c) => (c.id ?? "__sem_cliente__") === key)?.projetos ?? [];
      setSearchOpen(false);
      if (!mapRef.current || clienteProjetos.length === 0) return;
      const bounds = clienteProjetos.map((p) => [p.latitude, p.longitude] as [number, number]);
      mapRef.current.flyToBounds(bounds, { padding: [60, 60], maxZoom: 14, duration: 1 });
    },
    [clientesAgrupados]
  );

  const handleMarkerClick = useCallback((p: ProjetoMapa) => {
    setSheetProjeto(p);
  }, []);

  // Objeto novo a cada escolha: tocar de novo no mesmo item volta a levar até ele.
  const irAte = useCallback((p: ProjetoMapa) => setSelectedProjeto({ ...p }), []);

  const controles = (
    <div className="flex flex-wrap items-center gap-2">
      <Popover open={searchOpen} onOpenChange={setSearchOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="h-9 text-sm gap-1.5">
            <Search className="h-4 w-4" />
            Localizar
            {filtrados.length > 0 && (
              <span className="ml-0.5 rounded-tag bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground leading-none">
                {filtrados.length}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[300px] p-0" align="end">
          <Command>
            <CommandInput placeholder="Buscar projeto ou cliente..." />
            <CommandList>
              <CommandEmpty>Nenhum resultado encontrado.</CommandEmpty>
              <CommandGroup heading="Projetos">
                {filtrados.map((p) => (
                  <CommandItem key={p.id} value={p.nome} onSelect={() => handleSearchSelect(p.id)} className="gap-2">
                    <div
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: STATUS_MARKER_COLORS[p.status] || "hsl(var(--status-unknown))" }}
                    />
                    <span className="truncate">{p.nome}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading="Clientes">
                {clientesAgrupados.map((c) => (
                  <CommandItem
                    key={c.id ?? "__sem_cliente__"}
                    value={`cliente ${c.nome}`}
                    onSelect={() => handleClienteSelect(c.id)}
                    className="gap-2"
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{c.nome}</span>
                    <span className="ml-auto text-xs text-muted-foreground shrink-0">{c.projetos.length}p</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {podeVerProjetos && podeVerObras && (
        <FilterSelect
          label="Mostrar"
          value={ver}
          emptyValue="ambos"
          onChange={setVer}
          options={[
            { value: "ambos", label: "Projetos e obras" },
            { value: "projetos", label: "Só projetos" },
            { value: "obras", label: "Só obras" },
          ]}
        />
      )}

      <FilterSelect
        label="Placa"
        value={placaFilter}
        emptyValue="todas"
        onChange={setPlacaFilter}
        options={[
          { value: "todas", label: "Todas as placas" },
          ...PLACA_STATUS.map((s) => ({ value: s, label: PLACA_LABEL[s] })),
        ]}
      />

      <FilterSelect
        label="Status"
        value={statusFilter}
        emptyValue="todos"
        onChange={setStatusFilter}
        options={[
          { value: "todos", label: "Todos os status" },
          ...Object.values(PROJECT_STATUS).map((st) => ({ value: st, label: st })),
        ]}
      />
    </div>
  );

  return (
    // Desktop: o mapa ocupa a altura que sobra na página (era `100dvh - 320px`).
    <div
      role="tabpanel"
      id="projetos-tabpanel-mapa"
      aria-labelledby="projetos-tab-mapa"
      className="md:flex md:min-h-0 md:flex-1 md:flex-col"
    >
      {/* Controles do mapa (busca + status): na barra de filtros da página quando há onde pôr,
          em vez de uma linha só para eles acima do mapa (auditoria de espaço, 2026-11). */}
      {toolbarSlot ? createPortal(controles, toolbarSlot) : <div className="mb-3 flex justify-end">{controles}</div>}

      {isLoading ? (
        <Skeleton className="h-[60dvh] w-full rounded-xl" />
      ) : isError ? (
        <EmptyState
          icon={MapPin}
          title="Não foi possível carregar o mapa"
          description="Houve um erro ao buscar os projetos. Atualize a página em instantes."
        />
      ) : projetos.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="Nenhum projeto com localização geográfica encontrado"
          description="Projetos precisam ter endereço com coordenadas para aparecer no mapa."
        />
      ) : (
        <>
          {semCoordenadas.length > 0 && (
            <div className="mb-3 rounded-md bg-muted/50 border text-xs overflow-hidden">
              <button
                type="button"
                onClick={() => setSemCoordenadasExpanded((v) => !v)}
                className="w-full flex items-center gap-2 px-3 py-2 text-muted-foreground hover:bg-muted/80 transition-colors"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="text-left">
                  <span className="font-medium text-foreground">{semCoordenadas.length}</span>{" "}
                  {semCoordenadas.length === 1 ? "projeto não aparece" : "projetos não aparecem"} no mapa: o endereço
                  cadastrado ainda não tem latitude e longitude. Abra o projeto e salve o endereço para posicioná-lo.
                </span>
                <span className="ml-auto text-xs text-muted-foreground/70">
                  {semCoordenadasExpanded ? "ocultar ▲" : "ver projetos ▼"}
                </span>
              </button>
              {semCoordenadasExpanded && (
                <div className="border-t divide-y divide-border/50">
                  {semCoordenadas.map((p) => (
                    <button
                      key={`${p.tipo}-${p.id}`}
                      type="button"
                      onClick={() => navigate(rotaDe(p))}
                      className="w-full flex items-center gap-2 px-3 py-2 hover:bg-muted transition-colors text-left"
                    >
                      <MapPin className="h-3 w-3 shrink-0 text-muted-foreground/50" />
                      <span className="truncate text-foreground">{p.nome}</span>
                      {p.cliente_nome && (
                        <span className="ml-auto shrink-0 text-muted-foreground/60">{p.cliente_nome}</span>
                      )}
                      <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground/50" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Legenda clicável com contagem por status */}
          <div className="flex items-center gap-4 mb-3 flex-wrap">
            {Object.entries(STATUS_MARKER_COLORS).map(([status, color]) => {
              const count = contagemPorStatus[status] || 0;
              const isActive = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => handleLegendClick(status)}
                  aria-pressed={isActive}
                  title={isActive ? "Clique para limpar o filtro" : `Clique para filtrar por ${status}`}
                  className={cn(
                    "flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-md cursor-pointer border border-transparent transition-colors hover:bg-muted",
                    isActive
                      ? "text-foreground font-medium bg-muted border-border"
                      : statusFilter !== "todos"
                        ? "text-muted-foreground/40"
                        : "text-muted-foreground"
                  )}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 transition-transform"
                    style={{
                      background: color,
                      transform: isActive ? "scale(1.2)" : "scale(1)",
                      boxShadow: isActive ? `0 0 0 2px ${color}40` : "none",
                    }}
                  />
                  {status} ({count})
                </button>
              );
            })}
            <span className="text-xs text-muted-foreground ml-auto">
              {filtrados.length} no mapa
              {semPlaca > 0 && <span className="ml-2 font-medium text-foreground">· {semPlaca} sem placa</span>}
            </span>
          </div>

          <div className="flex flex-col gap-3 md:min-h-0 md:flex-1 md:flex-row">
            <div
              ref={wrapperRef}
              className={cn(
                "rounded-lg overflow-hidden border relative bg-muted",
                !isFullscreen && "h-[calc(100dvh-320px)] md:h-auto md:min-w-0 md:flex-1"
              )}
              style={{ height: isFullscreen ? "100dvh" : undefined, minHeight: "420px" }}
            >
              {/* Seletor de camada */}
              <div className="absolute bottom-8 left-3 z-1000">
                {tileMenuOpen && (
                  <div className="mb-1 flex flex-col gap-1 bg-background/95 backdrop-blur-sm rounded-lg border shadow-md p-1">
                    {(Object.entries(TILE_LAYERS) as [TileLayerKey, (typeof TILE_LAYERS)[TileLayerKey]][]).map(
                      ([key, layer]) => {
                        const Icon = layer.icon;
                        const active = tileKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              setTileKey(key);
                              setTileMenuOpen(false);
                            }}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                              active
                                ? "bg-brand text-ink"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            {layer.label}
                          </button>
                        );
                      }
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setTileMenuOpen((o) => !o)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-background/95 backdrop-blur-sm shadow-md text-xs font-medium text-foreground hover:bg-muted transition-colors"
                >
                  {(() => {
                    const Icon = TILE_LAYERS[tileKey].icon;
                    return <Icon className="h-3.5 w-3.5 shrink-0" />;
                  })()}
                  {TILE_LAYERS[tileKey].label}
                  <Layers className="h-3 w-3 text-muted-foreground" />
                </button>
              </div>

              {/* Botões de controle */}
              <div className="absolute bottom-8 right-3 z-1000 flex flex-col gap-1">
                <button
                  type="button"
                  title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                  onClick={handleFullscreen}
                  className="flex items-center justify-center w-9 h-9 rounded-lg border bg-background/95 backdrop-blur-sm shadow-md text-foreground hover:bg-muted transition-colors"
                >
                  {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  title="Centralizar todos os projetos"
                  onClick={handleFitBounds}
                  className="flex items-center justify-center w-9 h-9 rounded-lg border bg-background/95 backdrop-blur-sm shadow-md text-foreground hover:bg-muted transition-colors"
                >
                  <Crosshair className="h-4 w-4" />
                </button>
              </div>

              {filtrados.length === 0 && (
                <div className="absolute inset-0 z-999 flex items-center justify-center pointer-events-none">
                  <div className="bg-background/90 backdrop-blur-sm border rounded-lg px-5 py-4 text-center shadow-md">
                    <MapPin className="h-8 w-8 mx-auto mb-2 opacity-40 text-muted-foreground" />
                    <p className="text-sm font-medium">Nenhum projeto com este status</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Altere o filtro para ver projetos no mapa.</p>
                  </div>
                </div>
              )}

              <Suspense fallback={<Skeleton className="absolute inset-0 z-500 rounded-none" />}>
                <MapCanvas
                  filtrados={filtrados}
                  tileKey={tileKey}
                  selectedProjeto={selectedProjeto}
                  mapRef={mapRef}
                  onMarkerClick={handleMarkerClick}
                  onArea={setArea}
                />
              </Suspense>
            </div>
            {filtrados.length > 0 && (
              <MapaLista
                corDe={(p) => STATUS_MARKER_COLORS[p.status] ?? "hsl(var(--status-unknown))"}
                itens={filtrados}
                naArea={(p) => estaNaArea(p, area)}
                onEscolher={irAte}
              />
            )}
          </div>
        </>
      )}

      <MapaDetalheSheet
        item={sheetProjeto}
        onClose={() => setSheetProjeto(null)}
        onTrocarPlaca={trocarPlaca}
        onAbrir={(item) => {
          navigate(rotaDe(item));
          setSheetProjeto(null);
        }}
      />
    </div>
  );
}
