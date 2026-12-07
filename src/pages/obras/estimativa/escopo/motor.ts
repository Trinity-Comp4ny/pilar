// SPEC 176: motor da estimativa por escopo. Soma serviços (quantidade vezes preço), aplica o BDI da empresa e diz
// o que ficou de fora e o que ainda depende de confirmação. Função pura e determinística: a IA monta as linhas,
// quem faz a conta é este arquivo.

export type OrigemDaQuantidade = "projeto" | "informada" | "calculada" | "premissa" | "a_definir";

export interface LinhaDeEscopo {
  id: string;
  etapa: string;
  descricao: string;
  unidade: string;
  /** Código da composição do SINAPI; ausente em item que a empresa escreveu à mão. */
  codigo?: number;
  quantidade: number | null;
  origem: OrigemDaQuantidade;
  /** De onde saiu a quantidade: prancha, fórmula ou base da premissa. */
  base?: string;
  /** Só vale para premissa: o usuário conferiu. */
  confirmada?: boolean;
  /** Custo unitário do SINAPI na UF e no regime; nulo quando a UF não tem custo. */
  precoSinapi: number | null;
  /** Preço da empresa ou de cotação; quando existe, vale no lugar do SINAPI. */
  precoInformado?: number | null;
}

export type MotivoForaDaSoma = "sem_quantidade" | "sem_preco" | "premissa_sem_base";

export interface LinhaCalculada extends LinhaDeEscopo {
  precoUsado: number | null;
  custo: number | null;
  motivo: MotivoForaDaSoma | null;
}

export interface EtapaCalculada {
  etapa: string;
  custo: number;
  /** Custo com BDI. A última etapa absorve o centavo do arredondamento, para a soma fechar com o total. */
  total: number;
}

export interface ResultadoDoEscopo {
  linhas: LinhaCalculada[];
  etapas: EtapaCalculada[];
  custoDireto: number;
  bdiPct: number | null;
  valorBdi: number;
  total: number;
  /** Fração (0 a 1) do custo direto cuja quantidade veio de premissa, confirmada ou não. */
  fracaoPremissa: number;
  foraDaSoma: LinhaCalculada[];
  premissasPendentes: LinhaCalculada[];
  /** Motivos que impedem gerar o documento do cliente; vazio quando pode. */
  bloqueios: ("sem_linhas" | "premissa_pendente" | "sem_bdi")[];
}

export const BDI_MAXIMO_PCT = 200;

const centavos = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const positivo = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

function calcularLinha(linha: LinhaDeEscopo): LinhaCalculada {
  const precoUsado = positivo(linha.precoInformado)
    ? linha.precoInformado
    : positivo(linha.precoSinapi)
      ? linha.precoSinapi
      : null;
  const fora = (motivo: MotivoForaDaSoma) => ({ ...linha, precoUsado, custo: null, motivo });
  if (linha.origem === "a_definir" || !positivo(linha.quantidade)) return fora("sem_quantidade");
  if (linha.origem === "premissa" && !linha.base?.trim()) return fora("premissa_sem_base");
  if (precoUsado === null) return fora("sem_preco");
  return { ...linha, precoUsado, custo: centavos(linha.quantidade * precoUsado), motivo: null };
}

export function calcularEscopo(entrada: LinhaDeEscopo[], bdiPct: number | null): ResultadoDoEscopo {
  const linhas = entrada.map(calcularLinha);
  const somadas = linhas.filter((l) => l.custo !== null);
  const soma = (xs: LinhaCalculada[]) => centavos(xs.reduce((t, l) => t + (l.custo ?? 0), 0));
  const custoDireto = soma(somadas);
  const bdi = bdiPct !== null && Number.isFinite(bdiPct) && bdiPct >= 0 && bdiPct <= BDI_MAXIMO_PCT ? bdiPct : null;
  const valorBdi = centavos(custoDireto * ((bdi ?? 0) / 100));
  const total = centavos(custoDireto + valorBdi);

  const nomes = [...new Set(somadas.map((l) => l.etapa))];
  let acumulado = 0;
  const etapas = nomes.map((etapa, i) => {
    const custo = soma(somadas.filter((l) => l.etapa === etapa));
    const parte = i === nomes.length - 1 ? centavos(total - acumulado) : centavos(custo * (1 + (bdi ?? 0) / 100));
    acumulado = centavos(acumulado + parte);
    return { etapa, custo, total: parte };
  });

  const premissasPendentes = linhas.filter((l) => l.origem === "premissa" && l.custo !== null && !l.confirmada);
  const bloqueios: ResultadoDoEscopo["bloqueios"] = [];
  if (somadas.length === 0) bloqueios.push("sem_linhas");
  if (premissasPendentes.length > 0) bloqueios.push("premissa_pendente");
  if (bdi === null) bloqueios.push("sem_bdi");

  return {
    linhas,
    etapas,
    custoDireto,
    bdiPct: bdi,
    valorBdi,
    total,
    fracaoPremissa: custoDireto > 0 ? soma(somadas.filter((l) => l.origem === "premissa")) / custoDireto : 0,
    foraDaSoma: linhas.filter((l) => l.custo === null),
    premissasPendentes,
    bloqueios,
  };
}
