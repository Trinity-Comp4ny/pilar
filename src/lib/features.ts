import {
  BarChart,
  Boxes,
  Building2,
  Calculator,
  DraftingCompass,
  Calendar,
  ClipboardList,
  CloudSun,
  FileText,
  FolderOpen,
  GanttChartSquare,
  Globe,
  HardHat,
  Home,
  ListTodo,
  MapPin,
  Scale,
  Sparkles,
  Target,
  Truck,
  UserPlus,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export type FeatureKey =
  | "dashboard"
  | "relatorios"
  | "leads"
  | "propostas"
  | "clientes"
  | "projetos"
  | "mapa"
  | "financeiro"
  | "pessoas"
  | "metas"
  | "portal_cliente"
  | "timesheet"
  | "ai_chat"
  | "meu_trabalho"
  | "obras"
  // Sub-features do módulo Obras (parent: "obras"). Gate de experiência (UI + rota),
  // não fronteira de dados: a proteção do dado segue no nível do módulo. Ver ADR 0019.
  | "obras_fornecedores"
  | "obras_clima"
  | "obras_diario"
  | "obras_cronograma"
  | "obras_cotacoes"
  | "obras_estoque"
  | "obras_conta"
  // Estimativa de obra (SPEC 136): feature-raiz do módulo Obras, opt-in por empresa. Diferente das
  // sub-features acima, a chave ausente do JSONB significa DESLIGADA (não herda o módulo), porque os
  // parâmetros de preço ainda estão em validação.
  | "estimativa_obra"
  // Aba Projeto da obra (SPEC 174): opt-in por empresa, como a estimativa.
  | "obras_projeto"
  // Aba Arquivos do projeto (Google Drive): opt-in por empresa enquanto o envio de PDF não
  // está pronto para todos. Chave ausente = desligada.
  | "projeto_arquivos";

export type FeatureGroup = "visao" | "comercial" | "operacao" | "financeiro" | "equipe" | "extras";

/**
 * Os 3 módulos (pilares) do produto. Mesmo conjunto que ModuleId em modules.ts,
 * definido aqui para evitar ciclo de import (modules.ts → permissions.ts → features.ts).
 */
export type FeatureModuleId = "gestao" | "projetos" | "obras";

/**
 * Nível de acesso de leitura/escrita. Desde o ADR 0029 não é concedido por
 * usuário: todo membro da empresa é editor no que a empresa tem habilitado. O
 * tipo fica para o front descrever o que a UI pode fazer.
 */
export type PermissionLevel = "viewer" | "editor";

export type SubscriptionPlanSlug = "starter" | "pro" | "enterprise";

export type FeatureDefinition = {
  key: FeatureKey;
  label: string;
  description: string;
  group: FeatureGroup;
  icon: LucideIcon;
  core: boolean;
  /**
   * Toda empresa tem, sem toggle: não depende de `empresas.features`
   * (ver `isFeatureEnabledForCompany`). Distinto de `core`: `core` libera
   * mesmo quando a empresa não tem nada habilitado; `universal` é o que toda
   * empresa tem por padrão. Ver ADR 0026 e ADR 0029.
   */
  universal: boolean;
  addon: boolean;
  addonPriceLabel?: string;
  dormant?: boolean;
  /**
   * Feature-pai (módulo) desta sub-feature. Uma sub-feature só vale se o pai
   * estiver ligado; ausente do JSONB herda o pai (ligado). Ver ADR 0019.
   */
  parent?: FeatureKey;
};

export const FEATURE_GROUP_LABEL: Record<FeatureGroup, string> = {
  visao: "Visão",
  comercial: "Comercial",
  operacao: "Operação",
  financeiro: "Financeiro",
  equipe: "Equipe",
  extras: "Extras",
};

export const FEATURE_GROUP_ORDER: readonly FeatureGroup[] = [
  "visao",
  "comercial",
  "operacao",
  "financeiro",
  "equipe",
  "extras",
];

export const FEATURES: readonly FeatureDefinition[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    description: "Visão geral da empresa",
    group: "visao",
    icon: Home,
    core: true,
    universal: true,
    addon: false,
  },
  {
    key: "relatorios",
    label: "Relatórios",
    description: "Relatórios gerenciais e exportações",
    group: "visao",
    icon: BarChart,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "leads",
    label: "Leads",
    description: "Pipeline comercial e captação",
    group: "comercial",
    icon: UserPlus,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "propostas",
    label: "Propostas",
    description: "Emissão e gestão de propostas",
    group: "comercial",
    icon: FileText,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "clientes",
    label: "Clientes",
    description: "Cadastro e relacionamento",
    group: "comercial",
    icon: Building2,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "projetos",
    label: "Projetos",
    description: "Escopos, aditivos e entregas",
    group: "operacao",
    icon: Calendar,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "mapa",
    label: "Mapa",
    description: "Localização de obras e equipes",
    group: "operacao",
    icon: MapPin,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "financeiro",
    label: "Financeiro",
    description: "Receitas, despesas, fluxo de caixa",
    group: "financeiro",
    icon: Wallet,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "pessoas",
    label: "Equipe",
    description: "Gestão de pessoas e cargos",
    group: "equipe",
    icon: Users,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "metas",
    label: "Metas",
    description: "Metas financeiras, por pessoa e por projeto, com acompanhamento",
    group: "equipe",
    icon: Target,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "portal_cliente",
    label: "Portal do Cliente",
    description: "Área externa para clientes acompanharem projetos",
    group: "extras",
    icon: Globe,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "ai_chat",
    label: "Agentes",
    description: "Converse em linguagem natural: os agentes respondem sobre finanças, projetos e comercial",
    group: "visao",
    icon: Sparkles,
    core: false,
    universal: true,
    addon: false,
    dormant: false,
  },
  {
    key: "meu_trabalho",
    label: "Tarefas",
    description: "Suas disciplinas de projeto e tarefas do dia, num lugar só",
    group: "operacao",
    // core: acesso liberado sem depender do catálogo de features do banco.
    // D1 (spec 008) fica em aberto: os planos serão calibrados depois; até lá
    // a tela fica sempre disponível e a escrita segue gated em 'editor'.
    icon: ListTodo,
    core: true,
    universal: true,
    addon: false,
  },
  {
    key: "obras",
    label: "Obras",
    description: "Execução em campo: diário de obra, frentes e andamento",
    group: "operacao",
    icon: HardHat,
    core: false,
    // Universal desde o ADR 0026 (18/08): Obras deixou de ser experimental
    // (2 empresas usando de verdade) e não depende mais de toggle por empresa.
    universal: true,
    addon: false,
  },
  // Sub-features de Obras (spec 035, ADR 0019). Todas com parent "obras": só
  // valem se o módulo estiver ligado; ausência no JSONB herda o pai (ligado),
  // para não retirar telas de quem já usa Obras. Desligar grava false explícito.
  {
    key: "obras_fornecedores",
    label: "Fornecedores",
    description: "Cadastro de fornecedores da empresa (projetos e obras)",
    group: "operacao",
    icon: Truck,
    core: false,
    universal: true,
    addon: false,
  },
  {
    key: "obras_clima",
    label: "Clima",
    description: "Previsão do tempo por obra",
    group: "operacao",
    icon: CloudSun,
    core: false,
    universal: true,
    addon: false,
    parent: "obras",
  },
  {
    key: "obras_diario",
    label: "Diário de obra (RDO)",
    description: "Registro diário: clima, efetivo, atividades e ocorrências",
    group: "operacao",
    icon: ClipboardList,
    core: false,
    universal: true,
    addon: false,
    parent: "obras",
  },
  {
    key: "obras_cronograma",
    label: "Cronograma da obra",
    description: "Frentes e passos na linha do tempo da execução",
    group: "operacao",
    icon: GanttChartSquare,
    core: false,
    universal: true,
    addon: false,
    parent: "obras",
  },
  {
    key: "obras_cotacoes",
    label: "Cotações",
    description: "Registrar, comparar e decidir cotações de materiais",
    group: "operacao",
    icon: Scale,
    core: false,
    universal: true,
    addon: false,
    parent: "obras",
  },
  {
    key: "obras_estoque",
    label: "Estoque",
    description: "Entradas e saídas de materiais da obra",
    group: "operacao",
    icon: Boxes,
    core: false,
    universal: true,
    addon: false,
    parent: "obras",
  },
  {
    key: "obras_conta",
    label: "Conta da obra",
    description: "Aportes, despesas e prestação de contas por administração",
    group: "operacao",
    icon: Wallet,
    core: false,
    universal: true,
    addon: false,
    parent: "obras",
  },
  {
    key: "estimativa_obra",
    label: "Estimativa de obra",
    description: "Faixa de custo e cronograma a partir da descrição da obra",
    group: "operacao",
    icon: Calculator,
    core: false,
    universal: false,
    addon: false,
  },
  {
    key: "obras_projeto",
    label: "Projeto da obra",
    description: "Arquivos DWG e IFC da obra, com a leitura da planta",
    group: "operacao",
    icon: DraftingCompass,
    core: false,
    universal: false,
    addon: false,
  },
  {
    key: "projeto_arquivos",
    label: "Arquivos do projeto",
    description: "Aba Arquivos do projeto: pastas e envio de PDF pelo Google Drive",
    group: "operacao",
    icon: FolderOpen,
    core: false,
    universal: false,
    addon: false,
  },
  {
    key: "timesheet",
    label: "Timesheet",
    description: "Registro de horas por projeto e colaborador",
    group: "operacao",
    icon: Workflow,
    core: false,
    universal: false,
    addon: true,
    addonPriceLabel: "+R$ 49/mês",
    dormant: true,
  },
];

