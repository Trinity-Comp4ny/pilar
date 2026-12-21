import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  Droplets,
  HardHat,
  History,
  LocateFixed,
  MapPin,
  Moon,
  Plus,
  Search,
  Star,
  Sun,
  Sunrise,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react";
import { PageLayout } from "@/components/PageLayout";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useObras } from "@/pages/obras/hooks/useObras";
import { useCidadesSalvas } from "@/pages/obras/hooks/useCidadesSalvas";
import {
  buscarHistorico,
  buscarLocais,
  buscarPrevisao,
  climaPorCodigo,
  corTemperatura,
  diasComChuva,
  nivelUV,
  nomeDaCoordenada,
  type CategoriaClima,
  type DiaPrevisao,
  type LocalGeo,
} from "@/pages/obras/lib/clima";
import { toast } from "sonner";

const ICONE: Record<CategoriaClima, LucideIcon> = {
  sol: Sun,
  nuvem: Cloud,
  chuva: CloudRain,
  tempestade: CloudLightning,
  neve: CloudSnow,
  nevoa: CloudFog,
};

const COR_CLIMA: Record<CategoriaClima, string> = {
  sol: "text-amber-500",
  nuvem: "text-slate-400",
  chuva: "text-sky-500",
  tempestade: "text-violet-500",
  neve: "text-sky-300",
  nevoa: "text-zinc-400",
};

/**
 * Céu limpo/nublado à noite vira lua; os demais códigos não dependem do sol.
 * Só troca por lua quando sabemos que é noite (ehDia === false); na dúvida, dia.
 */
function iconeClima(cat: CategoriaClima, ehDia: boolean | undefined): LucideIcon {
  if (ehDia === false) {
    if (cat === "sol") return Moon;
    if (cat === "nuvem") return CloudMoon;
  }
  return ICONE[cat];
}
function corClima(cat: CategoriaClima, ehDia: boolean | undefined): string {
  if (ehDia === false && (cat === "sol" || cat === "nuvem")) return "text-indigo-400";
  return COR_CLIMA[cat];
}

type Alvo = { label: string; latitude: number; longitude: number };

const LAST_KEY = "pilar.clima.ultimo";
// Só o rótulo vai para o storage; as coordenadas são reencontradas nas obras/cidades salvas.
const lerUltimo = (): string | null => {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    const v = raw ? (JSON.parse(raw) as { label?: unknown }) : null;
    return typeof v?.label === "string" ? v.label : null;
  } catch {
    return null;
  }
};
const rotuloObra = (o: { nome: string; cidade?: string | null }) => (o.cidade ? `${o.nome} · ${o.cidade}` : o.nome);
const perto = (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) =>
  Math.abs(a.latitude - b.latitude) < 0.02 && Math.abs(a.longitude - b.longitude) < 0.02;

const diaSemana = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
};
const diaMes = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
};
const horaLabel = (iso: string) => `${iso.split("T")[1]?.slice(0, 2) ?? "--"}h`;

function Metrica({ icon: Icon, label, valor }: { icon: LucideIcon; label: string; valor: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2">
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs leading-none text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium text-ink">{valor}</p>
      </div>
    </div>
  );
}

function BarraTemp({ dia, weekMin, weekMax }: { dia: DiaPrevisao; weekMin: number; weekMax: number }) {
  const span = Math.max(1, weekMax - weekMin);
  const left = ((dia.tempMin - weekMin) / span) * 100;
  const width = Math.max(10, ((dia.tempMax - dia.tempMin) / span) * 100);
  return (
    <div className="relative h-1.5 w-full rounded-full bg-muted">
      <div
        className="absolute h-1.5 rounded-full"
        style={{
          left: `${left}%`,
          width: `${width}%`,
          backgroundImage: `linear-gradient(to right, ${corTemperatura(dia.tempMin)}, ${corTemperatura(dia.tempMax)})`,
        }}
      />
    </div>
  );
}

