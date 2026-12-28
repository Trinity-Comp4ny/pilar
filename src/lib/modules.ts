/**
 * Mapa central dos módulos (pilares) do shell — spec 001-shell-3-pilares.
 *
 * Regras:
 * - O módulo ativo é SEMPRE inferido da rota via routeToModule(); o switcher da
 *   sidebar é apresentação, nunca autorização (gates continuam em FeatureRoute,
 *   AdminOnlyRoute e usePermissions).
 * - As rotas são aninhadas por módulo (/<modulo>/<aba>) desde o ADR 0016; rotas
 *   flat antigas seguem funcionando via redirect em App.tsx.
 * - Entidade é da empresa; o módulo é dono da tela de administração dela; outros
 *   módulos referenciam a entidade e mostram recortes (ver spec, "Regra de
 *   arquitetura").
 */
import {
  IconBriefcase,
  IconBuilding,
  IconCalculator,
  IconCalendar,
  IconChartGantt,
  IconCloudRain,
  IconCrane,
  IconFileText,
  IconGitBranch,
  IconLayoutGrid,
  IconListCheck,
  IconMapPin,
  IconReportAnalytics,
  IconSparkles,
  IconStack2,
  IconTarget,
  IconTruck,
  IconUserPlus,
  IconUsers,
  IconWallet,
  IconLayersSubtract,
} from "@tabler/icons-react";
import type { NavIcon } from "@/lib/navIcon";
import type { FeatureModuleId } from "@/lib/features";
import type { Feature } from "@/lib/permissions";

/** Mesmo conjunto que FeatureModuleId (fonte única em features.ts, evita ciclo). */
export type ModuleId = FeatureModuleId;

export type ModuleMenuItem = {
  title: string;
  url: string;
  icon: NavIcon;
  /** Sem feature = sempre visível (ex.: Obras "em breve"). */
  feature?: Feature;
  badge?: "novo" | "em breve";
  adminOnly?: boolean;
  /**
   * Feature delegável (financeiro/pessoas/metas, ver permissions.ts): admin
   * sempre vê habilitado; coordenador vê o item cinza/desabilitado até
   * receber a concessão; "user" não vê o item (não existe concessão pra
   * "user", então ficaria cinza pra sempre — melhor nem mostrar).
   */
  hiddenWhenLockedForUser?: boolean;
  /** Rótulo do sub-grupo na sidebar (ex.: "Comercial"). Itens sem grupo ficam soltos. */
  group?: string;
};

export type ModuleDef = {
  id: ModuleId;
  label: string;
  icon: NavIcon;
  /** Rota aberta ao selecionar o módulo no switcher. */
  homeRoute: string;
  emBreve?: boolean;
  items: ModuleMenuItem[];
};

export const MODULE_ORDER: readonly ModuleId[] = ["gestao", "projetos", "obras"] as const;

