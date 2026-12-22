import { DISCIPLINAS, type Objetivo } from "@/lib/perfilEscritorio";
import type { FeatureModuleId as ModuleId } from "@/lib/features";
import type { ItemLayout } from "@/pages/inicio/hooks/usePainelLayout";
import type { FluxoInsert } from "@/types/fluxoDisciplinas";
import { duracaoEfetiva } from "@/lib/fluxoCascata";
import { DORES, type Dor } from "@/lib/onboarding/dores";
import { TAREFAS_DA_ENTREGA, TIPOS_OBRA, type TipoObra } from "@/lib/onboarding/fluxosProntos";
import { duracaoTotalDias, planoDoFluxo, type EstruturaFluxo } from "@/pages/obras/lib/fluxoObra";
import {
  ONBOARDING_STEPS,
  ordemTopologica,
  prerequisitosObrigatorios,
  type OnboardingStep,
} from "@/lib/onboarding/steps";

/**
 * O que cada resposta do onboarding muda no app (SPEC 194): menu, Início, primeiro fluxo e
 * primeiro passo. Regra pura e determinística: a prévia ao vivo e a gravação usam as mesmas
 * funções, então o que a pessoa vê montando é o que ela encontra ao entrar.
 */

const MODULOS: ModuleId[] = ["gestao", "projetos", "obras"];

export const TIPOS_NEGOCIO = [
  {
    value: "projeto",
    label: "Escritório de projeto",
    descricao: "Engenharia, arquitetura, consultoria",
    ocultos: ["obras"],
  },
  {
    value: "obra",
    label: "Gestão e execução de obra",
    descricao: "Gerenciadora, obra por administração",
    ocultos: ["projetos"],
  },
  {
    value: "sob_medida",
    label: "Projeto e fabricação sob medida",
    descricao: "Marcenaria, planejados, marmoraria",
    ocultos: [],
  },
  { value: "projeto_obra", label: "Projeto e obra", descricao: "A gente faz os dois", ocultos: [] },
] as const satisfies readonly { value: string; label: string; descricao: string; ocultos: ModuleId[] }[];
export type TipoNegocio = (typeof TIPOS_NEGOCIO)[number]["value"];

const ETAPAS_SOB_MEDIDA = [
  { value: "medicao", label: "Medição" },
  { value: "detalhamento", label: "Detalhamento" },
  { value: "producao", label: "Produção" },
  { value: "instalacao", label: "Instalação" },
] as const;

/** O que a pergunta "o que vocês entregam" oferece. Só obra: sem Projetos não há fluxo, então não pergunta. */
export function entregasDoTipo(tipo: TipoNegocio | undefined): readonly { value: string; label: string }[] {
  if (tipo === "obra") return [];
  if (tipo === "sob_medida") return ETAPAS_SOB_MEDIDA;
  return DISCIPLINAS.filter((d) => d.value !== "outra");
}

/** "Que obra vocês fazem" só aparece para quem executa obra: no sob medida, a obra é do cliente. */
export function obrasDoTipo(tipo: TipoNegocio | undefined): readonly (typeof TIPOS_OBRA)[number][] {
  return tipo === "obra" || tipo === "projeto_obra" ? TIPOS_OBRA : [];
}

export function ocultosSugeridos(tipo: TipoNegocio | undefined): ModuleId[] {
  return [...(TIPOS_NEGOCIO.find((t) => t.value === tipo)?.ocultos ?? [])];
}

export function modulosVisiveis(ocultos: ModuleId[]): ModuleId[] {
  return MODULOS.filter((m) => !ocultos.includes(m));
}

// Ordem em que o Início agrupa os blocos (catálogo do painel).
const SECOES_DO_INICIO = ["gestao", "projetos", "obras", "financeiro"] as const;
type SecaoDoInicio = (typeof SECOES_DO_INICIO)[number];

/** Blocos do Início que o onboarding usa. Título, seção e módulos conferidos contra o catálogo em teste. */
export const BLOCOS: Record<string, { secao: SecaoDoInicio; titulo: string; modulos: ModuleId[] }> = {
  fin_margem: { secao: "financeiro", titulo: "Margem por projeto ativo", modulos: ["gestao", "projetos"] },
  fin_faturamento: { secao: "financeiro", titulo: "Faturamento previsto contra realizado", modulos: ["gestao"] },
  fin_mes: { secao: "financeiro", titulo: "Caixa do mês", modulos: ["gestao"] },
  gestao_propostas_numeros: { secao: "gestao", titulo: "Propostas em números", modulos: ["gestao"] },
  gestao_funil: { secao: "gestao", titulo: "Funil de propostas", modulos: ["gestao"] },
  gestao_carga_equipe: { secao: "gestao", titulo: "Carga da equipe", modulos: ["projetos"] },
  gestao_aprovacoes: { secao: "gestao", titulo: "Esperando aprovação", modulos: ["projetos"] },
  projetos_numeros: { secao: "projetos", titulo: "Projetos em números", modulos: ["projetos"] },
  projetos_pontualidade: { secao: "projetos", titulo: "Entregamos no prazo?", modulos: ["projetos"] },
  projetos_prazos_15: { secao: "projetos", titulo: "Vence nos próximos 15 dias", modulos: ["projetos"] },
  projetos_horas: { secao: "projetos", titulo: "Horas: estimado contra real", modulos: ["projetos"] },
  obras_numeros: { secao: "obras", titulo: "Obras em números", modulos: ["obras"] },
  obras_rdo: { secao: "obras", titulo: "Diário de obra em atraso", modulos: ["obras"] },
  obras_avanco: { secao: "obras", titulo: "Avanço das obras", modulos: ["obras"] },
  obras_efetivo: { secao: "obras", titulo: "Efetivo em obra", modulos: ["obras"] },
};

