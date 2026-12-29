import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  CAMADAS,
  ambientesDaParede,
  anelParaCaminho,
  areaDoAmbiente,
  situacaoDaArea,
  type SituacaoArea,
  camadasDoPavimento,
  classeDoAmbiente,
  deitar,
  nomeSalvo,
  caixaDoPavimento,
  disciplinaDaRota,
  pavimentoComPlanta,
  textoQueCabe,
  type CamadaId,
  type Caixa,
  type Planta,
  type PlantaAmbiente,
  type PlantaPavimento,
} from "@/pages/obras/lib/planta";
import {
  avancosDoPavimento,
  faixaDoAvanco,
  marcacoesSemAmbiente,
  textoDoAvanco,
  type AmbienteSalvo,
  type EtapaId,
  type SituacaoEtapa,
} from "@/pages/obras/lib/avancoPorAmbiente";
import { AvancoDoPavimento, EtapasDoAmbiente } from "./AvancoDoAmbiente";

type Props = {
  planta: Planta;
  /** Nomes que a pessoa deu aos ambientes (valem sobre o nome lido) e as etapas marcadas em cada um. */
  nomes?: AmbienteSalvo[];
  /** Ausente: o nome não é editável. Recebe o ambiente como foi lido. */
  onRenomear?: (pavimento: string, ambiente: PlantaAmbiente, nome: string) => Promise<unknown>;
  /** Ausente: o andamento é só leitura. */
  onMarcar?: (pavimento: string, ambiente: PlantaAmbiente, etapa: EtapaId, situacao: SituacaoEtapa) => Promise<unknown>;
  className?: string;
};

