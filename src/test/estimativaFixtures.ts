// Dados de teste da estimativa de obra (SPEC 136). Os parâmetros vêm da própria migration: se o seed
// deixar de passar no schema, os testes de tela caem junto.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calcularEstimativa, fichaInicial } from "@/lib/estimativaObra";
import type { Insumos } from "@/pages/obras/estimativa/hooks";
import {
  parametrosSchema,
  type CubLinha,
  type Ficha,
  type Parametros,
  type ResultadoEstimativa,
} from "@/schemas/estimativaObra";

/** Seed dos parâmetros: a migration base mais as chaves que migrations seguintes acrescentaram. */
export function parametrosDaMigration(): Parametros {
  const ler = (arquivo: string) => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations", arquivo), "utf8");
    const json = sql.match(/\$json\$([\s\S]*?)\$json\$/)?.[1];
    if (!json) throw new Error(`JSON de parâmetros não encontrado em ${arquivo}`);
    return JSON.parse(json) as Record<string, unknown>;
  };
  const base = ler("20261114000100_estimativa_obra.sql");
  const terreno = ler("20261116000100_estimativa_terreno_inclinado.sql");
  const natureza = ler("20261116000200_estimativa_natureza_cub.sql");
  const catalogo = ler("20261117000100_estimativa_itens_catalogo.sql");
  const { adicionais: itensDoCatalogo, ...outrosDoCatalogo } = catalogo;
  const ar36 = ler("20261228000000_estimativa_ar_36000_btu.sql");
  const luxo = ler("20261235700000_estimativa_luxo_etapas_marcenaria.sql");
  const { adicionais: adicionaisDoLuxo, ...outrosDoLuxo } = luxo;
  const composicoes = ler("20261235700100_estimativa_composicoes_sinapi.sql");
  const soComFonte = ler("20261235700600_estimativa_itens_so_com_fonte.sql");
  const arSolar = ler("20261235700500_estimativa_composicoes_sinapi_ar_e_solar.sql");
  const mapeamento = ler("20261235700700_estimativa_mapeamento_completo_a_definir.sql");
  const melhorias = ler("20261235700200_estimativa_contingencia_itens_fora_do_cub.sql");
  const { adicionais: adicionaisMelhorias, ...outrosMelhorias } = melhorias;
  return parametrosSchema.parse({
    ...base,
    ...outrosDoCatalogo,
    ...outrosDoLuxo,
    natureza_base: natureza,
    ...outrosMelhorias,
    adicionais: {
      ...(base.adicionais as Record<string, unknown>),
      ...terreno,
      ...(itensDoCatalogo as Record<string, unknown>),
      ...ar36,
      ...(adicionaisDoLuxo as Record<string, unknown>),
      ...(composicoes.adicionais as Record<string, unknown>),
      ...(adicionaisMelhorias as Record<string, unknown>),
      ...soComFonte,
      ...arSolar,
      ...mapeamento,
    },
  });
}

const linha = (uf: CubLinha["uf"], subtipo: string, padrao: CubLinha["padrao"], valor: number): CubLinha => ({
  uf,
  subtipo,
  padrao,
  mes_base: "2026-09-01",
  valor_m2: valor,
  regime: "onerado",
});

export const CUB_FIXTURE: CubLinha[] = [
  linha("SP", "R1", "baixo", 2150),
  linha("SP", "R1", "normal", 2700),
  linha("SP", "R1", "alto", 3350),
  linha("SP", "R8", "normal", 2450),
  linha("SP", "CSL-8", "normal", 2600),
  linha("SP", "CSL-8", "alto", 3150),
  linha("SP", "GI", "unico", 1500),
];

export const FICHA_SOBRADO: Ficha = {
  ...fichaInicial("2027-03"),
  subtipo: "sobrado",
  padrao: "alto",
  area: 320,
  pavimentos: 2,
  terreno: 600,
  quartos: 4,
  suites: 4,
  banheiros: 5,
  lavabo: 1,
  vagas: 4,
  piscina: 32,
  gourmet: true,
  paisagismo: true,
  marcenaria: "completa",
};

export function insumosProntos(validado = false): Extract<Insumos, { estado: "ok" }> {
  return {
    estado: "ok",
    cub: CUB_FIXTURE,
    parametros: parametrosDaMigration(),
    ajustes: null,
    precosSinapi: [],
    validado,
  };
}

export function resultadoDoSobrado(validado = false): ResultadoEstimativa {
  const i = insumosProntos(validado);
  const saida = calcularEstimativa({
    ficha: FICHA_SOBRADO,
    cub: i.cub,
    parametros: i.parametros,
    parametrosValidados: validado,
  });
  if (!saida.ok) throw new Error(saida.mensagem);
  return saida.resultado;
}