// O primeiro de cada lista é o que responde a dor mais direto.
const BLOCOS_DA_DOR: Record<Dor, string[]> = {
  lucro_projeto: ["fin_margem", "fin_mes"],
  prazos: ["projetos_prazos_15", "projetos_numeros", "projetos_pontualidade", "obras_numeros", "obras_avanco"],
  propostas: ["gestao_propostas_numeros", "gestao_funil"],
  financeiro: ["fin_mes", "fin_faturamento"],
  equipe: ["gestao_carga_equipe", "obras_efetivo"],
  cliente_andamento: ["gestao_aprovacoes", "obras_avanco"],
  aditivos: ["projetos_horas"],
  obra: ["obras_rdo", "obras_numeros", "obras_avanco"],
  espalhado: ["projetos_numeros", "obras_numeros"],
  outra: [],
};

const BLOCOS_DA_FUNCAO: Record<string, string[]> = {
  socio: ["projetos_numeros", "obras_numeros", "gestao_propostas_numeros"],
  coordenador: ["projetos_prazos_15", "obras_numeros", "gestao_carga_equipe"],
  tecnico: ["projetos_prazos_15", "obras_avanco", "gestao_aprovacoes"],
  financeiro: ["fin_mes", "fin_faturamento", "gestao_propostas_numeros"],
};

const MAX_BLOCOS = 6;
/** Blocos de números, os únicos que ficam fixos no topo. Dois cabem numa linha. */
export const FIXAVEIS = ["projetos_numeros", "gestao_propostas_numeros", "obras_numeros", "fin_mes"];
const MAX_FIXOS = 2;

/** Dores que fazem sentido para os módulos visíveis: cada opção oferecida muda alguma coisa. */
export function doresOferecidas(ocultos: ModuleId[]) {
  return DORES.filter((d) => BLOCOS_DA_DOR[d.value].some((b) => visivel(b, ocultos)));
}

function visivel(bloco: string, ocultos: ModuleId[]): boolean {
  return BLOCOS[bloco].modulos.every((m) => !ocultos.includes(m));
}

export interface EntradaDoPainel {
  dores: Dor[];
  funcao?: string | null;
  porte?: string | null;
  ocultos: ModuleId[];
}

/** Um de cada lista por vez: nenhuma dor escolhida fica sem bloco por causa do limite. */
function intercalar(listas: string[][]): string[] {
  const maior = Math.max(0, ...listas.map((l) => l.length));
  return Array.from({ length: maior }, (_, i) => listas.flatMap((l) => l.slice(i, i + 1))).flat();
}

/**
 * Layout para `set_painel_layout`, já na ordem em que o Início desenha: até dois blocos de números
 * fixos no topo e o resto agrupado por módulo. Vazio = nada a personalizar, vale o padrão do app.
 */
export function montarPainel({ dores, funcao, porte, ocultos }: EntradaDoPainel): ItemLayout[] {
  const candidatos = [
    ...intercalar(dores.map((d) => BLOCOS_DA_DOR[d].filter((b) => visivel(b, ocultos)))),
    ...(porte && porte !== "1-5" ? ["gestao_carga_equipe", "obras_efetivo"] : []),
    ...(BLOCOS_DA_FUNCAO[funcao ?? ""] ?? []),
  ];
  const ids = [...new Set(candidatos)].filter((id) => visivel(id, ocultos)).slice(0, MAX_BLOCOS);
  const fixos = ids.filter((id) => FIXAVEIS.includes(id)).slice(0, MAX_FIXOS);
  const secao = (id: string) => SECOES_DO_INICIO.indexOf(BLOCOS[id].secao);
  const grade = ids.filter((id) => !fixos.includes(id)).sort((a, b) => secao(a) - secao(b));
  return [
    ...fixos.map((w): ItemLayout => ({ w, s: "meia", z: "topo" })),
    ...grade.map((w): ItemLayout => ({ w, s: "meia" })),
  ];
}

/** Ids dos blocos na ordem em que aparecem, para a prévia. */
export function blocosDoInicio(entrada: EntradaDoPainel): string[] {
  return montarPainel(entrada).map((i) => i.w);
}

/**
 * Primeiro fluxo do escritório, já com as tarefas e o prazo de cada disciplina (SPEC 198). Sob medida é
 * sequência; em projeto, a arquitetura vem antes das demais.
 */
