// SPEC 137 / ADR 0064: adicionais e itens do catálogo da estimativa, cada linha com a origem do preço.
//
// Ordem do preço: valor do usuário, valor da empresa, SINAPI, referência provisória da Pilar, a definir.
// Nunca sai valor sem origem. Funções puras, em centavos, chamadas pelo motor (estimativaObra.ts).
import {
  ADICIONAIS_IDS,
  REGISTRO_DO_AJUSTE,
  adicionalSchema,
  type Adicional,
  type AdicionalId,
  type AjustesEmpresa,
  type Ficha,
  type OrigemLinha,
  type Padrao,
  type Parametros,
  type PrecoSinapi,
  type Premissas,
  type Regime,
  type ResultadoEstimativa,
  type Uf,
} from "@/schemas/estimativaObra";
import { centavos, formatarNumero } from "./estimativaAritmetica";

type AvisoSaida = ResultadoEstimativa["avisos"][number];

export interface AjusteMesclado {
  adicional: Adicional;
  /** A empresa tem valor próprio para o item (campo do adicional ou valor unitário). */
  ajustado: boolean;
  valorUnitario: number | null;
}

export function mesclarAjustes(
  parametros: Parametros,
  ajustes: AjustesEmpresa | null | undefined,
  avisos: AvisoSaida[]
): Partial<Record<AdicionalId, AjusteMesclado>> {
  const saida: Partial<Record<AdicionalId, AjusteMesclado>> = {};
  for (const id of ADICIONAIS_IDS) {
    const base = parametros.adicionais[id];
    // Parâmetro que o banco ainda não tem (ex.: item novo antes da migration): o adicional não existe.
    if (!base) continue;
    const bruto = ajustes?.adicionais?.[id];
    if (!bruto || Object.keys(bruto).length === 0) {
      saida[id] = { adicional: base, ajustado: false, valorUnitario: null };
      continue;
    }
    const { valor_unitario: vuBruto, ...comRegistro } = bruto;
    const resto = Object.fromEntries(
      Object.entries(comRegistro).filter(([chave]) => !(REGISTRO_DO_AJUSTE as readonly string[]).includes(chave))
    );
    let valorUnitario: number | null = null;
    let invalido = false;
    if (vuBruto !== undefined) {
      if (typeof vuBruto === "number" && Number.isFinite(vuBruto) && vuBruto > 0) valorUnitario = vuBruto;
      else invalido = true;
    }
    let adicional = base;
    let ajustado = valorUnitario !== null;
    if (Object.keys(resto).length > 0) {
      // O ajuste só muda valores: tipo e fase seguem os parâmetros da Pilar.
      const mesclado = adicionalSchema.safeParse({ ...base, ...resto, tipo: base.tipo, fase: base.fase });
      if (mesclado.success) {
        adicional = mesclado.data;
        ajustado = true;
      } else {
        invalido = true;
      }
    }
    if (invalido) {
      avisos.push({
        codigo: "ajuste_ignorado",
        mensagem: `O ajuste da empresa para ${base.rotulo.toLowerCase()} é inválido e foi ignorado. Vale o valor de referência.`,
      });
    }
    saida[id] = { adicional, ajustado, valorUnitario };
  }
  return saida;
}

export interface LinhaAdicional {
  id: AdicionalId;
  rotulo: string;
  nota: string | null;
  fase: string;
  servicos: string[];
  /** null = "a definir". */
  cents: number | null;
  quantidade: number;
  unidade: string | null;
  valorUnitarioCents: number | null;
  origem: OrigemLinha;
  /** Só na composição: quanto do valor são insumos com preço do SINAPI (o resto é referência da Pilar). */
  insumosCents?: number;
}

export interface ContextoLinha {
  ficha: Ficha;
  padrao: Padrao;
  baseCents: number;
  premissas?: Premissas;
  regime: Regime;
  precosSinapi: PrecoSinapi[];
}

const UNIDADE_INVARIAVEL = new Set(["kWp", "m²", "un"]);
const ITENS_DE_CLIMATIZACAO = ["ac9", "ac12", "ac18", "ac24", "ac36"] as const;