const caminho = (pts: number[][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");

/** Planta por pavimento: arquitetura de base e as demais disciplinas como camadas que se liga e desliga. */
export function PlantaViewer({ planta, nomes, onRenomear, onMarcar, className }: Props) {
  const pavs = useMemo(() => planta.pavs.filter(pavimentoComPlanta), [planta]);
  const [nome, setNome] = useState(pavs.find((p) => p.comodos.length)?.nome ?? pavs[0]?.nome ?? "");
  const original = pavs.find((p) => p.nome === nome) ?? pavs[0];
  const renomeado = useMemo(
    () =>
      original && {
        ...original,
        comodos: original.comodos.map((c) => {
          const salvo = nomeSalvo(nomes ?? [], original.nome, c);
          return salvo ? { ...c, n: salvo.nome } : c;
        }),
      },
    [original, nomes]
  );
  // no celular a tela é alta: a planta comprida fica em pé
  const celular = useIsMobile();
  const pav = useMemo(() => renomeado && (celular ? renomeado : deitar(renomeado)), [renomeado, celular]);
  const [ligadas, setLigadas] = useState<Set<CamadaId>>(
    new Set(["arquitetura", "estrutura", "elétrica", "hidráulica"]) // detalhes: desligado, a planta abre limpa
  );
  const [selecao, setSelecao] = useState<Selecao>(null);
  const salvos = useMemo(() => nomes ?? [], [nomes]);
  const avancos = useMemo(
    () => (original ? avancosDoPavimento(original.nome, original.comodos, salvos) : []),
    [original, salvos]
  );
  const temMarcacao = salvos.some((s) => !!s.obra_ambiente_etapa?.length);
  // abre no avanço quando já existe marcação; a pessoa troca quando quiser
  const [escolha, setEscolha] = useState<boolean | null>(null);
  const verAvanco = escolha ?? temMarcacao;

  if (!pav || !original) return null;
  const tem = camadasDoPavimento(pav);
  const ambiente = selecao?.tipo === "ambiente" ? pav.comodos[selecao.i] : undefined;
  const parede = selecao?.tipo === "parede" ? pav.paredes?.[selecao.i] : undefined;

  return (
    <div className={cn("overflow-hidden rounded-2xl border bg-card", className)}>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        {(temMarcacao || onMarcar) && pav.comodos.length > 0 && (
          <Button
            variant={verAvanco ? "brand" : "outline"}
            size="sm"
            aria-pressed={verAvanco}
            onClick={() => setEscolha(!verAvanco)}
          >
            Avanço
          </Button>
        )}
        <Select
          value={pav.nome}
          onValueChange={(v) => {
            setNome(v);
            setSelecao(null);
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
      <Desenho
        key={`${pav.nome}-${celular}`}
        pav={pav}
        avancos={verAvanco ? avancos : null}
        ligadas={ligadas}
        selecao={selecao}
        onSelecionar={setSelecao}
      />
      {verAvanco && pav.comodos.length > 0 && (
        <AvancoDoPavimento
          nomes={pav.comodos.map((c) => c.n)}
          avancos={avancos}
          semAmbiente={marcacoesSemAmbiente(planta, salvos)}
          selecionado={selecao?.tipo === "ambiente" ? selecao.i : undefined}
          onSelecionar={(i) => setSelecao({ tipo: "ambiente", i })}
        />
      )}
      {ambiente && selecao && (
        <Painel>
          <Detalhe
            key={`${pav.nome}-${selecao.i}`}
            ambiente={ambiente}
            onRenomear={onRenomear && ((n) => onRenomear(original.nome, original.comodos[selecao.i], n))}
            onFechar={() => setSelecao(null)}
          />
          {(onMarcar || avancos[selecao.i] !== null) && (
            <EtapasDoAmbiente
              marcadas={nomeSalvo(salvos, original.nome, original.comodos[selecao.i])?.obra_ambiente_etapa ?? []}
              onMarcar={
                onMarcar && ((etapa, situacao) => onMarcar(original.nome, original.comodos[selecao.i], etapa, situacao))
              }
            />
          )}
        </Painel>
      )}
      {parede && (
        <Painel>
          <DetalheDaParede pav={pav} parede={parede} onFechar={() => setSelecao(null)} />
        </Painel>
      )}
    </div>
  );
}

type Selecao = { tipo: "ambiente" | "parede"; i: number } | null;

/** Preso ao pé da janela, por cima da planta: abaixo dela o clique parecia não fazer nada. */
function Painel({ children }: { children: ReactNode }) {
  return createPortal(
    <section
      aria-label="Detalhes da seleção"
      className="fixed inset-x-3 bottom-20 z-40 mx-auto max-h-[50vh] max-w-md overflow-y-auto rounded-2xl border bg-card shadow-lg md:bottom-4"
    >
      {children}
    </section>,
    document.body
  );
}

function DetalheDaParede({ pav, parede, onFechar }: { pav: PlantaPavimento; parede: number[]; onFechar: () => void }) {
  const [x0, y0, x1, y1] = parede;
  const comprimento = Math.max(x1 - x0, y1 - y0);
  const espessura = Math.min(x1 - x0, y1 - y0);
  const vizinhos = ambientesDaParede(pav, parede).map((c) => c.n);
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
      <div className="space-y-1">
        <p className="font-semibold text-ink">
          {vizinhos.length > 1
            ? `Parede entre ${vizinhos.slice(0, -1).join(", ")} e ${vizinhos.at(-1)}`
            : vizinhos.length
              ? `Parede de ${vizinhos[0]}`
              : "Parede"}
        </p>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
          <div>
            <dt className="text-xs">Comprimento</dt>
            <dd className="font-medium text-ink">{formatDecimal(comprimento)} m</dd>
          </div>
          <div>
            <dt className="text-xs">Espessura no desenho</dt>
            <dd className="font-medium text-ink">{Math.round(espessura * 100)} cm</dd>
          </div>
        </dl>
      </div>
      <Button variant="ghost" size="sm" onClick={onFechar}>
        Fechar
      </Button>
    </div>
  );
}

function Nome({ nome, onRenomear }: { nome: string; onRenomear: (n: string) => Promise<unknown> }) {
  const [valor, setValor] = useState(nome);
  const [salvando, setSalvando] = useState(false);
  const mudou = valor.trim().length > 0 && valor.trim() !== nome;
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!mudou) return;
        setSalvando(true);
        try {
          await onRenomear(valor.trim());
        } finally {
          setSalvando(false);
        }
      }}
    >
      <Input
        aria-label="Nome do ambiente"
        value={valor}
        maxLength={80}
        onChange={(e) => setValor(e.target.value)}
        className="h-9 w-56 font-semibold"
      />
      {mudou && (
        <Button type="submit" size="sm" variant="brand" loading={salvando}>
          Salvar
        </Button>
      )}
    </form>
  );
}