export const FEATURES_BY_KEY: Record<FeatureKey, FeatureDefinition> = FEATURES.reduce(
  (acc, feature) => {
    acc[feature.key] = feature;
    return acc;
  },
  {} as Record<FeatureKey, FeatureDefinition>
);

/**
 * Módulo (pilar) dono de cada feature. `null` = transversal/plataforma (não
 * pertence a um módulo do switcher: dashboard, relatórios, agentes, add-ons).
 * Record fechado sobre FeatureKey: esquecer uma chave nova quebra o build.
 * Deve refletir a distribuição dos itens em modules.ts (teste de sincronia).
 */
export const FEATURE_MODULE: Record<FeatureKey, FeatureModuleId | null> = {
  // Gestão
  meu_trabalho: "gestao",
  financeiro: "gestao",
  pessoas: "gestao",
  metas: "gestao",
  leads: "gestao",
  clientes: "gestao",
  propostas: "gestao",
  // Projetos
  projetos: "projetos",
  mapa: "projetos",
  // Obras
  obras: "obras",
  obras_fornecedores: "gestao",
  obras_clima: "obras",
  obras_diario: "obras",
  obras_cronograma: "obras",
  obras_cotacoes: "obras",
  obras_estoque: "obras",
  obras_conta: "obras",
  estimativa_obra: "obras",
  obras_projeto: "obras",
  projeto_arquivos: "projetos",
  // Transversal / plataforma (fora dos 3 pilares)
  dashboard: null,
  relatorios: null,
  portal_cliente: null,
  ai_chat: null,
  timesheet: null,
};