/** m² de móvel planejado da obra: soma dos ambientes da ficha vezes o m² de cada um no nível escolhido. */
function m2DeAmbientes(
  ambientes: NonNullable<Extract<Adicional, { tipo: "por_composicao" }>["ambientes"]>,
  ficha: Ficha
): number {
  const nivel = ficha.marcenaria === "basica" ? "basica" : "completa";
  const unidades: Record<string, number> = {
    cozinha: 1,
    suites: ficha.suites,
    quartos_comuns: Math.max(0, ficha.quartos - ficha.suites),
    banheiros: ficha.banheiros,
    lavabo: ficha.lavabo,
    sala: 1,
    servico: 1,
  };
  return ambientes.reduce((t, a) => t + (unidades[a.campo] ?? 0) * a.m2[nivel], 0);
}

/** Quantidade do item na ficha. null = o item não se aplica a esta obra; 0 = aplica, mas falta a medida. */
function quantidadeDoItem(id: AdicionalId, ficha: Ficha): number | null {
  const residencial = ficha.tipo === "residencial";
  switch (id) {
    case "fundacao":
      return Math.max(1, ficha.area / Math.max(1, ficha.pavimentos));
    case "urbanizacao":
    case "ligacoes":
    case "legalizacao":
      return 1;
    case "piscina":
      return residencial && ficha.piscina > 0 ? ficha.piscina : null;
    case "gourmet":
      return residencial && ficha.gourmet ? 1 : null;
    case "marcenaria":
      return ficha.marcenaria !== "nenhuma" ? 1 : null;
    case "paisagismo":
      return ficha.paisagismo ? Math.max(0, ficha.terreno - ficha.area / ficha.pavimentos) : null;
    case "elevador":
      return ficha.elevador ? 1 : null;
    case "subsolo":
      return ficha.subsolo ? 1 : null;
    case "arrimo":
      return ficha.topografia === "inclinado" ? ficha.arrimo : null;
    case "terraplenagem":
      return ficha.topografia === "inclinado" ? 1 : null;
    case "acinst": {
      const n = ITENS_DE_CLIMATIZACAO.reduce((s, k) => s + (ficha.itens[k] ?? 0), 0);
      return n > 0 ? n : null;
    }
    default: {
      const n = ficha.itens[id] ?? 0;
      return n > 0 ? n : null;
    }
  }
}

/** Preço de insumo do SINAPI na UF e no regime da obra, do mês mais recente. Sem preço na UF, não empresta de outra. */
function precoSinapi(precos: PrecoSinapi[], codigo: number, uf: Uf, regime: Regime): PrecoSinapi | null {
  const doItem = precos.filter((p) => p.codigo === codigo && p.uf === uf && p.regime === regime);
  if (doItem.length === 0) return null;
  return doItem.reduce((a, b) => (b.mes_base > a.mes_base ? b : a));
}

/**
 * Qual item entra na ficha, quanto vale e de onde vem o preço (ADR 0064). Ordem: valor do usuário, valor da
 * empresa, SINAPI, referência provisória da Pilar, a definir. Nunca devolve valor sem origem.
 */