const SITUACAO: Record<SituacaoArea, { texto: string; classe: string } | null> = {
  confere: { texto: "A área confere com o desenho", classe: "text-success-mid" },
  revisar: { texto: "Diferença entre projeto e desenho: vale revisar", classe: "text-warning-mid" },
  nao_fecha: { texto: "O desenho não fecha com a área do projeto", classe: "text-danger-mid" },
  sem_medida: null,
};

function Detalhe({
  ambiente,
  onRenomear,
  onFechar,
}: {
  ambiente: PlantaAmbiente;
  onRenomear?: (nome: string) => Promise<unknown>;
  onFechar: () => void;
}) {
  const area = areaDoAmbiente(ambiente);
  const situacao = SITUACAO[situacaoDaArea(ambiente)];
  const medida = ambiente.am ?? (area?.medida ? area.valor : null);
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
      <div className="space-y-1">
        {onRenomear ? (
          <Nome nome={ambiente.n} onRenomear={onRenomear} />
        ) : (
          <p className="font-semibold text-ink">{ambiente.n}</p>
        )}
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
  /** Um por ambiente, na mesma ordem. null: a cor é a do uso do ambiente e o texto é a área. */
  avancos: (number | null)[] | null;
  ligadas: Set<CamadaId>;
  selecao: Selecao;
  onSelecionar: (s: Selecao) => void;
};