const MODULE_IDS: readonly FeatureModuleId[] = ["gestao", "projetos", "obras"];

/** Normaliza a coluna `modulos_ocultos` (text[]): ignora valor desconhecido e duplicado (ADR 0066). */
export function parseModulosOcultos(raw: unknown): FeatureModuleId[] {
  if (!Array.isArray(raw)) return [];
  return MODULE_IDS.filter((id) => raw.includes(id));
}

/** Módulo dono da feature, ou null se transversal. */
export function moduleOfFeature(key: FeatureKey): FeatureModuleId | null {
  return FEATURE_MODULE[key];
}

/** Sub-features (parent === key), na ordem do catálogo. */
export function subFeaturesOf(parent: FeatureKey): FeatureDefinition[] {
  return FEATURES.filter((f) => f.parent === parent);
}

/** Features "raiz" de um módulo (as que não são sub-feature de outra). */
export function rootFeaturesOfModule(moduleId: FeatureModuleId): FeatureDefinition[] {
  return FEATURES.filter((f) => FEATURE_MODULE[f.key] === moduleId && !f.parent);
}

export type CompanyFeatures = Partial<Record<FeatureKey, boolean>>;

/** Coerciona JSONB cru de empresas.features para CompanyFeatures válido. */
export function parseCompanyFeatures(raw: unknown): CompanyFeatures {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: CompanyFeatures = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!(key in FEATURES_BY_KEY)) continue;
    if (typeof value !== "boolean") continue;
    result[key as FeatureKey] = value;
  }
  return result;
}

export function groupFeatures(
  features: readonly FeatureDefinition[] = FEATURES
): Record<FeatureGroup, FeatureDefinition[]> {
  const map = FEATURE_GROUP_ORDER.reduce(
    (acc, g) => {
      acc[g] = [];
      return acc;
    },
    {} as Record<FeatureGroup, FeatureDefinition[]>
  );
  for (const f of features) map[f.group].push(f);
  return map;
}

export function isFeatureEnabledForCompany(
  companyFeatures: CompanyFeatures | null | undefined,
  key: FeatureKey
): boolean {
  const feature = FEATURES_BY_KEY[key];
  // core: sempre visível (nível de acesso individual). universal: toda
  // empresa tem, sem toggle (ver ADR 0026): ignora o JSONB da empresa.
  if (feature?.core || feature?.universal) return true;
  // Sub-feature: exige o módulo-pai ligado; ausência no JSONB herda o pai
  // (ligado). Desligar uma sub-feature grava false explícito. Ver ADR 0019.
  if (feature?.parent) {
    if (!isFeatureEnabledForCompany(companyFeatures, feature.parent)) return false;
    return companyFeatures?.[key] !== false;
  }
  return Boolean(companyFeatures?.[key]);
}

/**
 * Próximo estado de `empresas.features` ao ligar/desligar uma feature no admin.
 * Fonte única da semântica de herança do ADR 0019 (usada pelo toggle por empresa;
 * a ação em massa no backend espelha estas mesmas regras):
 * - Sub-feature: ligar remove a chave (herda o pai ligado); desligar grava `false`.
 * - Feature-raiz: ligar grava `true` e limpa os `false` das sub-features (o macro
 *   liga tudo); desligar remove a chave.
 */
export function applyFeatureToggle(features: CompanyFeatures, key: FeatureKey, value: boolean): CompanyFeatures {
  const feature = FEATURES_BY_KEY[key];
  const next: CompanyFeatures = { ...features };
  if (feature?.parent) {
    if (value) delete next[key];
    else next[key] = false;
    return next;
  }
  if (value) {
    next[key] = true;
    for (const sub of subFeaturesOf(key)) delete next[sub.key];
  } else {
    delete next[key];
  }
  return next;
}