export function linhaDoAdicional(
  id: AdicionalId,
  a: Adicional,
  emp: AjusteMesclado,
  ctx: ContextoLinha
): LinhaAdicional | null {
  if (a.escopo === "dentro_do_cub") return null;
  const { ficha, padrao, baseCents } = ctx;
  const quantidade = quantidadeDoItem(id, ficha);
  if (quantidade === null) return null;

  let rotulo = a.rotulo;
  if (a.tipo === "por_m2" || (a.tipo === "por_composicao" && id === "piscina"))
    rotulo = `${a.rotulo} (${formatarNumero(quantidade)} m²)`;
  if (a.tipo === "por_m2_arrimo" && quantidade > 0) rotulo = `${a.rotulo} (${formatarNumero(quantidade)} m²)`;
  if (
    a.tipo === "percentual_base_por_nivel" ||
    a.tipo === "por_m2_obra_por_nivel" ||
    (a.tipo === "por_composicao" && a.base === "ambientes_m2")
  )
    rotulo = `${a.rotulo} ${ficha.marcenaria === "basica" ? "básica" : "completa"}`;
  if (a.unidade && (quantidade !== 1 || a.unidade === "kWp")) {
    const u = UNIDADE_INVARIAVEL.has(a.unidade) || quantidade === 1 ? a.unidade : `${a.unidade}s`;
    rotulo = `${a.rotulo} (${formatarNumero(quantidade)} ${u})`;
  }

  let cents: number | null = null;
  let valorUnitarioCents: number | null = null;
  let origem: OrigemLinha = { tipo: "a_definir" };
  let insumosCents: number | undefined;
  const comValorUnitario = (vu: number) => {
    valorUnitarioCents = centavos(vu);
    cents = quantidade > 0 ? centavos(vu * quantidade) : null;
  };

  const doUsuario = ctx.premissas?.valores?.[id];
  const sinapi = a.sinapi ? precoSinapi(ctx.precosSinapi, a.sinapi.codigo, ficha.uf, ctx.regime) : null;
  if (doUsuario) {
    comValorUnitario(doUsuario.valor_unitario);
    origem = { tipo: "usuario", nota: doUsuario.nota };
  } else if (emp.valorUnitario !== null) {
    comValorUnitario(emp.valorUnitario);
    origem = { tipo: "empresa" };
  } else if (sinapi) {
    comValorUnitario(sinapi.valor);
    origem = {
      tipo: "sinapi",
      codigo: sinapi.codigo,
      uf: sinapi.uf,
      mesBase: sinapi.mes_base,
      regime: sinapi.regime,
      nivel: sinapi.origem === "C" ? "coletado" : sinapi.origem === "CC" ? "composicao" : "derivado",
      descricao: sinapi.descricao,
      unidade: sinapi.unidade,
      valorUnitario: sinapi.valor,
    };
  } else {
    switch (a.tipo) {
      case "percentual_base": {
        const pct = ficha.tipo === "industrial" && a.valor_industrial != null ? a.valor_industrial : a.valor;
        cents = Math.round((baseCents * pct) / 100);
        break;
      }
      case "por_m2":
        valorUnitarioCents = centavos(a.valor);
        cents = centavos(quantidade * a.valor);
        break;
      case "por_padrao":
        // Sem valor próprio do luxo, vale o do alto vezes 1,8 (arredondado), para o item não sumir do total.
        cents = centavos(a.valores[padrao] ?? a.valores.alto * 1.8);
        break;
      case "por_m2_obra_por_nivel": {
        const nivel = ficha.marcenaria === "basica" ? "basica" : "completa";
        const porM2 = a.valores[nivel] * (a.fator_padrao?.[padrao] ?? 1);
        valorUnitarioCents = centavos(porM2);
        cents = centavos(ficha.area * porM2);
        break;
      }
      case "percentual_base_por_nivel": {
        const nivel = ficha.marcenaria === "basica" ? "basica" : "completa";
        cents = Math.round((baseCents * a.valores[nivel]) / 100);
        break;
      }
      case "por_m2_area_livre":
        valorUnitarioCents = centavos(a.valor);
        cents = centavos(quantidade * a.valor);
        break;
      case "valor_fixo":
        cents = centavos(a.valor);
        break;
      case "por_m2_arrimo":
        // Sem a medida do muro não há como calcular: fica "a definir", e o aviso diz o que falta.
        valorUnitarioCents = centavos(a.valor);
        cents = quantidade > 0 ? centavos(quantidade * a.valor) : null;
        break;
      case "por_composicao": {
        const unidadesDaBase =
          a.base === "projecao_m2"
            ? ficha.area / Math.max(1, ficha.pavimentos)
            : a.base === "quantidade"
              ? quantidade
              : a.base === "ambientes_m2"
                ? m2DeAmbientes(a.ambientes ?? [], ficha)
                : 1;
        const usados: Extract<OrigemLinha, { tipo: "composicao" }>["insumos"] = [];
        let materiais = 0;
        let mesBase = "";
        for (const i of a.insumos) {
          const p = precoSinapi(ctx.precosSinapi, i.codigo, ficha.uf, ctx.regime);
          if (!p) break;
          usados.push({
            codigo: i.codigo,
            rotulo: i.rotulo,
            unidade: i.unidade,
            quantidade: i.qtd * unidadesDaBase,
            valorUnitario: p.valor,
          });
          materiais += i.qtd * p.valor;
          if (p.mes_base > mesBase) mesBase = p.mes_base;
        }
        if (usados.length === a.insumos.length) {
          const mat = centavos(materiais * unidadesDaBase);
          const fixo = a.fixo_por_padrao?.[padrao] ?? 0;
          const cubM2 = ficha.area > 0 ? baseCents / 100 / ficha.area : 0;
          const construcao = (a.m2_cub_por_padrao?.[padrao] ?? 0) * cubM2;
          cents = Math.round(
            (Math.round(mat * (1 + a.acrescimo_pct / 100)) + centavos(fixo) + centavos(construcao)) *
              (a.fator_padrao?.[padrao] ?? 1)
          );
          insumosCents = mat;
          origem = { tipo: "composicao", uf: ficha.uf, mesBase, regime: ctx.regime, insumos: usados };
        } else {
          // Falta preço de algum insumo na UF: não monta composição pela metade.
          cents = centavos(a.referencia_por_base * unidadesDaBase * (a.fator_padrao?.[padrao] ?? 1));
        }
        break;
      }
      case "a_definir":
        cents = null;
        break;
    }
    if (cents !== null && origem.tipo !== "composicao")
      origem = emp.ajustado ? { tipo: "empresa" } : { tipo: "referencia_pilar" };
  }
  if (cents === null) origem = { tipo: "a_definir" };

  return {
    id,
    rotulo,
    nota: a.nota ?? null,
    fase: a.fase,
    servicos: a.servicos,
    cents,
    quantidade,
    unidade: a.unidade ?? null,
    valorUnitarioCents: cents === null ? null : valorUnitarioCents,
    origem,
    ...(insumosCents !== undefined ? { insumosCents } : {}),
  };
}