export function montarFluxo(tipo: TipoNegocio | undefined, entregas: string[]): FluxoInsert | null {
  const escolhidas = entregasDoTipo(tipo).filter((e) => entregas.includes(e.value));
  if (escolhidas.length === 0) return null;
  const temArquitetura = escolhidas.some((e) => e.value === "arquitetura");
  return {
    nome: "Fluxo do escritório",
    descricao: "Criado no primeiro acesso. Ajuste como quiser.",
    disciplinas: escolhidas.map((e, i) => ({
      nome: e.label,
      ordem: tipo === "sob_medida" ? i + 1 : temArquitetura && e.value !== "arquitetura" ? 2 : 1,
      checklist_padrao: TAREFAS_DA_ENTREGA[e.value],
    })),
  };
}

/** Prazo do fluxo em dias úteis: as etapas em sequência, cada uma do tamanho da disciplina mais longa. */
export function diasDoFluxo(fluxo: FluxoInsert): number {
  const porEtapa = new Map<number, number>();
  for (const d of fluxo.disciplinas) {
    porEtapa.set(d.ordem, Math.max(porEtapa.get(d.ordem) ?? 0, duracaoEfetiva(d) ?? 0));
  }
  return [...porEtapa.values()].reduce((soma, dias) => soma + dias, 0);
}

const ENTREGAS_DO_EXEMPLO = ["arquitetura", "estrutural", "instalacoes"];

/** O fluxo que preenche o projeto de exemplo: o do escritório ou, sem resposta, um conjunto comum. */
export function fluxoDoExemplo(tipo: TipoNegocio | undefined, entregas: string[]): FluxoInsert | null {
  const padrao = tipo === "sob_medida" ? ETAPAS_SOB_MEDIDA.map((e) => e.value) : ENTREGAS_DO_EXEMPLO;
  return montarFluxo(tipo, entregas) ?? montarFluxo(tipo, padrao);
}

export interface FluxoDeObraPronto {
  nome: string;
  descricao: string;
  estrutura: EstruturaFluxo;
  /** Dias corridos, como no cronograma da obra. */
  dias: number;
}

/** Um fluxo de cronograma por tipo de obra escolhido. */
export function montarFluxosDeObra(tipo: TipoNegocio | undefined, obras: TipoObra[]): FluxoDeObraPronto[] {
  return obrasDoTipo(tipo)
    .filter((o) => obras.includes(o.value))
    .map((o) => ({
      nome: o.label,
      descricao: "Criado no primeiro acesso. Ajuste como quiser.",
      estrutura: o.estrutura,
      dias: duracaoTotalDias(planoDoFluxo(o.estrutura, "2026-01-01")),
    }));
}

/** Jeitos de começar. Só entra o que o app já faz hoje. Quase todos apontam para um passo do checklist. */
export const INICIOS = [
  { value: "projeto", label: "Abrir um projeto", descricao: "Disciplinas, prazos e entregas", modulo: "projetos" },
  { value: "obra", label: "Cadastrar uma obra", descricao: "Diário, compras e avanço", modulo: "obras" },
  { value: "proposta", label: "Montar uma proposta", descricao: "Escopo, valor e condições", modulo: "gestao" },
  {
    value: "trazer",
    label: "Trazer o que já tenho",
    descricao: "Planilha de projetos ou proposta em PDF",
    modulo: "projetos",
  },
  { value: "colega", label: "Chamar a equipe", descricao: "Cada pessoa com o acesso dela", modulo: null },
  { value: "explorar", label: "Olhar antes de cadastrar", descricao: "Entrar direto no Início", modulo: null },
] as const satisfies readonly { value: string; label: string; descricao: string; modulo: ModuleId | null }[];
export type Inicio = (typeof INICIOS)[number]["value"];

export function iniciosOferecidos(ocultos: ModuleId[]) {
  return INICIOS.filter((i) => !i.modulo || !ocultos.includes(i.modulo)).map((i) =>
    // Com Projetos no menu existe um projeto de exemplo para olhar (SPEC 198).
    i.value === "explorar" && !ocultos.includes("projetos")
      ? { ...i, descricao: "Abrir um projeto de exemplo, já em andamento" }
      : i
  );
}

/** "Trazer o que já tenho" abre a importação em Projetos (SPEC 202). */
export const ROTA_TRAZER = "/projetos?new=importar";

/** Para onde a pessoa vai ao terminar: o passo escolhido ou o primeiro pré-requisito dele. */
export function primeiroPasso(inicio: Inicio | undefined): OnboardingStep | null {
  if (!inicio || inicio === "explorar" || inicio === "trazer") return null;
  const antes = prerequisitosObrigatorios(inicio);
  const chave = ordemTopologica().find((k) => antes.includes(k)) ?? inicio;
  return ONBOARDING_STEPS.find((s) => s.key === chave) ?? null;
}

/** O pilar que ordena o checklist nunca é um módulo que ficou fora do menu. */
export function objetivoVisivel(objetivo: Objetivo, ocultos: ModuleId[]): Objetivo {
  return ocultos.includes(objetivo) ? (modulosVisiveis(ocultos).find((m) => m !== "gestao") ?? "gestao") : objetivo;
}
