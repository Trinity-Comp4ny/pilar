import { type AcordoChuva, acordoPorDia, parametrosDeChuva } from "../_shared/chuva.ts";

export interface ObraLocal {
  id: string;
  empresa_id: string;
  latitude: number;
  longitude: number;
}

export interface Local {
  latitude: number;
  longitude: number;
  obras: ObraLocal[];
}

/** Obras na mesma coordenada (a da cidade) dividem a mesma consulta. */
export function agruparPorLocal(obras: ReadonlyArray<ObraLocal>): Local[] {
  const mapa = new Map<string, Local>();
  for (const o of obras) {
    const chave = `${o.latitude},${o.longitude}`;
    const local = mapa.get(chave) ?? { latitude: o.latitude, longitude: o.longitude, obras: [] };
    local.obras.push(o);
    mapa.set(chave, local);
  }
  return [...mapa.values()];
}

export function emLotes<T>(itens: ReadonlyArray<T>, tamanho: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}

/** Com chave, o host do plano comercial; sem chave, o gratuito. */
export function urlDaPrevisao(locais: ReadonlyArray<Local>, chave: string): string {
  const params = parametrosDeChuva(locais);
  if (chave) params.set("apikey", chave);
  return `https://${chave ? "customer-api" : "api"}.open-meteo.com/v1/forecast?${params}`;
}

/**
 * Uma coordenada volta como objeto, várias voltam como lista na mesma ordem. Resposta com
 * tamanho diferente do pedido, ou lugar sem modelo nenhum, é erro: gravar trocado seria
 * avisar chuva de outra cidade.
 */
export function lerPrevisoes(raw: unknown, esperado: number): AcordoChuva[][] {
  const lista = Array.isArray(raw) ? raw : [raw];
  if (lista.length !== esperado) throw new Error(`previsão devolveu ${lista.length} locais, esperava ${esperado}`);
  return lista.map((r) => {
    const acordo = acordoPorDia((r as { daily?: Record<string, unknown> } | null)?.daily);
    if (acordo.length === 0) throw new Error("previsão sem os campos dos modelos");
    return acordo;
  });
}

export function linhasDaPrevisao(
  locais: ReadonlyArray<Local>,
  previsoes: ReadonlyArray<ReadonlyArray<AcordoChuva>>,
  previstoEm: string
) {
  return locais.flatMap((l, i) =>
    l.obras.flatMap((o) =>
      previsoes[i].map((p) => ({
        obra_id: o.id,
        empresa_id: o.empresa_id,
        data: p.data,
        latitude: o.latitude,
        longitude: o.longitude,
        modelos_chuva: p.modelos,
        modelos_total: p.total,
        chuva_mm: p.mm,
        previsto_em: previstoEm,
      }))
    )
  );
}
