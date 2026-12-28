import {
  Building2,
  CalendarCheck2,
  CalendarClock,
  FolderKanban,
  HardHat,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { normalizar } from "@/lib/ajudaBusca";

export type AreaRelatorio = "financeiro" | "projetos" | "obras" | "comercial";

export type RelatorioId =
  | "financeiro"
  | "receitas"
  | "despesas"
  | "fechamento"
  | "rentabilidade-cliente"
  | "rentabilidade-projeto"
  | "prazos"
  | "obras"
  | "funil";

/** Quem pode abrir: cada relatório segue o acesso que a pessoa já tem na área dele. */
export type AcessoRelatorio = "financeiro" | "prazos" | "obras" | "leads";

export interface Relatorio {
  id: RelatorioId;
  area: AreaRelatorio;
  titulo: string;
  descricao: string;
  icone: LucideIcon;
  acesso: AcessoRelatorio;
  /** Responde ao período. Os outros mostram o acumulado ou têm seletor próprio. */
  porPeriodo: boolean;
}

export const AREAS: { value: AreaRelatorio; label: string }[] = [
  { value: "financeiro", label: "Financeiro" },
  { value: "projetos", label: "Projetos" },
  { value: "obras", label: "Obras" },
  { value: "comercial", label: "Comercial" },
];

export const nomeDaArea = (area: AreaRelatorio) => AREAS.find((a) => a.value === area)!.label;

export const RELATORIOS: Relatorio[] = [
  {
    id: "financeiro",
    area: "financeiro",
    titulo: "Receitas e despesas",
    descricao: "Tudo que entrou e saiu no período, com saldo e gráfico por mês.",
    icone: Wallet,
    acesso: "financeiro",
    porPeriodo: true,
  },
  {
    id: "receitas",
    area: "financeiro",
    titulo: "Receitas",
    descricao: "Só as entradas, por cliente, projeto e categoria.",
    icone: TrendingUp,
    acesso: "financeiro",
    porPeriodo: true,
  },
  {
    id: "despesas",
    area: "financeiro",
    titulo: "Despesas",
    descricao: "Só as saídas, por fornecedor, projeto e categoria.",
    icone: TrendingDown,
    acesso: "financeiro",
    porPeriodo: true,
  },
  {
    id: "fechamento",
    area: "financeiro",
    titulo: "Fechamento do mês",
    descricao: "Resultado do mês, extrato de cada conta e o que falta conferir.",
    icone: CalendarCheck2,
    acesso: "financeiro",
    porPeriodo: false,
  },
  {
    id: "rentabilidade-cliente",
    area: "financeiro",
    titulo: "Rentabilidade por cliente",
    descricao: "Receita, custo e margem somando os projetos de cada cliente.",
    icone: Building2,
    acesso: "financeiro",
    porPeriodo: false,
  },
  {
    id: "rentabilidade-projeto",
    area: "projetos",
    titulo: "Margem por projeto",
    descricao: "Contrato, receita, custo e margem de cada projeto.",
    icone: FolderKanban,
    acesso: "financeiro",
    porPeriodo: false,
  },
  {
    id: "prazos",
    area: "projetos",
    titulo: "Prazos e revisões",
    descricao: "Prazo combinado contra o real e revisões além do contrato.",
    icone: CalendarClock,
    acesso: "prazos",
    porPeriodo: true,
  },
  {
    id: "obras",
    area: "obras",
    titulo: "Avanço das obras",
    descricao: "Quanto cada obra andou, a data de entrega e quem passou do prazo.",
    icone: HardHat,
    acesso: "obras",
    porPeriodo: false,
  },
  {
    id: "funil",
    area: "comercial",
    titulo: "Funil e conversão",
    descricao: "Leads que chegaram, de onde vieram e por que se perderam.",
    icone: UserPlus,
    acesso: "leads",
    porPeriodo: true,
  },
];

/** Relatórios da área escolhida que batem com a busca, no título ou na descrição. */
export function filtrarRelatorios(relatorios: Relatorio[], area: AreaRelatorio | "todos", busca: string): Relatorio[] {
  const termo = normalizar(busca.trim());
  return relatorios.filter(
    (r) =>
      (area === "todos" || r.area === area) &&
      (!termo || normalizar(`${r.titulo} ${r.descricao} ${nomeDaArea(r.area)}`).includes(termo))
  );
}
