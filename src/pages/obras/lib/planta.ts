/** Formato do planta.json que o servidor de leitura grava (metros, dois decimais). */
type Ponto = [number, number];

export type PlantaAmbiente = {
  n: string;
  /** Área escrita no projeto. Ausente: a área é a medida no desenho. */
  a?: number | null;
  /** Área medida no desenho. */
  am?: number | null;
  x: number;
  y: number;
  /** Diferença relativa entre a área medida e a escrita (0,05 = 5%). */
  err?: number | null;
  /** false: o contorno lido não confere com parede e área; vale o nome e a área escrita. */
  contorno?: boolean;
  /** Contorno: lista de anéis fechados. */
  poly?: Ponto[][];
};

type PlantaRota = { s: string; p: Ponto[] };
type PlantaEquip = { t: string; s?: string | null; x: number; y: number };
type PlantaPilar = { n?: string | null; poly: Ponto[] };
type PlantaViga = { n?: string | null; p: Ponto[] };

export type PlantaPavimento = {
  nome: string;
  base: number[][];
  /** Bancada, louça e outras linhas soltas: fora da arquitetura limpa, ligadas só por escolha. */
  detalhes?: number[][];
  comodos: PlantaAmbiente[];
  rotas: PlantaRota[];
  equip: PlantaEquip[];
  pilares: PlantaPilar[];
  vigas: PlantaViga[];
  fontes: { disc: string; arquivo: string }[];
};

export type Planta = { obra: string; pavs: PlantaPavimento[] };

export type CamadaId = "arquitetura" | "detalhes" | "elétrica" | "hidráulica" | "estrutura";

/** `classe` pinta por currentColor, com token semântico. */
export const CAMADAS: { id: CamadaId; nome: string; classe: string }[] = [
  { id: "arquitetura", nome: "Arquitetura", classe: "text-muted-foreground" },
  { id: "detalhes", nome: "Detalhes", classe: "text-muted-foreground" },
  { id: "estrutura", nome: "Estrutura", classe: "text-highlight-mid" },
  { id: "elétrica", nome: "Elétrica", classe: "text-warning-mid" },
  { id: "hidráulica", nome: "Hidráulica", classe: "text-info-mid" },
];

/** A rota vem com o nome do sistema, não da disciplina. */
export const disciplinaDaRota = (sistema: string): CamadaId =>
  /el[eé]tric|eletro|cabo|circuito|tomada|ilumin/i.test(sistema) ? "elétrica" : "hidráulica";

/** Pavimento que vale desenhar: tem planta ou ambiente. */
export const pavimentoComPlanta = (p: PlantaPavimento) => p.base.length > 0 || p.comodos.length > 0;

/** Camadas que o pavimento tem; as outras ficam desligadas e marcadas "falta enviar". */
export function camadasDoPavimento(p: PlantaPavimento): Record<CamadaId, boolean> {
  return {
    arquitetura: p.base.length > 0 || p.comodos.length > 0,
    detalhes: (p.detalhes?.length ?? 0) > 0,
    estrutura: p.pilares.length > 0 || p.vigas.length > 0,
    elétrica:
      p.rotas.some((r) => disciplinaDaRota(r.s) === "elétrica") ||
      p.equip.some((e) => !!e.s && disciplinaDaRota(e.s) === "elétrica"),
    hidráulica:
      p.rotas.some((r) => disciplinaDaRota(r.s) === "hidráulica") ||
      p.equip.some((e) => !!e.s && disciplinaDaRota(e.s) === "hidráulica"),
  };
}

export type Caixa = { x: number; y: number; w: number; h: number };

const percentil = (v: number[], q: number) => v[Math.min(v.length - 1, Math.max(0, Math.floor(q * (v.length - 1))))];

/** Enquadramento: ignora o traço solto que passa longe do desenho (0,1% de cada ponta). */
export function caixaDoPavimento(p: PlantaPavimento): Caixa {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x1, y1, x2, y2] of p.base) {
    xs.push(x1, x2);
    ys.push(y1, y2);
  }
  for (const c of p.comodos) {
    xs.push(c.x);
    ys.push(c.y);
    for (const anel of c.poly ?? [])
      for (const [x, y] of anel) {
        xs.push(x);
        ys.push(y);
      }
  }
  if (!xs.length) return { x: 0, y: 0, w: 10, h: 10 };
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  const x0 = percentil(xs, 0.001);
  const x1 = percentil(xs, 0.999);
  const y0 = percentil(ys, 0.001);
  const y1 = percentil(ys, 0.999);
  const pad = Math.max(x1 - x0, y1 - y0) * 0.06 + 0.5;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

/** Área para mostrar: a escrita vale; sem ela é medida e leva "≈". */
export function areaDoAmbiente(c: PlantaAmbiente): { valor: number; medida: boolean } | null {
  if (c.a) return { valor: c.a, medida: false };
  if (c.am) return { valor: c.am, medida: true };
  return null;
}

export const anelParaCaminho = (anel: Ponto[]) => anel.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") + " Z";

/** Planta mais alta que larga fica deitada (um quarto de volta): a tela é larga e o desenho dobra de tamanho. */
export function deitar(p: PlantaPavimento): PlantaPavimento {
  if (!p.base.length) return p;
  const c = caixaDoPavimento(p);
  if (c.h <= c.w * 1.3) return p;
  const g = ([x, y]: Ponto): Ponto => [y, -x];
  const linha = ([a, b, x, y]: number[]) => [b, -a, y, -x];
  return {
    ...p,
    base: p.base.map(linha),
    detalhes: p.detalhes?.map(linha),
    comodos: p.comodos.map((q) => ({ ...q, x: q.y, y: -q.x, poly: q.poly?.map((anel) => anel.map(g)) })),
    rotas: p.rotas.map((r) => ({ ...r, p: r.p.map(g) })),
    equip: p.equip.map((e) => ({ ...e, x: e.y, y: -e.x })),
    pilares: p.pilares.map((q) => ({ ...q, poly: q.poly.map(g) })),
    vigas: p.vigas.map((v) => ({ ...v, p: v.p.map(g) })),
  };
}

const TIPOS: [RegExp, string][] = [
  [/banh|bwc|\bbh\b|\bwc\b|lavabo|lavand|servi[cç]|\bspa\b|piscina/i, "text-info-mid"],
  [/dorm|quarto|su[ií]te|closet/i, "text-highlight-mid"],
  [/sala|estar|jantar|gourmet|cozinha|copa/i, "text-warning-mid"],
  [/garagem|passeio|[aá]rea|hall|circ|corredor|escada/i, "text-muted-foreground"],
];

/** Cor do ambiente pelo uso, lida do nome. */
export const classeDoAmbiente = (nome: string) => TIPOS.find(([re]) => re.test(nome))?.[1] ?? "text-brand";

export type SituacaoArea = "confere" | "revisar" | "nao_fecha" | "sem_medida";

/** Regra do leitor: até 3% confere, 3 a 8% revisar, acima disso o desenho não fecha. */
export function situacaoDaArea(c: PlantaAmbiente): SituacaoArea {
  if (!c.a || !c.am) return "sem_medida";
  const dif = Math.abs(c.am - c.a) / c.a;
  if (dif <= 0.03) return "confere";
  return dif <= 0.08 ? "revisar" : "nao_fecha";
}
