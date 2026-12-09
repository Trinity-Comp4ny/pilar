import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Minus, Plus, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  CAMADAS,
  anelParaCaminho,
  areaDoAmbiente,
  situacaoDaArea,
  type SituacaoArea,
  camadasDoPavimento,
  classeDoAmbiente,
  deitar,
  caixaDoPavimento,
  disciplinaDaRota,
  pavimentoComPlanta,
  type CamadaId,
  type Caixa,
  type Planta,
  type PlantaAmbiente,
  type PlantaPavimento,
} from "@/pages/obras/lib/planta";

type Props = { planta: Planta; className?: string };

const caminho = (pts: number[][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");

/** Planta por pavimento: arquitetura de base e as demais disciplinas como camadas que se liga e desliga. */
export function PlantaViewer({ planta, className }: Props) {
  const pavs = useMemo(() => planta.pavs.filter(pavimentoComPlanta), [planta]);
  const [nome, setNome] = useState(pavs.find((p) => p.comodos.length)?.nome ?? pavs[0]?.nome ?? "");
  const original = pavs.find((p) => p.nome === nome) ?? pavs[0];
  const pav = useMemo(() => original && deitar(original), [original]);
  const [ligadas, setLigadas] = useState<Set<CamadaId>>(
    new Set(["arquitetura", "estrutura", "elétrica", "hidráulica"]) // detalhes: desligado, a planta abre limpa
  );
  const [escolhido, setEscolhido] = useState<PlantaAmbiente | null>(null);

  if (!pav) return null;
  const tem = camadasDoPavimento(pav);

  return (
    <div className={cn("overflow-hidden rounded-2xl border bg-card", className)}>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Select
          value={pav.nome}
          onValueChange={(v) => {
            setNome(v);
            setEscolhido(null);
          }}
        >
          <SelectTrigger className="h-9 w-auto min-w-[10rem]" aria-label="Pavimento">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pavs.map((p) => (
              <SelectItem key={p.nome} value={p.nome}>
                {p.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex flex-wrap items-center gap-1.5">
          {CAMADAS.map((c) => {
            const enviada = tem[c.id];
            const ligada = enviada && ligadas.has(c.id);
            return (
              <Button
                key={c.id}
                variant={ligada ? "secondary" : "outline"}
                size="sm"
                disabled={!enviada}
                aria-pressed={ligada}
                title={enviada ? undefined : "Falta enviar"}
                onClick={() =>
                  setLigadas((atual) => {
                    const n = new Set(atual);
                    if (n.has(c.id)) n.delete(c.id);
                    else n.add(c.id);
                    return n;
                  })
                }
              >
                <span className={cn("mr-1.5 inline-block h-2 w-2 rounded-full bg-current", c.classe)} aria-hidden />
                {c.nome}
              </Button>
            );
          })}
        </div>
      </div>
      <Desenho key={pav.nome} pav={pav} ligadas={ligadas} escolhido={escolhido} onEscolher={setEscolhido} />
      {escolhido && <Detalhe ambiente={escolhido} onFechar={() => setEscolhido(null)} />}
    </div>
  );
}

const SITUACAO: Record<SituacaoArea, { texto: string; classe: string } | null> = {
  confere: { texto: "A área confere com o desenho", classe: "text-success-mid" },
  revisar: { texto: "Diferença entre projeto e desenho: vale revisar", classe: "text-warning-mid" },
  nao_fecha: { texto: "O desenho não fecha com a área do projeto", classe: "text-danger-mid" },
  sem_medida: null,
};

function Detalhe({ ambiente, onFechar }: { ambiente: PlantaAmbiente; onFechar: () => void }) {
  const area = areaDoAmbiente(ambiente);
  const situacao = SITUACAO[situacaoDaArea(ambiente)];
  const medida = ambiente.am ?? (area?.medida ? area.valor : null);
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-t px-3 py-3 text-sm">
      <div className="space-y-1">
        <p className="font-semibold text-ink">{ambiente.n}</p>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
          <div>
            <dt className="text-xs">Área no projeto</dt>
            <dd className="font-medium text-ink">{ambiente.a ? `${formatDecimal(ambiente.a)} m²` : "Não escrita"}</dd>
          </div>
          <div>
            <dt className="text-xs">Área medida no desenho</dt>
            <dd className="font-medium text-ink">{medida ? `${formatDecimal(medida)} m²` : "Sem medida"}</dd>
          </div>
        </dl>
        {ambiente.contorno === false && (
          <p className="text-xs text-muted-foreground">
            O contorno lido não fechou com as paredes: vale a área escrita no projeto.
          </p>
        )}
        {situacao && <p className={cn("text-xs font-medium", situacao.classe)}>{situacao.texto}</p>}
        {!ambiente.a && medida && <Badge variant="secondary">Só medida no desenho</Badge>}
      </div>
      <Button variant="ghost" size="sm" onClick={onFechar}>
        Fechar
      </Button>
    </div>
  );
}

type DesenhoProps = {
  pav: PlantaPavimento;
  ligadas: Set<CamadaId>;
  escolhido: PlantaAmbiente | null;
  onEscolher: (a: PlantaAmbiente | null) => void;
};

function Desenho({ pav, ligadas, escolhido, onEscolher }: DesenhoProps) {
  // y do desenho sobe; o da tela desce: o grupo é espelhado e a caixa acompanha
  const inicial = useMemo(() => {
    const c = caixaDoPavimento(pav);
    return { ...c, y: -(c.y + c.h) };
  }, [pav]);
  const [vista, setVista] = useState<Caixa>(inicial);
  const arraste = useRef<{ x: number; y: number; vista: Caixa; moveu: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const tem = camadasDoPavimento(pav);
  const ligada = (c: CamadaId) => tem[c] && ligadas.has(c);

  const segmentos = useMemo(() => pav.base.map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join(""), [pav]);
  const detalhes = useMemo(() => (pav.detalhes ?? []).map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join(""), [pav]);
  const rotas = useMemo(() => {
    const por: Record<CamadaId, string[]> = {
      arquitetura: [],
      detalhes: [],
      estrutura: [],
      elétrica: [],
      hidráulica: [],
    };
    for (const r of pav.rotas) por[disciplinaDaRota(r.s)].push(caminho(r.p));
    return { elétrica: por.elétrica.join(""), hidráulica: por.hidráulica.join("") };
  }, [pav]);

  const zoom = (fator: number, cx?: number, cy?: number) =>
    setVista((v) => {
      const px = cx ?? v.x + v.w / 2;
      const py = cy ?? v.y + v.h / 2;
      const w = Math.min(Math.max(v.w * fator, inicial.w / 40), inicial.w * 4);
      const f = w / v.w;
      return { x: px - (px - v.x) * f, y: py - (py - v.y) * f, w, h: v.h * f };
    });

  const noDesenho = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return {
      x: vista.x + ((e.clientX - r.left) / r.width) * vista.w,
      // a caixa está em coordenadas já espelhadas: y de tela = -y do desenho
      y: vista.y + ((e.clientY - r.top) / r.height) * vista.h,
    };
  };

  const aoPressionar = (e: ReactPointerEvent<SVGSVGElement>) => {
    arraste.current = { x: e.clientX, y: e.clientY, vista, moveu: false };
  };
  const aoMover = (e: ReactPointerEvent<SVGSVGElement>) => {
    const a = arraste.current;
    if (!a) return;
    const r = svg.current!.getBoundingClientRect();
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (!a.moveu) {
      if (Math.abs(dx) + Math.abs(dy) <= 4) return;
      // só agora é arraste: capturar antes engoliria o clique no ambiente
      (e.currentTarget as SVGSVGElement).setPointerCapture?.(e.pointerId);
      a.moveu = true;
    }
    setVista({ ...a.vista, x: a.vista.x - (dx / r.width) * a.vista.w, y: a.vista.y - (dy / r.height) * a.vista.h });
  };
  const moveu = useRef(false);
  const aoSoltar = () => {
    moveu.current = arraste.current?.moveu ?? false;
    arraste.current = null;
  };

  const ambientes = ligada("arquitetura") ? pav.comodos : [];
  const tamanhoTexto = Math.max(vista.w, vista.h) / 85;

  return (
    <div className="relative">
      <svg
        ref={svg}
        role="img"
        aria-label={`Planta do pavimento ${pav.nome}`}
        viewBox={`${vista.x} ${vista.y} ${vista.w} ${vista.h}`}
        className="h-[70vh] min-h-[22rem] w-full touch-none select-none bg-surface-muted/40"
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        onWheel={(e) => {
          const p = noDesenho(e);
          zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
        }}
      >
        <g transform="scale(1,-1)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {ligada("arquitetura") && (
            <>
              <g className="text-brand">
                {ambientes
                  .filter((c) => !c.poly?.length)
                  .map((c) => (
                    <circle
                      key={`m-${c.n}-${c.x}-${c.y}`}
                      cx={c.x}
                      cy={c.y}
                      r={tamanhoTexto * 1.8}
                      fill="currentColor"
                      fillOpacity={escolhido === c ? 0.4 : 0.12}
                      stroke="currentColor"
                      strokeDasharray="4 3"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                      className="cursor-pointer transition-[fill-opacity] hover:[fill-opacity:0.28]"
                      onClick={() => !moveu.current && onEscolher(escolhido === c ? null : c)}
                    />
                  ))}
                {ambientes.flatMap((c) =>
                  (c.poly ?? []).map((anel, i) => (
                    <path
                      key={`${c.n}-${c.x}-${c.y}-${i}`}
                      d={anelParaCaminho(anel)}
                      stroke="currentColor"
                      strokeWidth={escolhido === c ? 2.5 : 1.2}
                      vectorEffect="non-scaling-stroke"
                      fill="currentColor"
                      fillOpacity={escolhido === c ? 0.5 : 0.24}
                      className={cn(
                        "cursor-pointer transition-[fill-opacity] hover:[fill-opacity:0.38]",
                        classeDoAmbiente(c.n)
                      )}
                      onClick={() => !moveu.current && onEscolher(escolhido === c ? null : c)}
                    />
                  ))
                )}
              </g>
              <path
                d={segmentos}
                stroke="currentColor"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                className="pointer-events-none text-ink"
              />
            </>
          )}
          {ligada("detalhes") && (
            <path
              d={detalhes}
              stroke="currentColor"
              strokeWidth={0.8}
              vectorEffect="non-scaling-stroke"
              className="text-muted-foreground"
            />
          )}
          {ligada("elétrica") && (
            <path
              d={rotas.elétrica}
              stroke="currentColor"
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
              className="text-warning-mid"
            />
          )}
          {ligada("hidráulica") && (
            <path
              d={rotas.hidráulica}
              stroke="currentColor"
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
              className="text-info-mid"
            />
          )}
          {ligada("estrutura") &&
            pav.pilares.map((p, i) => (
              <path
                key={`p${i}`}
                d={anelParaCaminho(p.poly)}
                fill="currentColor"
                stroke="none"
                className="text-highlight-mid"
              />
            ))}
          {ligada("estrutura") &&
            pav.vigas.map((v, i) => (
              <path
                key={`v${i}`}
                d={caminho(v.p)}
                stroke="currentColor"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                className="text-highlight-mid"
              />
            ))}
        </g>
        {ambientes.map((c) => {
          const area = areaDoAmbiente(c);
          return (
            <text
              key={`t-${c.n}-${c.x}-${c.y}`}
              x={c.x}
              y={-c.y}
              fontSize={tamanhoTexto}
              textAnchor="middle"
              className="pointer-events-none fill-current text-ink"
            >
              <tspan x={c.x} fontWeight={600}>
                {c.n}
              </tspan>
              {area && (
                <tspan x={c.x} dy={tamanhoTexto * 1.15} className="fill-current text-muted-foreground">
                  {area.medida ? "≈ " : ""}
                  {formatDecimal(area.valor, 1)} m²
                </tspan>
              )}
            </text>
          );
        })}
      </svg>
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <Button variant="outline" size="icon" aria-label="Aproximar" onClick={() => zoom(1 / 1.4)}>
          <Plus className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="icon" aria-label="Afastar" onClick={() => zoom(1.4)}>
          <Minus className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="icon" aria-label="Enquadrar" onClick={() => setVista(inicial)}>
          <Maximize2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
