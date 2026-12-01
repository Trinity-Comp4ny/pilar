/** Contrato V1 proposto para fatos de negocio, nao para telemetria de produto. */
const DEFINICOES = {
  proposta_aceita: { origem: "proposta", categoria: null },
  disciplina_iniciada: { origem: "disciplina", categoria: null },
  disciplina_concluida: { origem: "disciplina", categoria: null },
  aditivo_recebido: { origem: "aditivo", categoria: "receita_adicional_recebida" },
  parcela_atrasada_recebida: { origem: "parcela", categoria: "recebimento_recuperado" },
  medicao_pagamento_postergado: { origem: "medicao", categoria: "desembolso_postergado" },
  compra_economia_confirmada: { origem: "cotacao", categoria: "economia_compra" },
} as const;

export type TipoEventoPrimario = keyof typeof DEFINICOES;
export type CategoriaFatoFinanceiro = NonNullable<(typeof DEFINICOES)[TipoEventoPrimario]["categoria"]>;

export interface ReferenciaEvidencia {
  tipo: "registro" | "documento" | "movimentacao_financeira" | "medicao" | "cotacao";
  id: string;
}

export interface EntradaEventoPrimario {
  empresaId: string;
  tipo: TipoEventoPrimario;
  entidadeId: string;
  /** ID imutavel do fato na fonte (ex.: pagamento), nao o ID de uma tentativa. */
  ocorrenciaId: string;
  origemVersao: number | null;
  /** Autor autenticado pelo servidor; null somente para fato gerado pelo sistema. */
  atorId: string | null;
  ocorridoEm: string;
  registradoEm: string;
  evidencias: readonly ReferenciaEvidencia[];
  valorCentavos?: number;
  metodologiaVersao?: number;
}

export interface EventoPrimario {
  schemaVersao: 1;
  chave: string;
  empresaId: string;
  tipo: TipoEventoPrimario;
  origem: (typeof DEFINICOES)[TipoEventoPrimario]["origem"];
  entidadeId: string;
  ocorrenciaId: string;
  origemVersao: number | null;
  atorId: string | null;
  ocorridoEm: string;
  registradoEm: string;
  evidencias: ReferenciaEvidencia[];
  /** Categoria do fato, nao prova de beneficio atribuivel a Pilar. */
  categoriaFinanceira: CategoriaFatoFinanceiro | null;
  valorCentavos: number | null;
  metodologiaVersao: number | null;
}

export type ProblemaEventoPrimario =
  | "tipo_invalido"
  | "identidade_invalida"
  | "versao_invalida"
  | "instante_invalido"
  | "evidencia_invalida"
  | "evidencia_ausente"
  | "valor_invalido"
  | "metodologia_invalida"
  | "valor_nao_aplicavel";

export type ResultadoEventoPrimario =
  | { ok: true; evento: EventoPrimario }
  | { ok: false; problemas: ProblemaEventoPrimario[] };

const TIPOS_EVIDENCIA = new Set<string>(["registro", "documento", "movimentacao_financeira", "medicao", "cotacao"]);

function idValido(id: string): boolean {
  return typeof id === "string" && id.length > 0 && id.length <= 200 && id.trim() === id;
}

function inteiroPositivo(versao: number): boolean {
  return Number.isSafeInteger(versao) && versao > 0;
}

/** UTC canonico (Date.toISOString); rejeita datas normalizadas silenciosamente. */
function instanteValido(valor: string): boolean {
  if (typeof valor !== "string") return false;
  const data = new Date(valor);
  return Number.isFinite(data.getTime()) && data.toISOString() === valor;
}

/**
 * Validacao estrutural pura. Nao autoriza, persiste ou afirma que o fato ocorreu.
 * O futuro gravador deve obter empresa/ator/ocorrencia da fonte autenticada,
 * conferir as evidencias e usar unicidade pela chave na mesma transacao.
 * Retries tem a mesma chave; correcoes exigem registro proprio, nao sobrescrita.
 * Nao enviar este envelope ao PostHog nem somar as categorias como lucro.
 */
export function montarEventoPrimario(entrada: EntradaEventoPrimario): ResultadoEventoPrimario {
  if (!Object.prototype.hasOwnProperty.call(DEFINICOES, entrada.tipo)) return { ok: false, problemas: ["tipo_invalido"] };
  const definicao = DEFINICOES[entrada.tipo];
  const problemas: ProblemaEventoPrimario[] = [];

  const ids = [entrada.empresaId, entrada.entidadeId, entrada.ocorrenciaId];
  if (!ids.every(idValido) || (entrada.atorId !== null && !idValido(entrada.atorId))) {
    problemas.push("identidade_invalida");
  }
  if (entrada.origemVersao !== null && !inteiroPositivo(entrada.origemVersao)) problemas.push("versao_invalida");
  if (!instanteValido(entrada.ocorridoEm) || !instanteValido(entrada.registradoEm)) {
    problemas.push("instante_invalido");
  }

  const evidenciasValidas = entrada.evidencias.every((e) => TIPOS_EVIDENCIA.has(e.tipo) && idValido(e.id));
  if (!evidenciasValidas) problemas.push("evidencia_invalida");
  if (entrada.evidencias.length === 0) problemas.push("evidencia_ausente");

  if (definicao.categoria !== null) {
    const valor = entrada.valorCentavos;
    const metodologia = entrada.metodologiaVersao;
    if (valor === undefined || !inteiroPositivo(valor)) problemas.push("valor_invalido");
    if (metodologia === undefined || !inteiroPositivo(metodologia)) problemas.push("metodologia_invalida");
  } else if (entrada.valorCentavos !== undefined || entrada.metodologiaVersao !== undefined) {
    problemas.push("valor_nao_aplicavel");
  }
  if (problemas.length > 0) return { ok: false, problemas };

  const evidencias = new Map<string, ReferenciaEvidencia>();
  for (const referencia of entrada.evidencias) {
    evidencias.set(JSON.stringify([referencia.tipo, referencia.id]), { ...referencia });
  }
  const chave = JSON.stringify(["evento-primario", entrada.empresaId, entrada.tipo, entrada.entidadeId, entrada.ocorrenciaId]);
  return {
    ok: true,
    evento: {
      schemaVersao: 1,
      chave,
      empresaId: entrada.empresaId,
      tipo: entrada.tipo,
      origem: definicao.origem,
      entidadeId: entrada.entidadeId,
      ocorrenciaId: entrada.ocorrenciaId,
      origemVersao: entrada.origemVersao,
      atorId: entrada.atorId,
      ocorridoEm: entrada.ocorridoEm,
      registradoEm: entrada.registradoEm,
      evidencias: [...evidencias.keys()].sort().map((key) => evidencias.get(key)!),
      categoriaFinanceira: definicao.categoria,
      valorCentavos: entrada.valorCentavos ?? null,
      metodologiaVersao: entrada.metodologiaVersao ?? null,
    },
  };
}