function Desenho({ pav, avancos, ligadas, selecao, onSelecionar }: DesenhoProps) {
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
  const avancoDe = (i: number) => avancos?.[i] ?? null;
  const corDe = (i: number, nome: string) => {
    if (!avancos) return classeDoAmbiente(nome);
    return avancoDe(i) === null ? "text-muted-foreground" : "text-brand";
  };
  const preenchimento = (i: number, padrao: number) => {
    if (!avancos) return padrao;
    const pct = avancoDe(i);
    return pct === null ? 0.06 : faixaDoAvanco(pct).opacidade;
  };
  const tamanhoTexto = Math.max(vista.w, vista.h) / 85;
  const marcado = (tipo: "ambiente" | "parede", i: number) => selecao?.tipo === tipo && selecao.i === i;
  const clicar = (tipo: "ambiente" | "parede", i: number) => () =>
    !moveu.current && onSelecionar(marcado(tipo, i) ? null : { tipo, i });
  const retangulo = ([x0, y0, x1, y1]: number[]) => ({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 });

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
                {ambientes.map((c, i) =>
                  c.poly?.length ? (
                    c.poly.map((anel, j) => (
                      <path
                        key={`a${i}-${j}`}
                        d={anelParaCaminho(anel)}
                        // contorno na cor do fundo abre um respiro entre vizinhos sem parede (passeio e garagem)
                        strokeWidth={marcado("ambiente", i) ? 2.5 : 4}
                        vectorEffect="non-scaling-stroke"
                        fill="currentColor"
                        // passeio é calçada, fora da casa: mais claro para não se confundir com a garagem
                        fillOpacity={preenchimento(
                          i,
                          marcado("ambiente", i) ? 0.5 : /passeio|cal[cç]ada/i.test(c.n) ? 0.09 : 0.24
                        )}
                        className={cn(
                          "cursor-pointer transition-[fill-opacity]",
                          !avancos && "hover:[fill-opacity:0.38]",
                          marcado("ambiente", i) && !avancos ? "stroke-current" : "stroke-card",
                          corDe(i, c.n)
                        )}
                        onClick={clicar("ambiente", i)}
                      />
                    ))
                  ) : (
                    <circle
                      key={`a${i}`}
                      cx={c.x}
                      cy={c.y}
                      r={tamanhoTexto * 1.8}
                      fill="currentColor"
                      fillOpacity={preenchimento(i, marcado("ambiente", i) ? 0.4 : 0.12)}
                      stroke="currentColor"
                      strokeDasharray="4 3"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                      className={cn(
                        "cursor-pointer transition-[fill-opacity]",
                        avancos ? corDe(i, c.n) : "hover:[fill-opacity:0.28]"
                      )}
                      onClick={clicar("ambiente", i)}
                    />
                  )
                )}
              </g>
              {/* por cima dos vizinhos: no modo avanço o contorno é o único sinal do ambiente escolhido */}
              {avancos &&
                selecao?.tipo === "ambiente" &&
                ambientes[selecao.i]?.poly?.map((anel, j) => (
                  <path
                    key={`s${j}`}
                    d={anelParaCaminho(anel)}
                    strokeWidth={4}
                    vectorEffect="non-scaling-stroke"
                    className="pointer-events-none stroke-ink"
                  />
                ))}
              <path
                d={segmentos}
                stroke="currentColor"
                strokeWidth={pav.paredes ? 0.6 : 1}
                vectorEffect="non-scaling-stroke"
                className={cn("pointer-events-none", pav.paredes ? "text-muted-foreground" : "text-ink")}
              />
              {pav.vaos?.map((v, i) => (
                <rect
                  key={`o${i}`}
                  {...retangulo(v.r)}
                  data-vao={v.t}
                  fill={v.t === "passagem" ? "none" : "currentColor"}
                  stroke={v.t === "passagem" ? "currentColor" : "none"}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                  className={cn("pointer-events-none", v.t === "janela" ? "text-info-mid" : "text-warning-mid")}
                />
              ))}
              <g className="pointer-events-none text-ink" fill="currentColor">
                {pav.cantos?.map((r, i) => (
                  <rect key={`c${i}`} {...retangulo(r)} />
                ))}
              </g>
              {pav.paredes?.map((r, i) => (
                <rect
                  key={`w${i}`}
                  {...retangulo(r)}
                  data-parede={i}
                  fill="currentColor"
                  // o traço largo e transparente engorda a área de toque; a parede tem 15 cm
                  stroke="currentColor"
                  strokeOpacity={marcado("parede", i) ? 1 : 0}
                  strokeWidth={marcado("parede", i) ? 4 : 10}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="all"
                  className={cn("cursor-pointer", marcado("parede", i) ? "text-brand" : "text-ink hover:text-brand")}
                  onClick={clicar("parede", i)}
                />
              ))}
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
        {ambientes.map((c, i) => {
          const area = areaDoAmbiente(c);
          const pct = avancoDe(i);
          const linha = avancos
            ? pct !== null && textoDoAvanco(pct)
            : area && `${area.medida ? "≈ " : ""}${formatDecimal(area.valor, 1)} m²`;
          const cabe =
            textoQueCabe(c, tamanhoTexto) ?? (marcado("ambiente", i) ? { tamanho: tamanhoTexto, comArea: true } : null);
          if (!cabe) return null;
          return (
            <text
              key={`t-${c.n}-${c.x}-${c.y}`}
              x={c.x}
              // o conjunto nome + segunda linha (área ou avanço) fica centrado no ponto do ambiente
              y={-c.y + (linha && cabe.comArea ? -cabe.tamanho * 0.2 : cabe.tamanho * 0.35)}
              fontSize={cabe.tamanho}
              textAnchor="middle"
              className="pointer-events-none fill-current text-ink"
            >
              <tspan x={c.x} fontWeight={600}>
                {c.n}
              </tspan>
              {linha && cabe.comArea && (
                <tspan
                  x={c.x}
                  dy={cabe.tamanho * 1.15}
                  className={cn("fill-current", avancos ? "text-ink" : "text-muted-foreground")}
                >
                  {linha}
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
