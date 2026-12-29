// Quanto de cada ambiente da planta está pronto, pelas etapas que a equipe marca (spec 220).
import { nomeSalvo, type Planta, type PlantaAmbiente } from "@/lib/planta";

export const ETAPAS = [
  { id: "alvenaria", nome: "Alvenaria" },
  { id: "instalacoes", nome: "Instalações" },
  { id: "contrapiso", nome: "Contrapiso" },
  { id: "revestimento", nome: "Revestimento" },
  { id: "pintura", nome: "Pintura" },
] as const;
export type EtapaId = (typeof ETAPAS)[number]["id"];

export const SITUACOES = [
  { id: "a_fazer", nome: "A fazer" },
  { id: "em_execucao", nome: "Em execução" },
  { id: "pronta", nome: "Pronta" },
  { id: "nao_se_aplica", nome: "Não se aplica" },
] as const;
export type SituacaoEtapa = (typeof SITUACOES)[number]["id"];

/** Linha do banco: `etapa` e `situacao` chegam como texto. */
export type EtapaMarcada = { etapa: string; situacao: string };

export type AmbienteSalvo = {
  pavimento: string;
  nome_lido: string;
  x: number;
  y: number;
  nome: string;
  obra_ambiente_etapa?: EtapaMarcada[];
};

export const situacaoDaEtapa = (marcadas: ReadonlyArray<EtapaMarcada>, etapa: EtapaId): SituacaoEtapa =>
  SITUACOES.find((s) => s.id === marcadas.find((m) => m.etapa === etapa)?.situacao)?.id ?? "a_fazer";

/**
 * % do ambiente: etapa pronta vale 1, em execução vale metade, e a que não se aplica sai da conta.
 * `null` quando ninguém marcou nada (não é o mesmo que 0%) ou quando nenhuma etapa se aplica.
 */
export function avancoDoAmbiente(marcadas: ReadonlyArray<EtapaMarcada> | undefined): number | null {
  if (!marcadas?.length) return null;
  const valem = ETAPAS.map((e) => situacaoDaEtapa(marcadas, e.id)).filter((s) => s !== "nao_se_aplica");
  if (!valem.length) return null;
  const feito = valem.reduce((a, s) => a + (s === "pronta" ? 1 : s === "em_execucao" ? 0.5 : 0), 0);
  return Math.round((feito / valem.length) * 100);
}

/** Um valor por ambiente do pavimento, na ordem da planta. */
export const avancosDoPavimento = (
  pavimento: string,
  ambientes: ReadonlyArray<PlantaAmbiente>,
  salvos: AmbienteSalvo[]
): (number | null)[] => ambientes.map((c) => avancoDoAmbiente(nomeSalvo(salvos, pavimento, c)?.obra_ambiente_etapa));

/** Faixas da legenda: a mesma cor, mais forte conforme avança. */
export const FAIXAS = [
  { ate: 0, nome: "A iniciar", opacidade: 0.1 },
  { ate: 39, nome: "Até 39%", opacidade: 0.25 },
  { ate: 69, nome: "40 a 69%", opacidade: 0.45 },
  { ate: 99, nome: "70 a 99%", opacidade: 0.7 },
  { ate: 100, nome: "Pronto", opacidade: 1 },
] as const;

export const faixaDoAvanco = (pct: number) => FAIXAS.find((f) => pct <= f.ate) ?? FAIXAS[FAIXAS.length - 1];

export const textoDoAvanco = (pct: number | null) =>
  pct === null ? "Sem marcação" : pct >= 100 ? "Pronto" : `${pct}%`;

/** Ambientes marcados que a leitura atual da planta não tem mais: a marcação não some calada. */
export function marcacoesSemAmbiente(planta: Planta, salvos: AmbienteSalvo[]): AmbienteSalvo[] {
  const achados = new Set(planta.pavs.flatMap((p) => p.comodos.map((c) => nomeSalvo(salvos, p.nome, c))));
  return salvos.filter((s) => !!s.obra_ambiente_etapa?.length && !achados.has(s));
}