/** Diálogo de adicionar cidade (busca + escolha). */
function AddCidadeDialog({
  open,
  onOpenChange,
  onEscolher,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onEscolher: (l: LocalGeo) => void;
}) {
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<LocalGeo[]>([]);
  const [buscando, setBuscando] = useState(false);

  const buscar = async () => {
    if (q.trim().length < 2) return;
    setBuscando(true);
    try {
      const res = await buscarLocais(q.trim());
      if (res.length === 0) toast.error("Cidade não encontrada", { description: "Tente 'cidade, estado'." });
      setResultados(res.slice(0, 8));
    } catch {
      toast.error("Erro ao buscar a cidade");
    } finally {
      setBuscando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar cidade</DialogTitle>
          <DialogDescription>Busque por cidade ou "cidade, estado" (ex.: Campos, RJ).</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && buscar()}
            placeholder="Ex.: Sorocaba"
          />
          <Button variant="outline" onClick={buscar} disabled={buscando || q.trim().length < 2}>
            <Search className="h-4 w-4" />
          </Button>
        </div>
        {resultados.length > 0 && (
          <ul className="max-h-64 divide-y divide-black/5 overflow-y-auto">
            {resultados.map((l) => (
              <li key={`${l.latitude},${l.longitude}`}>
                <button
                  onClick={() => onEscolher(l)}
                  className="flex w-full items-center gap-2 px-1 py-2.5 text-left text-sm text-ink hover:bg-muted"
                >
                  <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {l.rotulo}
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function ObraClimaPage() {
  usePageTitle("Clima");
  const { data: obras = [] } = useObras();
  const comLocal = useMemo(() => obras.filter((o) => o.latitude != null && o.longitude != null), [obras]);
  const { cidades, adicionar, remover, salva } = useCidadesSalvas();

  const [ultimoLabel] = useState<string | null>(lerUltimo);
  const [escolhido, setAlvo] = useState<Alvo | null>(null);
  const alvo = useMemo<Alvo | null>(() => {
    if (escolhido) return escolhido;
    if (!ultimoLabel) return null;
    const obra = comLocal.find((o) => rotuloObra(o) === ultimoLabel);
    if (obra) return { label: ultimoLabel, latitude: obra.latitude!, longitude: obra.longitude! };
    return cidades.find((c) => c.label === ultimoLabel) ?? null;
  }, [escolhido, ultimoLabel, comLocal, cidades]);
  const [modoLocal, setModoLocal] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [localizando, setLocalizando] = useState(false);

  useEffect(() => {
    // Posição do aparelho nunca vai para o storage: só obra ou cidade escolhida.
    if (!alvo || modoLocal) return;
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify({ label: alvo.label }));
    } catch {
      /* modo privado: sem persistência */
    }
  }, [alvo, modoLocal]);

  const selecionar = (a: Alvo) => {
    setModoLocal(false);
    setAlvo(a);
  };

  const usarMinhaLocalizacao = () => {
    if (!("geolocation" in navigator)) {
      toast.error("Localização não disponível neste dispositivo");
      return;
    }
    setLocalizando(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const label = await nomeDaCoordenada(latitude, longitude);
        setAlvo({ label, latitude, longitude });
        setModoLocal(true);
        setLocalizando(false);
      },
      () => {
        toast.error("Não foi possível obter sua localização", { description: "Verifique a permissão no navegador." });
        setLocalizando(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const previsao = useQuery({
    queryKey: ["clima", alvo?.latitude, alvo?.longitude],
    enabled: !!alvo,
    staleTime: 1000 * 60 * 30,
    queryFn: () => buscarPrevisao(alvo!.latitude, alvo!.longitude),
  });
  const historico = useQuery({
    queryKey: ["clima-historico", alvo?.latitude, alvo?.longitude],
    enabled: !!alvo,
    staleTime: 1000 * 60 * 60,
    queryFn: () => buscarHistorico(alvo!.latitude, alvo!.longitude),
  });

  const dados = previsao.data;
  const chuvosos = dados ? diasComChuva(dados.dias) : [];
  const weekMin = dados ? Math.min(...dados.dias.map((d) => d.tempMin)) : 0;
  const weekMax = dados ? Math.max(...dados.dias.map((d) => d.tempMax)) : 0;
  const jaSalva = alvo ? salva(alvo) : false;

  const tabAtiva = (b: { latitude: number; longitude: number }) => !modoLocal && !!alvo && perto(alvo, b);
  const semLugares = comLocal.length === 0 && cidades.length === 0;

  return (
    <PageLayout
      header={
        <PageHeader
          title="Clima"
          primaryAction={{ label: "Adicionar cidade", onClick: () => setAddOpen(true), icon: Plus }}
        />
      }
    >
      {/* Largura toda, alinhada ao título: a coluna central de 1024 px deixava ~230 px vazios de
          cada lado num notebook e cortava a previsão por hora (auditoria de espaço, 2026-11). */}
      <div className="w-full space-y-4">
        {/* Abas de lugares (obras + cidades salvas) + minha localização */}
        <div className="flex items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-black/10">
          <button
            onClick={usarMinhaLocalizacao}
            disabled={localizando}
            className={cn(
              "-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors",
              modoLocal
                ? "border-brand font-medium text-ink"
                : "border-transparent text-muted-foreground hover:text-ink"
            )}
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {localizando ? "Localizando…" : "Minha localização"}
          </button>
          {comLocal.map((o) => (
            <button
              key={o.id}
              onClick={() =>
                selecionar({
                  label: rotuloObra(o),
                  latitude: o.latitude!,
                  longitude: o.longitude!,
                })
              }
              className={cn(
                "-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors",
                tabAtiva({ latitude: o.latitude!, longitude: o.longitude! })
                  ? "border-brand font-medium text-ink"
                  : "border-transparent text-muted-foreground hover:text-ink"
              )}
            >
              <HardHat className="h-3.5 w-3.5" />
              {o.nome}
            </button>
          ))}
          {cidades.map((c) => (
            <span
              key={`${c.latitude},${c.longitude}`}
              className={cn(
                "-mb-px flex shrink-0 items-center gap-1 whitespace-nowrap border-b-2 pl-3 pr-1.5 py-2 text-sm transition-colors",
                tabAtiva(c) ? "border-brand font-medium text-ink" : "border-transparent text-muted-foreground"
              )}
            >
              <button onClick={() => selecionar(c)} className="inline-flex items-center gap-1.5 hover:text-ink">
                <MapPin className="h-3.5 w-3.5" />
                {c.label}
              </button>
              <button
                onClick={() => remover(c)}
                aria-label={`Remover ${c.label}`}
                className="rounded-control p-0.5 hover:bg-black/10"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        {!alvo ? (
          <EmptyState
            icon={Sun}
            title={semLugares ? "Nenhum lugar ainda" : "Escolha um lugar acima"}
            description={
              semLugares
                ? "Use sua localização, ou toque em Adicionar cidade no topo para acompanhar o clima."
                : "Selecione uma obra, sua localização ou uma cidade salva para ver a previsão."
            }
            action={{ label: "Adicionar cidade", onClick: () => setAddOpen(true) }}
          />
        ) : previsao.isLoading ? (
          <Skeleton className="h-72 w-full rounded-2xl" />
        ) : previsao.isError || !dados ? (
          <EmptyState icon={Cloud} title="Não foi possível obter o clima" description="Tente novamente em instantes." />
        ) : (
          <div className="space-y-4">
            {/* Alerta de chuva no topo: é o que pede ação */}
            {chuvosos.length > 0 && (
              <div className="rounded-2xl border border-attention-soft bg-attention-soft/40 px-4 py-3 text-sm text-attention-strong">
                <span className="font-medium">Chuva prevista:</span>{" "}
                {chuvosos
                  .slice(0, 6)
                  .map((d) => `${diaSemana(d.data)} ${diaMes(d.data)}`)
                  .join(", ")}
                . Planeje serviços sensíveis (concretagem, pintura externa, içamento).
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                {alvo.label}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => (jaSalva ? remover(alvo) : adicionar(alvo))}
                className="text-muted-foreground"
              >
                <Star className={jaSalva ? "mr-1.5 h-4 w-4 fill-current text-positive-strong" : "mr-1.5 h-4 w-4"} />
                {jaSalva ? "Salva" : "Salvar"}
              </Button>
            </div>

            {/* Condição atual */}
            {(() => {
              const info = climaPorCodigo(dados.atual.code);
              const Icone = iconeClima(info.categoria, dados.atual.ehDia);
              const hoje = dados.dias[0];
              return (
                <Card className="rounded-2xl border border-black/5 bg-white">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex items-center gap-4">
                      <Icone className={cn("h-14 w-14", corClima(info.categoria, dados.atual.ehDia))} />
                      <div>
                        <p className="text-4xl font-semibold tabular-nums text-ink">{dados.atual.temp}°C</p>
                        <p className="text-sm text-muted-foreground">
                          {info.label} · sensação {dados.atual.sensacao}°C
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                      <Metrica icon={Droplets} label="Umidade" valor={`${dados.atual.umidade}%`} />
                      <Metrica icon={Wind} label="Vento" valor={`${dados.atual.vento} km/h ${dados.atual.direcao}`} />
                      <Metrica icon={Wind} label="Rajada" valor={`${dados.atual.rajada} km/h`} />
                      <Metrica icon={CloudRain} label="Precipitação" valor={`${dados.atual.precipitacao} mm`} />
                      {hoje && <Metrica icon={Sun} label="UV (máx)" valor={`${hoje.uvMax} · ${nivelUV(hoje.uvMax)}`} />}
                      {hoje?.nascer && hoje?.ocaso && (
                        <Metrica
                          icon={Sunrise}
                          label="Sol"
                          valor={`${horaLabel(hoje.nascer)}–${horaLabel(hoje.ocaso)}`}
                        />
                      )}
                    </div>
                    {historico.data && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <History className="h-3.5 w-3.5" />
                        Últimos {historico.data.totalDias} dias:{" "}
                        {historico.data.diasChuva === 0
                          ? "sem chuva registrada"
                          : `choveu em ${historico.data.diasChuva} dia${historico.data.diasChuva > 1 ? "s" : ""} · ${historico.data.chuvaMm} mm`}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })()}

            {/* 48 horas */}
            {dados.horas.length > 0 && (
              <Card className="rounded-2xl border border-black/5 bg-white">
                <CardContent className="space-y-2 p-4">
                  <h3 className="text-sm font-medium text-ink">Próximas 48 horas</h3>
                  <div className="flex gap-3 overflow-x-auto pb-1">
                    {dados.horas.map((h, i) => {
                      const catHora = climaPorCodigo(h.code).categoria;
                      const Icone = iconeClima(catHora, h.ehDia);
                      const prev = dados.horas[i - 1];
                      const novoDia = !!prev && h.hora.slice(0, 10) !== prev.hora.slice(0, 10);
                      return (
                        <Fragment key={h.hora}>
                          {novoDia && (
                            <div className="flex min-w-12 flex-col items-center justify-center gap-0.5 border-l border-black/10 pl-2 text-center">
                              <span className="text-xs font-medium capitalize text-ink">
                                {diaSemana(h.hora.slice(0, 10))}
                              </span>
                              <span className="text-xs text-muted-foreground">{diaMes(h.hora.slice(0, 10))}</span>
                            </div>
                          )}
                          <div className="flex min-w-13 flex-col items-center gap-1">
                            <span className="text-xs text-muted-foreground">
                              {i === 0 ? "Agora" : horaLabel(h.hora)}
                            </span>
                            <Icone className={cn("h-5 w-5", corClima(catHora, h.ehDia))} />
                            <span className="text-sm font-medium tabular-nums text-ink">{h.temp}°</span>
                            {h.chuvaProb > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-xs text-info-strong">
                                <Droplets className="h-3 w-3" />
                                {h.chuvaProb}%
                              </span>
                            )}
                            {h.chuvaMm > 0 && (
                              <span className="text-xs tabular-nums text-muted-foreground">{h.chuvaMm} mm</span>
                            )}
                          </div>
                        </Fragment>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 16 dias */}
            <Card className="rounded-2xl border border-black/5 bg-white">
              <CardContent className="p-4">
                <h3 className="mb-3 text-sm font-medium text-ink">Próximos 16 dias</h3>
                {/* min-w-max + overflow-x-auto: as colunas (dia, temp, barra, %,
                    mm) somam mais que 390px de largura fixa em mobile; sem isto,
                    "mm" simplesmente vazava pra fora do card sem dar pra rolar
                    até ele (achado do Matheus, 08/09). Fix pontual — o redesign
                    dessa lista pro mobile fica pra outra rodada. */}
                <ul className="divide-y divide-black/5 overflow-x-auto">
                  {dados.dias.map((d) => {
                    const info = climaPorCodigo(d.code);
                    const Icone = ICONE[info.categoria];
                    return (
                      <li key={d.data} className="flex min-w-max items-center gap-3 py-2 pr-1">
                        <span className="w-24 shrink-0 whitespace-nowrap text-sm capitalize text-ink">
                          {diaSemana(d.data)} <span className="text-xs text-muted-foreground">{diaMes(d.data)}</span>
                        </span>
                        <Icone className={cn("h-5 w-5 shrink-0", COR_CLIMA[info.categoria])} aria-label={info.label} />
                        <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                          {d.tempMin}°
                        </span>
                        <div className="min-w-[80px] flex-1">
                          <BarraTemp dia={d} weekMin={weekMin} weekMax={weekMax} />
                        </div>
                        <span className="w-8 shrink-0 text-sm font-medium tabular-nums text-ink">{d.tempMax}°</span>
                        <span className="inline-flex w-12 shrink-0 items-center justify-end gap-1 text-xs text-info-strong">
                          {d.chuvaProb > 0 && (
                            <>
                              <Droplets className="h-3 w-3" />
                              {d.chuvaProb}%
                            </>
                          )}
                        </span>
                        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                          {d.chuvaMm > 0 ? `${d.chuvaMm} mm` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <AddCidadeDialog
        key={String(addOpen)}
        open={addOpen}
        onOpenChange={setAddOpen}
        onEscolher={(l) => {
          const a = { label: l.rotulo, latitude: l.latitude, longitude: l.longitude };
          adicionar(a);
          selecionar(a);
          setAddOpen(false);
        }}
      />
    </PageLayout>
  );
}
