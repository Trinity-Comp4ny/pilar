/**
 * Indicadores de atendimento dos chamados. Só usa o que o banco grava: situação atual,
 * created_at, primeira_resposta_em, resolvido_em e os eventos de reabertura. Tempos em horas corridas: não há
 * calendário de expediente nem SLA.
 */

export type ChamadoIndicavel = {
  id: string;
  createdAt: string;
  atendimento: string;
  prioridade: string;
  categoria: string;
  empresaId: string | null;
  empresaNome: string | null;
  primeiraRespostaEm: string | null;
  resolvidoEm: string | null;
};

const HORA_MS = 3_600_000;
const DIA_MS = 24 * HORA_MS;

const fechado = (atendimento: string) => atendimento === "resolvido" || atendimento === "encerrado";

export type Fila = {
  novos: number;
  abertos: number;
  emAtendimento: number;
  aguardandoPilar: number;
  aguardandoCliente: number;
  resolvidos: number;
  encerrados: number;
};

/** Situação de agora: não depende de período. */
export function contarFila(chamados: ChamadoIndicavel[]): Fila {
  const com = (s: string) => chamados.filter((c) => c.atendimento === s).length;
  return {
    novos: com("novo"),
    abertos: chamados.filter((c) => !fechado(c.atendimento)).length,
    emAtendimento: com("em_atendimento"),
    aguardandoPilar: com("aguardando_pilar"),
    aguardandoCliente: com("aguardando_cliente"),
    resolvidos: com("resolvido"),
    encerrados: com("encerrado"),
  };
}

/** `periodoDias` nulo = todo o histórico. O corte é pela data de abertura. */
export function abertosNoPeriodo<T extends ChamadoIndicavel>(
  chamados: T[],
  periodoDias: number | null,
  agora: number
): T[] {
  if (periodoDias === null) return chamados;
  const inicio = agora - periodoDias * DIA_MS;
  return chamados.filter((c) => Date.parse(c.createdAt) >= inicio);
}

export type Tempo = {
  /** Quantos chamados entraram na conta. */
  amostra: number;
  media: number | null;
  mediana: number | null;
};

export function resumirTempos(horas: number[]): Tempo {
  if (horas.length === 0) return { amostra: 0, media: null, mediana: null };
  const ordenadas = [...horas].sort((a, b) => a - b);
  const meio = Math.floor(ordenadas.length / 2);
  return {
    amostra: ordenadas.length,
    media: ordenadas.reduce((s, h) => s + h, 0) / ordenadas.length,
    mediana: ordenadas.length % 2 ? ordenadas[meio] : (ordenadas[meio - 1] + ordenadas[meio]) / 2,
  };
}

const horasEntre = (de: string, ate: string) => Math.max(0, Date.parse(ate) - Date.parse(de)) / HORA_MS;

export const tempoDePrimeiraResposta = (chamados: ChamadoIndicavel[]) =>
  resumirTempos(chamados.flatMap((c) => (c.primeiraRespostaEm ? [horasEntre(c.createdAt, c.primeiraRespostaEm)] : [])));

/**
 * Só fechados que tiveram resposta registrada. A migration que criou o atendimento deu aos
 * chamados antigos já fechados a data em que ela rodou como resolvido_em; nenhum deles
 * tem resposta registrada, então esse corte os tira da conta.
 */
export function tempoDeResolucao(chamados: ChamadoIndicavel[]): Tempo & { foraDaConta: number } {
  const fechados = chamados.filter((c) => fechado(c.atendimento));
  const tempo = resumirTempos(
    fechados.flatMap((c) => (c.primeiraRespostaEm && c.resolvidoEm ? [horasEntre(c.createdAt, c.resolvidoEm)] : []))
  );
  return { ...tempo, foraDaConta: fechados.length - tempo.amostra };
}

/** Uma linha por reabertura registrada (feature_suggestion_eventos com reabertura = true). */
export type Reabertura = { chamadoId: string };

