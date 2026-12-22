import {
  DollarSign,
  FileStack,
  FolderOpen,
  GanttChart,
  GitBranch,
  History,
  Layers,
  LayoutDashboard,
  ListTodo,
  MessageSquare,
  MessageSquareWarning,
  ScrollText,
  Send,
  Table as TableIcon,
} from "lucide-react";
import type { SectionTab } from "@/components/SectionTabs";
import type { ViewOption } from "@/components/ViewSwitcher";

const TAB_ARQUIVOS: SectionTab = { id: "arquivos", label: "Arquivos", icon: FolderOpen };

const PROJETO_TABS: SectionTab[] = [
  { id: "visao-geral", label: "Visão geral", icon: LayoutDashboard },
  { id: "disciplinas", label: "Disciplinas", icon: Layers },
  { id: "coordenacao", label: "Coordenação", icon: MessageSquareWarning },
  { id: "documentos", label: "Documentos", icon: FileStack },
  { id: "tarefas", label: "Tarefas", icon: ListTodo },
  { id: "atividades", label: "Atividades", icon: MessageSquare },
  { id: "cliente", label: "Cliente", icon: Send },
  { id: "pagamentos", label: "Pagamentos", icon: DollarSign },
  { id: "escopo", label: "Escopo e aditivos", icon: ScrollText },
  { id: "historico", label: "Histórico", icon: History },
];

export type DisciplinaView = "tabela" | "gantt" | "fluxo";

export const DISCIPLINA_VISOES: ViewOption<DisciplinaView>[] = [
  { value: "tabela", label: "Tabela", icon: TableIcon },
  { value: "gantt", label: "Gantt", icon: GanttChart },
  { value: "fluxo", label: "Fluxo", icon: GitBranch },
];

/** Arquivos (Google Drive) é opcional por empresa: ver a feature `projeto_arquivos`. */
export const abasDoProjeto = (arquivos: boolean): SectionTab[] =>
  arquivos ? [...PROJETO_TABS.slice(0, 6), TAB_ARQUIVOS, ...PROJETO_TABS.slice(6)] : PROJETO_TABS;

/** "cronograma" e "solicitacoes" são endereços antigos: abrem Disciplinas no Gantt e Cliente. */
export function resolveFromHash(hash: string, arquivos: boolean): { tab: string; view: DisciplinaView | null } {
  const h = hash.replace("#", "");
  if (h === "cronograma") return { tab: "disciplinas", view: "gantt" };
  if (h === "solicitacoes") return { tab: "cliente", view: null };
  return { tab: abasDoProjeto(arquivos).some((a) => a.id === h) ? h : "visao-geral", view: null };
}
