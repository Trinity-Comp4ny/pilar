/**
 * Chuva por acordo entre modelos de previsão (SPEC 225).
 *
 * Um modelo só avisa demais: quase toda semana de verão tem "chuva" em algum dia. A regra
 * pergunta a quatro centros de previsão independentes e conta quantos indicam chuva que
 * atrapalha obra. Medido em oito capitais, de outubro a março, com a previsão da véspera
 * contra a chuva observada por satélite: 2 de 4 acertam 40% das vezes, 3 de 4 acertam 69%
 * e 4 de 4 acertam 76%.
 *
 * Módulo puro, sem Deno nem DOM: a rotina diária e as telas usam a mesma conta.
 */

export const MODELOS_CHUVA = ["ecmwf_ifs025", "gfs_seamless", "icon_seamless", "gem_seamless"] as const;

/** Chuva do dia que conta como chuva para a obra. Garoa de 1 mm não para concretagem. */
export const CHUVA_RELEVANTE_MM = 5;

/** Até onde o aviso olha. Depois disso sobra um ou dois modelos e não há o que cruzar. */
export const DIAS_DE_AVISO = 7;

/** "possivel": acompanhe. "provavel": decida. */
export type NivelChuva = "possivel" | "provavel";

export interface AcordoChuva {
  data: string;
  /** Quantos modelos indicam chuva relevante. */
  modelos: number;
  /** Quantos modelos têm previsão para o dia. */
  total: number;
  /** Média de chuva entre os modelos que indicam chuva; 0 quando nenhum indica. */
  mm: number;
}

export function nivelDeChuva(modelos: number): NivelChuva | null {
  if (modelos >= 3) return "provavel";
  return modelos === 2 ? "possivel" : null;
}

const ehNumero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Lê o bloco `daily` da Open-Meteo pedido com `models=` (um campo por modelo) e devolve o
 * acordo de cada dia. Dia com menos de dois modelos fica de fora: não há o que cruzar.
 */
export function acordoPorDia(daily: Record<string, unknown> | null | undefined): AcordoChuva[] {
  const datas = Array.isArray(daily?.time) ? daily.time : [];
  const series = MODELOS_CHUVA.map((m) => daily?.[`precipitation_sum_${m}`]).filter(Array.isArray);
  return datas.flatMap((data, i) => {
    const valores = series.map((s) => s[i]).filter(ehNumero);
    if (typeof data !== "string" || valores.length < 2) return [];
    const chuva = valores.filter((mm) => mm >= CHUVA_RELEVANTE_MM);
    const mm = chuva.length ? Math.round(chuva.reduce((s, v) => s + v, 0) / chuva.length) : 0;
    return [{ data, modelos: chuva.length, total: valores.length, mm }];
  });
}

/** Parâmetros da consulta dos quatro modelos. Aceita uma ou várias coordenadas. */
export function parametrosDeChuva(locais: ReadonlyArray<{ latitude: number; longitude: number }>): URLSearchParams {
  return new URLSearchParams({
    latitude: locais.map((l) => l.latitude).join(","),
    longitude: locais.map((l) => l.longitude).join(","),
    daily: "precipitation_sum",
    models: MODELOS_CHUVA.join(","),
    timezone: "auto",
    forecast_days: String(DIAS_DE_AVISO),
  });
}