export const FAIXA_PROVISORIA_PADRAO = { acima_de_pct: 10, a_cada_pct: 5, pontos: 1, max_pontos: 8 };

/** Ficha com o item ligado (quantidade 1 quando a ficha ainda não tem), para a prévia de origem. */
function comItemLigado(id: AdicionalId, ficha: Ficha): Ficha {
  switch (id) {
    case "piscina":
      return { ...ficha, tipo: "residencial", piscina: Math.max(ficha.piscina, 1) };
    case "gourmet":
      return { ...ficha, tipo: "residencial", gourmet: true };
    case "marcenaria":
      return { ...ficha, marcenaria: ficha.marcenaria === "nenhuma" ? "completa" : ficha.marcenaria };
    case "paisagismo":
      return { ...ficha, paisagismo: true, terreno: Math.max(ficha.terreno, ficha.area / ficha.pavimentos + 1) };
    case "elevador":
      return { ...ficha, elevador: true };
    case "subsolo":
      return { ...ficha, subsolo: true };
    case "arrimo":
      return { ...ficha, topografia: "inclinado", arrimo: Math.max(ficha.arrimo, 1) };
    case "terraplenagem":
      return { ...ficha, topografia: "inclinado" };
    case "acinst":
      return { ...ficha, itens: { ...ficha.itens, ac9: Math.max(ficha.itens.ac9 ?? 0, 1) } };
    case "fundacao":
      return ficha;
    default:
      return { ...ficha, itens: { ...ficha.itens, [id]: Math.max(ficha.itens[id] ?? 0, 1) } };
  }
}

export interface PreviaDoItem {
  origem: OrigemLinha;
  /** Preço por unidade quando a fonte dá um (SINAPI, empresa, usuário, por m²); null nos demais. */
  valorUnitario: number | null;
  unidade: string | null;
}

export interface EntradaDaPrevia {
  ficha: Ficha;
  parametros: Parametros;
  ajustes?: AjustesEmpresa | null;
  premissas?: Premissas;
  precosSinapi?: PrecoSinapi[];
}

/**
 * De onde viria o preço do item se a pessoa o incluísse agora, na UF, no regime e com os valores da estimativa.
 * Mesma resolução do cálculo (usuário, empresa, SINAPI, referência provisória, a definir), sem somar nada.
 */
export function previaDoItem(id: AdicionalId, entrada: EntradaDaPrevia): PreviaDoItem | null {
  const { ficha, parametros } = entrada;
  const mesclados = mesclarAjustes(parametros, entrada.ajustes, []);
  const emp = mesclados[id];
  if (!emp) return null;
  const linha = linhaDoAdicional(id, emp.adicional, emp, {
    ficha: comItemLigado(id, ficha),
    padrao: ficha.padrao,
    baseCents: 0,
    premissas: entrada.premissas,
    regime: entrada.premissas?.regime ?? "onerado",
    precosSinapi: entrada.precosSinapi ?? [],
  });
  if (!linha) return null;
  return {
    origem: linha.origem,
    valorUnitario: linha.valorUnitarioCents === null ? null : linha.valorUnitarioCents / 100,
    unidade: linha.unidade,
  };
}