export const MODULES: Record<ModuleId, ModuleDef> = {
  gestao: {
    id: "gestao",
    label: "Gestão",
    icon: IconBriefcase,
    homeRoute: "/gestao/tarefas",
    items: [
      // Empresa (primeiro grupo: Tarefas é a home do módulo)
      { title: "Tarefas", url: "/gestao/tarefas", icon: IconListCheck, feature: "meu_trabalho", group: "Empresa" },
      { title: "Agenda", url: "/gestao/agenda", icon: IconCalendar, feature: "meu_trabalho", group: "Empresa" },
      {
        title: "Financeiro",
        url: "/gestao/financeiro",
        icon: IconWallet,
        feature: "financeiro",
        hiddenWhenLockedForUser: true,
        group: "Empresa",
      },
      {
        title: "Relatórios",
        url: "/gestao/relatorios",
        icon: IconReportAnalytics,
        feature: "relatorios",
        group: "Empresa",
      },
      {
        title: "Equipe",
        url: "/gestao/equipe",
        icon: IconUsers,
        feature: "pessoas",
        hiddenWhenLockedForUser: true,
        group: "Empresa",
      },
      {
        title: "Metas",
        url: "/gestao/metas",
        icon: IconTarget,
        feature: "metas",
        hiddenWhenLockedForUser: true,
        group: "Empresa",
      },
      // Fornecedor é cadastro da empresa (serve a projeto e a obra): mora em Gestão.
      {
        title: "Fornecedores",
        url: "/gestao/fornecedores",
        icon: IconTruck,
        feature: "obras_fornecedores",
        group: "Empresa",
      },
      // Comercial (movido de Projetos: dono da relação com o cliente é gestão/comercial)
      { title: "Leads", url: "/gestao/leads", icon: IconUserPlus, feature: "leads", group: "Comercial" },
      { title: "Clientes", url: "/gestao/clientes", icon: IconBuilding, feature: "clientes", group: "Comercial" },
      { title: "Propostas", url: "/gestao/propostas", icon: IconFileText, feature: "propostas", group: "Comercial" },
    ],
  },
  projetos: {
    id: "projetos",
    label: "Projetos",
    icon: IconStack2,
    homeRoute: "/projetos",
    items: [
      // A coleção de projetos (com toggle Quadro/Lista interno) + as lentes de
      // recorte, aninhadas sob o módulo (/projetos/*) para comunicar pertencimento
      // e liberar os nomes genéricos (cronograma/mapa) para outros módulos.
      { title: "Projetos", url: "/projetos", icon: IconLayoutGrid, feature: "projetos" },
      { title: "Disciplinas", url: "/projetos/disciplinas", icon: IconLayersSubtract, feature: "projetos" },
      { title: "Fluxos", url: "/projetos/fluxos", icon: IconGitBranch, feature: "projetos" },
      { title: "Cronograma", url: "/projetos/cronograma", icon: IconChartGantt, feature: "projetos" },
      { title: "Mapa", url: "/projetos/mapa", icon: IconMapPin, feature: "mapa" },
    ],
  },
  obras: {
    id: "obras",
    label: "Obras",
    icon: IconCrane,
    homeRoute: "/obras",
    items: [
      { title: "Obras", url: "/obras", icon: IconCrane, feature: "obras" },
      { title: "Estimativas", url: "/obras/estimativas", icon: IconCalculator, feature: "estimativa_obra" },
      { title: "Clima", url: "/obras/clima", icon: IconCloudRain, feature: "obras_clima" },
    ],
  },
};

/** Grupo fixo "Empresa" — transversal, fora do switcher. */
export const EMPRESA_ITEMS: ModuleMenuItem[] = [
  { title: "Agentes", url: "/agentes", icon: IconSparkles, feature: "ai_chat" as Feature },
];

/** Rotas que pertencem a um módulo mas não são item de menu (detalhes, redirects). */
const EXTRA_ROUTE_PREFIXES: ReadonlyArray<readonly [string, ModuleId]> = [
  ["/mapa", "projetos"],
  ["/rentabilidade", "gestao"], // redireciona para /gestao/financeiro?tab=rentabilidade
];

const ROUTE_PREFIXES: ReadonlyArray<readonly [string, ModuleId]> = [
  // Só o pathname importa aqui; itens com ?view= compartilham o mesmo prefixo (/projetos).
  ...MODULE_ORDER.flatMap((id) => MODULES[id].items.map((item) => [item.url.split("?")[0], id] as const)),
  ...EXTRA_ROUTE_PREFIXES,
  // Ordena da mais longa pra mais curta: prefixo mais específico vence.
].sort((a, b) => b[0].length - a[0].length);

/**
 * Infere o módulo dono de uma rota. Prefix match: "/projetos/123" → projetos.
 * Rotas transversais (/inicio, /agentes, /profile...) retornam null.
 */
export function routeToModule(pathname: string): ModuleId | null {
  // Só o pathname classifica; ?view= e #hash não mudam o módulo dono da rota.
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  for (const [prefix, moduleId] of ROUTE_PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return moduleId;
  }
  return null;
}

export const ULTIMO_MODULO_KEY = "pilar.ultimo-modulo";

function isModuleId(value: unknown): value is ModuleId {
  return value === "gestao" || value === "projetos" || value === "obras";
}

/** Último módulo usado (localStorage). Fallback: projetos, o pilar maduro. */
export function readUltimoModulo(): ModuleId {
  try {
    const raw = localStorage.getItem(ULTIMO_MODULO_KEY);
    return isModuleId(raw) ? raw : "projetos";
  } catch {
    return "projetos";
  }
}

export function saveUltimoModulo(moduleId: ModuleId): void {
  try {
    localStorage.setItem(ULTIMO_MODULO_KEY, moduleId);
  } catch {
    // localStorage indisponível (modo privado etc.): sem estado, sem erro.
  }
}