export type Reabertos = {
  /** Chamados do recorte com ao menos uma reabertura. */
  chamados: number;
  /** Total de reaberturas desses chamados (um chamado pode reabrir mais de uma vez). */
  reaberturas: number;
};

/** Reabertura de chamado que fechou: conta pelo chamado do recorte, como os demais indicadores. */
export function contarReabertos(chamados: ChamadoIndicavel[], reaberturas: Reabertura[]): Reabertos {
  const ids = new Set(chamados.map((c) => c.id));
  const doRecorte = reaberturas.filter((r) => ids.has(r.chamadoId));
  return { chamados: new Set(doRecorte.map((r) => r.chamadoId)).size, reaberturas: doRecorte.length };
}

export function formatarDuracao(horas: number | null): string {
  if (horas === null) return "Sem dado";
  const minutos = Math.round(horas * 60);
  if (minutos < 60) return `${minutos} min`;
  if (horas < 48) {
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  return `${(horas / 24).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`;
}

export type Grupo = { chave: string; rotulo: string; total: number; abertos: number };

function agrupar(chamados: ChamadoIndicavel[], de: (c: ChamadoIndicavel) => { chave: string; rotulo: string }) {
  const grupos = new Map<string, Grupo>();
  for (const c of chamados) {
    const { chave, rotulo } = de(c);
    const g = grupos.get(chave) ?? { chave, rotulo, total: 0, abertos: 0 };
    g.total += 1;
    if (!fechado(c.atendimento)) g.abertos += 1;
    grupos.set(chave, g);
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
}

export const porCategoria = (chamados: ChamadoIndicavel[], rotulo: (categoria: string) => string) =>
  agrupar(chamados, (c) => ({ chave: c.categoria, rotulo: rotulo(c.categoria) }));

export const porEmpresa = (chamados: ChamadoIndicavel[]) =>
  agrupar(chamados, (c) => ({
    chave: c.empresaId ?? "sem-empresa",
    rotulo: c.empresaNome ?? "Sem empresa",
  }));

export type Granularidade = "dia" | "semana" | "mes";

export type Faixa = { inicio: number; total: number };

function granularidadeDe(periodoDias: number | null): Granularidade {
  if (periodoDias === null || periodoDias > 120) return "mes";
  return periodoDias > 14 ? "semana" : "dia";
}

/** Começo da faixa no fuso do navegador. Semana começa na segunda. */
function inicioDaFaixa(ms: number, g: Granularidade): Date {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  if (g === "semana") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (g === "mes") d.setDate(1);
  return d;
}

function avancar(d: Date, g: Granularidade): Date {
  const n = new Date(d);
  if (g === "mes") n.setMonth(n.getMonth() + 1);
  else n.setDate(n.getDate() + (g === "semana" ? 7 : 1));
  return n;
}

/**
 * Chamados abertos por faixa, sem pular as vazias. Sem período, vai do primeiro chamado
 * até agora, limitado às últimas `maximo` faixas.
 */
export function volumePorPeriodo(
  chamados: ChamadoIndicavel[],
  periodoDias: number | null,
  agora: number,
  maximo = 24
): { granularidade: Granularidade; faixas: Faixa[] } {
  const granularidade = granularidadeDe(periodoDias);
  const abertura = chamados.map((c) => Date.parse(c.createdAt));
  if (abertura.length === 0) return { granularidade, faixas: [] };

  const contagem = new Map<number, number>();
  for (const ms of abertura) {
    const chave = inicioDaFaixa(ms, granularidade).getTime();
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }

  const desde = periodoDias === null ? abertura.reduce((a, b) => Math.min(a, b)) : agora - periodoDias * DIA_MS;
  const faixas: Faixa[] = [];
  for (let d = inicioDaFaixa(desde, granularidade); d.getTime() <= agora; d = avancar(d, granularidade)) {
    faixas.push({ inicio: d.getTime(), total: contagem.get(d.getTime()) ?? 0 });
  }
  return { granularidade, faixas: faixas.slice(-maximo) };
}
